/** Morgen am Tablet: Pläne der Kinder, Mitbring-Regeln, Abgehaktes und die Ansage. */
import { and, asc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import { DAILY_NOTICE_HOUR } from '$app/env/private';
import { db } from './db/index.js';
import {
	families,
	members,
	morningPlans,
	morningProgress,
	noticeLog,
	packItems,
	packRules,
	type Family
} from './db/schema.js';
import { publish } from './events.js';
import { FormError, parseValidity, raw, str } from './validation.js';
import { eventsForDays, type EventItem } from './calendar.js';
import { notify } from './notify.js';
import type { Weather } from './weather.js';
import { schoolHolidaysFor } from './holidays.js';
import { lessonsBetween } from './untis.js';
import { schoolDay } from '#lib/school.js';
import { listAbsences, listEscortChanges, listEscortPlan } from './escort.js';
import { absentOn, resolveEscort } from '#lib/escort.js';
import { addDays } from '#lib/chores/schedule.js';
import { hourIn, localDate, localTime, zonedToUtc } from '#lib/time.js';
import { todayFor } from './today.js';
import * as shopping from './shopping.js';
import { packPrep, prepNotice } from '#lib/pack-prep.js';
import { coursesOn, listCourses } from './courses.js';
import { courseItems } from '#lib/courses.js';
import { notesOfDay } from './morning-notes.js';
import { notesSpoken } from '#lib/morning-notes.js';
import { parsePushTime } from '#lib/reminder-push.js';
import { isTransportMode, modeHint, modeItems, modeOn, TRANSPORT_MODES } from '#lib/transport.js';
import {
	KEYWORD_MAX,
	MAX_PACK_RULES,
	MAX_STEPS,
	MORNING_ICONS,
	PACK_ITEM_MAX,
	STEP_LABEL_MAX,
	announcement,
	badWeather,
	campLeave,
	inWindow,
	isTime,
	joinList,
	leavePlan,
	manualLeave,
	morningWindow,
	newStepId,
	packList,
	type MorningEvent,
	type MorningChildView,
	type MorningView,
	type MorningStep
} from '#lib/morning.js';

const UUID = /^[0-9a-f-]{36}$/i;
const STEP_ID = /^[a-z0-9]{4,16}$/;

export async function listPlans(familyId: string) {
	return db
		.select({
			memberId: morningPlans.memberId,
			leaveTimes: morningPlans.leaveTimes,
			travelMinutes: morningPlans.travelMinutes,
			modes: morningPlans.modes,
			holidayFree: morningPlans.holidayFree,
			steps: morningPlans.steps
		})
		.from(morningPlans)
		.where(eq(morningPlans.familyId, familyId));
}

/** Mitbringsel für einzelne Tage ab `from` */
export function listPackItems(familyId: string, from: string) {
	return db
		.select()
		.from(packItems)
		.where(and(eq(packItems.familyId, familyId), gte(packItems.day, from)))
		.orderBy(asc(packItems.day), asc(packItems.createdAt));
}

/** Formular „Nur an einem Tag“ */
export function parsePackItemForm(form: FormData, today: string) {
	const item = str(form, 'item', { label: 'Was mitnehmen', max: PACK_ITEM_MAX });
	const icon = raw(form, 'icon');
	if (!MORNING_ICONS.includes(icon)) throw new FormError('Bitte ein Bild auswählen.');
	const day = raw(form, 'day');
	if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < today || day > addDays(today, 365)) {
		throw new FormError('Bitte einen Tag ab heute wählen.', 'day');
	}
	return { item, icon, day, memberId: raw(form, 'memberId') || null };
}

export async function addPackItem(
	familyId: string,
	input: { memberId: string | null; day: string; item: string; icon: string }
) {
	if (input.memberId && !(await memberOf(familyId, input.memberId))) {
		throw new FormError('Unbekanntes Familienmitglied.');
	}
	const prep = packPrep(input.item);
	await db.insert(packItems).values({ familyId, ...input, prep });
	publish(familyId, 'morning');
	// Vorlauf (P21c): Zu Besorgendes gleich auf die erste Einkaufsliste
	if (prep === 'buy') {
		const [list] = await shopping.listLists(familyId);
		if (list) {
			await shopping
				.addItem({ familyId, listId: list.id, input: input.item, memberId: null })
				.catch(() => null);
		}
	}
}

/** Am Vorabend (P21c): „Heute Abend vorbereiten: Kuchen (Lina)“ an die Eltern */
export async function sendPackPrep(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone })
		.from(families)
		.where(isNull(families.disabledAt));
	let sent = 0;
	for (const family of list) {
		if (hourIn(now, family.timezone) < DAILY_NOTICE_HOUR) continue;
		const tomorrow = addDays(todayFor(family, now), 1);
		const rows = await db
			.select({ id: packItems.id, item: packItems.item, child: members.displayName })
			.from(packItems)
			.leftJoin(members, eq(members.id, packItems.memberId))
			.where(
				and(
					eq(packItems.familyId, family.id),
					eq(packItems.day, tomorrow),
					eq(packItems.prep, 'bake')
				)
			);
		if (!rows.length) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: family.id, key: `pack-prep:${tomorrow}` })
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		sent++;
		notify(
			{ familyId: family.id, onlyParents: true },
			{ kind: 'orga', ...prepNotice(rows), url: '/app/morning', tag: `pack-prep-${tomorrow}` }
		);
	}
	return sent;
}

export async function deletePackItem(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db.delete(packItems).where(and(eq(packItems.id, id), eq(packItems.familyId, familyId)));
	publish(familyId, 'morning');
}

export function listPackRules(familyId: string) {
	return db
		.select()
		.from(packRules)
		.where(eq(packRules.familyId, familyId))
		.orderBy(asc(packRules.createdAt));
}

async function memberOf(familyId: string, memberId: string) {
	if (!UUID.test(memberId)) return null;
	const [member] = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.familyId, familyId), eq(members.id, memberId)));
	return member ?? null;
}

/** Formular „Morgen von …“: Losgehzeiten, Wegzeit und Schritte */
export function parsePlanForm(form: FormData) {
	const leaveTimes = Array.from({ length: 7 }, (_, i) => {
		const value = raw(form, `leave${i + 1}`).trim();
		if (value && !isTime(value)) throw new FormError('Bitte Uhrzeiten wie 07:35 angeben.');
		return value;
	});
	const travel = Number(raw(form, 'travel') || '15');
	if (!Number.isInteger(travel) || travel < 0 || travel > 120) {
		throw new FormError('Die Wegzeit muss zwischen 0 und 120 Minuten liegen.', 'travel');
	}
	const all = (name: string) => form.getAll(name).map((v) => (typeof v === 'string' ? v : ''));
	const icons = all('stepIcon');
	const labels = all('stepLabel').map((v) => v.trim());
	const ids = all('stepId');
	const steps: MorningStep[] = [];
	labels.forEach((label, i) => {
		if (!label) return;
		if (label.length > STEP_LABEL_MAX) {
			throw new FormError(`Ein Schritt darf höchstens ${STEP_LABEL_MAX} Zeichen haben.`);
		}
		const icon = MORNING_ICONS.includes(icons[i]) ? icons[i] : '⭐';
		const id = STEP_ID.test(ids[i] ?? '') ? ids[i] : newStepId();
		if (steps.some((s) => s.id === id)) return;
		steps.push({ id, icon, label });
	});
	if (steps.length > MAX_STEPS) {
		throw new FormError(`Höchstens ${MAX_STEPS} Schritte – sonst wird es zu viel am Morgen.`);
	}
	// Alte Formulare ohne das Häkchen: Schulferien gelten als frei
	const holidayFree = raw(form, 'holidayFreeShown') ? form.has('holidayFree') : true;
	const modes = Array.from({ length: 7 }, (_, i) => {
		const value = raw(form, `mode${i + 1}`);
		return isTransportMode(value) ? value : '';
	});
	return { leaveTimes, travelMinutes: travel, modes, holidayFree, steps };
}

export async function savePlan(
	familyId: string,
	memberId: string,
	input: ReturnType<typeof parsePlanForm>
) {
	if (!(await memberOf(familyId, memberId))) throw new FormError('Person nicht gefunden.');
	const empty = input.leaveTimes.every((t) => !t) && input.steps.length === 0;
	if (empty) {
		await db.delete(morningPlans).where(eq(morningPlans.memberId, memberId));
	} else {
		const values = { ...input, updatedAt: new Date() };
		await db
			.insert(morningPlans)
			.values({ familyId, memberId, ...values })
			.onConflictDoUpdate({ target: morningPlans.memberId, set: values });
	}
	publish(familyId, 'morning');
}

/** Formular „Mitnehmen“: Sache + Bild, an Wochentagen oder bei einem Stichwort im Termin */
export function parsePackRuleForm(form: FormData) {
	const item = str(form, 'item', { label: 'Was mitnehmen', max: PACK_ITEM_MAX });
	const icon = raw(form, 'icon');
	if (!MORNING_ICONS.includes(icon)) throw new FormError('Bitte ein Bild auswählen.');
	const weekdays = [
		...new Set(
			form
				.getAll('weekday')
				.map(Number)
				.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
		)
	].sort();
	const keyword = str(form, 'keyword', { label: 'Stichwort', max: KEYWORD_MAX, optional: true });
	if (!keyword && weekdays.length === 0) {
		throw new FormError('Bitte Wochentage wählen oder ein Stichwort aus dem Kalender angeben.');
	}
	const memberId = raw(form, 'memberId') || null;
	const { validFrom, validUntil } = parseValidity(form);
	return { item, icon, weekdays, keyword: keyword || null, memberId, validFrom, validUntil };
}

export async function addPackRule(familyId: string, input: ReturnType<typeof parsePackRuleForm>) {
	if (input.memberId && !(await memberOf(familyId, input.memberId))) {
		throw new FormError('Person nicht gefunden.');
	}
	const [{ count }] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(packRules)
		.where(eq(packRules.familyId, familyId));
	if (count >= MAX_PACK_RULES) throw new FormError('Es sind schon sehr viele Regeln angelegt.');
	await db.insert(packRules).values({ familyId, ...input });
	publish(familyId, 'morning');
}

/** Mitnehmen-Regel ändern – direkt am Eintrag */
export async function updatePackRule(
	familyId: string,
	id: string,
	input: ReturnType<typeof parsePackRuleForm>
) {
	if (!UUID.test(id)) throw new FormError('Regel nicht gefunden.');
	if (input.memberId && !(await memberOf(familyId, input.memberId))) {
		throw new FormError('Person nicht gefunden.');
	}
	const changed = await db
		.update(packRules)
		.set(input)
		.where(and(eq(packRules.familyId, familyId), eq(packRules.id, id)))
		.returning({ id: packRules.id });
	if (!changed.length) throw new FormError('Regel nicht gefunden.');
	publish(familyId, 'morning');
}

export async function deletePackRule(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db.delete(packRules).where(and(eq(packRules.familyId, familyId), eq(packRules.id, id)));
	publish(familyId, 'morning');
}

/** Wetterpuffer: 0 bis 30 Minuten, leer heißt aus */
function weatherBuffer(value: string) {
	const n = value === '' ? 0 : Number(value);
	if (!Number.isInteger(n) || n < 0 || n > 30) {
		throw new FormError('Der Wetterpuffer muss zwischen 0 und 30 Minuten liegen.', 'buffer');
	}
	return n;
}

export function parseMorningSettings(form: FormData) {
	const lead = Number(raw(form, 'lead'));
	if (!Number.isInteger(lead) || lead < 15 || lead > 240) {
		throw new FormError('Die Morgenansicht muss 15 bis 240 Minuten vorher beginnen.', 'lead');
	}
	const notePushAt = parsePushTime(raw(form, 'notePushAt'));
	if (notePushAt === undefined) {
		throw new FormError('Bitte eine Uhrzeit wie 06:30 angeben – oder leer lassen.', 'notePushAt');
	}
	const urgentAgainAt = parsePushTime(raw(form, 'urgentAgainAt'));
	if (urgentAgainAt === undefined) {
		throw new FormError(
			'Bitte eine Uhrzeit wie 16:00 angeben – oder leer lassen.',
			'urgentAgainAt'
		);
	}
	return {
		morningLeadMinutes: lead,
		morningWeather: raw(form, 'weather') === 'on',
		morningWeatherBuffer: weatherBuffer(raw(form, 'buffer')),
		morningAnnounce: raw(form, 'announce') === 'on',
		notePushAt,
		urgentAgainAt
	};
}

export async function saveMorningSettings(
	familyId: string,
	input: ReturnType<typeof parseMorningSettings>
) {
	await db.update(families).set(input).where(eq(families.id, familyId));
	publish(familyId, 'family');
}

/** Schritt oder Sache am Tablet ab- oder wieder anhaken */
export async function toggleProgress(
	familyId: string,
	memberId: string,
	day: string,
	kind: 'steps' | 'packed',
	key: string
) {
	if (!/^[\w:-]{1,60}$/.test(key)) return false;
	const [plan] = await db
		.select({ memberId: morningPlans.memberId })
		.from(morningPlans)
		.where(and(eq(morningPlans.familyId, familyId), eq(morningPlans.memberId, memberId)));
	if (!plan) return false;
	const column = kind === 'steps' ? morningProgress.steps : morningProgress.packed;
	const toggled = sql`case when ${key} = any(${column}) then array_remove(${column}, ${key}) else array_append(${column}, ${key}) end`;
	await db
		.insert(morningProgress)
		.values({ familyId, memberId, day, [kind]: [key] })
		.onConflictDoUpdate({
			target: [morningProgress.memberId, morningProgress.day],
			set: { [kind]: toggled }
		});
	// Alte Tage braucht niemand mehr
	await db
		.delete(morningProgress)
		.where(and(eq(morningProgress.familyId, familyId), sql`${morningProgress.day} < ${day}`));
	publish(familyId, 'morning');
	return true;
}

/**
 * Morgenroutine jetzt starten – auch am Wochenende, in den Ferien oder nachmittags. Ohne
 * `memberIds` für alle Kinder mit Morgenplan. Die Häkchen von vorhin werden zurückgesetzt,
 * damit es wirklich eine neue Runde ist. Losgehen um `leaveAt`, sonst jetzt plus Vorlauf.
 */
export async function startMorning(
	family: Pick<Family, 'id' | 'timezone' | 'morningLeadMinutes'>,
	memberIds: string[] | null,
	leaveAt: string | null = null,
	now = new Date()
) {
	const day = todayFor(family, now);
	const at = manualLeave(localTime(now, family.timezone), family.morningLeadMinutes, leaveAt);
	const plans = (await listPlans(family.id)).filter(
		(p) => !memberIds || memberIds.includes(p.memberId)
	);
	for (const plan of plans) {
		await db
			.insert(morningProgress)
			.values({ memberId: plan.memberId, familyId: family.id, day, morningStart: at })
			.onConflictDoUpdate({
				target: [morningProgress.memberId, morningProgress.day],
				set: { morningStart: at, steps: [], packed: [] }
			});
	}
	if (plans.length) publish(family.id, 'morning');
	return { started: plans.map((p) => p.memberId), leaveAt: at };
}

/** Von Hand gestartete Morgenroutine beenden (ohne `memberIds`: für alle) */
export async function stopMorning(
	family: Pick<Family, 'id' | 'timezone'>,
	memberIds: string[] | null,
	now = new Date()
) {
	const day = todayFor(family, now);
	const stopped = await db
		.update(morningProgress)
		.set({ morningStart: null })
		.where(
			and(
				eq(morningProgress.familyId, family.id),
				eq(morningProgress.day, day),
				sql`${morningProgress.morningStart} is not null`,
				memberIds ? inArray(morningProgress.memberId, memberIds) : undefined
			)
		)
		.returning({ memberId: morningProgress.memberId });
	if (stopped.length) publish(family.id, 'morning');
	return stopped.map((s) => s.memberId);
}

/** Termine einer Person am Tag – eigene und ganztägige der ganzen Familie (für „Ferien“) */
function eventsFor(
	memberId: string,
	events: EventItem[],
	day: string,
	timezone: string
): { own: MorningEvent[]; shared: MorningEvent[] } {
	const own: MorningEvent[] = [];
	const shared: MorningEvent[] = [];
	for (const e of events) {
		const mine = e.memberIds.includes(memberId) || e.calendarMemberId === memberId;
		const nobody = e.memberIds.length === 0 && !e.calendarMemberId;
		if (e.allDay) {
			if (e.startDate && e.startDate > day) continue;
			if (e.endDate && e.endDate <= day) continue;
			const item = { title: e.title, allDay: true, start: null };
			if (mine) own.push(item);
			else if (nobody) shared.push(item);
		} else if (mine && localDate(e.startAt, timezone) === day) {
			own.push({ title: e.title, allDay: false, start: localTime(e.startAt, timezone) });
		}
	}
	return { own, shared };
}

/**
 * Der heutige Morgen. `events` sind die Termine ab heute (Tablet-Sicht), `weather` das Wetter,
 * beides lädt die Startseite ohnehin.
 */
export async function morningFor(
	family: Pick<
		Family,
		'id' | 'timezone' | 'morningLeadMinutes' | 'morningWeather' | 'morningWeatherBuffer' | 'state'
	>,
	day: string,
	events: EventItem[],
	weather: Weather | null,
	now = new Date()
): Promise<MorningView> {
	const [
		plans,
		rules,
		progress,
		school,
		dated,
		escortPlan,
		escortChanges,
		away,
		lessons,
		kurse,
		notes
	] = await Promise.all([
		listPlans(family.id),
		listPackRules(family.id),
		db
			.select()
			.from(morningProgress)
			.where(and(eq(morningProgress.familyId, family.id), eq(morningProgress.day, day))),
		schoolHolidaysFor(family.state),
		listPackItems(family.id, day),
		listEscortPlan(family.id),
		listEscortChanges(family.id, day, day),
		listAbsences(family.id, day, day),
		lessonsBetween(family.id, day, day),
		listCourses(family.id),
		notesOfDay(family.id, day)
	]);
	const absent = absentOn(away, day);
	const today = weather?.days.find((d) => d.date === day) ?? null;
	const buffer = badWeather(today) ? family.morningWeatherBuffer : 0;
	const children = plans.map((plan): MorningChildView => {
		const { own, shared } = eventsFor(plan.memberId, events, day, family.timezone);
		// Stundenplan aus WebUntis: später Beginn, Ausfall, Fächer für die Mitbringliste
		const mine = lessons.filter((l) => l.memberId === plan.memberId);
		const summary = schoolDay(mine, day);
		const planned = leavePlan(day, plan.leaveTimes, plan.travelMinutes, [...own, ...shared], {
			state: family.state,
			school: plan.holidayFree ? school : [],
			absent: absent.get(plan.memberId) ?? null,
			lessons: summary ? { start: summary.start, regularStart: summary.regularStart } : null,
			weatherBuffer: buffer
		});
		// Ferienprogramm mit Zeit (P21c): wie ein Schultag, los um Hinbringzeit minus Wegzeit
		const camp = escortChanges.find(
			(c) => c.holiday && c.memberId === plan.memberId && c.kind === 'bring' && c.time
		);
		const done = progress.find((p) => p.memberId === plan.memberId);
		const fallback =
			planned.free && camp && !absent.has(plan.memberId)
				? {
						leaveAt: campLeave(camp.time ?? '', plan.travelMinutes, buffer),
						source: 'event' as const,
						eventTitle: 'Ferienprogramm',
						free: null,
						buffer: buffer || undefined
					}
				: planned;
		// Von Hand gestartet (Wochenende, Nachmittag): gilt für heute statt Plan oder „frei“
		const leave = done?.morningStart
			? {
					leaveAt: done.morningStart,
					source: 'plan' as const,
					eventTitle: null,
					free: null,
					buffer: undefined
				}
			: fallback;
		const subjects = mine
			.filter((l) => l.status !== 'cancelled')
			.map((l) => [l.subject, l.subjectLong].filter(Boolean).join(' '));
		const mode = modeOn(plan.modes, day);
		const listed = leave.leaveAt
			? packList(day, plan.memberId, rules, own, family.morningWeather ? today : null, dated, [
					...new Set(subjects)
				])
			: [];
		// Helm, Regenhose oder Fahrkarte je nach Verkehrsmittel (P21c)
		// … und was die Kurse des Tages brauchen (Badesachen fürs Schwimmen)
		const extra = [
			...modeItems(mode, today),
			...coursesOn(kurse, plan.memberId, day).flatMap(courseItems)
		];
		const pack = leave.leaveAt
			? [...listed, ...extra.filter((m) => !listed.some((p) => p.key === m.key))]
			: [];
		const bring = leave.leaveAt
			? resolveEscort(escortPlan, escortChanges, plan.memberId, day, 'bring')
			: null;
		return {
			memberId: plan.memberId,
			leaveAt: leave.leaveAt,
			leaveAtIso: leave.leaveAt
				? zonedToUtc(day, leave.leaveAt, family.timezone).toISOString()
				: null,
			manual: !!done?.morningStart,
			eventTitle: leave.source === 'plan' ? null : leave.eventTitle,
			buffer: leave.buffer ?? 0,
			free: leave.free,
			mode: leave.leaveAt && mode ? TRANSPORT_MODES[mode] : null,
			modeHint: leave.leaveAt ? modeHint(mode, today) : null,
			steps: plan.steps.map((s) => ({ ...s, done: !!done?.steps.includes(s.id) })),
			pack: pack.map((p) => ({ ...p, done: !!done?.packed.includes(p.key) })),
			bring: bring
				? { escortId: bring.escortId, driver: bring.driver, time: bring.time, status: bring.status }
				: null
		};
	});
	const window = morningWindow(
		children.map((c) => c.leaveAt),
		family.morningLeadMinutes
	);
	// Von Hand gestartet: ab sofort (der Eintrag gilt nur heute und entsteht beim Start), auch
	// wenn „los um“ weiter weg liegt als der Vorlauf
	if (window && children.some((c) => c.manual)) window.from = '00:00';
	return {
		day,
		window,
		active: inWindow(window, localTime(now, family.timezone)),
		children: children.filter((c) => c.leaveAt || c.free),
		notes
	};
}

/** Pro Tablet höchstens eine Ansage am Tag */
const announced = new Map<string, string>();

export function claimAnnouncement(deviceId: string, day: string): boolean {
	if (announced.get(deviceId) === day) return false;
	announced.set(deviceId, day);
	return true;
}

export function resetAnnouncements() {
	announced.clear();
}

export function morningAnnouncement(
	view: MorningView,
	names: Map<string, string>,
	weather: Weather | null
): string | null {
	const children = view.children
		.filter((c) => c.leaveAt || c.free)
		.map((c) => ({
			name: names.get(c.memberId) ?? '',
			leaveAt: c.leaveAt,
			eventTitle: c.eventTitle,
			free: c.free,
			buffer: c.buffer,
			pack: c.pack.filter((p) => !p.done)
		}))
		.filter((c) => c.name);
	if (!children.some((c) => c.leaveAt)) return null;
	const text = announcement(
		view.day,
		children,
		weather ? { temperature: weather.current.temperature, label: weather.current.label } : null
	);
	const notes = notesSpoken(view.notes ?? [], names);
	return notes ? `${text} ${notes}` : text;
}

/** Text der Abend-Mitteilung „Für morgen packen“ */
export function packNotice(
	name: string,
	child: Pick<MorningChildView, 'leaveAt' | 'eventTitle'> & {
		pack: { key: string; icon: string; item: string; why: string | null }[];
	}
) {
	// „Für heute notiert“ passt abends nicht – da reicht die Sache selbst
	const things = child.pack.map(
		(p) => `${p.icon} ${p.item}${p.why && !p.key.startsWith('item:') ? ` (${p.why})` : ''}`
	);
	const leave = child.leaveAt
		? ` Los um ${child.leaveAt}${child.eventTitle ? ` – ${child.eventTitle}` : ''}.`
		: '';
	return { title: `🎒 Für morgen packen: ${name}`, body: `${joinList(things)}.${leave}` };
}

/**
 * Abends (ab DAILY_NOTICE_HOUR): was morgen in die Tasche muss – je Kind an das Kind und die
 * Eltern, einmal je Kind und Tag. Wettertipps gehören in den Morgen, nicht in die Tasche.
 */
export async function sendPackNotices(now = new Date()) {
	const list = await db
		.selectDistinct({ family: families })
		.from(families)
		.innerJoin(morningPlans, eq(morningPlans.familyId, families.id))
		.where(isNull(families.disabledAt));
	let sent = 0;
	for (const { family } of list) {
		if (hourIn(now, family.timezone) < DAILY_NOTICE_HOUR) continue;
		const tomorrow = addDays(todayFor(family, now), 1);
		// Nur, was jeder am Tablet sehen darf – keine Geheimnisse in der Mitteilung
		const events = await eventsForDays(family, tomorrow, 1, { kind: 'kiosk' });
		const view = await morningFor(family, tomorrow, events, null, now);
		const people = await db
			.select({ id: members.id, name: members.displayName, role: members.role })
			.from(members)
			.where(eq(members.familyId, family.id));
		const names = new Map(people.map((m) => [m.id, m.name]));
		const parents = people.filter((m) => m.role === 'parent').map((m) => m.id);
		for (const child of view.children) {
			const pack = child.pack.filter((p) => !p.key.startsWith('weather:'));
			if (!child.leaveAt || !pack.length) continue;
			const [fresh] = await db
				.insert(noticeLog)
				.values({ familyId: family.id, key: `pack:${child.memberId}:${tomorrow}` })
				.onConflictDoNothing()
				.returning();
			if (!fresh) continue;
			sent++;
			notify(
				{ familyId: family.id, memberIds: [child.memberId, ...parents] },
				{
					kind: 'calendar',
					...packNotice(names.get(child.memberId) ?? '', { ...child, pack }),
					url: '/app/morning',
					tag: `pack-${child.memberId}`
				}
			);
		}
	}
	return sent;
}
