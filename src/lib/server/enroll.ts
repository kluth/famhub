import { randomUUID } from 'node:crypto';
import type { BiometricKind } from '#lib/biometrics.js';

/**
 * Einlernen am Tablet, angestoßen vom Handy der Eltern: Das Tablet zeigt dann die Kamera
 * (bzw. das Mikrofon) für genau diese Person. Nur im Speicher – nach 5 Minuten verfällt es.
 */
export type EnrollRequest = {
	token: string;
	memberId: string;
	name: string;
	kind: BiometricKind;
	/** Neu einlernen: alte Aufnahmen ersetzen statt ergänzen */
	fresh: boolean;
	expires: number;
};

const TTL_MS = 5 * 60_000;
const pending = new Map<string, EnrollRequest>();

export function requestEnroll(
	deviceId: string,
	member: { id: string; displayName: string },
	kind: BiometricKind,
	now = Date.now(),
	fresh = false
): EnrollRequest {
	const request = {
		token: randomUUID(),
		memberId: member.id,
		name: member.displayName,
		kind,
		fresh,
		expires: now + TTL_MS
	};
	pending.set(deviceId, request);
	return request;
}

export function pendingEnroll(deviceId: string, now = Date.now()): EnrollRequest | null {
	const request = pending.get(deviceId);
	if (!request) return null;
	if (request.expires <= now) {
		pending.delete(deviceId);
		return null;
	}
	return request;
}

/** Holt die Anfrage ab (einmalig), wenn das Token passt. */
export function takeEnroll(deviceId: string, token: string, now = Date.now()) {
	const request = pendingEnroll(deviceId, now);
	if (!request || request.token !== token) return null;
	pending.delete(deviceId);
	return request;
}

export function cancelEnroll(deviceId: string) {
	pending.delete(deviceId);
}
