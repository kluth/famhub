/**
 * „Wir sind verreist“ (P16): Phasen der Reise, Rückkehr-Korb und Willkommen-zurück-Briefing.
 */
import { addDays } from './chores/schedule.js';

export type TripScreen = 'neutral' | 'off';
export const TRIP_SCREENS: Record<TripScreen, string> = {
	neutral: 'Nur die Uhr – niemand sieht, dass ihr weg seid',
	off: 'Schwarz – das Tablet ruht'
};
export function isTripScreen(v: unknown): v is TripScreen {
	return v === 'neutral' || v === 'off';
}

/** Vorschlag für den Rückkehr-Korb */
export const DEFAULT_BASKET = ['Milch', 'Brot', 'Butter', 'Eier', 'Obst'];
export const MAX_BASKET = 15;
export const MAX_TRIP_DAYS = 60;

export type TripPhase = 'planned' | 'away' | 'welcome' | 'over';

/** `from` Abreise, `to` Rückkehr: weg ist man von `from` bis zum Tag vor `to` */
export function tripPhase(trip: { fromDay: string; toDay: string }, today: string): TripPhase {
	if (today < trip.fromDay) return 'planned';
	if (today < trip.toDay) return 'away';
	if (today === trip.toDay) return 'welcome';
	return 'over';
}

/** Der Rückkehr-Korb kommt am Tag vor der Rückkehr auf die Liste (Lieferung zur Ankunft) */
export function basketDay(trip: { fromDay: string; toDay: string }): string {
	const day = addDays(trip.toDay, -1);
	return day < trip.fromDay ? trip.fromDay : day;
}

export type WelcomeInput = {
	sitter: { name: string; count: number; photos: number }[];
	events: { title: string; when: 'heute' | 'morgen'; time: string | null }[];
	wasteTomorrow: string | null;
	basket: number;
	schoolTomorrow: boolean;
};

/** Willkommen-zurück-Briefing: was während der Reise lief und was jetzt ansteht */
export function welcomeLines(w: WelcomeInput): string[] {
	const lines: string[] = [];
	for (const s of w.sitter.filter((x) => x.count > 0)) {
		const photos = s.photos ? `, ${s.photos === 1 ? 'ein Foto' : `${s.photos} Fotos`}` : '';
		lines.push(`${s.name} hat ${s.count}× nach dem Rechten geschaut${photos}`);
	}
	if (w.basket > 0) {
		lines.push(
			`${w.basket === 1 ? 'Ein Artikel' : `${w.basket} Artikel`} aus dem Rückkehr-Korb auf der Einkaufsliste`
		);
	}
	const today = w.events.filter((e) => e.when === 'heute');
	const tomorrow = w.events.filter((e) => e.when === 'morgen');
	const fmt = (e: WelcomeInput['events'][number]) => (e.time ? `${e.time} ${e.title}` : e.title);
	if (today.length) lines.push(`Heute noch: ${today.slice(0, 2).map(fmt).join(', ')}`);
	if (tomorrow.length) lines.push(`Morgen: ${tomorrow.slice(0, 2).map(fmt).join(', ')}`);
	if (w.wasteTomorrow) lines.push(`Heute Abend Tonne raus: ${w.wasteTomorrow}`);
	if (w.schoolTomorrow) lines.push('Morgen ist wieder Schule bzw. Kita');
	return lines;
}
