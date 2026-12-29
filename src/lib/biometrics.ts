/**
 * Gesicht und Stimme erkennen: Abgleich von Merkmalsvektoren.
 *
 * Das Tablet (Gesicht) bzw. der Server (Stimme) macht aus einer Aufnahme einen Vektor. Zum
 * Einlernen werden mehrere Vektoren je Person gespeichert. Beim Anmelden zählt für jede Person
 * der Schnitt ihrer besten Treffer – und nur, wenn die beste Person klar vor der zweitbesten
 * liegt (Geschwister sehen sich oft ähnlich).
 */

export type BiometricKind = 'face' | 'voice';

/** Wie streng verglichen wird; „off“ schaltet die Anmeldeart für die Familie ab. */
export type BiometricLevel = 'off' | 'relaxed' | 'normal' | 'strict';
export const BIOMETRIC_LEVELS: BiometricLevel[] = ['off', 'relaxed', 'normal', 'strict'];

export const LEVEL_LABELS: Record<BiometricLevel, string> = {
	off: 'Aus',
	relaxed: 'Locker – erkennt schneller, verwechselt eher',
	normal: 'Normal',
	strict: 'Streng – verwechselt seltener, braucht gutes Licht'
};

/** Kosinus-Ähnlichkeit ab der eine Person als erkannt gilt, und nötiger Abstand zur zweiten */
export const THRESHOLDS: Record<
	BiometricKind,
	Record<Exclude<BiometricLevel, 'off'>, { min: number; margin: number }>
> = {
	// Human/faceres: gleiche Person ~0,65–0,9, verschiedene ~0,3–0,5
	face: {
		relaxed: { min: 0.55, margin: 0.04 },
		normal: { min: 0.6, margin: 0.06 },
		strict: { min: 0.66, margin: 0.08 }
	},
	// WeSpeaker ResNet34: gleiche Person ~0,6–0,85, verschiedene ~0–0,4
	voice: {
		relaxed: { min: 0.45, margin: 0.05 },
		normal: { min: 0.52, margin: 0.07 },
		strict: { min: 0.6, margin: 0.1 }
	}
};

export const VECTOR_SIZE: Record<BiometricKind, number> = { face: 1024, voice: 256 };
/** Ab so vielen Aufnahmen ist die Anmeldeart für eine Person bereit */
export const MIN_SAMPLES = 3;
/** Mehr werden nicht gespeichert – die ältesten fallen weg */
export const MAX_SAMPLES = 15;
/** Beim Anmelden schickt das Tablet so viele Vektoren (mehrere Bilder hintereinander) */
export const MAX_PROBES = 5;
/** Für eine Person zählt der Schnitt ihrer besten k Treffer */
const TOP_K = 3;

export function parseLevel(value: unknown, fallback: BiometricLevel = 'normal'): BiometricLevel {
	return BIOMETRIC_LEVELS.includes(value as BiometricLevel) ? (value as BiometricLevel) : fallback;
}

/** Ist das ein brauchbarer Vektor der erwarteten Länge (nur endliche Zahlen, nicht null)? */
export function isVector(value: unknown, size: number): value is number[] {
	if (!Array.isArray(value) || value.length !== size) return false;
	let norm = 0;
	for (const x of value) {
		if (typeof x !== 'number' || !Number.isFinite(x)) return false;
		norm += x * x;
	}
	return norm > 1e-12;
}

/** Liest eine Liste von Vektoren aus unbekannten Daten (z. B. JSON vom Tablet). */
export function parseVectors(value: unknown, kind: BiometricKind, max = MAX_SAMPLES): number[][] {
	if (!Array.isArray(value)) return [];
	return value.filter((v): v is number[] => isVector(v, VECTOR_SIZE[kind])).slice(0, max);
}

export function cosine(a: readonly number[], b: readonly number[]): number {
	if (a.length !== b.length || a.length === 0) return 0;
	let dot = 0;
	let na = 0;
	let nb = 0;
	for (let i = 0; i < a.length; i++) {
		dot += a[i] * b[i];
		na += a[i] * a[i];
		nb += b[i] * b[i];
	}
	if (na === 0 || nb === 0) return 0;
	return dot / Math.sqrt(na * nb);
}

/**
 * Wie gut passen die Aufnahmen (`probes`) zu den gespeicherten einer Person? Jede Aufnahme
 * wird mit allen gespeicherten verglichen; zählt der Schnitt der besten Treffer.
 */
export function personScore(probes: readonly number[][], samples: readonly number[][]): number {
	const scores: number[] = [];
	for (const p of probes) for (const s of samples) scores.push(cosine(p, s));
	if (scores.length === 0) return 0;
	scores.sort((x, y) => y - x);
	const top = scores.slice(0, TOP_K);
	return top.reduce((sum, x) => sum + x, 0) / top.length;
}

export type Profile = { memberId: string; samples: number[][] };

export type MatchResult =
	| { ok: true; memberId: string; score: number; runnerUp: number }
	| {
			ok: false;
			reason: 'no-profiles' | 'no-probe' | 'unsure' | 'unknown';
			score: number;
			/** Wer am ehesten gemeint war (für das Trefferprotokoll) */
			candidate?: string;
	  };

/**
 * Wer ist das? Nur Personen mit genug Aufnahmen kommen in Frage. Mit `only` wird nur für
 * eine Person geprüft („Bist du Lina?“) – aber auch dann nicht, wenn jemand anders besser passt.
 */
export function identify(
	probes: readonly number[][],
	profiles: readonly Profile[],
	limits: { min: number; margin: number },
	only?: string
): MatchResult {
	const ready = profiles.filter((p) => p.samples.length >= MIN_SAMPLES);
	if (ready.length === 0) return { ok: false, reason: 'no-profiles', score: 0 };
	if (probes.length === 0) return { ok: false, reason: 'no-probe', score: 0 };

	const ranked = ready
		.map((p) => ({ memberId: p.memberId, score: personScore(probes, p.samples) }))
		.sort((a, b) => b.score - a.score);
	const [best, second] = ranked;
	const runnerUp = second?.score ?? 0;

	if (only !== undefined) {
		const target = ranked.find((r) => r.memberId === only);
		if (!target) return { ok: false, reason: 'no-profiles', score: 0 };
		if (target.score < limits.min) {
			return { ok: false, reason: 'unknown', score: target.score, candidate: only };
		}
		// Jemand anders passt (fast) genauso gut → lieber nachfragen
		const rival = ranked.find((r) => r.memberId !== only)?.score ?? 0;
		if (rival > target.score - limits.margin) {
			return { ok: false, reason: 'unsure', score: target.score, candidate: only };
		}
		return { ok: true, memberId: only, score: target.score, runnerUp: rival };
	}

	if (best.score < limits.min) return { ok: false, reason: 'unknown', score: best.score };
	if (best.score - runnerUp < limits.margin) {
		return { ok: false, reason: 'unsure', score: best.score, candidate: best.memberId };
	}
	return { ok: true, memberId: best.memberId, score: best.score, runnerUp };
}

/** Schwellen für eine Anmeldeart; null, wenn sie für die Familie aus ist. */
export function limitsFor(kind: BiometricKind, level: BiometricLevel) {
	return level === 'off' ? null : THRESHOLDS[kind][level];
}

/** Text für das Tablet, wenn niemand erkannt wurde */
export function noMatchText(
	kind: BiometricKind,
	reason: Exclude<MatchResult, { ok: true }>['reason']
) {
	const what = kind === 'face' ? 'dein Gesicht' : 'deine Stimme';
	switch (reason) {
		case 'no-profiles':
			return kind === 'face'
				? 'Hier ist noch kein Gesicht eingelernt.'
				: 'Hier ist noch keine Stimme eingelernt.';
		case 'no-probe':
			return kind === 'face' ? 'Ich sehe kein Gesicht.' : 'Ich habe nichts gehört.';
		case 'unsure':
			return `Ich bin mir nicht sicher, wer du bist. Tippe auf dein Bild.`;
		case 'unknown':
			return `Ich erkenne ${what} nicht. Tippe auf dein Bild.`;
	}
}

/* ---------- Erkennung altert mit: Auffrischen und Drift ---------- */

/** So viel über der Schwelle (und doppelter Abstand zur zweiten Person) gilt ein Treffer als sicher */
export const REFRESH_GAP = 0.08;
/** Höchstens so oft wird eine Person von selbst aufgefrischt */
export const REFRESH_DAYS = 7;
/** Ab so vielen Tagen ohne neue Aufnahme gelten die Aufnahmen als alt */
export const STALE_DAYS = 180;
/** Treffer, die für die Drift-Warnung zählen */
export const DRIFT_WINDOW = 5;
/** Liegt der Schnitt der letzten Treffer so knapp über der Schwelle, wird gewarnt */
export const DRIFT_GAP = 0.04;
/** Nur Treffer aus diesem Zeitraum zählen */
export const DRIFT_DAYS = 30;

const DAY = 24 * 60 * 60 * 1000;

/**
 * Soll ein Treffer als neue Aufnahme gespeichert werden? Nur bei einem sehr sicheren Treffer –
 * so wächst die Erkennung mit (Kindergesichter, Stimmbruch), lernt aber nicht auf eine heisere
 * Stimme oder eine Verkleidung um.
 */
export function shouldRefresh(
	result: MatchResult,
	limits: { min: number; margin: number },
	newestSample: Date | null,
	now: Date
): boolean {
	if (!result.ok) return false;
	if (result.score < limits.min + REFRESH_GAP) return false;
	if (result.score - result.runnerUp < 2 * limits.margin) return false;
	return !newestSample || now.getTime() - newestSample.getTime() >= REFRESH_DAYS * DAY;
}

/** Die Aufnahme, die am besten zu den gespeicherten passt (die wird gelernt) */
export function bestProbe(
	probes: readonly number[][],
	samples: readonly number[][]
): number[] | null {
	let best: number[] | null = null;
	let bestScore = -Infinity;
	for (const p of probes) {
		const score = personScore([p], samples);
		if (score > bestScore) {
			bestScore = score;
			best = p;
		}
	}
	return best;
}

export type RecognitionEntry = {
	memberId: string | null;
	kind: BiometricKind;
	ok: boolean;
	score: number;
	at: Date;
};

export type SampleState = {
	memberId: string;
	kind: BiometricKind;
	/** Aufnahmen zum aktuellen Modell */
	count: number;
	/** Aufnahmen eines alten Modells (passen nach einem Update nicht mehr) */
	outdated: number;
	newest: Date | null;
};

export type RecognitionNote = {
	memberId: string;
	kind: BiometricKind;
	reason: 'weak' | 'stale' | 'outdated';
	/** Schnitt der letzten Treffer (nur bei „weak“) */
	score?: number;
};

/**
 * Wo sollte neu eingelernt werden? „weak“: die letzten Treffer lagen knapp über der Schwelle,
 * „stale“: die Aufnahmen sind älter als ein halbes Jahr, „outdated“: nach einem Modellwechsel
 * passen die alten Aufnahmen nicht mehr.
 */
export function recognitionNotes(
	entries: readonly RecognitionEntry[],
	samples: readonly SampleState[],
	limitsOf: (kind: BiometricKind) => { min: number; margin: number } | null,
	now: Date
): RecognitionNote[] {
	const notes: RecognitionNote[] = [];
	const since = now.getTime() - DRIFT_DAYS * DAY;
	for (const s of samples) {
		if (s.count < MIN_SAMPLES) {
			if (s.outdated > 0) notes.push({ memberId: s.memberId, kind: s.kind, reason: 'outdated' });
			continue;
		}
		const limits = limitsOf(s.kind);
		const hits = entries
			.filter(
				(e) => e.ok && e.memberId === s.memberId && e.kind === s.kind && e.at.getTime() >= since
			)
			.sort((a, b) => b.at.getTime() - a.at.getTime())
			.slice(0, DRIFT_WINDOW);
		if (limits && hits.length >= DRIFT_WINDOW) {
			const avg = hits.reduce((sum, e) => sum + e.score, 0) / hits.length;
			if (avg < limits.min + DRIFT_GAP) {
				notes.push({
					memberId: s.memberId,
					kind: s.kind,
					reason: 'weak',
					score: Math.round(avg * 100) / 100
				});
				continue;
			}
		}
		if (s.newest && now.getTime() - s.newest.getTime() > STALE_DAYS * DAY) {
			notes.push({ memberId: s.memberId, kind: s.kind, reason: 'stale' });
		}
	}
	return notes;
}

/** Text für die Einstellungen */
export function noteText(note: RecognitionNote, name: string): string {
	const what = note.kind === 'face' ? 'Gesicht' : 'Stimme';
	switch (note.reason) {
		case 'weak':
			return `${name}: ${what} wird nur noch knapp erkannt – bitte neu einlernen.`;
		case 'stale':
			return `${name}: Die Aufnahmen (${what}) sind über ein halbes Jahr alt – Kinder verändern sich, bitte auffrischen.`;
		case 'outdated':
			return `${name}: Nach einem Update passen die alten Aufnahmen (${what}) nicht mehr – bitte neu einlernen.`;
	}
}

/* ---------- Aus Korrekturen lernen ---------- */

/** So weit unter der Schwelle darf eine Aufnahme liegen, die nach der PIN dazugelernt wird */
export const CORRECTION_GAP = 0.15;
/** So lange nach einem Fehlversuch zählt eine PIN-Anmeldung als Korrektur */
export const CORRECTION_MS = 2 * 60_000;

/**
 * Gesicht nicht erkannt, dann mit PIN als `memberId` angemeldet: Soll eine Aufnahme dazugelernt
 * werden? Nur, wenn sie der Person schon recht ähnlich ist und niemand anderem ähnlicher – so
 * lernt das Tablet neues Licht oder eine neue Brille, aber nie ein Geschwisterkind dazu.
 */
export function correctionProbe(
	probes: readonly number[][],
	profiles: readonly Profile[],
	memberId: string,
	limits: { min: number }
): number[] | null {
	const own = profiles.find((p) => p.memberId === memberId);
	if (!own || own.samples.length < MIN_SAMPLES || probes.length === 0) return null;
	const score = personScore(probes, own.samples);
	if (score < limits.min - CORRECTION_GAP) return null;
	const rival = Math.max(
		0,
		...profiles
			.filter((p) => p.memberId !== memberId && p.samples.length >= MIN_SAMPLES)
			.map((p) => personScore(probes, p.samples))
	);
	if (rival >= score) return null;
	return bestProbe(probes, own.samples);
}
