/**
 * Wer ist im Raum? Aus den Gesichtern vor der Kamera wird eine ruhige Anwesenheit: Personen
 * kommen erst nach zwei Sichtungen dazu und gehen erst nach einer Weile ohne Sichtung – sonst
 * flackert die Ansicht am Esstisch. Läuft im Browser; die Regeln sind hier, damit sie testbar sind.
 */

import type { Viewer } from './calendar/filters';

export type Sighting = { memberId: string | null; near: boolean };

/** Ab dieser Gesichtsbreite (Anteil am Bild) steht jemand näher als etwa 1 m */
export const NEAR_SHARE = 0.28;
/** So lange bleibt jemand „da“, ohne gesehen zu werden */
export const LEAVE_MS = 30_000;
/** Unbekannte Gesichter halten den Fremdenmodus so lange */
export const STRANGER_MS = 60_000;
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
			if (s.memberId === null) {
				this.strangerSeen = [...this.strangerSeen.filter((t) => now - t < CONFIRM_MS), now];
				if (this.strangerSeen.length >= 2) this.strangerUntil = now + STRANGER_MS;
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
