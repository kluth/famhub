import { and, asc, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { db } from './db';
import { biometricSamples, members, recognitionLog, type Family } from './db/schema';
import {
	MAX_SAMPLES,
	DRIFT_DAYS,
	MIN_SAMPLES,
	bestProbe,
	correctionProbe,
	CORRECTION_MS,
	identify,
	recognitionNotes,
	shouldRefresh,
	limitsFor,
	parseLevel,
	type BiometricKind,
	type MatchResult,
	type Profile,
	type RecognitionEntry,
	type RecognitionNote,
	type SampleState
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

export type RecognitionSource = 'login' | 'watch' | 'speech';

/** Verkleidungstag: das Gesicht meldet niemanden an und begrüßt niemanden */
export function disguised(family: Pick<Family, 'disguiseUntil'>, now = new Date()): boolean {
	return !!family.disguiseUntil && family.disguiseUntil > now;
}

/**
 * Wer ist das? `only`: nur prüfen, ob es diese Person ist. Jeder Versuch mit einer
 * (vermuteten) Person landet im Trefferprotokoll; ein sehr sicherer Treffer wird höchstens
 * einmal pro Woche als neue Aufnahme gelernt – so wächst die Erkennung mit den Kindern mit.
 */
export async function recognize(
	family: Family,
	kind: BiometricKind,
	probes: number[][],
	only?: string,
	source: RecognitionSource = 'login'
): Promise<MatchResult> {
	const limits = limitsFor(kind, levelOf(family, kind));
	if (!limits) return { ok: false, reason: 'no-profiles', score: 0 };
	// Wer die Erkennung selbst pausiert hat (P18), wird nicht erkannt und nicht begrüßt
	const paused = (
		await db
			.select({ id: members.id })
			.from(members)
			.where(and(eq(members.familyId, family.id), eq(members.recognitionPaused, true)))
	).map((r) => r.id);
	const all = (await profiles(family.id, kind)).filter((p) => !paused.includes(p.memberId));
	const result = identify(probes, all, limits, only);
	const memberId = result.ok ? result.memberId : (result.candidate ?? null);
	// Kamera-Dauerbetrieb: Fremde und leere Bilder nicht protokollieren
	if (!memberId && source === 'watch') return result;
	if (result.ok || result.reason === 'unsure' || result.reason === 'unknown') {
		let learned = false;
		try {
			if (result.ok) {
				const samples = all.find((p) => p.memberId === result.memberId)?.samples ?? [];
				const now = new Date();
				if (shouldRefresh(result, limits, await newestSample(result.memberId, kind), now)) {
					const probe = bestProbe(probes, samples);
					if (probe) learned = (await addSamples(family.id, result.memberId, kind, [probe])) > 0;
				}
			}
			await db.insert(recognitionLog).values({
				familyId: family.id,
				memberId,
				kind,
				source,
				outcome: result.ok ? 'ok' : result.reason,
				score: Math.round(result.score * 1000) / 1000,
				learned
			});
		} catch (e) {
			console.warn('Trefferprotokoll nicht gespeichert', e);
		}
	}
	return result;
}

async function newestSample(memberId: string, kind: BiometricKind): Promise<Date | null> {
	const [row] = await db
		.select({ at: biometricSamples.createdAt })
		.from(biometricSamples)
		.where(
			and(
				eq(biometricSamples.memberId, memberId),
				eq(biometricSamples.kind, kind),
				eq(biometricSamples.model, MODELS[kind])
			)
		)
		.orderBy(desc(biometricSamples.createdAt))
		.limit(1);
	return row?.at ?? null;
}

/** Aufnahmen je Person und Art: aktuelle, veraltete (anderes Modell), jüngste */
export async function sampleStates(familyId: string): Promise<SampleState[]> {
	const rows = await db
		.select({
			memberId: biometricSamples.memberId,
			kind: biometricSamples.kind,
			model: biometricSamples.model,
			count: sql<number>`count(*)::int`,
			newest: sql<string>`max(${biometricSamples.createdAt})`
		})
		.from(biometricSamples)
		.where(eq(biometricSamples.familyId, familyId))
		.groupBy(biometricSamples.memberId, biometricSamples.kind, biometricSamples.model);
	const out = new Map<string, SampleState>();
	for (const r of rows) {
		if (r.kind !== 'face' && r.kind !== 'voice') continue;
		const key = `${r.memberId}:${r.kind}`;
		const state = out.get(key) ?? {
			memberId: r.memberId,
			kind: r.kind,
			count: 0,
			outdated: 0,
			newest: null
		};
		if (r.model === MODELS[r.kind]) {
			state.count += r.count;
			state.newest = new Date(r.newest);
		} else {
			state.outdated += r.count;
		}
		out.set(key, state);
	}
	return [...out.values()];
}

/** Treffer der letzten Wochen (für die Drift-Warnung) */
async function recentHits(familyId: string, now: Date): Promise<RecognitionEntry[]> {
	const since = new Date(now.getTime() - DRIFT_DAYS * 86_400_000);
	const rows = await db
		.select({
			memberId: recognitionLog.memberId,
			kind: recognitionLog.kind,
			outcome: recognitionLog.outcome,
			score: recognitionLog.score,
			at: recognitionLog.createdAt
		})
		.from(recognitionLog)
		.where(and(eq(recognitionLog.familyId, familyId), gte(recognitionLog.createdAt, since)));
	return rows
		.filter((r) => (r.kind === 'face' || r.kind === 'voice') && r.outcome !== 'corrected')
		.map((r) => ({
			memberId: r.memberId,
			kind: r.kind as BiometricKind,
			ok: r.outcome === 'ok',
			score: r.score,
			at: r.at
		}));
}

/** Hinweise „bitte neu einlernen“ für die Familie */
export async function recognitionHealth(
	family: Family,
	now = new Date()
): Promise<RecognitionNote[]> {
	const [hits, states] = await Promise.all([recentHits(family.id, now), sampleStates(family.id)]);
	return recognitionNotes(hits, states, (kind) => limitsFor(kind, levelOf(family, kind)), now);
}

/** Übersicht je Person: Versuche, erkannt, zuletzt gelernt (letzte 30 Tage) */
export async function recognitionSummary(familyId: string, now = new Date()) {
	const since = new Date(now.getTime() - DRIFT_DAYS * 86_400_000);
	return db
		.select({
			memberId: recognitionLog.memberId,
			kind: recognitionLog.kind,
			tries: sql<number>`count(*) filter (where ${recognitionLog.outcome} <> 'corrected')::int`,
			ok: sql<number>`count(*) filter (where ${recognitionLog.outcome} = 'ok')::int`,
			learned: sql<number>`count(*) filter (where ${recognitionLog.learned})::int`,
			avg: sql<
				number | null
			>`round(avg(${recognitionLog.score}) filter (where ${recognitionLog.outcome} = 'ok')::numeric, 2)::float`
		})
		.from(recognitionLog)
		.where(and(eq(recognitionLog.familyId, familyId), gte(recognitionLog.createdAt, since)))
		.groupBy(recognitionLog.memberId, recognitionLog.kind);
}

/** Protokoll älter als 90 Tage löschen */
export async function pruneRecognitionLog(now = new Date()) {
	await db
		.delete(recognitionLog)
		.where(lt(recognitionLog.createdAt, new Date(now.getTime() - 90 * 86_400_000)));
}

/* ---------- Aus Korrekturen lernen ---------- */

/** Letzter fehlgeschlagener Gesichtsversuch je Tablet (nur im Speicher, kurz) */
const misses = new Map<string, { probes: number[][]; at: number }>();

/** Gesicht nicht erkannt: Merkmale kurz merken, falls gleich die PIN folgt */
export function rememberMiss(deviceId: string, probes: number[][], now = Date.now()) {
	for (const [id, m] of misses) if (now - m.at > CORRECTION_MS) misses.delete(id);
	if (probes.length) misses.set(deviceId, { probes, at: now });
}

/**
 * Nach der PIN-Anmeldung: War kurz davor das Gesicht nicht erkannt worden, lernt das Tablet
 * eine passende Aufnahme dazu. Gibt zurück, ob gelernt wurde.
 */
export async function learnFromPin(
	family: Family,
	deviceId: string,
	memberId: string,
	now = Date.now()
): Promise<boolean> {
	const miss = misses.get(deviceId);
	misses.delete(deviceId);
	if (!miss || now - miss.at > CORRECTION_MS) return false;
	const limits = limitsFor('face', levelOf(family, 'face'));
	if (!limits) return false;
	const probe = correctionProbe(miss.probes, await profiles(family.id, 'face'), memberId, limits);
	if (!probe) return false;
	const learned = (await addSamples(family.id, memberId, 'face', [probe])) > 0;
	try {
		await db.insert(recognitionLog).values({
			familyId: family.id,
			memberId,
			kind: 'face',
			source: 'login',
			outcome: 'corrected',
			score: 0,
			learned
		});
	} catch (e) {
		console.warn('Trefferprotokoll nicht gespeichert', e);
	}
	return learned;
}
