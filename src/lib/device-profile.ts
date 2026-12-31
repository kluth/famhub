/**
 * Geräteprofile (P14): Jedes Tablet bekommt Raum, Bereiche, Personen, Nachtruhe und
 * Kamera/Mikro. Leere Listen heißen „alle“ – ein neues Tablet verhält sich wie bisher.
 */
import { inQuietHours, isHhmm } from './notify-budget.js';
import { isDeviceKind, type DeviceKind } from './tv.js';

/** Kacheln der Startseite, die ein Profil ausblenden kann (die Fokus-Karte bleibt immer) */
export const DEVICE_AREAS = [
	{ key: 'board', label: 'Pinnwand' },
	{ key: 'events', label: 'Termine' },
	{ key: 'chores', label: 'Aufgaben' },
	{ key: 'shopping', label: 'Einkauf' },
	{ key: 'meals', label: 'Essen' },
	{ key: 'turns', label: 'Wer ist dran?' },
	{ key: 'weather', label: 'Wetter' },
	{ key: 'rewards', label: 'Belohnungen' },
	{ key: 'family', label: 'Familie' },
	{ key: 'garden', label: 'Garten' },
	{ key: 'health', label: 'Gesundheit' },
	{ key: 'school', label: 'Schule' },
	{ key: 'unterwegs', label: 'Unterwegs' }
] as const;
export type DeviceArea = (typeof DEVICE_AREAS)[number]['key'];

export type DeviceProfile = {
	/** Tablet (Touch, Kamera, Mikro) oder Fernseher (Fernbedienung, Handy) */
	kind: DeviceKind;
	room: string;
	/** Gezeigte Bereiche; leer = alle */
	areas: DeviceArea[];
	/** Wer sich hier anmelden und erkannt werden kann; leer = alle */
	members: string[];
	/** Nachtruhe: Kamera und Mikro aus */
	nightFrom: string | null;
	nightTo: string | null;
	camera: boolean;
	mic: boolean;
};

export const DEFAULT_PROFILE: DeviceProfile = {
	kind: 'tablet',
	room: '',
	areas: [],
	members: [],
	nightFrom: null,
	nightTo: null,
	camera: true,
	mic: true
};

const AREA_KEYS = new Set<string>(DEVICE_AREAS.map((a) => a.key));
export const MAX_ROOM = 30;

function isArea(v: unknown): v is DeviceArea {
	return typeof v === 'string' && AREA_KEYS.has(v);
}

/** Aus der Datenbank (oder alt/kaputt) ein vollständiges Profil machen */
export function normalizeProfile(raw: unknown): DeviceProfile {
	if (!raw || typeof raw !== 'object') return { ...DEFAULT_PROFILE };
	const r = raw as Record<string, unknown>;
	const list = (v: unknown): unknown[] => (Array.isArray(v) ? (v as unknown[]) : []);
	return {
		kind: isDeviceKind(r.kind) ? r.kind : 'tablet',
		room: typeof r.room === 'string' ? r.room.trim().slice(0, MAX_ROOM) : '',
		areas: [...new Set(list(r.areas).filter(isArea))],
		members: [...new Set(list(r.members).filter((x): x is string => typeof x === 'string'))],
		nightFrom: isHhmm(r.nightFrom) ? r.nightFrom : null,
		nightTo: isHhmm(r.nightTo) ? r.nightTo : null,
		camera: r.camera !== false,
		mic: r.mic !== false
	};
}

/** Aus dem Formular; unbekannte Personen fallen weg */
export function profileFromForm(form: FormData, memberIds: string[]): DeviceProfile {
	const text = (key: string) => {
		const v = form.get(key);
		return typeof v === 'string' ? v : '';
	};
	const from = text('nightFrom');
	const to = text('nightTo');
	const known = new Set(memberIds);
	return normalizeProfile({
		kind: text('kind'),
		room: text('room'),
		areas: form.getAll('areas'),
		members: form.getAll('members').filter((id) => typeof id === 'string' && known.has(id)),
		nightFrom: isHhmm(from) && isHhmm(to) ? from : null,
		nightTo: isHhmm(from) && isHhmm(to) ? to : null,
		camera: form.get('camera') === 'on',
		mic: form.get('mic') === 'on'
	});
}

/** Ein Fernseher hat meist weder Kamera noch Mikro: beides startet aus */
export function profileForKind(kind: DeviceKind): DeviceProfile {
	return kind === 'tv'
		? { ...DEFAULT_PROFILE, kind: 'tv', camera: false, mic: false }
		: { ...DEFAULT_PROFILE };
}

/** Was gerade gilt (Uhrzeit HH:MM in der Zeitzone der Familie) */
export function effectiveProfile(p: DeviceProfile, time: string) {
	const night = inQuietHours(time, p.nightFrom, p.nightTo);
	return { night, camera: p.camera && !night, mic: p.mic && !night };
}

export function showsArea(p: Pick<DeviceProfile, 'areas'>, key: string): boolean {
	return p.areas.length === 0 || (p.areas as string[]).includes(key);
}

export function allowsMember(p: Pick<DeviceProfile, 'members'>, id: string): boolean {
	return p.members.length === 0 || p.members.includes(id);
}
