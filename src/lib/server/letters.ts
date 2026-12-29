/**
 * Elternbrief-Scanner: Fotos (oder ein PDF) gehen an Claude, zurück kommen Vorschläge.
 * Das Foto selbst wird nicht gespeichert. Übernommen wird nur, was die Eltern bestätigen.
 */
import Anthropic from '@anthropic-ai/sdk';
import { and, desc, eq, ilike, or } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	absences,
	escortChanges,
	letterScans,
	members,
	type Family,
	type Member
} from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { eventsForDays } from './calendar.js';
import { KIOSK_VIEWER } from '#lib/calendar/filters.js';
import { listShiftPlans } from './shifts.js';
import { busyAt, SHIFT_LABELS, shiftOn } from '#lib/shifts.js';
import { localTime } from '#lib/time.js';
import * as shopping from './shopping.js';
import { chatAnswer, MAX_CHAT } from '#lib/chat.js';
import { aiConfig, createMessage } from './voice/ai.js';
import { aiBudgetReached } from './ai/usage.js';
import { createEvent, deleteEvent, listCalendars, parseEventForm } from './calendar.js';
import { addPackItem } from './morning.js';
import { createDeadline } from './deadlines.js';
import { addBill } from './money.js';
import { parseAmount } from '#lib/money.js';
import { todayFor } from './today.js';
import { FormError, raw } from './validation.js';
import { isoWeekday } from '#lib/chores/schedule.js';
import { dayName } from '#lib/morning.js';
import {
	LETTER_SCHEMA,
	LETTER_SYSTEM,
	LETTER_TYPES,
	MAX_PAGES,
	MAX_PAGE_BYTES,
	MAX_PDF_BYTES,
	MAX_CASH_CENTS,
	choiceConflict,
	findMovedEvent,
	letterPrompt,
	moneyItem,
	shortDate,
	packIcon,
	parseLetterAnswer,
	type LetterProposal,
	type LetterType
} from '#lib/letters.js';

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Lesen dauert mit mehreren Seiten auch mal eine halbe Minute */
const TIMEOUT_MS = 90_000;

type Page = { type: LetterType; data: string };

/** Hochgeladene Dateien prüfen und als Base64 vorbereiten */
export async function readPages(form: FormData): Promise<Page[]> {
	const files = form.getAll('pages').filter((f): f is File => f instanceof File && f.size > 0);
	if (files.length === 0) throw new FormError('Bitte ein Foto des Briefs auswählen.');
	if (files.length > MAX_PAGES) {
		throw new FormError(`Höchstens ${MAX_PAGES} Seiten auf einmal.`);
	}
	const pages: Page[] = [];
	for (const file of files) {
		const type = file.type as LetterType;
		if (!LETTER_TYPES.includes(type)) {
			throw new FormError('Bitte Fotos (JPEG, PNG, WebP) oder ein PDF hochladen.');
		}
		const limit = type === 'application/pdf' ? MAX_PDF_BYTES : MAX_PAGE_BYTES * 1.25;
		if (file.size > limit) {
			throw new FormError(
				type === 'application/pdf'
					? 'Das PDF ist zu groß. Bitte stattdessen ein Foto der Seiten machen.'
					: 'Ein Foto ist zu groß. Bitte noch einmal auswählen.'
			);
		}
		pages.push({ type, data: Buffer.from(await file.arrayBuffer()).toString('base64') });
	}
	return pages;
}

function content(pages: Page[], prompt: string): Anthropic.Beta.BetaContentBlockParam[] {
	const blocks: Anthropic.Beta.BetaContentBlockParam[] = [];
	// PDFs zuerst, dann Bilder, dann die Frage
	for (const p of pages.filter((p) => p.type === 'application/pdf')) {
		blocks.push({
			type: 'document',
			source: { type: 'base64', media_type: 'application/pdf', data: p.data }
		});
	}
	for (const p of pages) {
		if (p.type === 'application/pdf') continue;
		blocks.push({ type: 'image', source: { type: 'base64', media_type: p.type, data: p.data } });
	}
	blocks.push({ type: 'text', text: prompt });
	return blocks;
}

/** Claude liest den Brief. Wirft FormError mit einer verständlichen Meldung. */
export async function readLetter(
	family: Family,
	member: Pick<Member, 'id'> | null,
	pages: Page[]
): Promise<string> {
	if (family.voiceAiKey && (await aiBudgetReached(family))) {
		throw new FormError(
			'Die KI-Grenze für diesen Monat ist erreicht (Einstellungen → Verstehen → KI-Status).'
		);
	}
	const config = await aiConfig(family);
	if (!config) {
		throw new FormError(
			'Zum Lesen braucht FamHub einen Anthropic-Schlüssel (Einstellungen → Verstehen).'
		);
	}
	const people = await familyPeople(family.id);
	const today = todayFor(family);
	const prompt = letterPrompt(
		today,
		dayName(isoWeekday(today)),
		people.filter((p) => p.role === 'child').map((p) => p.displayName)
	);
	const answer = await askClaude(config, content(pages, prompt));
	return saveScan(family, member, answer, people, 'letter');
}

function familyPeople(familyId: string) {
	return db
		.select({ id: members.id, displayName: members.displayName, role: members.role })
		.from(members)
		.where(eq(members.familyId, familyId));
}

async function askClaude(
	config: NonNullable<Awaited<ReturnType<typeof aiConfig>>>,
	blocks: Anthropic.Beta.BetaContentBlockParam[]
): Promise<unknown> {
	let answer: unknown;
	try {
		const res = await createMessage(config, TIMEOUT_MS, {
			max_tokens: 8000,
			system: LETTER_SYSTEM,
			output_config: {
				effort: 'medium',
				format: { type: 'json_schema', schema: LETTER_SCHEMA }
			},
			messages: [{ role: 'user', content: blocks }]
		});
		if (res.stop_reason === 'refusal') {
			throw new FormError('Claude möchte dieses Bild nicht auswerten.');
		}
		if (res.stop_reason !== 'end_turn') {
			console.warn('Elternbrief: keine verwertbare Antwort', res.stop_reason);
			throw new FormError('Das hat nicht geklappt. Bitte noch einmal versuchen.');
		}
		const text = res.content.filter((b) => b.type === 'text').at(-1);
		answer = text && text.type === 'text' ? JSON.parse(text.text) : null;
	} catch (e) {
		if (e instanceof FormError) throw e;
		if (e instanceof SyntaxError) {
			throw new FormError('Das hat nicht geklappt. Bitte noch einmal versuchen.');
		}
		if (e instanceof Anthropic.AuthenticationError) {
			throw new FormError('Anthropic nimmt den Schlüssel nicht an (Einstellungen → Verstehen).');
		}
		if (e instanceof Anthropic.RateLimitError) {
			throw new FormError('Anthropic meldet: zu viele Anfragen. Bitte gleich noch einmal.');
		}
		if (e instanceof Anthropic.APIError) {
			console.warn('Elternbrief: Anthropic-Fehler', e.status ?? e.message);
			throw new FormError('Anthropic ist gerade nicht erreichbar. Bitte später noch einmal.');
		}
		throw e;
	}
	return answer;
}

async function saveScan(
	family: Family,
	member: Pick<Member, 'id'> | null,
	answer: unknown,
	people: { id: string; displayName: string }[],
	source: 'letter' | 'chat'
) {
	const result = parseLetterAnswer(answer, people, todayFor(family), () => crypto.randomUUID());
	if (!result) {
		throw new FormError(
			source === 'chat'
				? 'Im Text habe ich nichts zum Übernehmen gefunden.'
				: 'Darauf konnte ich keinen Brief erkennen. Bitte ein schärferes Foto versuchen.'
		);
	}
	const [scan] = await db
		.insert(letterScans)
		.values({ familyId: family.id, createdBy: member?.id ?? null, ...result, source })
		.returning({ id: letterScans.id });
	return scan.id;
}

const CHAT_HINT = `Statt eines Briefs ist das ein kopierter Chatverlauf aus einer Eltern- oder Klassengruppe
(WhatsApp, Signal …). Jede Zeile kann mit Datum, Uhrzeit und Absender beginnen; „morgen“ und Wochentage
beziehen sich auf den Tag der Nachricht. Plaudereien, Danke und Emojis ignorierst du.`;

/**
 * Klassenchat auswerten (P21): mit KI-Schlüssel liest Claude, sonst die Regeln. Teilt ein
 * Kind, bekommen die Eltern eine Mitteilung – vertrauliche Inhalte nur als Hinweis.
 */
export async function readChat(
	family: Family,
	member: Pick<Member, 'id' | 'displayName' | 'role'>,
	text: string
): Promise<string> {
	const clean = text.trim().slice(0, MAX_CHAT);
	if (clean.length < 10) throw new FormError('Bitte etwas mehr Text einfügen.');
	const people = await familyPeople(family.id);
	const today = todayFor(family);
	const children = people.filter((p) => p.role === 'child').map((p) => p.displayName);
	const config =
		family.voiceAiKey && (await aiBudgetReached(family)) ? null : await aiConfig(family);
	let answer: unknown;
	if (config) {
		const prompt = `${letterPrompt(today, dayName(isoWeekday(today)), children)}\n\n${CHAT_HINT}\n\n---\n${clean}`;
		answer = await askClaude(config, [{ type: 'text', text: prompt }]);
	} else {
		answer = chatAnswer(clean, today, children);
	}
	const id = await saveScan(family, member, answer, people, 'chat');
	if (member.role === 'child') {
		const scan = await getScan(family.id, id);
		notify(
			{ familyId: family.id, onlyParents: true },
			{
				kind: 'orga',
				title: `${member.displayName} hat etwas aus dem Klassenchat geteilt`,
				body: scan?.sensitive
					? 'Vertraulich – bitte selbst ansehen.'
					: `${scan?.proposals.length ?? 0} Vorschläge zum Prüfen.`,
				url: `/app/letters/${id}`,
				tag: `letter-${id}`
			}
		);
	}
	return id;
}

/**
 * Zur Auswahl angebotene Zeitfenster gegen Kalender und Schichtplan prüfen. Ergänzt
 * `conflict` an jedem Auswahl-Vorschlag (null: passt).
 */
export async function withConflicts(
	family: Family,
	proposals: LetterProposal[]
): Promise<LetterProposal[]> {
	const targets = await movedTargets(family, proposals);
	const withMoved = proposals.map((p) =>
		p.kind === 'moved' ? { ...p, existing: targets.get(p.id) ?? null } : p
	);
	const choices = proposals.filter((p) => p.kind === 'choice');
	if (!choices.length) return withMoved;
	const today = todayFor(family);
	const last = choices.reduce((m, c) => (c.date > m ? c.date : m), today);
	const span = Math.min(400, Math.round((Date.parse(last) - Date.parse(today)) / 86_400_000) + 1);
	const [events, plans, people] = await Promise.all([
		eventsForDays(family, today, span, KIOSK_VIEWER),
		listShiftPlans(family.id),
		familyPeople(family.id)
	]);
	const busy = events
		.filter((e) => !e.allDay)
		.map((e) => ({
			title: e.title,
			date: new Intl.DateTimeFormat('sv-SE', { timeZone: family.timezone }).format(e.startAt),
			start: localTime(e.startAt, family.timezone),
			end: localTime(e.endAt, family.timezone)
		}));
	const parents = people.filter((p) => p.role === 'parent');
	const parentsBusy = (date: string, time: string) => {
		const why = parents.map((p) => {
			const plan = plans.find((x) => x.memberId === p.id);
			const b = plan ? busyAt(plan, date, time) : null;
			if (!plan || !b) return null;
			const code = shiftOn(plan, date);
			return `${p.displayName}: ${b === 'sleep' ? 'schläft nach dem Nachtdienst' : code ? SHIFT_LABELS[code] : 'Schicht'}`;
		});
		// Nur ein Konflikt, wenn alle Eltern verhindert sind
		return parents.length && why.every(Boolean) ? (why as string[]) : null;
	};
	return withMoved.map((p) =>
		p.kind === 'choice' ? { ...p, conflict: choiceConflict(p, busy, parentsBusy) } : p
	);
}

/** Ausweichtermine: welcher Termin am alten Tag wird ersetzt? (Vorschlags-ID → Termin) */
async function movedTargets(family: Family, proposals: LetterProposal[]) {
	const out = new Map<string, { id: string; title: string }>();
	const moved = proposals.filter(
		(p): p is Extract<LetterProposal, { kind: 'moved' }> => p.kind === 'moved' && !!p.from
	);
	if (!moved.length) return out;
	const froms = moved.map((m) => m.from as string).toSorted();
	const first = froms[0];
	const span = Math.min(
		400,
		Math.round((Date.parse(froms[froms.length - 1]) - Date.parse(first)) / 86_400_000) + 1
	);
	const fmt = new Intl.DateTimeFormat('sv-SE', { timeZone: family.timezone });
	const list = (await eventsForDays(family, first, span, KIOSK_VIEWER)).map((e) => ({
		id: e.id,
		title: e.title,
		date: e.allDay && e.startDate ? e.startDate : fmt.format(e.startAt),
		writable: e.writable,
		recurring: e.recurring
	}));
	for (const m of moved) {
		const hit = findMovedEvent(m, list);
		if (hit) out.set(m.id, { id: hit.id, title: hit.title });
	}
	return out;
}

/** Briefe der Familie, neueste zuerst; mit Suchwort in Titel und Zusammenfassung */
/**
 * Elternbrief am Tablet fotografiert (P13): Claude liest ihn, die Eltern bekommen eine
 * Mitteilung zum Prüfen. Am Tablet steht nur, was alle sehen dürfen.
 */
export async function readLetterAtTablet(
	family: Family,
	member: Pick<Member, 'id' | 'displayName'> | null,
	pages: Page[]
) {
	const id = await readLetter(family, member, pages);
	const scan = await getScan(family.id, id);
	if (!scan) throw new FormError('Brief nicht gefunden.');
	const parents = (await familyPeople(family.id)).filter((p) => p.role === 'parent');
	notify(
		{ familyId: family.id, memberIds: parents.map((p) => p.id) },
		{
			kind: 'orga',
			title: scan.sensitive ? '🔒 Vertraulicher Elternbrief' : `📄 ${scan.title}`,
			body: `Am Tablet fotografiert${member ? ` von ${member.displayName}` : ''} – ${
				scan.proposals.length
					? `${scan.proposals.length} ${scan.proposals.length === 1 ? 'Vorschlag' : 'Vorschläge'} zum Prüfen`
					: 'bitte kurz ansehen'
			}.`,
			url: `/app/letters/${scan.id}`,
			tag: `letter-${scan.id}`
		}
	);
	return scan.sensitive
		? { sensitive: true as const, title: null, summary: null, count: scan.proposals.length }
		: {
				sensitive: false as const,
				title: scan.title,
				summary: scan.summary,
				count: scan.proposals.length
			};
}

export function listScans(familyId: string, query = '') {
	const q = query.trim().slice(0, 60);
	const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
	return db
		.select({
			id: letterScans.id,
			title: letterScans.title,
			summary: letterScans.summary,
			status: letterScans.status,
			sensitive: letterScans.sensitive,
			source: letterScans.source,
			createdAt: letterScans.createdAt
		})
		.from(letterScans)
		.where(
			and(
				eq(letterScans.familyId, familyId),
				q ? or(ilike(letterScans.title, like), ilike(letterScans.summary, like)) : undefined
			)
		)
		.orderBy(desc(letterScans.createdAt))
		.limit(q ? 50 : 20);
}

export async function getScan(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [scan] = await db
		.select()
		.from(letterScans)
		.where(and(eq(letterScans.id, id), eq(letterScans.familyId, familyId)));
	return scan ?? null;
}

export async function deleteScan(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(letterScans)
		.where(and(eq(letterScans.id, id), eq(letterScans.familyId, familyId)));
}

/**
 * Die angehakten Vorschläge übernehmen – mit den Änderungen der Eltern.
 * Felder je Vorschlag: use-<id>, title-<id>, date-<id>, start-<id>, end-<id>, member-<id>.
 */
export async function applyScan(family: Family, scanId: string, form: FormData) {
	const scan = await getScan(family.id, scanId);
	if (!scan) throw new FormError('Brief nicht gefunden.');
	if (scan.status === 'done') throw new FormError('Dieser Brief ist schon übernommen.');
	const people = await familyPeople(family.id);
	const memberIds = people.map((p) => p.id);
	const childIds = people.filter((p) => p.role === 'child').map((p) => p.id);
	const lists = await shopping.listLists(family.id);
	const calendars = (await listCalendars(family.id)).filter((c) => c.writable && c.syncEnabled);
	const calendarId = (calendars.find((c) => c.isDefault) ?? calendars[0])?.id;
	const today = todayFor(family);

	const chosen = scan.proposals.filter((p) => form.has(`use-${p.id}`));
	if (chosen.length === 0) throw new FormError('Bitte mindestens einen Vorschlag anhaken.');
	// Erst alles prüfen, dann speichern – sonst bleibt bei einem Fehler die Hälfte liegen
	const plans = chosen.map((p) => {
		const title = raw(form, `title-${p.id}`).trim() || p.title;
		const date = raw(form, `date-${p.id}`) || p.date;
		if (!DATE.test(date) || date < today) {
			throw new FormError(`„${title}“: Bitte ein Datum ab heute wählen.`);
		}
		const member = raw(form, `member-${p.id}`);
		const memberId = memberIds.includes(member) ? member : null;
		let amountCents = p.kind === 'bill' || p.kind === 'money' ? p.amountCents : 0;
		if (p.kind === 'bill' || p.kind === 'money') {
			const typed = raw(form, `amount-${p.id}`);
			const cents = typed ? parseAmount(typed) : amountCents;
			if (!cents) throw new FormError(`„${title}“: Bitte einen Betrag angeben.`);
			if (p.kind === 'money' && cents > MAX_CASH_CENTS) {
				throw new FormError(`„${title}“: So viel Bargeld gibt man keinem Kind mit.`);
			}
			amountCents = cents;
		}
		return { p, title: title.slice(0, 80), date, memberId, amountCents };
	});
	let events = 0;
	let items = 0;
	let deadlines = 0;
	let specials = 0;
	let bills = 0;
	let buys = 0;
	const buyList = (id: string) => {
		const wanted = raw(form, `list-${id}`);
		return lists.find((l) => l.id === wanted)?.id ?? lists[0]?.id ?? null;
	};
	if (plans.some(({ p }) => p.kind === 'buy') && !lists.length) {
		throw new FormError('Für die Einkäufe fehlt noch eine Einkaufsliste.');
	}
	const targets = plans.some(({ p }) => p.kind === 'moved')
		? await movedTargets(
				family,
				plans.filter(({ p }) => form.has(`replace-${p.id}`)).map(({ p }) => p)
			)
		: new Map<string, { id: string; title: string }>();
	const prepared = plans.map(({ p, title, date, memberId, amountCents }) => {
		if (p.kind !== 'event' && p.kind !== 'choice' && p.kind !== 'moved')
			return { p, title, date, memberId, amountCents, event: null };
		if (!calendarId) throw new FormError('Es gibt keinen Kalender zum Eintragen.');
		const start = raw(form, `start-${p.id}`);
		const end = raw(form, `end-${p.id}`);
		const fd = new FormData();
		fd.set('title', title);
		fd.set('calendarId', calendarId);
		fd.set('date', date);
		if (TIME.test(start)) {
			fd.set('startTime', start);
			if (TIME.test(end)) fd.set('endTime', end);
		} else {
			fd.set('allDay', 'on');
		}
		if (memberId) fd.set('memberIds', memberId);
		const source =
			scan.source === 'chat' ? 'Aus dem Klassenchat' : `Aus dem Elternbrief „${scan.title}“`;
		fd.set(
			'description',
			p.kind === 'moved'
				? `Ausweichtermin${p.from ? ` (vorher ${shortDate(p.from)})` : ''} – ${source}`
				: source
		);
		const event = parseEventForm(fd, family.timezone, { calendarIds: [calendarId], memberIds });
		// Vertraulich: die Kinder sehen den Termin nicht (auch nicht am Tablet)
		if (scan.sensitive) event.hiddenFrom = childIds.filter((id) => id !== memberId);
		return { p, title, date, memberId, amountCents, event };
	});
	for (const { p, title, date, memberId, amountCents, event } of prepared) {
		if (event) {
			// Ausweichtermin: der alte Termin wandert in den Papierkorb (wiederherstellbar)
			const old = p.kind === 'moved' ? targets.get(p.id) : undefined;
			if (old) await deleteEvent(family.id, old.id).catch(() => null);
			await createEvent(family, event);
			events++;
		} else if (p.kind === 'money') {
			await addPackItem(family.id, {
				memberId,
				day: date,
				item: moneyItem(amountCents, title),
				icon: '💶'
			});
			items++;
		} else if (p.kind === 'pack') {
			await addPackItem(family.id, { memberId, day: date, item: title, icon: packIcon(title) });
			items++;
		} else if (p.kind === 'special') {
			const end = raw(form, `end-${p.id}`);
			await applySpecialDay(family.id, {
				day: date,
				memberId,
				// Leer heißt: ganz geschlossen
				end: TIME.test(end) ? end : null
			});
			specials++;
		} else if (p.kind === 'deadline') {
			await createDeadline(family.id, {
				title,
				icon: '✍️',
				due: date,
				memberId,
				note: `Aus dem Elternbrief „${scan.title}“`,
				leadDays: [7, 1],
				repeatMonths: null
			});
			deadlines++;
		} else if (p.kind === 'buy') {
			const listId = buyList(p.id);
			if (listId) {
				await shopping.addItem({ familyId: family.id, listId, input: title, memberId: null });
				buys++;
			}
		} else if (p.kind === 'bill') {
			await addBill(family, {
				payee: title,
				amountCents,
				dueOn: date,
				note: `Aus dem Brief „${scan.title}“`
			});
			bills++;
		}
	}
	await db.update(letterScans).set({ status: 'done' }).where(eq(letterScans.id, scan.id));
	return { events, items, deadlines, specials, bills, buys };
}

/**
 * Sondertag: früher Schluss → Abholen an dem Tag zur neuen Uhrzeit, offen („wer übernimmt?“).
 * Ganz geschlossen → das Kind hat frei (Grund „Kita zu“). Ohne Kind: alle Kinder der Familie.
 */
async function applySpecialDay(
	familyId: string,
	input: { day: string; memberId: string | null; end: string | null }
) {
	const kids = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.familyId, familyId), eq(members.role, 'child')));
	const ids = input.memberId
		? kids.filter((k) => k.id === input.memberId).map((k) => k.id)
		: kids.map((k) => k.id);
	for (const memberId of ids) {
		if (input.end) {
			await db
				.insert(escortChanges)
				.values({
					familyId,
					memberId,
					day: input.day,
					kind: 'pick',
					status: 'open',
					escortId: null,
					time: input.end
				})
				.onConflictDoUpdate({
					target: [escortChanges.memberId, escortChanges.day, escortChanges.kind],
					set: { time: input.end, updatedAt: new Date() }
				});
		} else {
			await db.insert(absences).values({
				familyId,
				memberId,
				fromDay: input.day,
				toDay: input.day,
				reason: 'closed'
			});
		}
	}
	publish(familyId, 'morning');
}

export type { LetterProposal };
