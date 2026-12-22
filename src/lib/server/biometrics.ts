import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './db';
import { biometricSamples, type Family } from './db/schema';
import {
	MAX_SAMPLES,
	MIN_SAMPLES,
	identify,
	limitsFor,
	parseLevel,
	type BiometricKind,
	type MatchResult,
	type Profile
} from '#lib/biometrics.js';

/** Kennung der Modelle – passt ein gespeicherter Vektor nicht dazu, wird er ignoriert. */
export const MODELS: Record<BiometricKind, string> = {
	face: 'human-faceres-3',
	voice: 'wespeaker-resnet34'
};

export function levelOf(family: Family, kind: BiometricKind) {
	return parseLevel(kind === 'face' ? family.faceLevel : family.voiceIdLevel);
}

/** Gespeicherte Vektoren der Familie, je Person gruppiert. */
export async function profiles(familyId: string, kind: BiometricKind): Promise<Profile[]> {
	const rows = await db
		.select({ memberId: biometricSamples.memberId, vector: biometricSamples.vector })
		.from(biometricSamples)
		.where(
			and(
				eq(biometricSamples.familyId, familyId),
				eq(biometricSamples.kind, kind),
				eq(biometricSamples.model, MODELS[kind])
			)
		);
	const byMember = new Map<string, number[][]>();
	for (const r of rows) {
		const list = byMember.get(r.memberId) ?? [];
		list.push(r.vector);
		byMember.set(r.memberId, list);
	}
	return [...byMember].map(([memberId, samples]) => ({ memberId, samples }));
}

/** Anzahl der Aufnahmen je Person und Art. */
export async function sampleCounts(
	familyId: string
): Promise<Record<string, { face: number; voice: number }>> {
	const rows = await db
		.select({
			memberId: biometricSamples.memberId,
			kind: biometricSamples.kind,
			count: sql<number>`count(*)::int`
		})
		.from(biometricSamples)
		.where(
			and(
				eq(biometricSamples.familyId, familyId),
				inArray(biometricSamples.model, Object.values(MODELS))
			)
		)
		.groupBy(biometricSamples.memberId, biometricSamples.kind);
	const out: Record<string, { face: number; voice: number }> = {};
	for (const r of rows) {
		out[r.memberId] ??= { face: 0, voice: 0 };
		if (r.kind === 'face' || r.kind === 'voice') out[r.memberId][r.kind] = r.count;
	}
	return out;
}

/** Wer kann sich am Tablet so anmelden? (Familie hat es an, genug Aufnahmen) */
export async function readyMembers(family: Family, kind: BiometricKind): Promise<string[]> {
	if (levelOf(family, kind) === 'off') return [];
	const counts = await sampleCounts(family.id);
	return Object.entries(counts)
		.filter(([, c]) => c[kind] >= MIN_SAMPLES)
		.map(([id]) => id);
}

/** Neue Aufnahmen speichern; über MAX_SAMPLES fallen die ältesten weg. */
export async function addSamples(
	familyId: string,
	memberId: string,
	kind: BiometricKind,
	vectors: number[][]
) {
	if (vectors.length === 0) return 0;
	await db.transaction(async (tx) => {
		await tx
			.insert(biometricSamples)
			.values(vectors.map((vector) => ({ familyId, memberId, kind, vector, model: MODELS[kind] })));
		const rows = await tx
			.select({ id: biometricSamples.id })
			.from(biometricSamples)
			.where(and(eq(biometricSamples.memberId, memberId), eq(biometricSamples.kind, kind)))
			.orderBy(asc(biometricSamples.createdAt), asc(biometricSamples.id));
		const excess = rows.length - MAX_SAMPLES;
		if (excess > 0) {
			await tx.delete(biometricSamples).where(
				inArray(
					biometricSamples.id,
					rows.slice(0, excess).map((r) => r.id)
				)
			);
		}
	});
	return vectors.length;
}

export async function clearSamples(familyId: string, memberId: string, kind: BiometricKind) {
	await db
		.delete(biometricSamples)
		.where(
			and(
				eq(biometricSamples.familyId, familyId),
				eq(biometricSamples.memberId, memberId),
				eq(biometricSamples.kind, kind)
			)
		);
}

/** Wer ist das? `only`: nur prüfen, ob es diese Person ist. */
export async function recognize(
	family: Family,
	kind: BiometricKind,
	probes: number[][],
	only?: string
): Promise<MatchResult> {
	const limits = limitsFor(kind, levelOf(family, kind));
	if (!limits) return { ok: false, reason: 'no-profiles', score: 0 };
	return identify(probes, await profiles(family.id, kind), limits, only);
}
