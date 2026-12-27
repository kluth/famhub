/**
 * Daumen hoch/runter am Tablet (P5): bewertet die letzte Antwort. Witze, die nicht ankamen,
 * erzählt das Tablet nicht wieder; die KI bekommt sie als „so lieber nicht“ mit.
 */
import { and, desc, eq, gt } from 'drizzle-orm';
import { db } from './db/index.js';
import { ratings } from './db/schema.js';

/** So lange zählen Bewertungen */
const KEEP_DAYS = 180;
const MAX_TEXT = 400;

export async function addRating(input: {
	familyId: string;
	memberId: string | null;
	subject: string;
	answer: string;
	value: 1 | -1;
}) {
	await db.insert(ratings).values({
		familyId: input.familyId,
		memberId: input.memberId,
		subject: input.subject.slice(0, MAX_TEXT),
		answer: input.answer.slice(0, MAX_TEXT),
		value: input.value
	});
}

/** Antworten, die zuletzt mit Daumen runter bewertet wurden (neueste zuerst) */
export async function dislikedAnswers(familyId: string, limit = 10): Promise<string[]> {
	const since = new Date(Date.now() - KEEP_DAYS * 86_400_000);
	const rows = await db
		.select({ answer: ratings.answer })
		.from(ratings)
		.where(and(eq(ratings.familyId, familyId), eq(ratings.value, -1), gt(ratings.createdAt, since)))
		.orderBy(desc(ratings.createdAt))
		.limit(limit);
	return rows.map((r) => r.answer);
}

/** Für die Einstellungen: die letzten Bewertungen */
export async function recentRatings(familyId: string, limit = 15) {
	return db
		.select({
			subject: ratings.subject,
			answer: ratings.answer,
			value: ratings.value,
			memberId: ratings.memberId,
			createdAt: ratings.createdAt
		})
		.from(ratings)
		.where(eq(ratings.familyId, familyId))
		.orderBy(desc(ratings.createdAt))
		.limit(limit);
}
