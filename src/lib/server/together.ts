/**
 * Familie & Kinder: Abstimmungen, Ausflugsideen, Wunschzettel und geheime Geschenkideen,
 * Sprachnachrichten, „Heute vor einem Jahr“, Abendroutine und Aufsteh-Ampel.
 */
import { and, asc, desc, eq, gte, inArray, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { memoryWorthyEvent } from '#lib/memories.js';
import { db } from './db/index.js';
import {
	eveningPlans,
	events,
	families,
	giftIdeas,
	members,
	morningProgress,
	noticeLog,
	outings,
	photos,
	pollVotes,
	polls,
	voiceMessages,
	wishes,
	type Family,
	type Member
} from './db/schema.js';
import { FormError, raw, str } from './validation.js';
import { notify } from './notify.js';
import { publish } from './events.js';
import { todayFor } from './today.js';
import { createEvent, ensureLocalCalendar, writableCalendarIds } from './calendar.js';
import { getWeather } from './weather.js';
import { creditBonus } from './bonus.js';
import { addDays, isoWeekday } from '#lib/chores/schedule.js';
import { isValidDate } from '#lib/special-days.js';
import { hourIn, localTime, startOfLocalDay, zonedToUtc } from '#lib/time.js';
import type { MorningStep } from '#lib/morning.js';
import { timeProfiles } from './time-profile.js';
import { MAX_EASE_DAYS } from '#lib/time-profile.js';
import {
	DEFAULT_EVENING_STEPS,
	type EveningChild,
	MAX_GIFT_IDEAS,
	MAX_OPEN_POLLS,
	MAX_OUTINGS,
	MAX_POLL_OPTIONS,
	MAX_WISHES,
	MIN_POLL_OPTIONS,
	VOICE_KEEP_DAYS,
	VOICE_MAX_BYTES,
	VOICE_MAX_SECONDS,
	ampelState,
	eveningWindow,
	inEvening,
	minutesUntil,
	everyoneVoted,
	isOutingSetting,
	parseOptions,
	pollOpen,
	rainyDay,
	resultText,
	sameDaysBefore,
	sniffAudio,
	tally,
	weekendOf,
	weekendPick,
	yearsAgo
} from '#lib/together.js';

const DAY_MS = 86_400_000;
const UUID = /^[0-9a-f-]{36}$/i;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

async function once(familyId: string, key: string) {
	const [fresh] = await db
		.insert(noticeLog)
		.values({ familyId, key })
		.onConflictDoNothing()
		.returning();
	return !!fresh;
}

async function memberOf(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [m] = await db
		.select()
		.from(members)
		.where(and(eq(members.id, id), eq(members.familyId, familyId)));
	return m ?? null;
}

/** http(s)-Link oder null; alles andere ist ein Fehler */
function optionalUrl(form: FormData, name: string) {
	const value = raw(form, name).trim();
	if (!value) return null;
	try {
		const url = new URL(value);
		if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Protokoll');
		if (value.length > 500) throw new Error('lang');
		return url.toString();
	} catch {
		throw new FormError('Bitte einen Link mit https:// angeben.', name);
	}
}

// ── Abstimmungen ────────────────────────────────────────────────────────────

/** Offene Abstimmungen und die der letzten 14 Tage, mit Stimmen */
export async function listPolls(familyId: string, now = new Date()) {
	const rows = await db
		.select()
		.from(polls)
		.where(
			and(
				eq(polls.familyId, familyId),
				or(isNull(polls.closedAt), gte(polls.closedAt, new Date(now.getTime() - 14 * DAY_MS)))
			)
		)
		.orderBy(desc(polls.createdAt));
	if (!rows.length) return [];
	const votes = await db
		.select()
		.from(pollVotes)
		.where(
			inArray(
				pollVotes.pollId,
				rows.map((p) => p.id)
			)
		);
	return rows.map((p) => ({
		...p,
		votes: votes
			.filter((v) => v.pollId === p.id)
			.map((v) => ({ memberId: v.memberId, choice: v.choice })),
		open: pollOpen(p, now)
	}));
}

export async function createPoll(
	family: Pick<Family, 'id' | 'timezone'>,
	by: Member,
	form: FormData
) {
	const question = str(form, 'question', { label: 'Frage', max: 120 });
	const options = parseOptions(raw(form, 'options'));
	if (options.length < MIN_POLL_OPTIONS) {
		throw new FormError('Bitte mindestens zwei Antworten angeben (eine je Zeile).', 'options');
	}
	if (options.length > MAX_POLL_OPTIONS) {
		throw new FormError(`Höchstens ${MAX_POLL_OPTIONS} Antworten.`, 'options');
	}
	let closesAt: Date | null = null;
	const until = raw(form, 'closesAt');
	if (until) {
		const [date, time] = until.split('T');
		if (!isValidDate(date) || !TIME.test(time?.slice(0, 5) ?? '')) {
			throw new FormError('Bitte ein gültiges Ende angeben.', 'closesAt');
		}
		closesAt = zonedToUtc(date, time.slice(0, 5), family.timezone);
		if (closesAt <= new Date())
			throw new FormError('Das Ende liegt in der Vergangenheit.', 'closesAt');
	}
	const open = (await listPolls(family.id)).filter((p) => p.open).length;
	if (open >= MAX_OPEN_POLLS) throw new FormError('Es laufen schon viele Abstimmungen.');
	const [poll] = await db
		.insert(polls)
		.values({ familyId: family.id, question, options, createdBy: by.id, closesAt })
		.returning();
	publish(family.id, 'together');
	notify(
		{ familyId: family.id, exceptMemberId: by.id },
		{
			kind: 'family',
			title: `🗳️ ${by.displayName} fragt: ${question}`,
			body: options.join(' · '),
			url: '/app/family#abstimmungen',
			tag: `poll-${poll.id}`
		}
	);
	return poll;
}

async function getPoll(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [poll] = await db
		.select()
		.from(polls)
		.where(and(eq(polls.id, id), eq(polls.familyId, familyId)));
	return poll ?? null;
}

/** Abstimmung beenden und das Ergebnis an alle schicken */
async function finish(familyId: string, pollId: string) {
	const [poll] = await db
		.update(polls)
		.set({ closedAt: new Date() })
		.where(and(eq(polls.id, pollId), eq(polls.familyId, familyId), isNull(polls.closedAt)))
		.returning();
	if (!poll) return;
	const votes = await db.select().from(pollVotes).where(eq(pollVotes.pollId, poll.id));
	publish(familyId, 'together');
	notify(
		{ familyId },
		{
			kind: 'family',
			title: `🗳️ ${poll.question}`,
			body: resultText(poll.options, tally(poll.options, votes)),
			url: '/app/family#abstimmungen',
			tag: `poll-${poll.id}`
		}
	);
}

/**
 * Stimme abgeben (oder ändern). Haben alle in der Familie abgestimmt, endet die Abstimmung.
 * 'closed': schon vorbei.
 */
export async function vote(
	family: Pick<Family, 'id'>,
	pollId: string,
	memberId: string,
	choice: number
): Promise<'ok' | 'closed' | 'unknown'> {
	const poll = await getPoll(family.id, pollId);
	if (!poll || !(await memberOf(family.id, memberId))) return 'unknown';
	if (!pollOpen(poll)) return 'closed';
	if (!Number.isInteger(choice) || choice < 0 || choice >= poll.options.length) return 'unknown';
	await db
		.insert(pollVotes)
		.values({ pollId, memberId, choice })
		.onConflictDoUpdate({
			target: [pollVotes.pollId, pollVotes.memberId],
			set: { choice, votedAt: new Date() }
		});
	const [all, people] = await Promise.all([
		db.select().from(pollVotes).where(eq(pollVotes.pollId, pollId)),
		db.select({ id: members.id }).from(members).where(eq(members.familyId, family.id))
	]);
	if (
		everyoneVoted(
			people.map((p) => p.id),
			all
		)
	) {
		await finish(family.id, pollId);
	} else publish(family.id, 'together');
	return 'ok';
}

/** Beenden: wer gefragt hat oder Eltern */
export async function closePoll(family: Pick<Family, 'id'>, pollId: string, by: Member) {
	const poll = await getPoll(family.id, pollId);
	if (!poll) return;
	if (poll.createdBy !== by.id && by.role !== 'parent') {
		throw new FormError('Nur wer gefragt hat oder Eltern können beenden.');
	}
	await finish(family.id, pollId);
}

export async function deletePoll(family: Pick<Family, 'id'>, pollId: string, by: Member) {
	const poll = await getPoll(family.id, pollId);
	if (!poll) return;
	if (poll.createdBy !== by.id && by.role !== 'parent') {
		throw new FormError('Nur wer gefragt hat oder Eltern können löschen.');
	}
	await db.delete(polls).where(eq(polls.id, poll.id));
	publish(family.id, 'together');
}

/** Abstimmungen mit abgelaufener Frist beenden */
export async function closeDuePolls(now = new Date()) {
	const due = await db
		.select({ id: polls.id, familyId: polls.familyId })
		.from(polls)
		.where(and(isNull(polls.closedAt), lte(polls.closesAt, now)));
	for (const p of due) await finish(p.familyId, p.id);
	return due.length;
}

// ── Ausflüge ────────────────────────────────────────────────────────────────

export async function listOutings(familyId: string) {
	return db
		.select()
		.from(outings)
		.where(eq(outings.familyId, familyId))
		.orderBy(asc(outings.startOn), asc(outings.title));
}

export async function addOuting(familyId: string, by: Member | null, form: FormData) {
	const title = str(form, 'title', { label: 'Was', max: 80 });
	const place = str(form, 'place', { label: 'Wo', max: 80, optional: true }) || null;
	const note = str(form, 'note', { label: 'Hinweis', max: 300, optional: true }) || null;
	const url = optionalUrl(form, 'url');
	const setting = raw(form, 'setting') || 'any';
	if (!isOutingSetting(setting)) throw new FormError('Bitte drinnen oder draußen wählen.');
	const startOn = raw(form, 'startOn') || null;
	const endOn = raw(form, 'endOn') || startOn;
	if (startOn && !isValidDate(startOn)) throw new FormError('Bitte ein gültiges Datum.', 'startOn');
	if (endOn && !isValidDate(endOn)) throw new FormError('Bitte ein gültiges Datum.', 'endOn');
	if (startOn && endOn && endOn < startOn) throw new FormError('„Bis“ liegt vor „Ab“.', 'endOn');
	const count = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(outings)
		.where(eq(outings.familyId, familyId));
	if ((count[0]?.n ?? 0) >= MAX_OUTINGS) throw new FormError('Schon sehr viele Ideen.');
	const [row] = await db
		.insert(outings)
		.values({
			familyId,
			title,
			place,
			note,
			url,
			setting,
			startOn,
			endOn,
			addedBy: by?.id ?? null,
			fans: by ? [by.id] : []
		})
		.returning();
	publish(familyId, 'together');
	return row;
}

async function getOuting(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [row] = await db
		.select()
		.from(outings)
		.where(and(eq(outings.id, id), eq(outings.familyId, familyId)));
	return row ?? null;
}

/** „Will ich!“ an/aus */
export async function toggleFan(familyId: string, outingId: string, memberId: string) {
	const o = await getOuting(familyId, outingId);
	if (!o || !(await memberOf(familyId, memberId))) return;
	// In einer Anweisung umschalten: tippen zwei gleichzeitig, bleiben beide drin
	await db
		.update(outings)
		.set({
			fans: sql`case when ${memberId}::uuid = any(${outings.fans})
				then array_remove(${outings.fans}, ${memberId}::uuid)
				else array_append(${outings.fans}, ${memberId}::uuid) end`
		})
		.where(eq(outings.id, o.id));
	publish(familyId, 'together');
}

export async function outingDone(familyId: string, outingId: string, today: string) {
	await db
		.update(outings)
		.set({ doneOn: today })
		.where(and(eq(outings.id, outingId), eq(outings.familyId, familyId)));
	publish(familyId, 'together');
}

export async function removeOuting(familyId: string, outingId: string) {
	if (!UUID.test(outingId)) return;
	await db.delete(outings).where(and(eq(outings.id, outingId), eq(outings.familyId, familyId)));
	publish(familyId, 'together');
}

/** Als ganztägigen Termin in den Familienkalender – mit allen, die mitwollen */
export async function planOuting(
	family: Pick<Family, 'id' | 'timezone'>,
	outingId: string,
	date: string
) {
	const o = await getOuting(family.id, outingId);
	if (!o) throw new FormError('Idee nicht gefunden.');
	if (!isValidDate(date)) throw new FormError('Bitte einen Tag wählen.', 'date');
	await ensureLocalCalendar(family.id);
	const [calendarId] = await writableCalendarIds(family.id);
	if (!calendarId) throw new FormError('Kein Kalender zum Eintragen.');
	await createEvent(family, {
		calendarId,
		title: `🌳 ${o.title}`,
		location: o.place,
		description: [o.note, o.url].filter(Boolean).join('\n') || null,
		allDay: true,
		startDate: date,
		endDate: addDays(date, 1),
		startAt: startOfLocalDay(date, family.timezone),
		endAt: startOfLocalDay(addDays(date, 1), family.timezone),
		memberIds: o.fans
	});
}

/** Wochenend-Tipp mit Wetter vom Samstag (für Startseite und Freitags-Mitteilung) */
export async function weekendTip(
	family: Pick<Family, 'id' | 'latitude' | 'longitude' | 'timezone'>,
	today: string,
	list?: Awaited<ReturnType<typeof listOutings>>
) {
	const all = list ?? (await listOutings(family.id));
	if (!all.length) return null;
	const { from } = weekendOf(today);
	const weather = await getWeather(family.latitude, family.longitude, family.timezone).catch(
		() => null
	);
	const day = weather?.days.find((d) => d.date === from) ?? null;
	const pick = weekendPick(all, today, day ? { rainy: rainyDay(day) } : null);
	return pick ? { outing: pick, weather: day } : null;
}

/** Freitags ab 17 Uhr einmal: „Wochenend-Tipp: Zoo“ */
async function sendWeekendTips(now = new Date()) {
	const withIdeas = db.selectDistinct({ id: outings.familyId }).from(outings);
	const list = await db.select().from(families).where(inArray(families.id, withIdeas));
	for (const family of list) {
		const today = todayFor(family, now);
		if (isoWeekday(today) !== 5 || hourIn(now, family.timezone) < 17) continue;
		const key = `weekend:${today}`;
		const [seen] = await db
			.select({ key: noticeLog.key })
			.from(noticeLog)
			.where(and(eq(noticeLog.familyId, family.id), eq(noticeLog.key, key)));
		if (seen) continue;
		const tip = await weekendTip(family, today);
		if (!(await once(family.id, key)) || !tip) continue;
		const o = tip.outing;
		notify(
			{ familyId: family.id },
			{
				kind: 'family',
				title: `🌤️ Wochenend-Tipp: ${o.title}`,
				body: [
					o.place,
					o.endOn ? `nur bis ${o.endOn.slice(8, 10)}.${o.endOn.slice(5, 7)}.` : null,
					tip.weather ? `Samstag ${tip.weather.icon} ${Math.round(tip.weather.tempMax)}°` : null
				]
					.filter(Boolean)
					.join(' · '),
				url: '/app/family#ausfluege',
				tag: 'weekend-tip'
			}
		);
	}
}

// ── Wunschzettel ────────────────────────────────────────────────────────────

export async function listWishes(familyId: string) {
	return db
		.select()
		.from(wishes)
		.where(eq(wishes.familyId, familyId))
		.orderBy(desc(wishes.favorite), asc(wishes.createdAt));
}

/** Eigene Wünsche – Eltern dürfen auch für andere eintragen (z. B. für kleine Kinder) */
export async function addWish(familyId: string, by: Member, form: FormData) {
	const memberId = raw(form, 'memberId') || by.id;
	if (memberId !== by.id && by.role !== 'parent') {
		throw new FormError('Wünsche trägt jeder für sich ein.');
	}
	if (!(await memberOf(familyId, memberId))) throw new FormError('Person nicht gefunden.');
	const title = str(form, 'title', { label: 'Wunsch', max: 100 });
	const note = str(form, 'note', { label: 'Hinweis', max: 300, optional: true }) || null;
	const url = optionalUrl(form, 'url');
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(wishes)
		.where(and(eq(wishes.memberId, memberId), isNull(wishes.receivedAt)));
	if (n >= MAX_WISHES) throw new FormError(`Höchstens ${MAX_WISHES} Wünsche.`);
	await db.insert(wishes).values({
		familyId,
		memberId,
		title,
		note,
		url,
		favorite: form.has('favorite')
	});
	publish(familyId, 'together');
}

async function getWish(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [w] = await db
		.select()
		.from(wishes)
		.where(and(eq(wishes.id, id), eq(wishes.familyId, familyId)));
	return w ?? null;
}

export async function removeWish(familyId: string, id: string, by: Member) {
	const w = await getWish(familyId, id);
	if (!w) return;
	if (w.memberId !== by.id && by.role !== 'parent') {
		throw new FormError('Nur eigene Wünsche lassen sich löschen.');
	}
	await db.delete(wishes).where(eq(wishes.id, w.id));
	publish(familyId, 'together');
}

export async function toggleFavorite(familyId: string, id: string, by: Member) {
	const w = await getWish(familyId, id);
	if (!w || (w.memberId !== by.id && by.role !== 'parent')) return;
	await db.update(wishes).set({ favorite: !w.favorite }).where(eq(wishes.id, w.id));
	publish(familyId, 'together');
}

/** „Ich besorge das“ – nicht auf dem eigenen Zettel; zurücknehmen nur, wer reserviert hat */
export async function reserveWish(familyId: string, id: string, by: Member) {
	const w = await getWish(familyId, id);
	if (!w) throw new FormError('Wunsch nicht gefunden.');
	if (w.memberId === by.id) throw new FormError('Den eigenen Wunsch kannst du nicht besorgen.');
	if (w.reservedBy && w.reservedBy !== by.id) throw new FormError('Das besorgt schon jemand.');
	const mine = w.reservedBy === by.id;
	// Nur, wenn sich seitdem nichts geändert hat – sonst hätte jemand anderes gerade reserviert
	const [changed] = await db
		.update(wishes)
		.set({ reservedBy: mine ? null : by.id, reservedAt: mine ? null : new Date() })
		.where(
			and(eq(wishes.id, w.id), mine ? eq(wishes.reservedBy, by.id) : isNull(wishes.reservedBy))
		)
		.returning({ id: wishes.id });
	if (!changed) throw new FormError('Das besorgt schon jemand.');
	publish(familyId, 'together');
	return !mine;
}

export async function listGiftIdeas(familyId: string) {
	return db
		.select()
		.from(giftIdeas)
		.where(eq(giftIdeas.familyId, familyId))
		.orderBy(asc(giftIdeas.done), asc(giftIdeas.createdAt));
}

export async function addGiftIdea(familyId: string, by: Member, form: FormData) {
	const forMemberId = raw(form, 'forMemberId');
	if (forMemberId === by.id) throw new FormError('Für dich selbst ist das ein Wunsch.');
	if (!(await memberOf(familyId, forMemberId))) throw new FormError('Für wen ist die Idee?');
	const title = str(form, 'title', { label: 'Idee', max: 100 });
	const note = str(form, 'note', { label: 'Hinweis', max: 300, optional: true }) || null;
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(giftIdeas)
		.where(eq(giftIdeas.forMemberId, forMemberId));
	if (n >= MAX_GIFT_IDEAS) throw new FormError(`Höchstens ${MAX_GIFT_IDEAS} Ideen je Person.`);
	await db.insert(giftIdeas).values({ familyId, forMemberId, byMemberId: by.id, title, note });
	publish(familyId, 'together');
}

/** Ändern nur, wer die Idee nicht bekommen soll */
async function ideaFor(familyId: string, id: string, by: Member) {
	if (!UUID.test(id)) return null;
	const [idea] = await db
		.select()
		.from(giftIdeas)
		.where(and(eq(giftIdeas.id, id), eq(giftIdeas.familyId, familyId)));
	return idea && idea.forMemberId !== by.id ? idea : null;
}

export async function toggleGiftIdea(familyId: string, id: string, by: Member) {
	const idea = await ideaFor(familyId, id, by);
	if (!idea) return;
	await db.update(giftIdeas).set({ done: !idea.done }).where(eq(giftIdeas.id, idea.id));
	publish(familyId, 'together');
}

export async function removeGiftIdea(familyId: string, id: string, by: Member) {
	const idea = await ideaFor(familyId, id, by);
	if (!idea) return;
	await db.delete(giftIdeas).where(eq(giftIdeas.id, idea.id));
	publish(familyId, 'together');
}

// ── Sprachnachrichten ───────────────────────────────────────────────────────

export type VoiceInput = {
	fromMemberId: string | null;
	fromDevice: boolean;
	toMemberId: string | null;
	bytes: Uint8Array;
	durationMs: number;
	/** Was gesagt wurde – ohne Aufnahme eine reine Textnachricht („Sag Papa …“) */
	text?: string | null;
};

/** Prüfen und speichern; vom Tablet geht eine Mitteilung an die Eltern (oder die eine Person) */
export async function saveVoiceMessage(familyId: string, input: VoiceInput) {
	const text = input.text?.trim().slice(0, 300) || null;
	const textOnly = input.bytes.byteLength === 0 && !!text;
	if (input.bytes.byteLength > VOICE_MAX_BYTES) throw new FormError('Die Aufnahme ist zu lang.');
	const mime = textOnly ? 'text/plain' : sniffAudio(input.bytes);
	if (!mime) throw new FormError('Das ist keine Aufnahme.');
	const durationMs = textOnly ? 0 : Math.round(input.durationMs);
	if (
		!textOnly &&
		(!Number.isFinite(durationMs) ||
			durationMs < 300 ||
			durationMs > VOICE_MAX_SECONDS * 1000 + 2000)
	) {
		throw new FormError(`Bitte zwischen 1 Sekunde und ${VOICE_MAX_SECONDS / 60} Minuten sprechen.`);
	}
	const to = input.toMemberId ? await memberOf(familyId, input.toMemberId) : null;
	if (input.toMemberId && !to) throw new FormError('Empfänger nicht gefunden.');
	// Vom Tablet an Erwachsene: Eltern oder Großeltern/Gäste („Sag Oma …“)
	if (input.fromDevice && to && to.role === 'child') {
		throw new FormError('Vom Tablet gehen Nachrichten an die Erwachsenen.');
	}
	const from = input.fromMemberId ? await memberOf(familyId, input.fromMemberId) : null;
	const [row] = await db
		.insert(voiceMessages)
		.values({
			familyId,
			fromMemberId: from?.id ?? null,
			fromDevice: input.fromDevice,
			toMemberId: to?.id ?? null,
			mime,
			durationMs,
			data: Buffer.from(input.bytes),
			text
		})
		.returning({ id: voiceMessages.id });
	publish(familyId, 'together');
	if (input.fromDevice) {
		notify(to ? { familyId, memberIds: [to.id] } : { familyId, onlyParents: true }, {
			kind: 'family',
			title: `${textOnly ? '💬 Nachricht' : '🎙️ Sprachnachricht'} von ${from?.displayName ?? 'zu Hause'}`,
			body: text ? `„${text}“` : 'Vom Tablet – zum Anhören antippen.',
			url: '/app/messages',
			tag: `voice-${row.id}`
		});
	}
	return row.id;
}

const voiceColumns = {
	id: voiceMessages.id,
	fromMemberId: voiceMessages.fromMemberId,
	fromDevice: voiceMessages.fromDevice,
	toMemberId: voiceMessages.toMemberId,
	durationMs: voiceMessages.durationMs,
	text: voiceMessages.text,
	listenedAt: voiceMessages.listenedAt,
	createdAt: voiceMessages.createdAt
};

/** Fürs Handy: vom Tablet an mich (oder alle Eltern) und was ich selbst geschickt habe */
export async function voiceForMember(familyId: string, member: Member) {
	const rows = await db
		.select(voiceColumns)
		.from(voiceMessages)
		.where(eq(voiceMessages.familyId, familyId))
		.orderBy(desc(voiceMessages.createdAt));
	return rows.filter((m) =>
		m.fromDevice
			? m.toMemberId === member.id || (m.toMemberId === null && member.role === 'parent')
			: m.fromMemberId === member.id
	);
}

/** Fürs Tablet: alles, was ans Tablet geschickt wurde, und die eigenen Aufnahmen */
export async function voiceForDevice(familyId: string) {
	return db
		.select(voiceColumns)
		.from(voiceMessages)
		.where(eq(voiceMessages.familyId, familyId))
		.orderBy(desc(voiceMessages.createdAt))
		.limit(30);
}

export async function voiceAudio(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [row] = await db
		.select({
			mime: voiceMessages.mime,
			data: voiceMessages.data,
			fromMemberId: voiceMessages.fromMemberId,
			fromDevice: voiceMessages.fromDevice,
			toMemberId: voiceMessages.toMemberId
		})
		.from(voiceMessages)
		.where(and(eq(voiceMessages.id, id), eq(voiceMessages.familyId, familyId)));
	return row ?? null;
}

export async function markListened(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.update(voiceMessages)
		.set({ listenedAt: new Date() })
		.where(
			and(
				eq(voiceMessages.id, id),
				eq(voiceMessages.familyId, familyId),
				isNull(voiceMessages.listenedAt)
			)
		);
	publish(familyId, 'together');
}

export async function deleteVoiceMessage(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(voiceMessages)
		.where(and(eq(voiceMessages.id, id), eq(voiceMessages.familyId, familyId)));
	publish(familyId, 'together');
}

/** Nach 7 Tagen weg; Veranstaltungen 30 Tage nach dem Ende */
export async function cleanupTogether(now = new Date()) {
	await db
		.delete(voiceMessages)
		.where(lt(voiceMessages.createdAt, new Date(now.getTime() - VOICE_KEEP_DAYS * DAY_MS)));
	const cutoff = new Date(now.getTime() - 30 * DAY_MS).toISOString().slice(0, 10);
	await db.delete(outings).where(lt(outings.endOn, cutoff));
}

// ── Heute vor einem Jahr ────────────────────────────────────────────────────

/** Fotos und Termine vom selben Kalendertag in früheren Jahren */
export async function onThisDay(family: Pick<Family, 'id' | 'timezone'>, today: string) {
	const days = sameDaysBefore(today);
	const tz = family.timezone;
	const photoDay = sql<string>`to_char(coalesce(${photos.takenAt}, ${photos.createdAt}) at time zone ${tz}, 'YYYY-MM-DD')`;
	const eventDay = sql<string>`coalesce(${events.startDate}, to_char(${events.startAt} at time zone ${tz}, 'YYYY-MM-DD'))`;
	const [pics, evs] = await Promise.all([
		db
			.select({ id: photos.id, day: photoDay })
			.from(photos)
			.where(
				and(
					eq(photos.familyId, family.id),
					inArray(photoDay, days),
					eq(photos.hidden, false),
					sql`cardinality(${photos.veto}) = 0`
				)
			)
			.orderBy(desc(photoDay))
			.limit(12),
		db
			.select({ id: events.id, title: events.title, recurring: events.recurring, day: eventDay })
			.from(events)
			.where(and(eq(events.familyId, family.id), isNull(events.deletedAt), inArray(eventDay, days)))
			.orderBy(desc(eventDay))
			.limit(30)
	]);
	// Keine Serien, nichts zu Gesundheit oder Trauer
	const worthy = evs.filter(memoryWorthyEvent).slice(0, 6);
	return {
		photos: pics.map((p) => ({ id: p.id, years: yearsAgo(p.day, today) ?? 1 })),
		events: worthy.map((e) => ({ id: e.id, title: e.title, years: yearsAgo(e.day, today) ?? 1 }))
	};
}

// ── Abendroutine und Aufsteh-Ampel ──────────────────────────────────────────

export async function listEveningPlans(familyId: string) {
	return db.select().from(eveningPlans).where(eq(eveningPlans.familyId, familyId));
}

const STEP_ICON = /^\p{Extended_Pictographic}/u;

/** Formular: Schritte (Symbol + Text je Zeile), Vorlauf, Schlafenszeit, Aufstehzeiten */
export async function saveEveningPlan(familyId: string, form: FormData) {
	const member = await memberOf(familyId, raw(form, 'memberId'));
	if (!member || member.role !== 'child') throw new FormError('Kind nicht gefunden.');
	const bedtime = raw(form, 'bedtime');
	if (bedtime && !TIME.test(bedtime)) throw new FormError('Bitte eine Uhrzeit.', 'bedtime');
	const lead = Number(raw(form, 'leadMinutes') || 45);
	if (!Number.isInteger(lead) || lead < 10 || lead > 180) {
		throw new FormError('Vorlauf zwischen 10 und 180 Minuten.', 'leadMinutes');
	}
	const yellow = Number(raw(form, 'yellowMinutes') || 15);
	if (!Number.isInteger(yellow) || yellow < 0 || yellow > 60) {
		throw new FormError('Gelb zwischen 0 und 60 Minuten.', 'yellowMinutes');
	}
	/** Ohne Feld: bisheriger Wert bleibt */
	const points = form.has('points') ? Number(raw(form, 'points') || 0) : undefined;
	if (points !== undefined && (!Number.isInteger(points) || points < 0 || points > 100)) {
		throw new FormError('Punkte zwischen 0 und 100.', 'points');
	}
	const waitPoints = form.has('waitPoints') ? Number(raw(form, 'waitPoints') || 0) : undefined;
	if (
		waitPoints !== undefined &&
		(!Number.isInteger(waitPoints) || waitPoints < 0 || waitPoints > 50)
	) {
		throw new FormError('Sterne fürs Warten zwischen 0 und 50.', 'waitPoints');
	}
	const wakeTimes = Array.from({ length: 7 }, (_, i) => raw(form, `wake${i}`));
	if (wakeTimes.some((t) => t && !TIME.test(t))) throw new FormError('Bitte Uhrzeiten HH:MM.');
	// Ferienprofil (P8): ohne Felder bleibt alles, wie es ist
	const holidayWake = raw(form, 'holidayWake') || null;
	if (holidayWake && !TIME.test(holidayWake)) {
		throw new FormError('Bitte eine Uhrzeit.', 'holidayWake');
	}
	const holidayBedtime = raw(form, 'holidayBedtime') || null;
	if (holidayBedtime && !TIME.test(holidayBedtime)) {
		throw new FormError('Bitte eine Uhrzeit.', 'holidayBedtime');
	}
	const easeDays = form.has('easeDays') ? Number(raw(form, 'easeDays') || 0) : undefined;
	if (
		easeDays !== undefined &&
		(!Number.isInteger(easeDays) || easeDays < 0 || easeDays > MAX_EASE_DAYS)
	) {
		throw new FormError(`Eingewöhnung zwischen 0 und ${MAX_EASE_DAYS} Tagen.`, 'easeDays');
	}
	const holiday = form.has('holidayWake')
		? {
				holidayWake,
				holidayBedtime,
				dstEase: form.has('dstEase'),
				...(easeDays === undefined ? {} : { easeDays })
			}
		: {};
	const steps: MorningStep[] = raw(form, 'steps')
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean)
		.slice(0, 12)
		.map((line, i) => {
			const icon = line.match(STEP_ICON)?.[0] ?? '⭐';
			const label = line
				.replace(STEP_ICON, '')
				.replace(/\uFE0F/g, '')
				.trim()
				.slice(0, 40);
			return { id: `e${i}-${label.toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-')}`, icon, label };
		})
		.filter((s) => s.label);
	await db
		.update(members)
		.set({ bedtime: bedtime || null })
		.where(eq(members.id, member.id));
	await db
		.insert(eveningPlans)
		.values({
			memberId: member.id,
			familyId,
			steps,
			leadMinutes: lead,
			wakeTimes,
			yellowMinutes: yellow,
			points,
			...(waitPoints === undefined ? {} : { waitPoints }),
			...holiday
		})
		.onConflictDoUpdate({
			target: eveningPlans.memberId,
			set: {
				steps,
				leadMinutes: lead,
				wakeTimes,
				yellowMinutes: yellow,
				...(points === undefined ? {} : { points }),
				...(waitPoints === undefined ? {} : { waitPoints }),
				...holiday,
				updatedAt: new Date()
			}
		});
	publish(familyId, 'together');
	publish(familyId, 'members');
}

export function defaultEveningSteps() {
	return DEFAULT_EVENING_STEPS.map((s) => `${s.icon} ${s.label}`).join('\n');
}

/** Abendansicht: Kinder mit Schlafenszeit und Schritten, deren Fenster gerade läuft */
/**
 * Abendroutinen von heute je Kind (mit Schlafenszeit und Schritten), ohne Zeitfilter.
 * `until`: Ende des Abendfensters (Schlafenszeit + 30 Min.).
 */
export async function eveningPlansFor(
	family: Pick<Family, 'id' | 'timezone' | 'state'>,
	now = new Date()
) {
	const today = todayFor(family, now);
	const [plans, kids, progress, profiles] = await Promise.all([
		listEveningPlans(family.id),
		db
			.select({ id: members.id, bedtime: members.bedtime, role: members.role })
			.from(members)
			.where(eq(members.familyId, family.id)),
		db
			.select()
			.from(morningProgress)
			.where(and(eq(morningProgress.familyId, family.id), eq(morningProgress.day, today))),
		timeProfiles(family, now)
	]);
	return {
		day: today,
		children: kids.flatMap((kid) => {
			const plan = plans.find((p) => p.memberId === kid.id);
			// Ferien, freier Tag morgen oder Ausnahme: die heute geltende Schlafenszeit
			const bedtime = profiles.find((p) => p.memberId === kid.id)?.bedtime ?? kid.bedtime;
			if (kid.role !== 'child' || !bedtime || !plan?.steps.length) return [];
			const win = eveningWindow(bedtime, plan.leadMinutes);
			const row = progress.find((p) => p.memberId === kid.id);
			const done = row?.evening ?? [];
			// Früher gestartet: das Fenster beginnt dann (nie später als geplant)
			const early = row?.eveningEarly && row.eveningEarly < win.from ? row.eveningEarly : null;
			return [
				{
					memberId: kid.id,
					bedtime,
					from: early ?? win.from,
					until: win.until,
					early: !!early,
					steps: plan.steps.map((s) => ({ ...s, done: done.includes(s.id) }))
				}
			];
		})
	};
}

/**
 * Abendansicht: Kinder im Abendfenster (`active`). Mit `graceMinutes` auch solche, deren
 * Fenster vor so kurzer Zeit endete – die zeigt das Tablet nur auf Wunsch (Schnellzugriff).
 */
export async function eveningFor(
	family: Pick<Family, 'id' | 'timezone' | 'state'>,
	now = new Date(),
	graceMinutes = 0
) {
	const hm = localTime(now, family.timezone);
	const { day, children } = await eveningPlansFor(family, now);
	return {
		day,
		children: children.flatMap(({ until, ...kid }): EveningChild[] => {
			const win = { from: kid.from, until };
			const active = inEvening(win, hm);
			const recent =
				!active && minutesUntil(until, hm) <= 0 && minutesUntil(until, hm) > -graceMinutes;
			if (!active && !recent) return [];
			return [{ ...kid, active, minutesLeft: minutesUntil(kid.bedtime, hm) }];
		})
	};
}

/**
 * Abendroutine heute früher starten (die Kinder sind schon müde). Ohne `memberIds` für alle
 * Kinder, deren Abend noch nicht läuft. Gibt zurück, für wen gestartet wurde und für wen sie
 * ohnehin schon lief.
 */
export async function startEveningEarly(
	family: Pick<Family, 'id' | 'timezone' | 'state'>,
	memberIds: string[] | null,
	now = new Date()
) {
	const hm = localTime(now, family.timezone);
	const { day, children } = await eveningPlansFor(family, now);
	const wanted = children.filter((c) => !memberIds || memberIds.includes(c.memberId));
	const started: string[] = [];
	const running: string[] = [];
	for (const kid of wanted) {
		if (hm >= kid.until) continue;
		if (hm >= kid.from) {
			running.push(kid.memberId);
			continue;
		}
		await db
			.insert(morningProgress)
			.values({ memberId: kid.memberId, familyId: family.id, day, eveningEarly: hm })
			.onConflictDoUpdate({
				target: [morningProgress.memberId, morningProgress.day],
				set: { eveningEarly: hm }
			});
		started.push(kid.memberId);
	}
	if (started.length) publish(family.id, 'together');
	return { started, running, planned: wanted.map((c) => c.memberId) };
}

/** Früher gestartete Abendroutine zurücknehmen (Rückgängig) */
export async function cancelEveningEarly(familyId: string, memberIds: string[], day: string) {
	if (!memberIds.length) return;
	await db
		.update(morningProgress)
		.set({ eveningEarly: null })
		.where(
			and(
				eq(morningProgress.familyId, familyId),
				eq(morningProgress.day, day),
				inArray(morningProgress.memberId, memberIds)
			)
		);
	publish(familyId, 'together');
}

export async function toggleEveningStep(
	family: Pick<Family, 'id' | 'timezone'>,
	memberId: string,
	stepId: string
) {
	const [plan] = await db
		.select()
		.from(eveningPlans)
		.where(and(eq(eveningPlans.memberId, memberId), eq(eveningPlans.familyId, family.id)));
	if (!plan?.steps.some((s) => s.id === stepId)) return { finished: false, points: 0 };
	const day = todayFor(family);
	// In einer Anweisung umschalten – schnelles Tippen schickt mehrere Anfragen gleichzeitig
	const [row] = await db
		.insert(morningProgress)
		.values({ memberId, familyId: family.id, day, evening: [stepId] })
		.onConflictDoUpdate({
			target: [morningProgress.memberId, morningProgress.day],
			set: {
				evening: sql`case when ${stepId} = any(${morningProgress.evening})
					then array_remove(${morningProgress.evening}, ${stepId})
					else array_append(${morningProgress.evening}, ${stepId}) end`
			}
		})
		.returning({ evening: morningProgress.evening });
	publish(family.id, 'together');
	const evening = row?.evening ?? [];
	/** Gerade fertig geworden: dieser Schritt kam dazu und jetzt ist alles abgehakt */
	const finished = evening.includes(stepId) && plan.steps.every((s) => evening.includes(s.id));
	if (!finished) return { finished, points: 0 };
	// Einmal je Abend – abhaken, zurücknehmen und wieder abhaken gibt nichts doppelt
	const credited = await creditBonus({
		familyId: family.id,
		key: `evening:${memberId}`,
		day,
		memberId,
		points: plan.points,
		reason: '🌙 Abendroutine geschafft'
	});
	return { finished, points: credited ? plan.points : 0 };
}

/** Aufsteh-Ampel je Kind (nur Kinder mit Aufstehzeit) */
export async function ampelFor(
	family: Pick<Family, 'id' | 'timezone' | 'state'>,
	now = new Date()
) {
	const today = todayFor(family, now);
	const hm = localTime(now, family.timezone);
	const profiles = await timeProfiles(family, now);
	return profiles.flatMap((p) => {
		const state = ampelState(p.wakeTimes, p.yellowMinutes, today, hm);
		return state ? [{ memberId: p.memberId, ...state }] : [];
	});
}

// ── Im Hintergrund ──────────────────────────────────────────────────────────

let running = false;

/** Fristen der Abstimmungen und Freitags der Wochenend-Tipp (aus der Erinnerungsschleife) */
export async function sendTogetherNotices(now = new Date()) {
	if (running) return;
	running = true;
	try {
		await closeDuePolls(now);
		await sendWeekendTips(now);
	} catch (e) {
		console.error('Familie: Hintergrund fehlgeschlagen', e);
	} finally {
		running = false;
	}
}

/** Für die Tablet-Leiste: Abzeichen „Familie“ und Ampel-Pläne */
export async function togetherFlags(family: Pick<Family, 'id' | 'timezone' | 'state'>) {
	const familyId = family.id;
	const [voice, open, plans, profiles] = await Promise.all([
		db
			.select({ n: sql<number>`count(*)::int` })
			.from(voiceMessages)
			.where(
				and(
					eq(voiceMessages.familyId, familyId),
					eq(voiceMessages.fromDevice, false),
					isNull(voiceMessages.listenedAt)
				)
			),
		db
			.select({ n: sql<number>`count(*)::int` })
			.from(polls)
			.where(
				and(
					eq(polls.familyId, familyId),
					isNull(polls.closedAt),
					or(isNull(polls.closesAt), gte(polls.closesAt, new Date()))
				)
			),
		listEveningPlans(familyId),
		timeProfiles(family)
	]);
	return {
		newVoice: voice[0]?.n ?? 0,
		openPolls: open[0]?.n ?? 0,
		// Die nächsten 7 Tage mit Ferien, Krankheit und Ausnahmen – das Tablet rechnet minütlich weiter
		ampel: plans
			.filter((p) => p.wakeTimes.some(Boolean) || p.holidayWake)
			.map((p) => ({
				memberId: p.memberId,
				wakeTimes: profiles.find((t) => t.memberId === p.memberId)?.wakeTimes ?? p.wakeTimes,
				yellowMinutes: p.yellowMinutes,
				/** Sterne fürs Warten bis Grün (P12), 0: aus */
				waitPoints: p.waitPoints
			}))
	};
}
