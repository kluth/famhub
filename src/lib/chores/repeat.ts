import { roundOf } from './schedule.js';

/**
 * Mehrfach abhaken: Aufgaben mit einem Ziel (1×, 2× …) dürfen darüber hinaus weiter gezählt
 * werden – jede Erledigung ist eine eigene Zeile mit eigenem Slot („all#4“, „<Mitglied>#5“).
 */

/** Obergrenze je Person (oder „alle“) und Zeitraum – schützt vor versehentlichem Dauertippen */
export const MAX_REPEATS = 50;

/**
 * Nächster Slot über das Ziel hinaus: die nächste Nummer nach der höchsten schon vergebenen
 * (nie eine Lücke füllen – eine zurückgenommene Runde bleibt frei). null bei `MAX_REPEATS`.
 */
export function extraRound(base: string, total: number, taken: Iterable<string>): number | null {
	let top = total;
	for (const slot of taken) {
		if (slot !== base && !slot.startsWith(`${base}#`)) continue;
		top = Math.max(top, roundOf(slot));
	}
	const next = top + 1;
	return next > MAX_REPEATS ? null : next;
}

/** Gehört der Slot zu `base`? („all#3“ zu „all“, „m1“ zu „m1“) */
export function slotOf(base: string, slot: string): boolean {
	return slot === base || slot.startsWith(`${base}#`);
}

/** Punkte für die nächste Erledigung: ab der Obergrenze keine mehr (null = jedes Mal) */
export function pointsWithCap(points: number, doneBefore: number, cap: number | null): number {
	return cap !== null && doneBefore >= cap ? 0 : points;
}

/** „3×“ oder leer – was über das Ziel hinaus schon geschafft ist */
export function repeatLabel(count: number): string {
	return count > 1 ? `${count}×` : '';
}

type SlotLike = { done: unknown; extra?: boolean };

/** Fertig: alle geplanten Runden erledigt (Extras zählen nicht mit) */
export function isFinished(slots: SlotLike[]): boolean {
	const planned = slots.filter((s) => !s.extra);
	return planned.length > 0 && planned.every((s) => s.done);
}

/** Wie oft insgesamt abgehakt – mit den Extras über das Ziel hinaus */
export function timesDone(slots: SlotLike[]): number {
	return slots.filter((s) => s.done).length;
}

/** Tagesfortschritt: fertige Aufgaben von allen */
export function dayProgress(chores: { slots: SlotLike[] }[]): {
	finished: number;
	total: number;
	percent: number;
} {
	const total = chores.length;
	const finished = chores.filter((c) => isFinished(c.slots)).length;
	return { finished, total, percent: total ? Math.round((finished / total) * 100) : 0 };
}
