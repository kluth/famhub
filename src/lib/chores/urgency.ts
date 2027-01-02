/** Überfälliges zuerst, was wegen Regen oder Sturm besser später passt, ans Ende */
export function urgency(w: { overdue: boolean; later: boolean } | null): number {
	if (!w) return 1;
	if (w.overdue) return 0;
	return w.later ? 2 : 1;
}

/** Dringende ganz nach oben, dann Überfälliges, zuletzt was wegen Wetter besser später passt */
export function byUrgency<
	T extends { window: { overdue: boolean; later: boolean } | null; urgent?: boolean }
>(list: T[]): T[] {
	const rank = (x: T) => (x.urgent ? -1 : urgency(x.window));
	return list
		.map((item, i) => ({ item, i }))
		.sort((a, b) => rank(a.item) - rank(b.item) || a.i - b.i)
		.map((x) => x.item);
}
