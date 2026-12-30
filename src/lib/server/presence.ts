/**
 * Kamera und Mikro aus, „Was speicherst du?“ (P4).
 */
import { eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { devices, type Family } from './db/schema.js';
import { publish } from './events.js';
import { levelOf } from './biometrics.js';

/** Kamera und Mikro: höchstens so lange am Stück aus */
export const MAX_OFF_MINUTES = 24 * 60;

/** Kamera und Mikro dieses Tablets für `minutes` aus (0 = wieder an) */
export async function setCameraOff(deviceId: string, familyId: string, minutes: number) {
	const until =
		minutes > 0 ? new Date(Date.now() + Math.min(minutes, MAX_OFF_MINUTES) * 60_000) : null;
	await db
		.update(devices)
		.set({ cameraOffUntil: until, presence: null })
		.where(eq(devices.id, deviceId));
	publish(familyId, 'presence');
	return until;
}

/** Ehrliche Antwort auf „Was speicherst du?“ – passend zu den Einstellungen der Familie */
export function privacyText(family: Family, opts: { ai: boolean }) {
	const face = levelOf(family, 'face') !== 'off';
	const voice = levelOf(family, 'voice') !== 'off';
	const parts = ['Ich speichere keine Fotos, keine Videos und keine Tonaufnahmen.'];
	if (face || voice) {
		parts.push(
			`Von ${face && voice ? 'Gesicht und Stimme' : face ? 'Gesichtern' : 'Stimmen'} merke ich mir nur Zahlen, aus denen man kein Bild und keinen Ton machen kann – und nur von denen, die das eingerichtet haben.`
		);
	}
	if (family.faceWatch) {
		parts.push(
			'Wer gerade im Raum ist, weiß ich nur für zwei Minuten. Unbekannte Gesichter merke ich mir gar nicht.'
		);
	}
	parts.push(
		opts.ai
			? 'Was ihr zu mir sagt, wird zu Text; zum Verstehen geht dieser Text an die eingestellte KI, danach wird er verworfen.'
			: 'Was ihr zu mir sagt, wird zu Text und danach verworfen.'
	);
	if (family.voiceTts === 'elevenlabs' && family.voiceElevenKey) {
		parts.push(
			'Meine eigenen Antworten von ElevenLabs speichere ich, damit sie beim nächsten Mal nichts kosten – in den Einstellungen kann man sie löschen.'
		);
	}
	parts.push(
		'Was ich ändere, steht im Änderungsprotokoll, wer erkannt wurde 90 Tage lang im Trefferprotokoll.'
	);
	parts.push('Sag „Kamera aus“, dann sind Kamera und Mikro eine Stunde lang aus.');
	return parts.join(' ');
}
