/**
 * Handy als Fernbedienung: Befehle für ein Gerät (Fernseher, Tablet) liegen kurz im Speicher.
 * Das Gerät hört auf das Live-Thema „remote“ und holt sie sich über /kiosk/remote ab.
 */
import { randomUUID } from 'node:crypto';
import { publish } from './events.js';
import { RateLimiter } from './rate-limit.js';
import type { RemoteCommand } from '#lib/tv.js';

/** Was nicht binnen 30 Sekunden abgeholt wird, ist veraltet (Pfeiltasten von vorhin) */
export const REMOTE_TTL_MS = 30_000;
const MAX_QUEUE = 20;
/** Schnelles Tippen auf die Pfeile ja, Dauerfeuer nein */
const limiter = new RateLimiter(120, 60_000);

export type QueuedRemote = { id: string; cmd: RemoteCommand; from: string; at: number };

const queues: Record<string, QueuedRemote[]> = {};

export function sendRemote(
	familyId: string,
	deviceId: string,
	cmd: RemoteCommand,
	from: { id: string; name: string },
	now = Date.now()
): boolean {
	if (!limiter.consume(from.id)) return false;
	const fresh = (queues[deviceId] ?? []).filter((q) => now - q.at < REMOTE_TTL_MS);
	queues[deviceId] = [...fresh, { id: randomUUID(), cmd, from: from.name, at: now }].slice(
		-MAX_QUEUE
	);
	publish(familyId, 'remote');
	return true;
}

/** Abholen und leeren: jeder Befehl läuft genau einmal */
export function takeRemote(deviceId: string, now = Date.now()): QueuedRemote[] {
	const list = (queues[deviceId] ?? []).filter((q) => now - q.at < REMOTE_TTL_MS);
	delete queues[deviceId];
	return list;
}
