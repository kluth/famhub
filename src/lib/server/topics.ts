/**
 * „Themen, die … beschäftigen“ (P13): Wissensfragen eines Kindes merken – nur wenn die Eltern
 * es für das Kind eingeschaltet haben. Nach acht Wochen wird aufgeräumt.
 */
import { and, desc, eq, gte, lt } from 'drizzle-orm';
import { db } from './db/index.js';
import { childQuestions, members, type Member } from './db/schema.js';
import { FormError } from './validation.js';
import { KEEP_DAYS, QUESTION_MAX, REVIEW_DAYS } from '#lib/topics.js';

const DAY = 86_400_000;

/** Frage merken, falls für dieses Kind eingeschaltet */
export async function rememberQuestion(
	member: Pick<Member, 'id' | 'familyId' | 'role' | 'topicsEnabled'> | null,
	question: string
) {
	if (!member || member.role !== 'child' || !member.topicsEnabled) return;
	const text = question.trim().replace(/\s+/g, ' ').slice(0, QUESTION_MAX);
	if (!text) return;
	await db
		.insert(childQuestions)
		.values({ familyId: member.familyId, memberId: member.id, question: text });
}

export async function recentQuestions(familyId: string, memberId: string, now = new Date()) {
	return db
		.select({
			id: childQuestions.id,
			question: childQuestions.question,
			askedAt: childQuestions.askedAt
		})
		.from(childQuestions)
		.where(
			and(
				eq(childQuestions.familyId, familyId),
				eq(childQuestions.memberId, memberId),
				gte(childQuestions.askedAt, new Date(now.getTime() - REVIEW_DAYS * DAY))
			)
		)
		.orderBy(desc(childQuestions.askedAt))
		.limit(200);
}

/** Eine Frage löschen: die Eltern oder das Kind selbst */
export async function forgetQuestion(by: Member, id: string) {
	const [row] = await db
		.select()
		.from(childQuestions)
		.where(and(eq(childQuestions.familyId, by.familyId), eq(childQuestions.id, id)));
	if (!row) return;
	if (by.role !== 'parent' && by.id !== row.memberId)
		throw new FormError('Das darf nur das Kind selbst.');
	await db.delete(childQuestions).where(eq(childQuestions.id, row.id));
}

/** Ein- oder ausschalten (nur Eltern); beim Ausschalten wird alles gelöscht */
export async function setTopics(by: Member, memberId: string, on: boolean) {
	if (by.role !== 'parent') throw new FormError('Das dürfen nur die Eltern.');
	const [kid] = await db
		.select()
		.from(members)
		.where(and(eq(members.familyId, by.familyId), eq(members.id, memberId)));
	if (!kid || kid.role !== 'child') throw new FormError('Bitte ein Kind auswählen.');
	await db.update(members).set({ topicsEnabled: on }).where(eq(members.id, kid.id));
	if (!on) await db.delete(childQuestions).where(eq(childQuestions.memberId, kid.id));
}

export async function cleanupQuestions(now = new Date()) {
	await db
		.delete(childQuestions)
		.where(lt(childQuestions.askedAt, new Date(now.getTime() - KEEP_DAYS * DAY)));
}
