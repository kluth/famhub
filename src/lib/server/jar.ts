/** Familien-Glas: gemeinsames Ziel, gefüllt mit allen Aufgaben-Punkten seit dem Start. */
import { and, desc, eq, gte, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import { bonusCredits, choreCompletions, familyJars, type FamilyJar } from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { FormError, raw } from './validation.js';
import {
	JAR_GOAL_MAX,
	JAR_GOAL_MIN,
	JAR_ICONS,
	JAR_TITLE_MAX,
	fullNotice,
	isFull
} from '#lib/motivation/jar.js';

export type JarView = {
	id: string;
	title: string;
	icon: string;
	goal: number;
	bonus: number;
	progress: number;
	full: boolean;
	startedAt: string;
};

async function pointsBetween(familyId: string, from: Date, to: Date | null) {
	const [chores, bonus] = await Promise.all([
		choreSum(familyId, from, to),
		db
			.select({ sum: sql<number>`coalesce(sum(${bonusCredits.points}), 0)::int` })
			.from(bonusCredits)
			.where(
				and(
					eq(bonusCredits.familyId, familyId),
					gte(bonusCredits.createdAt, from),
					to ? lte(bonusCredits.createdAt, to) : undefined
				)
			)
	]);
	return chores + (bonus[0]?.sum ?? 0);
}

async function choreSum(familyId: string, from: Date, to: Date | null) {
	const [row] = await db
		.select({ sum: sql<number>`coalesce(sum(${choreCompletions.points}), 0)::int` })
		.from(choreCompletions)
		.where(
			and(
				eq(choreCompletions.familyId, familyId),
				gte(choreCompletions.createdAt, from),
				to ? lte(choreCompletions.createdAt, to) : undefined
			)
		);
	return row?.sum ?? 0;
}

function view(jar: FamilyJar, points: number): JarView {
	const progress = points + jar.bonus;
	return {
		id: jar.id,
		title: jar.title,
		icon: jar.icon,
		goal: jar.goal,
		bonus: jar.bonus,
		progress,
		full: isFull({ goal: jar.goal, progress }),
		startedAt: jar.startedAt.toISOString()
	};
}

async function openJarRow(familyId: string) {
	const [jar] = await db
		.select()
		.from(familyJars)
		.where(and(eq(familyJars.familyId, familyId), isNull(familyJars.closedAt)));
	return jar ?? null;
}

export async function openJar(familyId: string): Promise<JarView | null> {
	const jar = await openJarRow(familyId);
	return jar ? view(jar, await pointsBetween(familyId, jar.startedAt, null)) : null;
}

export async function pastJars(familyId: string) {
	return db
		.select({
			id: familyJars.id,
			title: familyJars.title,
			icon: familyJars.icon,
			goal: familyJars.goal,
			finalPoints: familyJars.finalPoints,
			filledAt: familyJars.filledAt,
			closedAt: familyJars.closedAt
		})
		.from(familyJars)
		.where(and(eq(familyJars.familyId, familyId), isNotNull(familyJars.closedAt)))
		.orderBy(desc(familyJars.closedAt))
		.limit(10);
}

export function parseJarForm(form: FormData) {
	const title = raw(form, 'title').trim();
	if (!title || title.length > JAR_TITLE_MAX) {
		throw new FormError(`Wofür sammelt ihr? (max. ${JAR_TITLE_MAX} Zeichen)`, 'title');
	}
	const goal = Number(raw(form, 'goal'));
	if (!Number.isInteger(goal) || goal < JAR_GOAL_MIN || goal > JAR_GOAL_MAX) {
		throw new FormError(`Ziel: ${JAR_GOAL_MIN} bis ${JAR_GOAL_MAX} Punkte.`, 'goal');
	}
	const icon = raw(form, 'icon');
	return { title, goal, icon: JAR_ICONS.includes(icon) ? icon : JAR_ICONS[0] };
}

export async function startJar(familyId: string, input: ReturnType<typeof parseJarForm>) {
	if (await openJarRow(familyId)) throw new FormError('Es gibt schon ein offenes Glas.');
	await db.insert(familyJars).values({ familyId, ...input });
	publish(familyId, 'chores');
}

export async function updateJar(familyId: string, input: ReturnType<typeof parseJarForm>) {
	const jar = await openJarRow(familyId);
	if (!jar) throw new FormError('Kein offenes Glas.');
	await db.update(familyJars).set(input).where(eq(familyJars.id, jar.id));
	await checkJar(familyId);
	publish(familyId, 'chores');
}

/** Bonus für Teamarbeit (oder Abzug bei einem Versehen) */
export async function addBonus(familyId: string, delta: number) {
	if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 1000) {
		throw new FormError('Bonus: eine ganze Zahl von -1000 bis 1000.');
	}
	const jar = await openJarRow(familyId);
	if (!jar) throw new FormError('Kein offenes Glas.');
	await db
		.update(familyJars)
		.set({ bonus: sql`${familyJars.bonus} + ${delta}` })
		.where(eq(familyJars.id, jar.id));
	await checkJar(familyId);
	publish(familyId, 'chores');
}

/** Glas einlösen (oder abbrechen): Stand festhalten, danach kann ein neues starten */
export async function closeJar(familyId: string) {
	const jar = await openJar(familyId);
	if (!jar) throw new FormError('Kein offenes Glas.');
	await db
		.update(familyJars)
		.set({ closedAt: new Date(), finalPoints: jar.progress })
		.where(eq(familyJars.id, jar.id));
	publish(familyId, 'chores');
	return jar;
}

/**
 * Nach jeder Erledigung oder Rücknahme: Ist das Glas gerade voll geworden, gibt es eine
 * Mitteilung (einmal). Fällt es durch eine Rücknahme wieder unter das Ziel, ist es nicht
 * mehr voll. Gibt true zurück, wenn es eben voll geworden ist.
 */
export async function checkJar(familyId: string): Promise<boolean> {
	const row = await openJarRow(familyId);
	if (!row) return false;
	const jar = view(row, await pointsBetween(familyId, row.startedAt, null));
	if (jar.full && !row.filledAt) {
		const [fresh] = await db
			.update(familyJars)
			.set({ filledAt: new Date() })
			.where(and(eq(familyJars.id, row.id), isNull(familyJars.filledAt)))
			.returning({ id: familyJars.id });
		if (!fresh) return false;
		notify(
			{ familyId, onlyParents: true },
			{ kind: 'chores', ...fullNotice(jar.title, jar.icon), url: '/app/chores/rewards', tag: 'jar' }
		);
		return true;
	}
	if (!jar.full && row.filledAt) {
		await db.update(familyJars).set({ filledAt: null }).where(eq(familyJars.id, row.id));
	}
	return false;
}
