/**
 * Durchsage vom Handy aufs Tablet (DZ-17): kurz im Speicher, das Tablet liest sie über
 * das Live-Thema „announce“ und spricht oder zeigt sie. Nach 2 Minuten ist sie vorbei.
 */
import { randomUUID } from 'node:crypto';
import { publish } from './events.js';
import { FormError } from './validation.js';

export const ANNOUNCE_TTL_MS = 2 * 60_000;
export const ANNOUNCE_MAX = 140;
const COOLDOWN_MS = 15_000;

export type Announcement = {
	id: string;
	text: string;
	from: string;
	/** Nur dieses Tablet (null: alle) */
	deviceId: string | null;
	gong: boolean;
	at: number;
};

const store: Record<string, Announcement[]> = {};
const lastBy: Record<string, number> = {};

export function announce(
	familyId: string,
	input: { text: string; from: string; fromId: string; deviceId: string | null; gong: boolean },
	now = Date.now()
): Announcement {
	const text = input.text.trim().replace(/\s+/g, ' ').slice(0, ANNOUNCE_MAX);
	if (!text && !input.gong) throw new FormError('Was soll durchgesagt werden?', 'text');
	if (now - (lastBy[input.fromId] ?? 0) < COOLDOWN_MS) {
		throw new FormError('Gerade erst durchgesagt – bitte kurz warten.');
	}
	lastBy[input.fromId] = now;
	const a: Announcement = {
		id: randomUUID(),
		text,
		from: input.from,
		deviceId: input.deviceId,
		gong: input.gong,
		at: now
	};
	store[familyId] = [...fresh(familyId, now), a].slice(-5);
	publish(familyId, 'announce');
	return a;
}

function fresh(familyId: string, now: number) {
	return (store[familyId] ?? []).filter((a) => now - a.at < ANNOUNCE_TTL_MS);
}

/** Was dieses Tablet gerade durchsagen soll */
export function announcementsFor(familyId: string, deviceId: string, now = Date.now()) {
	return fresh(familyId, now).filter((a) => !a.deviceId || a.deviceId === deviceId);
}
