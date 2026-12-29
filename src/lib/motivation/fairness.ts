/**
 * Motivation und Fairness (P12): Nachweis je Aufgabe, Punkte mit Altersfaktor,
 * Belohnungs-Grenzen und Wochenziele. Reine Logik, im Browser und auf dem Server nutzbar.
 */

export type Proof = 'none' | 'photo' | 'parent';

export const PROOFS: { key: Proof; label: string; hint: string }[] = [
	{ key: 'none', label: 'Einfach abhaken', hint: 'Punkte sofort' },
	{ key: 'photo', label: 'Mit Foto', hint: 'Foto vom Ergebnis, Punkte sofort, Eltern sehen es' },
	{
		key: 'parent',
		label: 'Eltern-Daumen',
		hint: 'Punkte erst, wenn Mama oder Papa nachgesehen haben'
	}
];

export function isProof(value: unknown): value is Proof {
	return value === 'none' || value === 'photo' || value === 'parent';
}

/** Stichprobe höchstens so oft (Prozent) – sonst wäre es keine Stichprobe mehr */
export const MAX_SPOT_CHECK = 50;

/**
 * Muss ein Elternteil nachsehen? Bei „Eltern-Daumen“ immer, sonst per Stichprobe. Eltern
 * selbst brauchen keinen Daumen.
 */
export function needsReview(
	chore: { proof: Proof; spotCheck: number },
	byParent: boolean,
	random: () => number = Math.random
): boolean {
	if (byParent) return false;
	if (chore.proof === 'parent') return true;
	return chore.spotCheck > 0 && random() * 100 < Math.min(chore.spotCheck, MAX_SPOT_CHECK);
}

export const MIN_FACTOR = 50;
export const MAX_FACTOR = 300;

/** Punkte mit Fairness-Faktor der Person (100 = unverändert), immer ganze Punkte */
export function scaledPoints(points: number, factor: number): number {
	if (points <= 0) return points;
	const f = Math.min(Math.max(factor || 100, MIN_FACTOR), MAX_FACTOR);
	return Math.max(1, Math.round((points * f) / 100));
}

/** Teilpunkte: nie mehr als voll, nie negativ */
export function partialPoints(full: number, given: number): number {
	if (!Number.isFinite(given)) return full;
	return Math.min(Math.max(Math.round(given), 0), Math.max(full, 0));
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const isTime = (value: string) => TIME.test(value);
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export type RewardLimits = {
	perDay: number | null;
	perWeek: number | null;
	fromTime: string | null;
	toTime: string | null;
	bedLock: number | null;
};

/**
 * Darf die Belohnung jetzt eingelöst werden? Gibt den Grund zurück, wenn nicht.
 * `now` ist die Ortszeit HH:MM, `used*` sind die Einlösungen dieses Kindes.
 */
export function rewardBlocked(
	reward: RewardLimits,
	ctx: { now: string; bedtime: string | null; usedToday: number; usedWeek: number }
): string | null {
	if (reward.perDay !== null && ctx.usedToday >= reward.perDay) {
		return reward.perDay === 1
			? 'Heute schon eingelöst – morgen wieder.'
			: `Heute schon ${ctx.usedToday}× eingelöst – morgen wieder.`;
	}
	if (reward.perWeek !== null && ctx.usedWeek >= reward.perWeek) {
		return `Diese Woche schon ${ctx.usedWeek}× eingelöst – ab Montag wieder.`;
	}
	const now = minutes(ctx.now);
	if (reward.fromTime && reward.toTime) {
		const from = minutes(reward.fromTime);
		const to = minutes(reward.toTime);
		const inside = from <= to ? now >= from && now < to : now >= from || now < to;
		if (!inside) return `Nur zwischen ${reward.fromTime} und ${reward.toTime} Uhr.`;
	}
	if (reward.bedLock && ctx.bedtime && isTime(ctx.bedtime)) {
		// Ab Sperrbeginn bis 4 Uhr früh
		const lockFrom = Math.max(minutes(ctx.bedtime) - reward.bedLock, 4 * 60);
		if (now >= lockFrom || now < 4 * 60) {
			return `So kurz vor dem Schlafen nicht mehr – ab ${reward.bedLock} Minuten vor ${ctx.bedtime} Uhr ist Schluss.`;
		}
	}
	return null;
}

/** Kurztext der Grenzen für die Anzeige („1× am Tag · 15–18 Uhr“) */
export function limitText(reward: RewardLimits): string {
	const parts: string[] = [];
	if (reward.perDay !== null) parts.push(`${reward.perDay}× am Tag`);
	if (reward.perWeek !== null) parts.push(`${reward.perWeek}× pro Woche`);
	if (reward.fromTime && reward.toTime) parts.push(`${reward.fromTime}–${reward.toTime} Uhr`);
	if (reward.bedLock) parts.push(`nicht ${reward.bedLock} Min. vor dem Schlafen`);
	return parts.join(' · ');
}

/** Wochenziel: Fortschritt in Prozent (0–100) und was noch fehlt */
export function goalProgress(points: number, goal: number | null) {
	if (!goal || goal <= 0) return null;
	const done = Math.max(points, 0);
	return {
		percent: Math.min(100, Math.round((done / goal) * 100)),
		left: Math.max(goal - done, 0),
		reached: done >= goal
	};
}
