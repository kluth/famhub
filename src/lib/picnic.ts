/**
 * Picnic: reine Hilfen für Oberfläche und Server (Stückzahl aus der Menge, Lieferfenster).
 */
import { addDays } from '#lib/chores/schedule.js';
import { localDate, localTime } from '#lib/time.js';

export const PICNIC_COUNTRIES = [
	{ code: 'DE', label: 'Deutschland' },
	{ code: 'NL', label: 'Niederlande' }
] as const;
export type PicnicCountry = (typeof PICNIC_COUNTRIES)[number]['code'];

export function isPicnicCountry(code: string): code is PicnicCountry {
	return PICNIC_COUNTRIES.some((c) => c.code === code);
}

export const MAX_PICNIC_COUNT = 20;

/**
 * Wie oft in den Warenkorb? Nur reine Stückzahlen zählen („2“, „3x“, „4 Stück“);
 * „500 g“ oder „1 l“ beschreiben die Packung, nicht die Anzahl.
 */
export function picnicCount(quantity: string | null): number {
	const m =
		/^\s*(\d{1,2})\s*(x|×|stk\.?|stück|packungen?|pck\.?|dosen?|flaschen?|becher)?\s*$/i.exec(
			quantity ?? ''
		);
	if (!m) return 1;
	return Math.min(MAX_PICNIC_COUNT, Math.max(1, Number(m[1])));
}

const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

/** „heute 17:20–17:40“, „morgen 09:00–10:00“, „Mo 28.12. 17:20–17:40“ */
export function deliveryText(start: Date, end: Date, timeZone: string, today: string): string {
	const day = localDate(start, timeZone);
	const time = `${localTime(start, timeZone)}–${localTime(end, timeZone)}`;
	if (day === today) return `heute ${time}`;
	if (day === addDays(today, 1)) return `morgen ${time}`;
	const [y, m, d] = day.split('-').map(Number);
	const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
	return `${weekday} ${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}. ${time}`;
}
