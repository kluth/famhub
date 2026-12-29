/**
 * Wer ist im Raum? Aus den Gesichtern vor der Kamera wird eine ruhige Anwesenheit: Personen
 * kommen erst nach zwei Sichtungen dazu und gehen erst nach einer Weile ohne Sichtung – sonst
 * flackert die Ansicht am Esstisch. Läuft im Browser; die Regeln sind hier, damit sie testbar sind.
 */

import type { Viewer } from './calendar/filters';

/**
 * Ein Gesicht im Bild: erkannt (`memberId`), Familie, aber nicht sicher wer (`unsure`), oder
 * wirklich fremd (`memberId: null` ohne `unsure`).
 */
export type Sighting = { memberId: string | null; near: boolean; unsure?: boolean };

/** Ab dieser Gesichtsbreite (Anteil am Bild) steht jemand näher als etwa 1 m */
export const NEAR_SHARE = 0.28;
/** So lange bleibt jemand „da“, ohne gesehen zu werden */
export const LEAVE_MS = 30_000;
/** Unbekannte Gesichter halten den Fremdenmodus so lange */
export const STRANGER_MS = 60_000;
/** So viele fremde Sichtungen in STRANGER_WINDOW_MS braucht der Fremdenmodus */
export const STRANGER_HITS = 3;
export const STRANGER_WINDOW_MS = 20_000;
/** Zweite Sichtung muss innerhalb dieser Zeit kommen */
const CONFIRM_MS = 10_000;

export const isNear = (faceWidth: number, frameWidth: number) =>
	frameWidth > 0 && faceWidth / frameWidth >= NEAR_SHARE;

export type Presence = {
	/** Erkannte Personen im Raum */
	members: string[];
	/** Jemand Unbekanntes ist da */
	strangers: boolean;
	/** Die einzige Person, die nah dran ist (eigene Ansicht), sonst null */
	near: string | null;
};

export const EMPTY_PRESENCE: Presence = { members: [], strangers: false, near: null };

export class PresenceTracker {
	private seen = new Map<string, { first: number; last: number; confirmed: boolean }>();
	private strangerSeen: number[] = [];
	private strangerUntil = 0;
	private nearId: string | null = null;

	update(sightings: Sighting[], now: number): Presence {
		for (const s of sightings) {
			// Familie, nur nicht sicher wer: weder Name noch Fremdenmodus
			if (s.unsure) continue;
			if (s.memberId === null) {
				this.strangerSeen = [...this.strangerSeen.filter((t) => now - t < STRANGER_WINDOW_MS), now];
				if (this.strangerSeen.length >= STRANGER_HITS) this.strangerUntil = now + STRANGER_MS;
				continue;
			}
			const entry = this.seen.get(s.memberId);
			if (!entry || now - entry.last > LEAVE_MS) {
				this.seen.set(s.memberId, { first: now, last: now, confirmed: false });
			} else {
				if (!entry.confirmed && now - entry.first > CONFIRM_MS) entry.first = now;
				else entry.confirmed = true;
				entry.last = now;
			}
		}
		// Nur bekannte Gesichter im Bild: das „Fremde“ von eben war wohl ein schlechtes Bild davon
		if (sightings.length > 0 && sightings.every((x) => x.memberId !== null || x.unsure)) {
			this.strangerSeen = [];
		}
		for (const [id, entry] of this.seen) {
			if (now - entry.last > LEAVE_MS) this.seen.delete(id);
		}
		const near = sightings.filter((s) => s.near && s.memberId);
		this.nearId = near.length === 1 ? near[0].memberId : null;
		return this.state(now);
	}

	state(now: number): Presence {
		const members = [...this.seen]
			.filter(([, e]) => e.confirmed && now - e.last <= LEAVE_MS)
			.map(([id]) => id)
			.sort();
		return {
			members,
			strangers: now < this.strangerUntil,
			near: this.nearId && members.includes(this.nearId) ? this.nearId : null
		};
	}
}

export type KioskMode = 'party' | 'visitors' | 'group' | 'single' | 'empty';

/**
 * Wie das Tablet sich gerade verhält: Party (nur Uhr, Timer, Ablauf, Witze), Besuch/Fremde
 * (keine Namen, Medizin, Geld, Abwesenheiten, Nachrichten), Familie (mehrere – Familienansicht),
 * eine Person oder niemand.
 */
export function kioskMode(input: {
	presence: Presence;
	visitorsUntil: Date | string | null;
	partyUntil: Date | string | null;
	now: Date;
}): KioskMode {
	const until = (v: Date | string | null) => (v ? new Date(v).getTime() : 0);
	const now = input.now.getTime();
	if (until(input.partyUntil) > now) return 'party';
	if (until(input.visitorsUntil) > now || input.presence.strangers) return 'visitors';
	if (input.presence.members.length >= 2) return 'group';
	if (input.presence.members.length === 1) return 'single';
	return 'empty';
}

/**
 * „Geheim vor …“: am Tablet nur zeigen, wenn ausschließlich Berechtigte da sind – also jemand
 * Berechtigtes angemeldet ist und weder eine der geheimen Personen noch Fremde im Raum sind.
 */
export function secretVisible(
	hiddenFrom: readonly string[],
	ctx: { activeId: string | null; present: readonly string[]; strangers: boolean }
) {
	if (hiddenFrom.length === 0) return true;
	if (!ctx.activeId || hiddenFrom.includes(ctx.activeId)) return false;
	if (ctx.strangers) return false;
	return !ctx.present.some((id) => hiddenFrom.includes(id));
}

export type SecretRow = { hiddenFrom?: readonly string[] | null; privateTo?: string | null };

/** Sieht dieser Betrachter den Eintrag? (App: Person; Tablet: nur, wenn ausschließlich Berechtigte da sind) */
export function canSee(row: SecretRow, viewer: Viewer): boolean {
	const hidden = row.hiddenFrom ?? [];
	if (viewer.kind === 'member') {
		return (
			!hidden.includes(viewer.memberId) && (!row.privateTo || row.privateTo === viewer.memberId)
		);
	}
	const ctx = {
		activeId: viewer.activeId ?? null,
		present: viewer.present ?? [],
		strangers: viewer.strangers ?? false
	};
	if (row.privateTo) {
		return (
			ctx.activeId === row.privateTo &&
			!ctx.strangers &&
			ctx.present.every((id) => id === row.privateTo)
		);
	}
	return secretVisible(hidden, ctx);
}

/** Für die KI: nur, was die Person sehen darf, um die es geht (ohne Person: nichts Geheimes) */
export const forPerson = (row: SecretRow, memberId: string | null) =>
	memberId
		? canSee(row, { kind: 'member', memberId })
		: !(row.hiddenFrom?.length ?? 0) && !row.privateTo;

/* ---------- Gesichter über mehrere Bilder verfolgen ---------- */

export type FaceBox = [number, number, number, number];

export type PresenceFace = {
	embedding: number[];
	box: FaceBox;
	width: number;
	score: number;
	yaw?: number;
	real?: number;
};

/** Kleiner zählt nicht (weit hinten im Raum: das Merkmal ist dann zu ungenau) */
export const PRESENCE_MIN_SHARE = 0.08;
export const PRESENCE_MIN_SCORE = 0.6;
/** Stärker weggedreht (Bogenmaß, etwa 35°) zählt nicht */
export const PRESENCE_MAX_YAW = 0.6;
const PRESENCE_MIN_REAL = 0.3;

/**
 * Taugt ein Gesicht zum Erkennen? Schlechte Bilder (klein, unscharf, weggedreht) werden weder
 * erkannt noch als fremd gezählt – genau die waren sonst die „unbekannten Gesichter“.
 */
export function usableFace(f: Omit<PresenceFace, 'embedding'>): boolean {
	if (f.width <= 0 || f.box[2] / f.width < PRESENCE_MIN_SHARE) return false;
	if (f.score < PRESENCE_MIN_SCORE) return false;
	if (f.yaw !== undefined && Math.abs(f.yaw) > PRESENCE_MAX_YAW) return false;
	return (f.real ?? 1) >= PRESENCE_MIN_REAL;
}

/** So viele Bilder je Gesicht gehen zum Abgleich (mehr Bilder = sicherer) */
export const TRACK_PROBES = 3;
/** Ein Gesicht, das so lange nicht gesehen wurde, beginnt neu */
const TRACK_MS = 8_000;

type Track = { box: FaceBox; at: number; vectors: number[][] };

/**
 * Ordnet die Gesichter eines Bilds denen der letzten Bilder zu (gleiche Gegend im Bild) und
 * sammelt je Gesicht die letzten Merkmale. So wird nicht jedes Einzelbild für sich entschieden.
 */
export class FaceTracks {
	private tracks: Track[] = [];

	update(faces: readonly PresenceFace[], now: number): { vectors: number[][]; near: boolean }[] {
		this.tracks = this.tracks.filter((t) => now - t.at <= TRACK_MS);
		const free = [...this.tracks];
		return faces.map((f) => {
			const [x, y, w, h] = f.box;
			const cx = x + w / 2;
			const cy = y + h / 2;
			let best = -1;
			let bestDist = Infinity;
			free.forEach((t, i) => {
				const d = Math.hypot(t.box[0] + t.box[2] / 2 - cx, t.box[1] + t.box[3] / 2 - cy);
				if (d < bestDist) {
					bestDist = d;
					best = i;
				}
			});
			let track: Track;
			if (best >= 0 && bestDist <= Math.max(w, free[best].box[2]) * 0.6) {
				track = free.splice(best, 1)[0];
			} else {
				track = { box: f.box, at: now, vectors: [] };
				this.tracks.push(track);
			}
			track.box = f.box;
			track.at = now;
			track.vectors = [...track.vectors, f.embedding].slice(-TRACK_PROBES);
			return { vectors: track.vectors, near: isNear(w, f.width) };
		});
	}
}

/** Unter der Erkennungsschwelle, aber so nah dran: eher Familie bei schlechtem Licht als fremd */
export const STRANGER_GAP = 0.12;

/** Ergebnis des Abgleichs für „Wer ist im Raum?“ */
export function presenceOf(
	match:
		| { ok: true; memberId: string }
		| { ok: false; reason: string; score: number; candidate?: string },
	min: number
): { memberId: string | null; unsure: boolean } {
	if (match.ok) return { memberId: match.memberId, unsure: false };
	if (match.reason === 'unsure') return { memberId: null, unsure: true };
	if (match.reason === 'unknown' && match.score >= min - STRANGER_GAP) {
		return { memberId: null, unsure: true };
	}
	// Ohne eingelernte Gesichter weiß niemand, wer fremd ist
	if (match.reason === 'no-profiles' || match.reason === 'no-probe') {
		return { memberId: null, unsure: true };
	}
	return { memberId: null, unsure: false };
}
