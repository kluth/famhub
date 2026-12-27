/** Gewohnheits-Garten: wie weit ist jede Gewohnheit je Kind gewachsen? */
import { and, eq, gte, inArray, isNull } from 'drizzle-orm';
import { db } from './db/index.js';
import { listAbsences } from './escort.js';
import { absentDays } from '#lib/absence.js';
import { choreCompletions, chores, habitPlants, members, type Chore } from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { FormError } from './validation.js';
import { addDays } from '#lib/chores/schedule.js';
import {
	MAX_HISTORY_DAYS,
	bloomNotice,
	flowerFor,
	growth,
	plantIcon,
	type Growth
} from '#lib/motivation/garden.js';

const UUID = /^[0-9a-f-]{36}$/i;

export type Plant = Growth & {
	choreId: string;
	memberId: string;
	title: string;
	choreIcon: string;
	icon: string;
	bloomedOn: string | null;
	/** Heute schon erledigt */
	doneToday: boolean;
};

type HabitChore = Pick<
	Chore,
	'id' | 'title' | 'icon' | 'recurrence' | 'weekdays' | 'assigneeIds' | 'habitSince' | 'createdAt'
>;

async function habitChores(familyId: string, choreId?: string): Promise<HabitChore[]> {
	return db
		.select({
			id: chores.id,
			title: chores.title,
			icon: chores.icon,
			recurrence: chores.recurrence,
			weekdays: chores.weekdays,
			assigneeIds: chores.assigneeIds,
			habitSince: chores.habitSince,
			createdAt: chores.createdAt
		})
		.from(chores)
		.where(
			and(
				eq(chores.familyId, familyId),
				eq(chores.habit, true),
				isNull(chores.archivedAt),
				choreId ? eq(chores.id, choreId) : undefined
			)
		)
		.orderBy(chores.createdAt);
}

/** Alle Pflanzen der Familie (je Gewohnheit und zuständigem Mitglied) */
export async function garden(familyId: string, today: string, choreId?: string): Promise<Plant[]> {
	const list = await habitChores(familyId, choreId);
	if (list.length === 0) return [];
	const ids = list.map((c) => c.id);
	const [done, blooms, away] = await Promise.all([
		db
			.select({
				choreId: choreCompletions.choreId,
				memberId: choreCompletions.memberId,
				doneOn: choreCompletions.doneOn
			})
			.from(choreCompletions)
			.where(
				and(
					eq(choreCompletions.familyId, familyId),
					inArray(choreCompletions.choreId, ids),
					gte(choreCompletions.doneOn, addDays(today, -MAX_HISTORY_DAYS))
				)
			),
		db
			.select()
			.from(habitPlants)
			.where(and(eq(habitPlants.familyId, familyId), inArray(habitPlants.choreId, ids))),
		listAbsences(familyId, addDays(today, -MAX_HISTORY_DAYS), today)
	]);
	const plants: Plant[] = [];
	for (const chore of list) {
		for (const memberId of chore.assigneeIds) {
			const days = new Set(
				done.filter((d) => d.choreId === chore.id && d.memberId === memberId).map((d) => d.doneOn)
			);
			const row = blooms.find((b) => b.choreId === chore.id && b.memberId === memberId);
			const since = row?.since ?? chore.habitSince ?? today;
			const paused = absentDays(away, memberId, addDays(today, -MAX_HISTORY_DAYS), today);
			const g = growth(chore, since, today, days, paused);
			const bloom = row?.bloomedOn ? row : null;
			const stage = bloom ? 'bloom' : g.stage;
			plants.push({
				...g,
				stage,
				growth: bloom ? g.target : g.growth,
				choreId: chore.id,
				memberId,
				title: chore.title,
				choreIcon: chore.icon,
				icon: plantIcon(stage, chore.id),
				bloomedOn: bloom?.bloomedOn ?? null,
				doneToday: days.has(today),
				thirsty: bloom ? false : g.thirsty
			});
		}
	}
	return plants;
}

export async function hasBloomed(choreId: string, memberId: string) {
	const [row] = await db
		.select({ on: habitPlants.bloomedOn })
		.from(habitPlants)
		.where(and(eq(habitPlants.choreId, choreId), eq(habitPlants.memberId, memberId)));
	return !!row?.on;
}

/** Nach einer Erledigung: blüht die Gewohnheit jetzt? Dann festhalten und Bescheid geben. */
export async function checkBloom(
	familyId: string,
	choreId: string,
	memberId: string,
	today: string
): Promise<string | null> {
	const [plant] = (await garden(familyId, today, choreId)).filter((p) => p.memberId === memberId);
	if (!plant || plant.bloomedOn || plant.growth < plant.target) return null;
	const [fresh] = await db
		.insert(habitPlants)
		.values({ choreId, memberId, familyId, bloomedOn: today })
		.onConflictDoUpdate({
			target: [habitPlants.choreId, habitPlants.memberId],
			set: { bloomedOn: today },
			setWhere: isNull(habitPlants.bloomedOn)
		})
		.returning();
	if (!fresh) return null;
	const [who] = await db
		.select({ name: members.displayName })
		.from(members)
		.where(eq(members.id, memberId));
	const flower = flowerFor(choreId);
	notify(
		{ familyId, onlyParents: true },
		{
			kind: 'chores',
			...bloomNotice(who?.name ?? 'Jemand', plant.title, flower),
			url: '/app/chores',
			tag: `bloom-${choreId}-${memberId}`
		}
	);
	publish(familyId, 'chores');
	return flower;
}

/** Wurde die Blüte durch die eben zurückgenommene Erledigung ausgelöst? Dann wieder weg. */
export async function undoBloom(choreId: string, memberId: string, doneOn: string) {
	await db
		.update(habitPlants)
		.set({ bloomedOn: null })
		.where(
			and(
				eq(habitPlants.choreId, choreId),
				eq(habitPlants.memberId, memberId),
				eq(habitPlants.bloomedOn, doneOn)
			)
		);
}

/** Neu pflanzen: die Gewohnheit gibt wieder Punkte und wächst von vorn */
export async function replant(familyId: string, choreId: string, memberId: string, today: string) {
	if (!UUID.test(choreId) || !UUID.test(memberId)) throw new FormError('Nicht gefunden.');
	const [chore] = await db
		.select({ id: chores.id })
		.from(chores)
		.where(and(eq(chores.id, choreId), eq(chores.familyId, familyId)));
	if (!chore) throw new FormError('Nicht gefunden.');
	await db
		.insert(habitPlants)
		.values({ choreId, memberId, familyId, since: today, bloomedOn: null })
		.onConflictDoUpdate({
			target: [habitPlants.choreId, habitPlants.memberId],
			set: { since: today, bloomedOn: null }
		});
	publish(familyId, 'chores');
}
