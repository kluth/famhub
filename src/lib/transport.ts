/**
 * Verkehrsmittel je Tag (P21c): Mit dem Rad gehört der Helm auf die Mitbringliste, mit dem Bus
 * die Fahrkarte – und bei Regen, Schnee oder Glätte schlägt FamHub vor, das Rad stehen zu lassen.
 */
import { isoWeekday } from '#lib/chores/schedule.js';
import { isRainy, type PackItem, type WeatherDay } from '#lib/morning.js';

export const TRANSPORT_MODES = {
	foot: { icon: '🚶', label: 'Zu Fuß' },
	bike: { icon: '🚲', label: 'Rad' },
	scooter: { icon: '🛴', label: 'Roller' },
	bus: { icon: '🚌', label: 'Bus/Bahn' },
	car: { icon: '🚗', label: 'Auto' }
} as const;
export type TransportMode = keyof typeof TRANSPORT_MODES;

export function isTransportMode(value: string): value is TransportMode {
	return Object.hasOwn(TRANSPORT_MODES, value);
}

/** Verkehrsmittel an diesem Tag (modes: Mo–So) */
export function modeOn(modes: readonly string[], day: string): TransportMode | null {
	const mode = modes[isoWeekday(day) - 1] ?? '';
	return isTransportMode(mode) ? mode : null;
}

const SNOW = [71, 73, 75, 77, 85, 86];

/** Warum heute nicht mit Rad oder Roller? null: passt */
function rideTrouble(day: WeatherDay | null | undefined): string | null {
	if (!day) return null;
	if (SNOW.includes(day.code)) return 'es schneit';
	if (day.tempMin <= 0) return 'es kann glatt sein';
	if (isRainy(day)) return 'es regnet';
	return null;
}

/** Was je nach Verkehrsmittel mit muss */
export function modeItems(
	mode: TransportMode | null,
	day: WeatherDay | null | undefined
): PackItem[] {
	if (mode === 'bike' || mode === 'scooter') {
		const items: PackItem[] = [
			{
				key: 'mode:helmet',
				icon: '⛑️',
				item: 'Helm',
				why: `Heute mit ${TRANSPORT_MODES[mode].label}`
			}
		];
		if (day && isRainy(day) && !SNOW.includes(day.code)) {
			items.push({
				key: 'mode:rainpants',
				icon: '👖',
				item: 'Regenhose',
				why: 'Regen auf dem Rad'
			});
		}
		return items;
	}
	if (mode === 'bus') {
		return [{ key: 'mode:ticket', icon: '🎫', item: 'Fahrkarte', why: 'Heute mit Bus/Bahn' }];
	}
	return [];
}

/** „Heute lieber Bus oder zu Fuß – es regnet.“ */
export function modeHint(
	mode: TransportMode | null,
	day: WeatherDay | null | undefined
): string | null {
	if (mode !== 'bike' && mode !== 'scooter') return null;
	const why = rideTrouble(day);
	return why ? `Heute lieber Bus oder zu Fuß – ${why}.` : null;
}
