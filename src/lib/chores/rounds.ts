/**
 * Anzeige von Aufgaben mit mehreren Runden: Erledigtes bleibt einzeln sichtbar (zum
 * Rückgängigmachen), offene Runden derselben Person werden zu einem Knopf mit „noch 2×“.
 */
export type RoundSlotLike = {
	memberId: string | null;
	done: unknown;
	claimed?: boolean;
};

export type ShownSlot<T> = T & {
	/** Offene Runden dieser Person (oder für alle) insgesamt, nur am ersten offenen Slot */
	open: number;
};

export function shownSlots<T extends RoundSlotLike>(slots: T[]): ShownSlot<T>[] {
	const out: ShownSlot<T>[] = [];
	const first: Record<string, ShownSlot<T>> = {};
	for (const slot of slots) {
		if (slot.done) {
			out.push({ ...slot, open: 0 });
			continue;
		}
		const key = `${slot.memberId ?? ''}|${slot.claimed ? 'c' : ''}`;
		const head = first[key];
		if (head) {
			head.open++;
			continue;
		}
		const shown = { ...slot, open: 1 };
		first[key] = shown;
		out.push(shown);
	}
	return out;
}

/** „2 von 3“ – Fortschritt über alle Runden */
export function roundProgress(slots: RoundSlotLike[]): { done: number; total: number } {
	return { done: slots.filter((s) => s.done).length, total: slots.length };
}
