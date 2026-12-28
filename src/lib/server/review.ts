/**
 * Durchsicht (P15): Alters-Check zum Geburtstag und monatlicher Aufräum-Assistent.
 * Behalten/erledigt merkt sich FamHub im notice_log, damit nichts doppelt gefragt wird.
 */
import { and, desc, eq, gte, isNull, like, max, ne } from 'drizzle-orm';
import { DAILY_NOTICE_HOUR } from '$app/env/private';
import { db } from './db/index.js';
import {
	choreCompletions,
	chores,
	families,
	familyRules,
	members,
	noticeLog,
	redemptions,
	rewards,
	type Family
} from './db/schema.js';
import { archiveChore, archiveReward } from './chores.js';
import { retireRule, reviewedRule } from './rules.js';
import { notify } from './notify.js';
import { publish } from './events.js';
import { todayFor } from './today.js';
import { FormError } from './validation.js';
import { addDays } from '#lib/chores/schedule.js';
import { hourIn } from '#lib/time.js';
import {
	STALE_DAYS,
	ageSuggestions,
	birthdayWindow,
	staleItems,
	type AgeSuggestion,
	type StaleCandidate
} from '#lib/review.js';

const UUID = /^[0-9a-f-]{36}$/i;
const localDay = (d: Date, timeZone: string) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone }).format(d);

export type AgeCheck = {
	memberId: string;
	displayName: string;
	age: number;
	day: string;
	suggestions: AgeSuggestion[];
};

async function ageChecks(family: Pick<Family, 'id'>, today: string): Promise<AgeCheck[]> {
	const [kids, done] = await Promise.all([
		db
			.select()
			.from(members)
			.where(and(eq(members.familyId, family.id), eq(members.role, 'child'))),
		db
			.select({ key: noticeLog.key })
			.from(noticeLog)
			.where(and(eq(noticeLog.familyId, family.id), like(noticeLog.key, 'agecheck-done:%')))
	]);
	const doneKeys = new Set(done.map((d) => d.key));
	const out: AgeCheck[] = [];
	for (const kid of kids) {
		const window = birthdayWindow(kid.birthday, today);
		if (!window || doneKeys.has(`agecheck-done:${kid.id}:${window.age}`)) continue;
		const suggestions = ageSuggestions(
			{
				displayName: kid.displayName,
				birthday: kid.birthday,
				bedtime: kid.bedtime,
				voiceByName: kid.voiceByName,
				beliefs: kid.beliefs,
				hasAccount: !!kid.userId
			},
			window.age
		);
		if (suggestions.length)
			out.push({ memberId: kid.id, displayName: kid.displayName, ...window, suggestions });
	}
	return out;
}

async function staleFor(family: Pick<Family, 'id' | 'timezone'>, today: string) {
	const since = addDays(today, -STALE_DAYS);
	const [choreRows, rewardRows, ruleRows, kept] = await Promise.all([
		db
			.select({
				id: chores.id,
				title: chores.title,
				createdAt: chores.createdAt,
				last: max(choreCompletions.doneOn)
			})
			.from(chores)
			.leftJoin(choreCompletions, eq(choreCompletions.choreId, chores.id))
			.where(
				and(
					eq(chores.familyId, family.id),
					isNull(chores.archivedAt),
					ne(chores.recurrence, 'once')
				)
			)
			.groupBy(chores.id),
		db
			.select({
				id: rewards.id,
				title: rewards.title,
				createdAt: rewards.createdAt,
				last: max(redemptions.createdAt)
			})
			.from(rewards)
			.leftJoin(redemptions, eq(redemptions.rewardId, rewards.id))
			.where(and(eq(rewards.familyId, family.id), isNull(rewards.archivedAt)))
			.groupBy(rewards.id),
		db
			.select({ id: familyRules.id, title: familyRules.text, reviewOn: familyRules.reviewOn })
			.from(familyRules)
			.where(and(eq(familyRules.familyId, family.id), eq(familyRules.status, 'active'))),
		db
			.select({ key: noticeLog.key })
			.from(noticeLog)
			.where(
				and(
					eq(noticeLog.familyId, family.id),
					like(noticeLog.key, 'review-keep:%'),
					gte(noticeLog.createdAt, new Date(`${since}T00:00:00Z`))
				)
			)
	]);
	const tz = family.timezone;
	return staleItems(
		today,
		[
			...choreRows.map((c) => ({
				kind: 'chore' as const,
				id: c.id,
				title: c.title,
				created: localDay(c.createdAt, tz),
				lastUsed: c.last
			})),
			...rewardRows.map((r) => ({
				kind: 'reward' as const,
				id: r.id,
				title: r.title,
				created: localDay(r.createdAt, tz),
				lastUsed: r.last ? localDay(new Date(r.last), tz) : null
			})),
			...ruleRows.map((r) => ({
				kind: 'rule' as const,
				id: r.id,
				title: r.title.slice(0, 60),
				created: today,
				lastUsed: null,
				reviewOn: r.reviewOn
			}))
		],
		new Set(kept.map((k) => k.key.slice('review-keep:'.length)))
	);
}

export async function reviewFor(family: Pick<Family, 'id' | 'timezone'>, today: string) {
	const [ages, stale] = await Promise.all([ageChecks(family, today), staleFor(family, today)]);
	return { ages, stale };
}

/** Behalten: acht Wochen Ruhe – bei Regeln eine neue Wiedervorlage in einem halben Jahr */
export async function keepItem(
	family: Pick<Family, 'id'>,
	today: string,
	kind: StaleCandidate['kind'],
	id: string
) {
	if (!UUID.test(id)) throw new FormError('Nicht gefunden.');
	if (kind === 'rule') return reviewedRule(family.id, id, addDays(today, 182));
	const key = `review-keep:${kind}:${id}`;
	await db.delete(noticeLog).where(and(eq(noticeLog.familyId, family.id), eq(noticeLog.key, key)));
	await db.insert(noticeLog).values({ familyId: family.id, key });
	publish(family.id, 'chores');
}

export async function archiveItem(
	family: Pick<Family, 'id'>,
	kind: StaleCandidate['kind'],
	id: string
) {
	if (!UUID.test(id)) throw new FormError('Nicht gefunden.');
	if (kind === 'chore') return archiveChore(family.id, id);
	if (kind === 'reward') return archiveReward(family.id, id);
	return retireRule(family.id, id);
}

/** Vorschlag übernehmen (Schlafenszeit, Abhaken mit Namen) */
export async function applyAgeSuggestion(
	family: Pick<Family, 'id' | 'timezone'>,
	today: string,
	memberId: string,
	key: string
) {
	const check = (await ageChecks(family, today)).find((c) => c.memberId === memberId);
	const suggestion = check?.suggestions.find((s) => s.key === key);
	if (!check || !suggestion) throw new FormError('Dieser Vorschlag gilt nicht mehr.');
	if (key === 'bedtime' && suggestion.value) {
		await db.update(members).set({ bedtime: suggestion.value }).where(eq(members.id, memberId));
	} else if (key === 'voice') {
		await db.update(members).set({ voiceByName: true }).where(eq(members.id, memberId));
	} else {
		throw new FormError('Das bitte an der passenden Stelle ändern.');
	}
	publish(family.id, 'members');
}

/** Alters-Check gesehen: für dieses Alter nicht mehr zeigen */
export async function finishAgeCheck(
	family: Pick<Family, 'id' | 'timezone'>,
	today: string,
	memberId: string
) {
	const check = (await ageChecks(family, today)).find((c) => c.memberId === memberId);
	if (!check) return;
	await db
		.insert(noticeLog)
		.values({ familyId: family.id, key: `agecheck-done:${memberId}:${check.age}` })
		.onConflictDoNothing();
	publish(family.id, 'members');
}

/**
 * Abends: Alters-Check einmal je Kind und Alter; Aufräum-Vorschläge einmal im Monat
 * (in der ersten Woche).
 */
export async function sendReviewNotices(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone })
		.from(families)
		.where(isNull(families.disabledAt))
		.orderBy(desc(families.createdAt));
	let sent = 0;
	for (const family of list) {
		if (hourIn(now, family.timezone) < DAILY_NOTICE_HOUR) continue;
		const today = todayFor(family, now);
		const { ages, stale } = await reviewFor(family, today);
		for (const check of ages) {
			const [fresh] = await db
				.insert(noticeLog)
				.values({ familyId: family.id, key: `agecheck:${check.memberId}:${check.age}` })
				.onConflictDoNothing()
				.returning();
			if (!fresh) continue;
			sent++;
			notify(
				{ familyId: family.id, onlyParents: true },
				{
					kind: 'family',
					title: `🎂 ${check.displayName} wird ${check.age}`,
					body: `${check.suggestions.length === 1 ? 'Ein Vorschlag' : `${check.suggestions.length} Vorschläge`}, was mitwachsen könnte: ${check.suggestions[0].text}`,
					url: '/app/durchsicht',
					tag: `agecheck-${check.memberId}`
				}
			);
		}
		if (Number(today.slice(8, 10)) > 7 || !stale.length) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: family.id, key: `review:${today.slice(0, 7)}` })
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		sent++;
		notify(
			{ familyId: family.id, onlyParents: true },
			{
				kind: 'family',
				title: '🧹 Monatliche Durchsicht',
				body: `${stale.length} ${stale.length === 1 ? 'Eintrag greift' : 'Einträge greifen'} seit Wochen nicht mehr, z. B. „${stale[0].title}“. Archivieren oder behalten?`,
				url: '/app/durchsicht',
				tag: 'review'
			}
		);
	}
	return sent;
}
