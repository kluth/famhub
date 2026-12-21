/**
 * Fotos für den Bildschirmschoner: reine Logik (Browser und Server).
 */

/** Längste Kante der gespeicherten Fotos – reicht für das Tablet (1280×800) mit Reserve. */
export const PHOTO_EDGE = 1920;
/** Vorschaubilder in der App: quadratisch */
export const THUMB_EDGE = 480;
/** Höchstens so viele Fotos je Familie */
export const MAX_PHOTOS = 1000;
/** Größe eines gespeicherten Fotos bzw. Vorschaubilds (Byte) */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
export const MAX_THUMB_BYTES = 512 * 1024;

export const SCREENSAVER_MINUTES = [0, 1, 2, 5, 10, 15, 30] as const;
export const SLIDE_SECONDS = [5, 10, 15, 30, 60] as const;

export type ImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
const has = (bytes: Uint8Array, offset: number, expected: number[]) =>
	expected.every((v, i) => bytes[offset + i] === v);

/** Bildformat an den ersten Bytes erkennen – nie dem angegebenen Typ vertrauen. */
export function sniffImage(bytes: Uint8Array): ImageMime | null {
	if (has(bytes, 0, [0xff, 0xd8, 0xff])) return 'image/jpeg';
	if (has(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
	if (has(bytes, 0, ascii('RIFF')) && has(bytes, 8, ascii('WEBP'))) return 'image/webp';
	return null;
}

/** Maße, um ein Bild in `edge`×`edge` einzupassen (nie vergrößern). */
export function fitInside(width: number, height: number, edge: number) {
	const scale = Math.min(1, edge / Math.max(width, height));
	return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Ausschnitt für ein quadratisches Vorschaubild aus der Bildmitte. */
export function centerSquare(width: number, height: number) {
	const size = Math.min(width, height);
	return { x: Math.round((width - size) / 2), y: Math.round((height - size) / 2), size };
}

/** Gemischte Reihenfolge (Fisher-Yates); `random` austauschbar für Tests. */
export function shuffled<T>(list: readonly T[], random = Math.random): T[] {
	const out = [...list];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

/** „5s“ / „0.5s“ (Google-Dauer) in Millisekunden, mit Grenzen. */
export function durationMs(value: string | undefined, fallback: number, min = 500, max = 60_000) {
	const m = /^(\d+(?:\.\d+)?)s$/.exec(value ?? '');
	if (!m) return fallback;
	return Math.min(max, Math.max(min, Math.round(Number(m[1]) * 1000)));
}
