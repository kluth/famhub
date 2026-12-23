/** Morgen am Tablet: Pläne der Kinder, Mitbring-Regeln, Abgehaktes und die Ansage. */
import { and, asc, eq, gte, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	families,
	members,
	morningPlans,
	morningProgress,
	packItems,
	packRules,
	type Family
} from './db/schema.js';
import { publish } from './events.js';
import { FormError, raw, str } from './validation.js';
import type { EventItem } from './calendar.js';
import type { Weather } from './weather.js';
import { schoolHolidaysFor } from './holidays.js';
import { listAbsences, listEscortChanges, listEscortPlan } from './escort.js';
import { absentOn, resolveEscort } from '#lib/escort.js';
import { addDays } from '#lib/chores/schedule.js';
import { localDate, localTime, zonedToUtc } from '#lib/time.js';
import {
	KEYWORD_MAX,
	MAX_PACK_RULES,
	MAX_STEPS,
	MORNING_ICONS,
	PACK_ITEM_MAX,
	STEP_LABEL_MAX,
	announcement,
	inWindow,
	isTime,
	leavePlan,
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
	await db.insert(packItems).values({ familyId, ...input });
	publish(familyId, 'morning');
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
	return { leaveTimes, travelMinutes: travel, holidayFree, steps };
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
	return { item, icon, weekdays, keyword: keyword || null, memberId };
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

export async function deletePackRule(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db.delete(packRules).where(and(eq(packRules.familyId, familyId), eq(packRules.id, id)));
	publish(familyId, 'morning');
}

export function parseMorningSettings(form: FormData) {
	const lead = Number(raw(form, 'lead'));
	if (!Number.isInteger(lead) || lead < 15 || lead > 240) {
		throw new FormError('Die Morgenansicht muss 15 bis 240 Minuten vorher beginnen.', 'lead');
	}
	return {
		morningLeadMinutes: lead,
		morningWeather: raw(form, 'weather') === 'on',
		morningAnnounce: raw(form, 'announce') === 'on'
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
	family: Pick<Family, 'id' | 'timezone' | 'morningLeadMinutes' | 'morningWeather' | 'state'>,
	day: string,
	events: EventItem[],
	weather: Weather | null,
	now = new Date()
): Promise<MorningView> {
	const [plans, rules, progress, school, dated, escortPlan, escortChanges, away] =
		await Promise.all([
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
			listAbsences(family.id, day, day)
		]);
	const absent = absentOn(away, day);
	const today = weather?.days.find((d) => d.date === day) ?? null;
	const children = plans.map((plan): MorningChildView => {
		const { own, shared } = eventsFor(plan.memberId, events, day, family.timezone);
		const leave = leavePlan(day, plan.leaveTimes, plan.travelMinutes, [...own, ...shared], {
			state: family.state,
			school: plan.holidayFree ? school : [],
			absent: absent.get(plan.memberId) ?? null
		});
		const done = progress.find((p) => p.memberId === plan.memberId);
		const pack = leave.leaveAt
			? packList(day, plan.memberId, rules, own, family.morningWeather ? today : null, dated)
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
			eventTitle: leave.source === 'event' ? leave.eventTitle : null,
			free: leave.free,
			steps: plan.steps.map((s) => ({ ...s, done: !!done?.steps.includes(s.id) })),
			pack: pack.map((p) => ({ ...p, done: !!done?.packed.includes(p.key) })),
			bring: bring ? { escortId: bring.escortId, time: bring.time, status: bring.status } : null
		};
	});
	const window = morningWindow(
		children.map((c) => c.leaveAt),
		family.morningLeadMinutes
	);
	return {
		day,
		window,
		active: inWindow(window, localTime(now, family.timezone)),
		children: children.filter((c) => c.leaveAt || c.free)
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
			pack: c.pack.filter((p) => !p.done)
		}))
		.filter((c) => c.name);
	if (!children.some((c) => c.leaveAt)) return null;
	return announcement(
		view.day,
		children,
		weather ? { temperature: weather.current.temperature, label: weather.current.label } : null
	);
}
