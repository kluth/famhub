/** Stunde (0–23) in einer bestimmten Zeitzone. */
export function hourIn(date: Date, timeZone: string): number {
	const parts = new Intl.DateTimeFormat('en-GB', {
		hour: 'numeric',
		hourCycle: 'h23',
		timeZone
	}).formatToParts(date);
	return Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
}

/**
 * Nachtruhe am Tablet (Standard 22:00 bis 5:59 Uhr): Bildschirm abgedunkelt, keine Fotos.
 * `start === end` heißt: keine Nachtruhe.
 */
export function isNightHour(hour: number, start = 22, end = 6): boolean {
	if (start === end) return false;
	return start > end ? hour >= start || hour < end : hour >= start && hour < end;
}

export function greetingFor(hour: number): string {
	if (hour < 5) return 'Gute Nacht';
	if (hour < 11) return 'Guten Morgen';
	if (hour < 17) return 'Hallo';
	if (hour < 22) return 'Guten Abend';
	return 'Gute Nacht';
}

/** Versatz der Zeitzone zu UTC in Millisekunden zu einem Zeitpunkt (z. B. +1 h für Berlin im Winter). */
export function tzOffsetMs(date: Date, timeZone: string): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		hourCycle: 'h23',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit'
	}).formatToParts(date);
	const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
	const wall = Date.UTC(
		get('year'),
		get('month') - 1,
		get('day'),
		get('hour'),
		get('minute'),
		get('second')
	);
	return wall - Math.floor(date.getTime() / 1000) * 1000;
}

/** Datum (YYYY-MM-DD) eines Zeitpunkts in einer Zeitzone. */
export function localDate(date: Date, timeZone: string): string {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(date);
}

/** Nächste lokale Mitternacht nach `date` in der Zeitzone (= Ende des heutigen Tages). */
export function endOfLocalDay(date: Date, timeZone: string): Date {
	const [y, m, d] = localDate(date, timeZone).split('-').map(Number);
	const wallMidnight = Date.UTC(y, m - 1, d + 1, 0, 0, 0);
	// Zweimal anpassen, damit Sommerzeitwechsel korrekt behandelt werden
	let guess = wallMidnight - tzOffsetMs(new Date(wallMidnight), timeZone);
	guess = wallMidnight - tzOffsetMs(new Date(guess), timeZone);
	return new Date(guess);
}

/** Lokale Uhrzeit (HH:MM) eines Zeitpunkts in einer Zeitzone. */
export function localTime(date: Date, timeZone: string): string {
	return new Intl.DateTimeFormat('en-GB', {
		timeZone,
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).format(date);
}

/**
 * Wanduhrzeit (Datum + Uhrzeit) in einer Zeitzone → absoluter Zeitpunkt.
 * Bei der Zeitumstellung nicht existierende Zeiten (z. B. 02:30 im März) rutschen nach vorne.
 */
export function zonedToUtc(date: string, time: string, timeZone: string): Date {
	const [y, m, d] = date.split('-').map(Number);
	const [hh, mm] = time.split(':').map(Number);
	const wall = Date.UTC(y, m - 1, d, hh, mm, 0);
	let guess = wall - tzOffsetMs(new Date(wall), timeZone);
	guess = wall - tzOffsetMs(new Date(guess), timeZone);
	return new Date(guess);
}

/** Beginn eines lokalen Tages als Zeitpunkt. */
export function startOfLocalDay(date: string, timeZone: string): Date {
	return zonedToUtc(date, '00:00', timeZone);
}
