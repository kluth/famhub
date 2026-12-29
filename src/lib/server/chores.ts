import { and, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	choreCompletions,
	families,
	chores,
	habitPlants,
	members,
	pointsLedger,
	redemptions,
	rewards,
	type Chore,
	type Member
} from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { FormError, raw } from './validation.js';
import {
	MAX_EVERY_DAYS,
	canDo,
	occursOn,
	periodKey,
	slotFor,
	weekStart,
	type Assignment,
	type Recurrence
} from '#lib/chores/schedule.js';
import { CHORE_ICONS, REWARD_ICONS } from '#lib/chores/icons.js';
import { getWeather } from './weather.js';
import { isRainy } from '#lib/morning.js';
import { canBeHabit, flowerFor } from '#lib/motivation/garden.js';
import { checkBloom, hasBloomed, undoBloom } from './garden.js';
import { checkJar } from './jar.js';
import { absentOnDay } from './escort.js';
import { assigneeOn } from '#lib/absence.js';
import { isPrivilege, rewardFits } from '#lib/reward-rules.js';
import { todayFor } from './today.js';

const UUID = /^[0-9a-f-]{36}$/i;
type Actor = Pick<Member, 'id' | 'role' | 'displayName'>;

// ---------------------------------------------------------------------------
// Aufgaben verwalten

const RECURRENCES: Recurrence[] = [
	'once',
	'daily',
	'weekdays',
	'weekly',
	'interval',
	'monthly',
	'yearly'
];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ASSIGNMENTS: Assignment[] = ['each', 'rotating', 'anyone'];

export type ChoreInput = {
	title: string;
	icon: string;
	points: number;
	recurrence: Recurrence;
	weekdays: number[];
	assignment: Assignment;
	assigneeIds: string[];
	/** Gewohnheit im Garten (nur wiederkehrend und für jeden einzeln) */
	habit: boolean;
	everyDays: number | null;
	anchor: string | null;
	months: number[];
	until: string | null;
	skipRain: boolean;
	project: string | null;
};

export function parseChoreForm(form: FormData, familyMemberIds: string[]): ChoreInput {
	const title = raw(form, 'title').trim();
	if (!title || title.length > 60)
		throw new FormError('Bitte einen Namen (max. 60 Zeichen) angeben.', 'title');
	const icon = raw(form, 'icon');
	const points = Number(raw(form, 'points'));
	if (!Number.isInteger(points) || points < 0 || points > 1000) {
		throw new FormError('Punkte: eine ganze Zahl von 0 bis 1000.', 'points');
	}
	const recurrence = raw(form, 'recurrence') as Recurrence;
	if (!RECURRENCES.includes(recurrence)) throw new FormError('Bitte wählen, wie oft.');
	const weekdays = [...new Set(form.getAll('weekdays').map(Number))]
		.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
		.sort((a, b) => a - b);
	if (recurrence === 'weekdays' && weekdays.length === 0) {
		throw new FormError('Bitte mindestens einen Wochentag auswählen.', 'weekdays');
	}
	const assignment = raw(form, 'assignment') as Assignment;
	if (!ASSIGNMENTS.includes(assignment)) throw new FormError('Bitte wählen, wer zuständig ist.');
	const assigneeIds = [...new Set(form.getAll('assigneeIds').map(String))].filter((id) =>
		familyMemberIds.includes(id)
	);
	if (assignment !== 'anyone' && assigneeIds.length === 0) {
		throw new FormError('Bitte mindestens eine Person auswählen.', 'assigneeIds');
	}
	// Rhythmus (P15): alle N Tage, monatlich, jährlich – mit Starttag
	let everyDays: number | null = null;
	if (recurrence === 'interval') {
		everyDays = Number(raw(form, 'everyDays'));
		if (!Number.isInteger(everyDays) || everyDays < 2 || everyDays > MAX_EVERY_DAYS) {
			throw new FormError(`Alle wie viele Tage? (2 bis ${MAX_EVERY_DAYS})`, 'everyDays');
		}
	}
	const anchorRaw = raw(form, 'anchor');
	if (anchorRaw && !DATE.test(anchorRaw))
		throw new FormError('Bitte ein gültiges Startdatum.', 'anchor');
	if (['interval', 'monthly', 'yearly'].includes(recurrence) && !anchorRaw) {
		throw new FormError('Ab wann? Bitte einen Starttag wählen.', 'anchor');
	}
	const until = raw(form, 'until') || null;
	if (until && (!DATE.test(until) || (anchorRaw && until < anchorRaw))) {
		throw new FormError('„Bis“ muss ein Datum nach dem Start sein.', 'until');
	}
	const months = [...new Set(form.getAll('months').map(Number))]
		.filter((m) => Number.isInteger(m) && m >= 1 && m <= 12)
		.sort((a, b) => a - b);
	const project = raw(form, 'project').trim().slice(0, 40) || null;
	const habit = form.has('habit');
	if (habit && !canBeHabit({ recurrence, weekdays, assignment })) {
		throw new FormError(
			'Eine Gewohnheit muss sich wiederholen und „Jeder für sich“ gelten.',
			'habit'
		);
	}
	return {
		title,
		icon: CHORE_ICONS.includes(icon) ? icon : '⭐',
		points,
		recurrence,
		weekdays: recurrence === 'weekdays' ? weekdays : [],
		assignment,
		assigneeIds,
		habit,
		everyDays,
		anchor: anchorRaw || null,
		months: months.length === 12 ? [] : months,
		until,
		skipRain: form.has('skipRain'),
		project
	};
}

export async function listChores(familyId: string) {
	return db
		.select()
		.from(chores)
		.where(and(eq(chores.familyId, familyId), isNull(chores.archivedAt)))
		.orderBy(chores.createdAt);
}

async function getChore(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [chore] = await db
		.select()
		.from(chores)
		.where(and(eq(chores.id, id), eq(chores.familyId, familyId), isNull(chores.archivedAt)));
	return chore ?? null;
}

export async function createChore(familyId: string, input: ChoreInput, today: string) {
	const [chore] = await db
		.insert(chores)
		.values({ familyId, ...input, habitSince: input.habit ? today : null })
		.returning();
	publish(familyId, 'chores');
	return chore;
}

export async function updateChore(familyId: string, id: string, input: ChoreInput, today: string) {
	const chore = await getChore(familyId, id);
	if (!chore) throw new FormError('Aufgabe nicht gefunden.');
	// Neu zur Gewohnheit gemacht: der Garten zählt ab heute
	const habitSince = input.habit ? (chore.habit ? chore.habitSince : today) : null;
	await db
		.update(chores)
		.set({ ...input, habitSince })
		.where(eq(chores.id, chore.id));
	publish(familyId, 'chores');
}

/** Archivieren statt löschen: Erledigungen und Punkte bleiben nachvollziehbar. */
export async function archiveChore(familyId: string, id: string) {
	const chore = await getChore(familyId, id);
	if (!chore) throw new FormError('Aufgabe nicht gefunden.');
	await db.update(chores).set({ archivedAt: new Date() }).where(eq(chores.id, chore.id));
	publish(familyId, 'chores');
}

// ---------------------------------------------------------------------------
// Tagesübersicht

export type BoardSlot = {
	/** null = jeder darf („wer zuerst kommt“) */
	memberId: string | null;
	done: { id: string; memberId: string; points: number } | null;
	/** Geblühte Gewohnheit: Blume statt Punkte */
	bloom?: string;
	/** Springt ein für … (die eingeteilte Person fehlt heute), mit Extrapunkten */
	standInFor?: string | null;
	standInBonus?: number;
};

export type BoardChore = {
	id: string;
	title: string;
	icon: string;
	points: number;
	recurrence: Recurrence;
	assignment: Assignment;
	habit: boolean;
	slots: BoardSlot[];
};

function rule(chore: Chore) {
	return {
		recurrence: chore.recurrence,
		weekdays: chore.weekdays,
		everyDays: chore.everyDays,
		anchor: chore.anchor,
		months: chore.months,
		until: chore.until,
		assignment: chore.assignment,
		assigneeIds: chore.assigneeIds
	};
}

/** Regnet es heute laut Vorhersage? (für „nicht bei Regen“) */
async function rainyToday(familyId: string): Promise<boolean> {
	const [family] = await db
		.select({ lat: families.latitude, lon: families.longitude, tz: families.timezone })
		.from(families)
		.where(eq(families.id, familyId));
	if (!family || family.lat === null || family.lon === null) return false;
	const weather = await getWeather(family.lat, family.lon, family.tz);
	const day = weather?.days[0];
	return !!day && isRainy(day);
}

/** Wann wurde jede Aufgabe zuletzt erledigt? (Haus-Jahreskalender) */
export async function lastDone(familyId: string): Promise<Map<string, string>> {
	const rows = await db
		.select({
			choreId: choreCompletions.choreId,
			last: sql<string>`max(${choreCompletions.doneOn})`
		})
		.from(choreCompletions)
		.where(eq(choreCompletions.familyId, familyId))
		.groupBy(choreCompletions.choreId);
	return new Map(rows.map((r) => [r.choreId, r.last]));
}

/** Alle Aufgaben, die am Tag `date` dran sind, mit Erledigungsstand. */
export async function choreBoard(familyId: string, date: string): Promise<BoardChore[]> {
	const active = await listChores(familyId);
	if (active.length === 0) return [];
	const absent = await absentOnDay(familyId, date);
	const keys = [
		...new Set([
			date,
			`W${weekStart(date)}`,
			'once',
			...active.map((c) => periodKey(rule(c), date))
		])
	];
	const rainy = active.some((c) => c.skipRain) ? await rainyToday(familyId) : false;
	const completions = await db
		.select()
		.from(choreCompletions)
		.where(
			and(
				eq(choreCompletions.familyId, familyId),
				inArray(
					choreCompletions.choreId,
					active.map((c) => c.id)
				),
				inArray(choreCompletions.periodKey, keys)
			)
		);
	const habitIds = active.filter((c) => c.habit).map((c) => c.id);
	const blooms = habitIds.length
		? await db
				.select({ choreId: habitPlants.choreId, memberId: habitPlants.memberId })
				.from(habitPlants)
				.where(and(inArray(habitPlants.choreId, habitIds), isNotNull(habitPlants.bloomedOn)))
		: [];
	const bloomFor = (choreId: string, memberId: string) =>
		blooms.some((b) => b.choreId === choreId && b.memberId === memberId)
			? flowerFor(choreId)
			: undefined;

	const bonus = absent.size ? await standInBonus(familyId) : 0;
	const board: BoardChore[] = [];
	for (const chore of active) {
		const r = rule(chore);
		if (!occursOn(r, date)) continue;
		const key = periodKey(r, date);
		// Bei Regen ausgesetzt – außer es ist schon erledigt
		if (
			chore.skipRain &&
			rainy &&
			!completions.some((c) => c.choreId === chore.id && c.periodKey === key)
		) {
			continue;
		}
		const done = completions.filter((c) => c.choreId === chore.id && c.periodKey === key);
		// Einmalige Aufgaben verschwinden am Tag nach der Erledigung
		if (chore.recurrence === 'once' && done.length > 0 && done.every((d) => d.doneOn < date)) {
			continue;
		}
		const find = (slot: string) => {
			const c = done.find((d) => d.slot === slot);
			return c ? { id: c.id, memberId: c.memberId, points: c.points } : null;
		};
		const who = assigneeOn(r, date, absent);
		// Wer fehlt (krank, verreist), hat heute nichts zu tun – außer es ist schon erledigt
		const slots: BoardSlot[] =
			chore.assignment === 'each'
				? chore.assigneeIds
						.filter((id) => !absent.has(id) || find(id))
						.map((id) => ({
							memberId: id,
							done: find(id),
							bloom: chore.habit ? bloomFor(chore.id, id) : undefined
						}))
				: who
					? [
							{
								memberId: who.memberId,
								done: find('all'),
								standInFor: who.standInFor,
								standInBonus: who.standInFor ? bonus : undefined
							}
						]
					: [{ memberId: null, done: find('all') }];
		if (slots.length === 0) continue;
		board.push({
			id: chore.id,
			title: chore.title,
			icon: chore.icon,
			points: chore.points,
			recurrence: chore.recurrence,
			assignment: chore.assignment,
			habit: chore.habit,
			slots
		});
	}
	return board;
}

// ---------------------------------------------------------------------------
// Erledigen und Punkte

export async function completeChore(opts: {
	familyId: string;
	choreId: string;
	actor: Actor;
	/** Eltern dürfen für ein Kind abhaken */
	forMemberId?: string | null;
	date: string;
}) {
	const chore = await getChore(opts.familyId, opts.choreId);
	if (!chore) throw new FormError('Aufgabe nicht gefunden.');
	const doerId = opts.forMemberId || opts.actor.id;
	if (doerId !== opts.actor.id && opts.actor.role !== 'parent') {
		throw new FormError('Du kannst nur deine eigenen Aufgaben abhaken.');
	}
	const [doer] = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.id, doerId), eq(members.familyId, opts.familyId)));
	if (!doer) throw new FormError('Mitglied nicht gefunden.');

	const r = rule(chore);
	if (!occursOn(r, opts.date)) throw new FormError('Diese Aufgabe ist heute nicht dran.');
	const absent = await absentOnDay(opts.familyId, opts.date);
	const who = assigneeOn(r, opts.date, absent);
	const standIn = who?.standInFor && who.memberId === doerId ? who.standInFor : null;
	if (!standIn && !canDo(r, opts.date, doerId)) {
		throw new FormError('Heute ist jemand anderes dran.');
	}
	if (who?.standInFor && who.memberId !== doerId && doerId === who.standInFor) {
		throw new FormError('Du bist heute als fehlend eingetragen – jemand springt ein.');
	}
	// Geblühte Gewohnheiten geben keine Punkte mehr; Einspringer bekommen einen Bonus
	const base = chore.habit && (await hasBloomed(chore.id, doerId)) ? 0 : chore.points;
	const bonus = standIn ? await standInBonus(opts.familyId) : 0;
	const points = base + bonus;
	const standInName = standIn ? await memberName(standIn) : null;

	const done = await db.transaction(async (tx) => {
		const [completion] = await tx
			.insert(choreCompletions)
			.values({
				familyId: opts.familyId,
				choreId: chore.id,
				periodKey: periodKey(r, opts.date),
				slot: slotFor(r, doerId),
				memberId: doerId,
				doneOn: opts.date,
				points
			})
			.onConflictDoNothing()
			.returning();
		if (!completion) return null;
		if (points !== 0) {
			await tx.insert(pointsLedger).values({
				familyId: opts.familyId,
				memberId: doerId,
				delta: points,
				kind: 'chore',
				reason: standInName
					? `${chore.icon} ${chore.title} (für ${standInName} eingesprungen)`
					: `${chore.icon} ${chore.title}`,
				byMemberId: opts.actor.id
			});
		}
		return completion;
	});
	if (!done) throw new FormError('Schon erledigt.');
	const bloomed = chore.habit ? await checkBloom(opts.familyId, chore.id, doerId, opts.date) : null;
	const jarFull = await checkJar(opts.familyId);
	publish(opts.familyId, 'chores');
	return { points, bonus, memberId: doerId, bloomed, jarFull, completionId: done.id };
}

async function standInBonus(familyId: string) {
	const [row] = await db
		.select({ bonus: families.standInBonus })
		.from(families)
		.where(eq(families.id, familyId));
	return row?.bonus ?? 0;
}

async function memberName(id: string) {
	const [row] = await db
		.select({ name: members.displayName })
		.from(members)
		.where(eq(members.id, id));
	return row?.name ?? null;
}

/** Rückgängig nur am selben Tag, durch die Person selbst oder Eltern. */
export async function undoCompletion(
	familyId: string,
	completionId: string,
	actor: Actor,
	date: string
) {
	if (!UUID.test(completionId)) throw new FormError('Nicht gefunden.');
	const [row] = await db
		.select({ completion: choreCompletions, title: chores.title, icon: chores.icon })
		.from(choreCompletions)
		.innerJoin(chores, eq(chores.id, choreCompletions.choreId))
		.where(and(eq(choreCompletions.id, completionId), eq(choreCompletions.familyId, familyId)));
	if (!row) throw new FormError('Nicht gefunden.');
	const { completion } = row;
	if (completion.memberId !== actor.id && actor.role !== 'parent') {
		throw new FormError('Nur die Person selbst oder Eltern können das rückgängig machen.');
	}
	if (completion.doneOn !== date) throw new FormError('Nur am selben Tag rückgängig machbar.');
	await db.transaction(async (tx) => {
		await tx.delete(choreCompletions).where(eq(choreCompletions.id, completion.id));
		if (completion.points !== 0) {
			await tx.insert(pointsLedger).values({
				familyId,
				memberId: completion.memberId,
				delta: -completion.points,
				kind: 'undo',
				reason: `↩️ ${row.icon} ${row.title}`,
				byMemberId: actor.id
			});
		}
	});
	await undoBloom(completion.choreId, completion.memberId, completion.doneOn);
	await checkJar(familyId);
	publish(familyId, 'chores');
}

export async function balances(familyId: string): Promise<Record<string, number>> {
	const rows = await db
		.select({
			memberId: pointsLedger.memberId,
			total: sql<number>`coalesce(sum(${pointsLedger.delta}), 0)::int`
		})
		.from(pointsLedger)
		.where(eq(pointsLedger.familyId, familyId))
		.groupBy(pointsLedger.memberId);
	return Object.fromEntries(rows.map((r) => [r.memberId, r.total]));
}

export async function ledger(familyId: string, memberId?: string, limit = 30) {
	return db
		.select({
			id: pointsLedger.id,
			memberId: pointsLedger.memberId,
			delta: pointsLedger.delta,
			kind: pointsLedger.kind,
			reason: pointsLedger.reason,
			createdAt: pointsLedger.createdAt
		})
		.from(pointsLedger)
		.where(
			and(
				eq(pointsLedger.familyId, familyId),
				memberId ? eq(pointsLedger.memberId, memberId) : undefined
			)
		)
		.orderBy(desc(pointsLedger.createdAt))
		.limit(limit);
}

export async function adjustPoints(
	familyId: string,
	memberId: string,
	delta: number,
	reason: string,
	actor: Actor
) {
	if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 10_000) {
		throw new FormError('Bitte eine ganze Zahl ungleich 0 eingeben.');
	}
	const text = reason.trim().slice(0, 80) || (delta > 0 ? 'Bonus' : 'Abzug');
	if (!UUID.test(memberId)) throw new FormError('Mitglied nicht gefunden.');
	const [member] = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, familyId)));
	if (!member) throw new FormError('Mitglied nicht gefunden.');
	await db.insert(pointsLedger).values({
		familyId,
		memberId,
		delta,
		kind: 'adjust',
		reason: `${delta > 0 ? '➕' : '➖'} ${text}`,
		byMemberId: actor.id
	});
	publish(familyId, 'chores');
}

// ---------------------------------------------------------------------------
// Belohnungen

export function parseRewardForm(form: FormData) {
	const title = raw(form, 'title').trim();
	if (!title || title.length > 60)
		throw new FormError('Bitte einen Namen (max. 60 Zeichen) angeben.', 'title');
	const cost = Number(raw(form, 'cost'));
	if (!Number.isInteger(cost) || cost < 0 || cost > 100_000) {
		throw new FormError('Kosten: eine ganze Zahl ab 0 (0 = Privileg).', 'cost');
	}
	const icon = raw(form, 'icon');
	// Nur für bestimmte Kinder / erst ab einem Alter (P18)
	const memberIds = [...new Set(form.getAll('memberIds').map(String))].filter((id) =>
		UUID.test(id)
	);
	const age = raw(form, 'minAge').trim();
	const minAge = age === '' ? null : Number(age);
	if (minAge !== null && (!Number.isInteger(minAge) || minAge < 1 || minAge > 21)) {
		throw new FormError('Alter: eine ganze Zahl von 1 bis 21.', 'minAge');
	}
	return { title, cost, icon: REWARD_ICONS.includes(icon) ? icon : '🎁', memberIds, minAge };
}

type RewardInput = ReturnType<typeof parseRewardForm>;

/** Nur Kinder dieser Familie dürfen in „Nur für“ stehen */
async function onlyKids(familyId: string, input: RewardInput): Promise<RewardInput> {
	if (!input.memberIds.length) return input;
	const kids = await db
		.select({ id: members.id })
		.from(members)
		.where(
			and(
				eq(members.familyId, familyId),
				eq(members.role, 'child'),
				inArray(members.id, input.memberIds)
			)
		);
	return { ...input, memberIds: kids.map((k) => k.id) };
}

export async function listRewards(familyId: string) {
	return db
		.select({
			id: rewards.id,
			title: rewards.title,
			icon: rewards.icon,
			cost: rewards.cost,
			memberIds: rewards.memberIds,
			minAge: rewards.minAge
		})
		.from(rewards)
		.where(and(eq(rewards.familyId, familyId), isNull(rewards.archivedAt)))
		.orderBy(rewards.cost, rewards.title);
}

export async function createReward(familyId: string, input: RewardInput) {
	await db.insert(rewards).values({ familyId, ...(await onlyKids(familyId, input)) });
	publish(familyId, 'chores');
}

export async function updateReward(familyId: string, id: string, input: RewardInput) {
	if (!UUID.test(id)) throw new FormError('Belohnung nicht gefunden.');
	await db
		.update(rewards)
		.set(await onlyKids(familyId, input))
		.where(and(eq(rewards.id, id), eq(rewards.familyId, familyId)));
	publish(familyId, 'chores');
}

export async function archiveReward(familyId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Belohnung nicht gefunden.');
	await db
		.update(rewards)
		.set({ archivedAt: new Date() })
		.where(and(eq(rewards.id, id), eq(rewards.familyId, familyId)));
	publish(familyId, 'chores');
}

/** Belohnung einlösen: Punkte werden sofort abgebucht, Eltern bekommen Bescheid. */
export async function redeemReward(familyId: string, rewardId: string, member: Actor) {
	if (!UUID.test(rewardId)) throw new FormError('Belohnung nicht gefunden.');
	const [reward] = await db
		.select()
		.from(rewards)
		.where(
			and(eq(rewards.id, rewardId), eq(rewards.familyId, familyId), isNull(rewards.archivedAt))
		);
	if (!reward) throw new FormError('Belohnung nicht gefunden.');
	if (isPrivilege(reward)) {
		throw new FormError('Das ist ein Privileg – das darfst du einfach, ohne Punkte.');
	}
	if (member.role === 'child') {
		const [me] = await db
			.select({ id: members.id, birthday: members.birthday })
			.from(members)
			.where(eq(members.id, member.id));
		const [fam] = await db.select().from(families).where(eq(families.id, familyId));
		if (!me || !fam || !rewardFits(reward, me, todayFor(fam))) {
			throw new FormError('Diese Belohnung gilt nicht für dich.');
		}
	}

	const redemptionId = await db.transaction(async (tx) => {
		// Gleichzeitiges Einlösen desselben Mitglieds serialisieren
		await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${member.id}))`);
		const [{ total }] = await tx
			.select({ total: sql<number>`coalesce(sum(${pointsLedger.delta}), 0)::int` })
			.from(pointsLedger)
			.where(and(eq(pointsLedger.familyId, familyId), eq(pointsLedger.memberId, member.id)));
		if (total < reward.cost) return null;
		const [created] = await tx
			.insert(redemptions)
			.values({
				familyId,
				rewardId: reward.id,
				memberId: member.id,
				title: reward.title,
				icon: reward.icon,
				cost: reward.cost
			})
			.returning({ id: redemptions.id });
		await tx.insert(pointsLedger).values({
			familyId,
			memberId: member.id,
			delta: -reward.cost,
			kind: 'reward',
			reason: `${reward.icon} ${reward.title}`,
			byMemberId: member.id
		});
		return created.id;
	});
	if (!redemptionId) throw new FormError('Dafür reichen die Punkte noch nicht.');
	publish(familyId, 'chores');
	notify(
		{ familyId, onlyParents: true, exceptMemberId: member.id },
		{
			kind: 'chores',
			title: `${reward.icon} ${member.displayName} löst ein`,
			body: `„${reward.title}“ für ${reward.cost} Punkte`,
			url: '/app/chores/rewards',
			tag: 'redemption',
			actions: [
				{
					action: 'fulfill',
					title: '✓ Erfüllt',
					post: '/app/chores/rewards?/fulfill',
					fields: { id: redemptionId }
				}
			]
		}
	);
	return reward;
}

export async function listRedemptions(familyId: string, limit = 30) {
	return db
		.select({
			id: redemptions.id,
			memberId: redemptions.memberId,
			title: redemptions.title,
			icon: redemptions.icon,
			cost: redemptions.cost,
			fulfilledAt: redemptions.fulfilledAt,
			createdAt: redemptions.createdAt
		})
		.from(redemptions)
		.where(eq(redemptions.familyId, familyId))
		.orderBy(sql`${redemptions.fulfilledAt} is not null`, desc(redemptions.createdAt))
		.limit(limit);
}

export async function fulfillRedemption(familyId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Nicht gefunden.');
	const [r] = await db
		.update(redemptions)
		.set({ fulfilledAt: new Date() })
		.where(
			and(
				eq(redemptions.id, id),
				eq(redemptions.familyId, familyId),
				isNull(redemptions.fulfilledAt)
			)
		)
		.returning();
	publish(familyId, 'chores');
	if (r) {
		notify(
			{ familyId, memberIds: [r.memberId] },
			{
				kind: 'chores',
				title: `${r.icon} ${r.title}`,
				body: 'Deine Belohnung ist erfüllt – viel Spaß!',
				url: '/app/chores/rewards',
				tag: `redemption-${r.id}`
			}
		);
	}
}

/** Einlösung zurücknehmen: Punkte gehen zurück aufs Konto. */
export async function cancelRedemption(familyId: string, id: string, actor: Actor) {
	if (!UUID.test(id)) throw new FormError('Nicht gefunden.');
	const refunded = await db.transaction(async (tx) => {
		const [r] = await tx
			.delete(redemptions)
			.where(
				and(
					eq(redemptions.id, id),
					eq(redemptions.familyId, familyId),
					isNull(redemptions.fulfilledAt)
				)
			)
			.returning();
		if (!r) throw new FormError('Nicht gefunden oder schon erfüllt.');
		await tx.insert(pointsLedger).values({
			familyId,
			memberId: r.memberId,
			delta: r.cost,
			kind: 'adjust',
			reason: `↩️ ${r.icon} ${r.title} zurückgenommen`,
			byMemberId: actor.id
		});
		return r;
	});
	publish(familyId, 'chores');
	notify(
		{ familyId, memberIds: [refunded.memberId], exceptMemberId: actor.id },
		{
			kind: 'chores',
			title: `${refunded.icon} ${refunded.title}`,
			body: `Zurückgenommen – die ${refunded.cost} Punkte sind wieder auf dem Konto.`,
			url: '/app/chores/rewards',
			tag: `redemption-${refunded.id}`
		}
	);
}
