/**
 * Amtliche Wetterwarnungen des DWD (über Bright Sky): lesen, einordnen, kurz beschreiben.
 * Rein, ohne Netz – der Abruf steht in `#lib/server/warnings.ts`.
 */
import { localDate, localTime } from './time.js';

export type Severity = 'minor' | 'moderate' | 'severe' | 'extreme';
export type AlertKind =
	'ice' | 'snow' | 'storm' | 'thunder' | 'rain' | 'fog' | 'frost' | 'heat' | 'other';

export type WeatherAlert = {
	id: string;
	/** Ereignis wie „GLÄTTE“, „STURMBÖEN“ */
	event: string;
	headline: string;
	severity: Severity;
	/** ISO-Zeitpunkte */
	onset: string;
	expires: string;
	instruction: string | null;
};

const SEVERITIES: Severity[] = ['minor', 'moderate', 'severe', 'extreme'];
const RANK: Record<Severity, number> = { minor: 1, moderate: 2, severe: 3, extreme: 4 };

/** Antwort von `/alerts` lesen; Unbrauchbares fällt weg */
export function parseAlerts(json: unknown): WeatherAlert[] {
	const list = (json as { alerts?: unknown })?.alerts;
	if (!Array.isArray(list)) return [];
	return list.flatMap((a): WeatherAlert[] => {
		const r = a as Record<string, unknown>;
		const severity = r.severity as Severity;
		const onset = typeof r.onset === 'string' ? r.onset : r.effective;
		if (
			typeof r.event_de !== 'string' ||
			typeof onset !== 'string' ||
			typeof r.expires !== 'string' ||
			!SEVERITIES.includes(severity) ||
			Number.isNaN(Date.parse(onset)) ||
			Number.isNaN(Date.parse(r.expires))
		)
			return [];
		return [
			{
				id:
					typeof r.alert_id === 'string'
						? r.alert_id
						: typeof r.id === 'number' || typeof r.id === 'string'
							? String(r.id)
							: `${r.event_de}:${onset}`,
				event: r.event_de,
				headline: typeof r.headline_de === 'string' ? r.headline_de : r.event_de,
				severity,
				onset,
				expires: r.expires,
				instruction: typeof r.instruction_de === 'string' ? r.instruction_de : null
			}
		];
	});
}

export function alertKind(event: string): AlertKind {
	const e = event.toUpperCase();
	if (/GLÄTTE|GLATTEIS|EISREGEN|REIF/.test(e)) return 'ice';
	if (/SCHNEE|SCHNEEVERWEHUNG/.test(e)) return 'snow';
	if (/GEWITTER|HAGEL/.test(e)) return 'thunder';
	if (/STURM|ORKAN|WIND|BÖEN/.test(e)) return 'storm';
	if (/REGEN|DAUERREGEN|TAUWETTER/.test(e)) return 'rain';
	if (/NEBEL/.test(e)) return 'fog';
	if (/FROST/.test(e)) return 'frost';
	if (/HITZE|UV/.test(e)) return 'heat';
	return 'other';
}

const ICONS: Record<AlertKind, string> = {
	ice: '🧊',
	snow: '❄️',
	thunder: '⛈️',
	storm: '🌬️',
	rain: '🌧️',
	fog: '🌫️',
	frost: '🥶',
	heat: '🥵',
	other: '⚠️'
};

export const alertIcon = (a: Pick<WeatherAlert, 'event'>) => ICONS[alertKind(a.event)];

/** „STURMBÖEN“ → „Sturmböen“ */
export function alertTitle(a: Pick<WeatherAlert, 'event'>): string {
	return a.event
		.toLowerCase()
		.split(' ')
		.map((w) => (w.length > 3 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
		.join(' ');
}

/** So weit voraus interessiert eine Warnung (Stunden) */
export const ALERT_HORIZON_HOURS = 18;

/** Was gilt jetzt oder beginnt bald? Schwerste zuerst, gleiche Ereignisse nur einmal. */
export function relevantAlerts(
	alerts: WeatherAlert[],
	now: Date,
	hours = ALERT_HORIZON_HOURS
): WeatherAlert[] {
	const until = now.getTime() + hours * 3_600_000;
	const seen = new Set<string>();
	return alerts
		.filter((a) => Date.parse(a.expires) > now.getTime() && Date.parse(a.onset) <= until)
		.sort(
			(a, b) => RANK[b.severity] - RANK[a.severity] || Date.parse(a.onset) - Date.parse(b.onset)
		)
		.filter((a) => {
			const key = alertKind(a.event) + a.event;
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		});
}

/** Mindestens „markant“ (Stufe 2 von 4) – das ist eine Mitteilung wert */
export const notable = (a: Pick<WeatherAlert, 'severity'>) => RANK[a.severity] >= 2;

/** Müssen wir räumen oder streuen? */
export const needsClearing = (alerts: Pick<WeatherAlert, 'event'>[]) =>
	alerts.some((a) => ['ice', 'snow'].includes(alertKind(a.event)));

/** Trifft die Warnung den Weg zur Arbeit oder Schule (6–9 Uhr Ortszeit)? */
export function hitsMorning(a: WeatherAlert, timeZone: string, now: Date): boolean {
	const from = Date.parse(a.onset);
	const to = Date.parse(a.expires);
	for (let h = 0; h < 30; h++) {
		const t = now.getTime() + h * 3_600_000;
		if (t < from || t >= to) continue;
		const hh = Number(localTime(new Date(t), timeZone).slice(0, 2));
		if (hh >= 6 && hh < 9) return true;
	}
	return false;
}

const clock = (d: Date, tz: string) => {
	const [h, m] = localTime(d, tz).split(':');
	return m === '00' ? `${Number(h)} Uhr` : `${Number(h)}:${m} Uhr`;
};

/** „ab 23 Uhr bis morgen 10 Uhr“, „bis 14 Uhr“ */
export function alertWhen(a: WeatherAlert, now: Date, timeZone: string): string {
	const today = localDate(now, timeZone);
	const day = (d: Date) => {
		const date = localDate(d, timeZone);
		if (date === today) return '';
		const tomorrow = localDate(new Date(now.getTime() + 86_400_000), timeZone);
		return date === tomorrow
			? 'morgen '
			: `am ${Number(date.slice(8))}.${Number(date.slice(5, 7))}. `;
	};
	const onset = new Date(a.onset);
	const expires = new Date(a.expires);
	const end = `bis ${day(expires)}${clock(expires, timeZone)}`;
	return onset <= now ? end : `ab ${day(onset)}${clock(onset, timeZone)} ${end}`;
}

/** Text für Mitteilung und Fokus-Karte */
export function alertNotice(a: WeatherAlert, now: Date, timeZone: string) {
	const kind = alertKind(a.event);
	const commute = hitsMorning(a, timeZone, now);
	const hint =
		kind === 'ice' || kind === 'snow'
			? commute
				? ' Morgens mehr Zeit für den Weg einplanen.'
				: ' Vorsicht auf Wegen und Straßen.'
			: kind === 'storm' || kind === 'thunder'
				? ' Lose Sachen draußen sichern.'
				: commute
					? ' Morgens mehr Zeit für den Weg einplanen.'
					: '';
	return {
		title: `${alertIcon(a)} Amtliche Warnung: ${alertTitle(a)}`,
		body: `${alertWhen(a, now, timeZone).replace(/^./, (c) => c.toUpperCase())}.${hint}`
	};
}
