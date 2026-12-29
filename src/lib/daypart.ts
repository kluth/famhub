/**
 * Tageszeit des Wandtablets: tagsüber normal, abends warm und gedimmt, nachts nur Ampel und Uhr.
 *
 * - Nacht: in der Nachtruhe der Familie und morgens, solange die Aufsteh-Ampel eines Kindes
 *   noch rot oder gelb ist (Grün erst zur Aufstehzeit).
 * - Abend: ab 3 Stunden vor der frühesten Schlafenszeit der Kinder (ohne Schlafenszeiten:
 *   3 Stunden vor der Nachtruhe). In der letzten Stunde davor ist es „spät“ (stärker gedimmt).
 */

export type DayPhase = 'day' | 'evening' | 'night';

/** So lange vor der frühesten Schlafenszeit beginnt der Abend */
export const EVENING_LEAD_MINUTES = 180;
/** In dieser letzten Spanne vor der Schlafenszeit wird am stärksten gedimmt */
export const LATE_MINUTES = 60;

const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const valid = (hm: string) => /^\d{2}:\d{2}$/.test(hm);

export function inNight(hour: number, start: number, end: number): boolean {
	if (start === end) return false;
	return start > end ? hour >= start || hour < end : hour >= start && hour < end;
}

export function dayPhase(opts: {
	/** Uhrzeit der Familie, „HH:MM“ */
	now: string;
	/** Nachtruhe von/bis (volle Stunden; gleich = keine Nachtruhe) */
	nightStart: number;
	nightEnd: number;
	/** Schlafenszeiten der Kinder („HH:MM“) */
	bedtimes: string[];
	/** Zeigt eine Aufsteh-Ampel noch Rot oder Gelb? */
	ampelWaiting?: boolean;
	/** Abendroutine heute früher gestartet (läuft gerade) */
	eveningEarly?: boolean;
}): { phase: DayPhase; late: boolean } {
	const now = toMin(opts.now);
	const hour = Math.floor(now / 60);
	if (inNight(hour, opts.nightStart, opts.nightEnd)) return { phase: 'night', late: true };
	// Morgens vor dem Aufstehen bleibt es Nacht (nachmittags zeigt die Ampel schon „morgen“)
	if (opts.ampelWaiting && hour < 12) return { phase: 'night', late: true };
	if (hour < 12) return { phase: 'day', late: false };
	const earlyEvening = !!opts.eveningEarly;

	const beds = opts.bedtimes.filter(valid).map(toMin);
	const nightAt = opts.nightStart !== opts.nightEnd ? opts.nightStart * 60 : null;
	const anchor = beds.length ? Math.min(...beds) : nightAt;
	if (anchor === null) return { phase: earlyEvening ? 'evening' : 'day', late: false };
	if (now >= anchor - EVENING_LEAD_MINUTES) {
		return { phase: 'evening', late: now >= anchor - LATE_MINUTES };
	}
	return { phase: earlyEvening ? 'evening' : 'day', late: false };
}

/**
 * Helligkeit für Fully Kiosk (0–255) je Tageszeit, ausgehend von der Helligkeit am Tag.
 * Nachts fast aus: ein schwarzer Hintergrund allein reicht beim TFT-Display nicht.
 */
export function brightnessFor(
	phase: DayPhase,
	late: boolean,
	day: number,
	dimmed: boolean
): number {
	const base = Math.max(0, Math.min(255, Math.round(day)));
	if (phase === 'night') return dimmed ? Math.min(base, 6) : Math.min(base, 40);
	if (phase === 'evening') return Math.round(base * (late ? 0.35 : 0.6));
	return base;
}
