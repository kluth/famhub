/**
 * KI-Status je Familie: zählt Anfragen, Fehler und Kosten je Monat, merkt sich den letzten
 * Fehler und hält die Monatsgrenze ein. Schreibfehler hier dürfen nie eine Anfrage scheitern
 * lassen – sie werden nur protokolliert.
 */
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { aiUsage, families } from '../db/schema.js';
import { capReached, costMicros, usageMonth, type AiUsageTokens } from '#lib/ai-cost.js';

export type AiOutcome =
	{ ok: true; model?: string; usage?: AiUsageTokens | null } | { ok: false; error: string };

export async function recordAi(familyId: string, outcome: AiOutcome, now = new Date()) {
	try {
		const month = usageMonth(now);
		const cost =
			outcome.ok && outcome.model && outcome.usage ? costMicros(outcome.model, outcome.usage) : 0;
		const input = outcome.ok ? (outcome.usage?.input_tokens ?? 0) : 0;
		const output = outcome.ok ? (outcome.usage?.output_tokens ?? 0) : 0;
		const failed = outcome.ok ? 0 : 1;
		await db
			.insert(aiUsage)
			.values({
				familyId,
				month,
				calls: 1,
				failures: failed,
				inputTokens: input,
				outputTokens: output,
				costMicros: cost
			})
			.onConflictDoUpdate({
				target: [aiUsage.familyId, aiUsage.month],
				set: {
					calls: sql`${aiUsage.calls} + 1`,
					failures: sql`${aiUsage.failures} + ${failed}`,
					inputTokens: sql`${aiUsage.inputTokens} + ${input}`,
					outputTokens: sql`${aiUsage.outputTokens} + ${output}`,
					costMicros: sql`${aiUsage.costMicros} + ${cost}`
				}
			});
		await db
			.update(families)
			.set(
				outcome.ok
					? { aiLastOkAt: now }
					: { aiLastError: outcome.error.slice(0, 300), aiLastErrorAt: now }
			)
			.where(eq(families.id, familyId));
	} catch (e) {
		console.warn('KI-Status nicht gespeichert', e);
	}
}

/** Kosten dieses Monats in Millionstel-Dollar */
export async function monthCost(familyId: string, now = new Date()): Promise<number> {
	const [row] = await db
		.select({ cost: aiUsage.costMicros })
		.from(aiUsage)
		.where(and(eq(aiUsage.familyId, familyId), eq(aiUsage.month, usageMonth(now))));
	return row?.cost ?? 0;
}

/** Ist die Monatsgrenze erreicht? Dann bleibt die KI bis zum nächsten Monat aus. */
export async function aiBudgetReached(
	family: { id: string; aiMonthlyCapCents: number | null },
	now = new Date()
): Promise<boolean> {
	if (!family.aiMonthlyCapCents) return false;
	return capReached(await monthCost(family.id, now), family.aiMonthlyCapCents);
}

export async function setModelProblem(familyId: string, text: string | null) {
	await db
		.update(families)
		.set({ aiModelProblem: text })
		.where(eq(families.id, familyId))
		.catch((e: unknown) => console.warn('KI-Status nicht gespeichert', e));
}

export type AiStatus = {
	month: string;
	calls: number;
	failures: number;
	costMicros: number;
	capCents: number | null;
	capReached: boolean;
	lastOkAt: Date | null;
	lastError: string | null;
	lastErrorAt: Date | null;
	modelProblem: string | null;
	claudeTokenAt: Date | null;
};

export async function aiStatus(
	family: Pick<
		typeof families.$inferSelect,
		| 'id'
		| 'aiMonthlyCapCents'
		| 'aiLastOkAt'
		| 'aiLastError'
		| 'aiLastErrorAt'
		| 'aiModelProblem'
		| 'aiClaudeTokenAt'
	>,
	now = new Date()
): Promise<AiStatus> {
	const month = usageMonth(now);
	const [row] = await db
		.select()
		.from(aiUsage)
		.where(and(eq(aiUsage.familyId, family.id), eq(aiUsage.month, month)));
	const cost = row?.costMicros ?? 0;
	return {
		month,
		calls: row?.calls ?? 0,
		failures: row?.failures ?? 0,
		costMicros: cost,
		capCents: family.aiMonthlyCapCents,
		capReached: capReached(cost, family.aiMonthlyCapCents),
		lastOkAt: family.aiLastOkAt,
		lastError: family.aiLastError,
		lastErrorAt: family.aiLastErrorAt,
		modelProblem: family.aiModelProblem,
		claudeTokenAt: family.aiClaudeTokenAt
	};
}
