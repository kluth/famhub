/** Stunde (0–23) in einer bestimmten Zeitzone. */
export function hourIn(date: Date, timeZone: string): number {
	const parts = new Intl.DateTimeFormat('en-GB', {
		hour: 'numeric',
		hourCycle: 'h23',
		timeZone
	}).formatToParts(date);
	return Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
}

export function greetingFor(hour: number): string {
	if (hour < 5) return 'Gute Nacht';
	if (hour < 11) return 'Guten Morgen';
	if (hour < 17) return 'Hallo';
	if (hour < 22) return 'Guten Abend';
	return 'Gute Nacht';
}
