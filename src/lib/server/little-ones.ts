/**
 * Für die Kleinen (P12): Sparziel, Lob fürs Warten an der Ampel, Folgeaktion fürs volle
 * Familien-Glas, Kinder-Sprachruhe und das (abschaltbare) Medienzeit-Konto.
 */
import { and, asc, eq, gte, isNull, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	eveningPlans,
	families,
	mediaLog,
	members,
	noticeLog,
	pointsLedger,
	rewards,
	type Family,
	type Member
} from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { FormError, raw } from './validation.js';
import { addOuting, ampelFor, createPoll } from './together.js';
import { closeJar, openJar } from './jar.js';
import { timeProfiles } from './time-profile.js';
import { addDays, weekStart } from '#lib/chores/schedule.js';
import { goalProgress } from '#lib/motivation/fairness.js';
import {
	MEDIA_ENTRY_MAX,
	MEDIA_WEEK_MAX,
	afterBedtime,
	eveningOf,
	mediaBalance,
	minutesText
} from '#lib/motivation/kids.js';
import { rewardFits } from '#lib/reward-rules.js';
import { localTime, zonedToUtc } from '#lib/time.js';

const UUID = /^[0-9a-f-]{36}$/i;
type Fam = Pick<Family, 'id' | 'timezone' | 'state'>;
type Who = Pick<Member, 'id' | 'role' | 'displayName'>;

async function child(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [m] = await db
		.select()
		.from(members)
		.where(and(eq(members.id, id), eq(members.familyId, familyId)));
	return m?.role === 'child' ? m : null;
}

async function balanceOf(familyId: string, memberId: string) {
	const [row] = await db
		.select({ total: sql<number>`coalesce(sum(${pointsLedger.delta}), 0)::int` })
		.from(pointsLedger)
		.where(and(eq(pointsLedger.familyId, familyId), eq(pointsLedger.memberId, memberId)));
	return row?.total ?? 0;
}

// ---------------------------------------------------------------------------
// Sparziel

/** Sparziele der Kinder mit Balken (Belohnung archiviert: kein Ziel mehr) */
export async function savingGoals(familyId: string) {
	const rows = await db
		.select({
			memberId: members.id,
			rewardId: rewards.id,
			title: rewards.title,
			icon: rewards.icon,
			cost: rewards.cost
		})
		.from(members)
		.innerJoin(rewards, and(eq(rewards.id, members.savingGoalId), isNull(rewards.archivedAt)))
		.where(eq(members.familyId, familyId));
	return Promise.all(
		rows.map(async (r) => {
			const points = await balanceOf(familyId, r.memberId);
			return {
				...r,
				points,
				...(goalProgress(points, r.cost) ?? { percent: 100, left: 0, reached: true })
			};
		})
	);
}

/** Kind (für sich) oder Eltern (für ein Kind) wählen ein Sparziel; leer = keins */
export async function setSavingGoal(family: Fam, by: Who, memberId: string, rewardId: string) {
	const kid = await child(family.id, memberId);
	if (!kid) throw new FormError('Kind nicht gefunden.');
	if (by.role !== 'parent' && by.id !== kid.id) {
		throw new FormError('Dein Sparziel suchst du dir selbst aus.');
	}
	let goal: string | null = null;
	if (rewardId) {
		if (!UUID.test(rewardId)) throw new FormError('Belohnung nicht gefunden.');
		const [reward] = await db
			.select()
			.from(rewards)
			.where(
				and(eq(rewards.id, rewardId), eq(rewards.familyId, family.id), isNull(rewards.archivedAt))
			);
		if (!reward || reward.cost <= 0) throw new FormError('Belohnung nicht gefunden.');
		if (!rewardFits(reward, kid, todayFor(family))) {
			throw new FormError('Diese Belohnung gilt nicht für dich.');
		}
		goal = reward.id;
	}
	await db.update(members).set({ savingGoalId: goal }).where(eq(members.id, kid.id));
	publish(family.id, 'chores');
}

// ---------------------------------------------------------------------------
// Ampel: Lob fürs Warten

/**
 * „Ich hab gewartet!“ – nur solange die Ampel grün ist, einmal am Morgen. Die Sterne stellen
 * die Eltern in der Abendroutine ein (0: aus).
 */
export async function ampelWaited(family: Fam, memberId: string, now = new Date()) {
	const kid = await child(family.id, memberId);
	if (!kid) throw new FormError('Kind nicht gefunden.');
	const [plan] = await db
		.select({ waitPoints: eveningPlans.waitPoints })
		.from(eveningPlans)
		.where(eq(eveningPlans.memberId, kid.id));
	if (!plan?.waitPoints) throw new FormError('Dafür gibt es keine Sterne.');
	const state = (await ampelFor(family, now)).find((a) => a.memberId === kid.id);
	if (state?.state !== 'green') throw new FormError('Die Ampel ist noch nicht grün.');
	const today = todayFor(family, now);
	const [fresh] = await db
		.insert(noticeLog)
		.values({ familyId: family.id, key: `ampel-wait:${kid.id}:${today}` })
		.onConflictDoNothing()
		.returning();
	if (!fresh) return { points: 0, name: kid.displayName };
	await db.insert(pointsLedger).values({
		familyId: family.id,
		memberId: kid.id,
		delta: plan.waitPoints,
		kind: 'bonus',
		reason: '🚦 Gewartet, bis die Ampel grün war'
	});
	publish(family.id, 'chores');
	return { points: plan.waitPoints, name: kid.displayName };
}

// ---------------------------------------------------------------------------
// Familien-Glas: und jetzt?

/** Volles Glas einlösen und gleich als Ausflug eintragen */
export async function jarToOuting(family: Fam, by: Member, form: FormData) {
	const jar = await openJar(family.id);
	if (!jar?.full) throw new FormError('Das Glas ist noch nicht voll.');
	const outing = new FormData();
	outing.set('title', `${jar.icon} ${jar.title}`.slice(0, 80));
	outing.set('note', 'Aus dem Familien-Glas – zusammen verdient!');
	const day = raw(form, 'startOn');
	if (day) outing.set('startOn', day);
	await addOuting(family.id, by, outing);
	await closeJar(family.id);
	notify(
		{ familyId: family.id, exceptMemberId: by.id },
		{
			kind: 'family',
			title: `${jar.icon} ${jar.title} – wir lösen das Glas ein!`,
			body: day
				? `Eingeplant für den ${day.split('-').reverse().join('.')}.`
				: 'Schaut bei den Ausflügen.',
			url: '/app/family#ausfluege',
			tag: 'jar-outing'
		}
	);
}

/** Abstimmung: Wofür sammeln wir als Nächstes? (eine Idee je Zeile) */
export async function jarNextPoll(family: Fam, by: Member, form: FormData) {
	const poll = new FormData();
	poll.set('question', 'Wofür sammeln wir als Nächstes im Familien-Glas?');
	poll.set('options', raw(form, 'options'));
	await createPoll(family, by, poll);
}

// ---------------------------------------------------------------------------
// Kinder-Sprachruhe

/** Schlafenszeit heute (Ferien, Ausnahmen) je Kind */
async function bedtimeOf(family: Fam, memberId: string, now: Date) {
	const profile = (await timeProfiles(family, now)).find((p) => p.memberId === memberId);
	if (profile?.bedtime) return profile.bedtime;
	const [m] = await db
		.select({ bedtime: members.bedtime })
		.from(members)
		.where(eq(members.id, memberId));
	return m?.bedtime ?? null;
}

/**
 * Sprachruhe ab der Schlafenszeit (Eltern schalten sie ein): Kinder bekommen eine Geschichte
 * am Abend, sonst nur „Psst“. Die Eltern erfahren einmal am Abend, dass jemand noch wach ist.
 * Gibt zurück, ob die Bitte durchgelassen wird.
 */
export async function kidsQuietCheck(
	family: Pick<Family, 'id' | 'timezone' | 'state' | 'kidsQuiet'>,
	who: Who | null,
	kind: 'story' | 'other',
	now = new Date()
): Promise<{ allowed: true } | { allowed: false; reason: 'quiet' | 'storyDone' }> {
	if (!family.kidsQuiet || who?.role !== 'child') return { allowed: true };
	const hm = localTime(now, family.timezone);
	if (!afterBedtime(await bedtimeOf(family, who.id, now), hm)) return { allowed: true };
	const evening = eveningOf(todayFor(family, now), hm, addDays);
	if (kind === 'story') {
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: family.id, key: `quiet-story:${who.id}:${evening}` })
			.onConflictDoNothing()
			.returning();
		if (fresh) return { allowed: true };
	}
	const [first] = await db
		.insert(noticeLog)
		.values({ familyId: family.id, key: `quiet-awake:${who.id}:${evening}` })
		.onConflictDoNothing()
		.returning();
	if (first) {
		notify(
			{ familyId: family.id, onlyParents: true },
			{
				kind: 'family',
				title: `🌙 ${who.displayName} ist noch wach`,
				body: `${who.displayName} hat nach der Schlafenszeit mit dem Tablet gesprochen (${hm} Uhr).`,
				url: '/app',
				tag: `quiet-${who.id}`
			}
		);
	}
	return { allowed: false, reason: kind === 'story' ? 'storyDone' : 'quiet' };
}

// ---------------------------------------------------------------------------
// Medienzeit-Konto (aus, bis Eltern es einschalten)

function weekFrom(family: Fam, now = new Date()) {
	return zonedToUtc(weekStart(todayFor(family, now)), '00:00', family.timezone);
}

export type MediaAccount = {
	memberId: string;
	week: number;
	balance: number;
	/** Laufende Sanduhr */
	running: { id: string; endsAt: string; minutes: number } | null;
	recent: { minutes: number; kind: string; note: string | null; at: string }[];
};

export async function mediaAccounts(family: Fam & { mediaTime: boolean }, now = new Date()) {
	if (!family.mediaTime) return [];
	const kids = await db
		.select({ id: members.id, week: members.mediaWeekMinutes })
		.from(members)
		.where(and(eq(members.familyId, family.id), eq(members.role, 'child')));
	const withAccount = kids.filter((k) => k.week !== null);
	if (!withAccount.length) return [];
	const entries = await db
		.select()
		.from(mediaLog)
		.where(and(eq(mediaLog.familyId, family.id), gte(mediaLog.createdAt, weekFrom(family, now))))
		.orderBy(asc(mediaLog.createdAt));
	return withAccount.map((k): MediaAccount => {
		const mine = entries.filter((e) => e.memberId === k.id);
		const run = mine.find((e) => e.kind === 'use' && e.endsAt && e.endsAt > now);
		return {
			memberId: k.id,
			week: k.week ?? 0,
			balance: mediaBalance(k.week ?? 0, mine),
			running: run?.endsAt
				? { id: run.id, endsAt: run.endsAt.toISOString(), minutes: -run.minutes }
				: null,
			recent: mine
				.slice(-6)
				.reverse()
				.map((e) => ({
					minutes: e.minutes,
					kind: e.kind,
					note: e.note,
					at: e.createdAt.toISOString()
				}))
		};
	});
}

async function enabledFamily(familyId: string) {
	const [fam] = await db.select().from(families).where(eq(families.id, familyId));
	if (!fam?.mediaTime) throw new FormError('Das Medienzeit-Konto ist ausgeschaltet.');
	return fam;
}

/** Sanduhr starten: die Minuten gehen gleich vom Konto ab */
export async function startMedia(familyId: string, who: Who, memberId: string, minutes: number) {
	const fam = await enabledFamily(familyId);
	if (who.role !== 'parent' && who.id !== memberId)
		throw new FormError('Das ist nicht dein Konto.');
	if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240) {
		throw new FormError('Bitte 1 bis 240 Minuten.');
	}
	const account = (await mediaAccounts(fam)).find((a) => a.memberId === memberId);
	if (!account) throw new FormError('Für dieses Kind gibt es kein Medienzeit-Konto.');
	if (account.running) throw new FormError('Die Sanduhr läuft schon.');
	if (minutes > account.balance) {
		throw new FormError(`Diese Woche sind nur noch ${minutesText(account.balance)} übrig.`);
	}
	await db.insert(mediaLog).values({
		familyId,
		memberId,
		minutes: -minutes,
		kind: 'use',
		note: '⏳ Sanduhr',
		byMemberId: who.id,
		endsAt: new Date(Date.now() + minutes * 60_000)
	});
	publish(familyId, 'chores');
	return { minutes, left: account.balance - minutes };
}

/** Sanduhr vorzeitig anhalten: angefangene Minuten zählen, der Rest geht zurück aufs Konto */
export async function stopMedia(familyId: string, who: Who, memberId: string, now = new Date()) {
	const fam = await enabledFamily(familyId);
	if (who.role !== 'parent' && who.id !== memberId)
		throw new FormError('Das ist nicht dein Konto.');
	const account = (await mediaAccounts(fam, now)).find((a) => a.memberId === memberId);
	if (!account?.running) return 0;
	const left = Math.floor((Date.parse(account.running.endsAt) - now.getTime()) / 60_000);
	const used = account.running.minutes - Math.max(0, left);
	await db
		.update(mediaLog)
		.set({ minutes: -used, endsAt: now })
		.where(eq(mediaLog.id, account.running.id));
	publish(familyId, 'chores');
	return Math.max(0, left);
}

/** Eltern: Minuten dazugeben oder abziehen */
export async function adjustMedia(familyId: string, parent: Who, memberId: string, form: FormData) {
	await enabledFamily(familyId);
	if (parent.role !== 'parent') throw new FormError('Das dürfen nur Eltern.');
	if (!(await child(familyId, memberId))) throw new FormError('Kind nicht gefunden.');
	const minutes = Number(raw(form, 'minutes'));
	if (!Number.isInteger(minutes) || minutes === 0 || Math.abs(minutes) > MEDIA_ENTRY_MAX) {
		throw new FormError(`Minuten: ganze Zahl, höchstens ${MEDIA_ENTRY_MAX}.`, 'minutes');
	}
	await db.insert(mediaLog).values({
		familyId,
		memberId,
		minutes,
		kind: 'adjust',
		note: raw(form, 'note').trim().slice(0, 80) || (minutes > 0 ? 'Extra' : 'Abzug'),
		byMemberId: parent.id
	});
	publish(familyId, 'chores');
}

/** Einstellungen: Konto an/aus, Minuten je Woche je Kind (leer: kein Konto) */
export async function saveMediaSettings(familyId: string, form: FormData) {
	await db
		.update(families)
		.set({ mediaTime: form.has('mediaTime') })
		.where(eq(families.id, familyId));
	const kids = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.familyId, familyId), eq(members.role, 'child')));
	for (const k of kids) {
		const name = `week:${k.id}`;
		if (!form.has(name)) continue;
		const text = raw(form, name).trim();
		const week = text === '' ? null : Number(text);
		if (week !== null && (!Number.isInteger(week) || week < 0 || week > MEDIA_WEEK_MAX)) {
			throw new FormError(`Minuten je Woche: 0 bis ${MEDIA_WEEK_MAX}.`, name);
		}
		await db.update(members).set({ mediaWeekMinutes: week }).where(eq(members.id, k.id));
	}
	publish(familyId, 'chores');
	publish(familyId, 'members');
}
