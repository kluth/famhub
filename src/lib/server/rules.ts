/** Familien-Regelbuch (P19): Regeln mit Eltern-Daumen, Vorschläge, Wiedervorlage, Strichliste */
import { and, asc, count, desc, eq, gte, inArray } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	familyRules,
	families,
	members,
	noticeLog,
	ruleTallies,
	type Member
} from './db/schema.js';
import { notify } from './notify.js';
import { publish } from './events.js';
import { FormError, str } from './validation.js';
import { todayFor } from './today.js';
import {
	canApprove,
	conflicting,
	dueForReview,
	guessTopic,
	initialStatus,
	isRuleTopic,
	topicLabel,
	weekStart,
	type RuleTopic
} from '#lib/rules.js';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export type RuleInput = {
	topic: RuleTopic;
	text: string;
	memberIds: string[];
	validFrom: string | null;
	reviewOn: string | null;
};

export function parseRuleForm(form: FormData, childIds: string[]): RuleInput {
	const text = str(form, 'text', { optional: true, max: 1000 }).trim();
	if (text.length < 3) throw new FormError('Bitte die Regel aufschreiben.', 'text');
	if (text.length > 300) throw new FormError('Bitte kürzer (höchstens 300 Zeichen).', 'text');
	const rawTopic = str(form, 'topic', { optional: true });
	const topic = isRuleTopic(rawTopic) ? rawTopic : (guessTopic(text) ?? 'sonstiges');
	const day = (key: string) => {
		const v = str(form, key, { optional: true }).trim();
		if (!v) return null;
		if (!DAY.test(v)) throw new FormError('Bitte ein Datum wählen.', key);
		return v;
	};
	return {
		topic,
		text,
		memberIds: form
			.getAll('members')
			.map(String)
			.filter((id) => childIds.includes(id)),
		validFrom: day('validFrom'),
		reviewOn: day('reviewOn')
	};
}

export function listRules(familyId: string) {
	return db
		.select()
		.from(familyRules)
		.where(eq(familyRules.familyId, familyId))
		.orderBy(asc(familyRules.topic), desc(familyRules.createdAt));
}

export type RuleRow = Awaited<ReturnType<typeof listRules>>[number];

async function parentIds(familyId: string) {
	const rows = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.familyId, familyId), eq(members.role, 'parent')));
	return rows.map((r) => r.id);
}

/** Neue Regel oder Vorschlag. Gibt die Regel und gefundene Widersprüche zurück. */
export async function addRule(
	familyId: string,
	author: Pick<Member, 'id' | 'role' | 'displayName'>,
	input: RuleInput,
	opts: { byVoice?: boolean } = {}
) {
	const [existing, parents] = await Promise.all([listRules(familyId), parentIds(familyId)]);
	const conflicts = conflicting(
		{ topic: input.topic, memberIds: input.memberIds, authorId: author.id },
		existing
	);
	const start = initialStatus({
		byParent: author.role === 'parent',
		byVoice: !!opts.byVoice,
		authorId: author.id,
		parentIds: parents,
		conflicts
	});
	const [rule] = await db
		.insert(familyRules)
		.values({ familyId, authorId: author.id, ...input, ...start })
		.returning();
	publish(familyId, 'rules');
	if (rule.status === 'proposed') {
		const conflictText = conflicts.length
			? ` Widerspricht vielleicht: „${conflicts[0].text}“.`
			: '';
		notify(
			{
				familyId,
				onlyParents: true,
				memberIds: rule.waitingFor ? [rule.waitingFor] : undefined,
				exceptMemberId: rule.waitingFor ? null : author.id
			},
			{
				kind: 'family',
				title: `Neue Regel von ${author.displayName}?`,
				body: `${topicLabel(rule.topic)}: „${rule.text}“.${conflictText}`,
				url: '/app/regeln',
				tag: `rule-${rule.id}`,
				actions: [
					{
						action: 'approve',
						title: '👍 Passt',
						post: '/app/regeln?/approve',
						fields: { id: rule.id }
					}
				]
			}
		);
	}
	return { rule, conflicts };
}

export async function approveRule(
	familyId: string,
	id: string,
	member: Pick<Member, 'id' | 'role'>
) {
	const [rule] = await db
		.select()
		.from(familyRules)
		.where(and(eq(familyRules.id, id), eq(familyRules.familyId, familyId)));
	if (!rule) throw new FormError('Diese Regel gibt es nicht mehr.');
	if (!canApprove(rule, member)) throw new FormError('Diese Regel wartet nicht auf dich.');
	// Eine Regel zum selben Thema, für die die neue gilt, löst die alte ab
	const replaced = conflicting(
		{ topic: rule.topic, memberIds: rule.memberIds, authorId: rule.authorId },
		await listRules(familyId)
	).filter((r) => r.id !== rule.id);
	await db.transaction(async (tx) => {
		await tx
			.update(familyRules)
			.set({ status: 'active', approvedBy: member.id, waitingFor: null })
			.where(eq(familyRules.id, id));
		if (replaced.length && rule.waitingFor) {
			await tx
				.update(familyRules)
				.set({ status: 'retired' })
				.where(
					inArray(
						familyRules.id,
						replaced.map((r) => r.id)
					)
				);
		}
	});
	publish(familyId, 'rules');
	return rule;
}

/** Vorschlag ablehnen (Eltern) oder eigenen Vorschlag zurückziehen */
export async function dropProposal(
	familyId: string,
	id: string,
	member: Pick<Member, 'id' | 'role'>
) {
	const [rule] = await db
		.select()
		.from(familyRules)
		.where(and(eq(familyRules.id, id), eq(familyRules.familyId, familyId)));
	if (!rule || rule.status !== 'proposed') return;
	if (member.role !== 'parent' && rule.authorId !== member.id) {
		throw new FormError('Nur Mama, Papa oder wer es vorgeschlagen hat.');
	}
	await db.delete(familyRules).where(eq(familyRules.id, id));
	publish(familyId, 'rules');
}

export async function retireRule(familyId: string, id: string) {
	await db
		.update(familyRules)
		.set({ status: 'retired' })
		.where(and(eq(familyRules.id, id), eq(familyRules.familyId, familyId)));
	publish(familyId, 'rules');
}

/** Wiedervorlage verschieben (Eltern haben geprüft) */
export async function reviewedRule(familyId: string, id: string, next: string | null) {
	await db
		.update(familyRules)
		.set({ reviewOn: next })
		.where(and(eq(familyRules.id, id), eq(familyRules.familyId, familyId)));
	publish(familyId, 'rules');
}

// ── Strichliste ─────────────────────────────────────────────────────────────

export async function addTally(
	familyId: string,
	memberId: string,
	label: string,
	day: string,
	by: string | null
): Promise<{ id: string; count: number }> {
	const [added] = await db
		.insert(ruleTallies)
		.values({ familyId, memberId, label, day, createdBy: by })
		.returning({ id: ruleTallies.id });
	publish(familyId, 'rules');
	const [row] = await db
		.select({ n: count() })
		.from(ruleTallies)
		.where(
			and(
				eq(ruleTallies.familyId, familyId),
				eq(ruleTallies.memberId, memberId),
				eq(ruleTallies.label, label),
				gte(ruleTallies.day, weekStart(day))
			)
		);
	return { id: added.id, count: row.n };
}

/** Strichliste dieser Woche je Kind und Sache */
export async function talliesThisWeek(familyId: string, today: string) {
	return db
		.select({
			id: ruleTallies.id,
			memberId: ruleTallies.memberId,
			label: ruleTallies.label,
			day: ruleTallies.day
		})
		.from(ruleTallies)
		.where(and(eq(ruleTallies.familyId, familyId), gte(ruleTallies.day, weekStart(today))))
		.orderBy(asc(ruleTallies.day));
}

export async function removeTally(familyId: string, id: string) {
	await db
		.delete(ruleTallies)
		.where(and(eq(ruleTallies.id, id), eq(ruleTallies.familyId, familyId)));
	publish(familyId, 'rules');
}

// ── Wiedervorlage ───────────────────────────────────────────────────────────

/** Täglich: Regeln, die wieder angeschaut werden sollen, einmal an die Eltern */
export async function sendRuleReviews(now = new Date()) {
	const list = await db.select().from(families);
	for (const family of list) {
		if (family.disabledAt) continue;
		const today = todayFor(family, now);
		const due = dueForReview(await listRules(family.id), today);
		for (const rule of due) {
			const [fresh] = await db
				.insert(noticeLog)
				.values({ familyId: family.id, key: `rule-review:${rule.id}:${rule.reviewOn}` })
				.onConflictDoNothing()
				.returning();
			if (!fresh) continue;
			notify(
				{ familyId: family.id, onlyParents: true },
				{
					kind: 'family',
					title: 'Regel wieder anschauen?',
					body: `${topicLabel(rule.topic)}: „${rule.text}“ – passt das noch?`,
					url: '/app/regeln',
					tag: `rule-review-${rule.id}`
				}
			);
		}
	}
}
