/**
 * Bausteine für gesprochene Antworten. Kurz, kindgerecht und so formuliert,
 * dass eine Sprachausgabe sie flüssig vorliest (keine Emojis, „15 Uhr 30“ statt „15:30“).
 */

/** „A“, „A und B“, „A, B und C“ */
export function listJoin(items: string[], word = 'und'): string {
	if (items.length <= 1) return items[0] ?? '';
	return `${items.slice(0, -1).join(', ')} ${word} ${items[items.length - 1]}`;
}

/** „15:30“ → „15 Uhr 30“, „08:00“ → „8 Uhr“ */
export function timeWords(hhmm: string): string {
	const [h, m] = hhmm.split(':').map(Number);
	return m === 0 ? `${h} Uhr` : `${h} Uhr ${m}`;
}

export function pointsWords(n: number): string {
	if (n === 1) return 'einen Punkt';
	if (n === -1) return 'minus einen Punkt';
	return `${n} Punkte`;
}

/** Emojis und Symbole entfernen, die eine Sprachausgabe vorlesen würde. */
export function speakable(text: string): string {
	return text
		.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
		.replace(/\s+/g, ' ')
		.trim();
}

/** Countdown für Kinder: „Heute ist Weihnachten!“, „Noch 3-mal schlafen bis Ostern.“ */
export function sleepsUntil(days: number, title: string, date: string): string {
	if (days === 0) return `Heute ist ${title}!`;
	if (days === 1) return `Morgen ist ${title}! Nur noch einmal schlafen.`;
	const when = dateWords(date);
	const weeks = days >= 21 ? ` Das sind ungefähr ${Math.round(days / 7)} Wochen.` : '';
	return `Noch ${days}-mal schlafen bis ${title}. Das ist am ${when}.${weeks}`;
}

const MONTHS = [
	'Januar',
	'Februar',
	'März',
	'April',
	'Mai',
	'Juni',
	'Juli',
	'August',
	'September',
	'Oktober',
	'November',
	'Dezember'
];

/** „2026-12-24“ → „24. Dezember“ */
export function dateWords(date: string): string {
	const [, m, d] = date.split('-').map(Number);
	return `${d}. ${MONTHS[m - 1]}`;
}

/** „2 Minuten“, „eine Minute“, „30 Sekunden“, „1 Minute 30“ */
export function durationWords(seconds: number): string {
	const m = Math.floor(seconds / 60);
	const s = seconds % 60;
	if (m >= 60) {
		const h = Math.floor(m / 60);
		const rest = m % 60;
		const hours = h === 1 ? 'eine Stunde' : `${h} Stunden`;
		return rest ? `${hours} ${rest === 1 ? 'eine Minute' : `${rest} Minuten`}` : hours;
	}
	if (m === 0) return `${s} Sekunden`;
	const minutes = m === 1 ? 'eine Minute' : `${m} Minuten`;
	return s ? `${minutes} ${s}` : minutes;
}

/** So viel Text liest der Server auf einmal vor (Piper bzw. ElevenLabs) */
export const SPEECH_CHUNK = 600;

/**
 * Lange Texte (z. B. eine Geschichte) in vorlesbare Stücke teilen – an Satzenden, notfalls an
 * Kommas oder Leerzeichen. Das Tablet spielt sie nacheinander ab.
 */
export function speechChunks(text: string, max = SPEECH_CHUNK): string[] {
	const clean = text.replace(/\s+/g, ' ').trim();
	if (clean.length <= max) return clean ? [clean] : [];
	const out: string[] = [];
	let rest = clean;
	while (rest.length > max) {
		const window = rest.slice(0, max + 1);
		let cut = Math.max(
			window.lastIndexOf('. '),
			window.lastIndexOf('! '),
			window.lastIndexOf('? ')
		);
		if (cut < max * 0.4) cut = window.lastIndexOf(', ');
		if (cut < max * 0.4) cut = window.lastIndexOf(' ');
		if (cut <= 0) cut = max - 1;
		out.push(rest.slice(0, cut + 1).trim());
		rest = rest.slice(cut + 1).trim();
	}
	if (rest) out.push(rest);
	return out;
}
