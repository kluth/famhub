import { error, json } from '@sveltejs/kit';
import { allowsMember, normalizeProfile } from '#lib/device-profile.js';
import type { RequestEvent, RequestHandler } from './$types';
import {
	extendKioskMember,
	getKioskMember,
	requireDevice,
	setKioskMember
} from '#lib/server/auth.js';
import { getFamilyMember } from '#lib/server/families.js';
import { checkMemberPin } from '#lib/server/pin.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { disguised, learnFromPin, recognize, rememberMiss } from '#lib/server/biometrics.js';
import { forgetFaceSignIn, noteFaceSignIn } from '#lib/server/greeting.js';
import { MAX_PROBES, noMatchText, parseVectors } from '#lib/biometrics.js';

/** Zusätzlich zur Sperre pro Mitglied: max. 30 PIN-Versuche je Tablet in 15 Minuten. */
const devicePinLimiter = new RateLimiter(30, 15 * 60 * 1000);
/** Gesicht/Stimme: das Tablet versucht es von selbst mehrmals – etwas großzügiger */
const deviceBioLimiter = new RateLimiter(60, 15 * 60 * 1000);
const timeFmt = new Intl.DateTimeFormat('de-DE', { timeStyle: 'short' });

/**
 * JSON statt Formular: Browser senden `application/json` cross-origin nie ohne
 * CORS-Preflight, damit ist der Endpunkt ohne CSRF-Token sicher.
 */
function requireJson(event: RequestEvent) {
	const type = event.request.headers.get('content-type') ?? '';
	if (!type.startsWith('application/json')) error(415, 'JSON erwartet');
}

/**
 * Anmelden am Tablet: Avatar antippen, ggf. PIN – oder Gesicht zeigen bzw. etwas sagen
 * (`face`/`voice`: Merkmale aus Kamerabildern bzw. Aufnahmen; mit `memberId` wird nur
 * geprüft, ob es diese Person ist).
 */
/** Geräteprofil (P14): an diesem Tablet meldet sich nur an, wer im Profil steht */
function notHere() {
	return json(
		{ ok: false, error: 'An diesem Tablet kannst du dich nicht anmelden.', reason: 'device' },
		{ status: 403 }
	);
}

export const POST: RequestHandler = async (event) => {
	requireJson(event);
	const { device, family } = requireDevice(event);
	const body = (await event.request.json().catch(() => ({}))) as {
		memberId?: unknown;
		pin?: unknown;
		face?: unknown;
		voice?: unknown;
	};
	const memberId = typeof body.memberId === 'string' ? body.memberId : '';
	const pin = typeof body.pin === 'string' ? body.pin : '';

	const kind = body.face !== undefined ? 'face' : body.voice !== undefined ? 'voice' : null;
	if (kind) {
		if (!deviceBioLimiter.consume(device.id)) {
			return json(
				{ ok: false, error: 'Zu viele Versuche. Bitte später erneut versuchen.' },
				{ status: 429 }
			);
		}
		if (kind === 'face' && disguised(family)) {
			return json(
				{
					ok: false,
					error: 'Heute ist Verkleidungstag – bitte auf dein Bild tippen.',
					reason: 'disguise'
				},
				{ status: 400 }
			);
		}
		const probes = parseVectors(kind === 'face' ? body.face : body.voice, kind, MAX_PROBES);
		const result = await recognize(family, kind, probes, memberId || undefined);
		if (!result.ok) {
			if (kind === 'face' && !memberId) rememberMiss(device.id, probes);
			const target = memberId ? await getFamilyMember(family.id, memberId) : null;
			const error =
				target && (result.reason === 'unknown' || result.reason === 'unsure')
					? `Ich bin mir nicht sicher, ob du ${target.displayName} bist.`
					: noMatchText(kind, result.reason);
			return json({ ok: false, error, reason: result.reason }, { status: 400 });
		}
		const recognized = await getFamilyMember(family.id, result.memberId);
		if (!recognized) return json({ ok: false, error: 'Profil nicht gefunden.' }, { status: 404 });
		if (!allowsMember(normalizeProfile(device.profile), recognized.id)) return notHere();
		// Stimme und Gesicht derselben Person: zählt wie PIN
		const before = await getKioskMember(device);
		const via =
			before?.id === recognized.id &&
			((kind === 'voice' && device.activeMemberVia === 'face') ||
				(kind === 'face' && device.activeMemberVia === 'voice'))
				? 'face+voice'
				: kind;
		await setKioskMember(device.id, recognized.id, via);
		if (kind === 'face') noteFaceSignIn(device.id, recognized.id);
		return json({ ok: true, memberId: recognized.id, name: recognized.displayName });
	}

	const member = await getFamilyMember(family.id, memberId);
	if (!member) return json({ ok: false, error: 'Profil nicht gefunden.' }, { status: 404 });
	if (!allowsMember(normalizeProfile(device.profile), member.id)) return notHere();

	if (!member.pinHash) {
		if (member.role === 'parent') {
			return json(
				{ ok: false, error: 'Bitte lege zuerst in der App eine PIN fest.' },
				{ status: 400 }
			);
		}
		await setKioskMember(device.id, member.id, 'tap');
		return json({ ok: true });
	}

	if (!devicePinLimiter.consume(device.id)) {
		return json(
			{ ok: false, error: 'Zu viele Versuche. Bitte später erneut versuchen.' },
			{ status: 429 }
		);
	}
	const result = await checkMemberPin(member, pin);
	if (!result.ok) {
		const message =
			result.reason === 'locked'
				? `Zu viele Fehlversuche – gesperrt bis ${timeFmt.format(result.retryAt)} Uhr.`
				: 'Falsche PIN.';
		return json({ ok: false, error: message }, { status: 400 });
	}
	await setKioskMember(device.id, member.id, 'pin');
	// Gesicht eben nicht erkannt, dann PIN: das Tablet lernt das Gesicht von eben dazu
	const learned = await learnFromPin(family, device.id, member.id).catch(() => false);
	return json({ ok: true, learned });
};

/** Hält die Anmeldung aktiv, solange am Tablet etwas passiert. */
export const PUT: RequestHandler = async (event) => {
	requireJson(event);
	const { device } = requireDevice(event);
	const member = await getKioskMember(device);
	const active = member ? await extendKioskMember(device.id, member.id) : false;
	return json({ ok: true, active });
};

export const DELETE: RequestHandler = async (event) => {
	requireJson(event);
	const { device } = requireDevice(event);
	forgetFaceSignIn(device.id);
	await setKioskMember(device.id, null);
	return json({ ok: true });
};
