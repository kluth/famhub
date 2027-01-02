/** Überfälliges zuerst, was wegen Regen oder Sturm besser später passt, ans Ende */
export function urgency(w: { overdue: boolean; later: boolean } | null): number {
	if (!w) return 1;
	if (w.overdue) return 0;
	return w.later ? 2 : 1;
}

export function byUrgency<T extends { window: { overdue: boolean; later: boolean } | null }>(
	list: T[]
): T[] {
	return list
		.map((item, i) => ({ item, i }))
		.sort((a, b) => urgency(a.item.window) - urgency(b.item.window) || a.i - b.i)
		.map((x) => x.item);
}
