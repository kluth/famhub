/** Taugt ein Kamerabild zum Erkennen? Reine Logik, damit sie testbar ist. */

export type ShotCheck = { ok: true } | { ok: false; hint: 'none' | 'closer' | 'center' | 'blurry' };

/** Gesicht muss mindestens so breit sein (Anteil an der Bildbreite) */
export const MIN_FACE_SHARE = 0.12;
/** Gesichtsmitte höchstens so weit von der Bildmitte entfernt (Anteil) */
export const MAX_OFFCENTER = 0.3;
export const MIN_SCORE = 0.75;

export function checkShot(
	shot: {
		box: [number, number, number, number];
		score: number;
		width: number;
		height: number;
	} | null
): ShotCheck {
	if (!shot || shot.width <= 0 || shot.height <= 0) return { ok: false, hint: 'none' };
	const [x, y, w, h] = shot.box;
	if (w / shot.width < MIN_FACE_SHARE) return { ok: false, hint: 'closer' };
	const cx = (x + w / 2) / shot.width - 0.5;
	const cy = (y + h / 2) / shot.height - 0.5;
	if (Math.abs(cx) > MAX_OFFCENTER || Math.abs(cy) > MAX_OFFCENTER) {
		return { ok: false, hint: 'center' };
	}
	if (shot.score < MIN_SCORE) return { ok: false, hint: 'blurry' };
	return { ok: true };
}

export const HINTS: Record<Exclude<ShotCheck, { ok: true }>['hint'], string> = {
	none: 'Schau in die Kamera 🙂',
	closer: 'Komm etwas näher',
	center: 'Geh ein Stück in die Mitte',
	blurry: 'Halt kurz still'
};

/** Anleitung beim Einlernen: so variieren die Aufnahmen etwas */
export const ENROLL_STEPS = [
	'Schau geradeaus in die Kamera',
	'Dreh den Kopf ein kleines bisschen nach links',
	'Und ein kleines bisschen nach rechts',
	'Jetzt lächeln 😄',
	'Noch einmal geradeaus'
];
