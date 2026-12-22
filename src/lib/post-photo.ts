/**
 * Fotos in Pinnwand-Nachrichten: reine Logik (Browser und Server).
 */
import { sniffImage } from './photos';

/** Längste Kante – das Tablet zeigt höchstens ~1280 px breit */
export const POST_PHOTO_EDGE = 1280;
/** Zielgröße im Browser; Formular samt Vorschau bleibt so klar unter 1 MB (BODY_SIZE_LIMIT) */
export const POST_PHOTO_TARGET = 450 * 1024;
export const MAX_POST_PHOTO_BYTES = 700 * 1024;
export const MAX_POST_THUMB_BYTES = 200 * 1024;
const MAX_EDGE = 4096;

export type PostPhotoInput = {
	data: Uint8Array;
	thumb: Uint8Array;
	width: number;
	height: number;
};

const validEdge = (n: number) => Number.isInteger(n) && n > 0 && n <= MAX_EDGE;

/** Was an einem hochgeladenen Foto nicht stimmt – oder `null`, wenn alles passt. */
export function postPhotoProblem(photo: PostPhotoInput): string | null {
	if (!sniffImage(photo.data) || !sniffImage(photo.thumb)) {
		return 'Das ist kein Foto (erlaubt: JPEG, PNG, WebP).';
	}
	if (
		photo.data.byteLength > MAX_POST_PHOTO_BYTES ||
		photo.thumb.byteLength > MAX_POST_THUMB_BYTES
	) {
		return 'Das Foto ist zu groß.';
	}
	if (!validEdge(photo.width) || !validEdge(photo.height)) return 'Ungültige Bildgröße.';
	return null;
}

/** Text für Mitteilungen: „📷 Foto“ bzw. „📷 Text“, gekürzt. */
export function postSummary(text: string, hasPhoto: boolean, max = 140): string {
	const body = hasPhoto ? (text ? `📷 ${text}` : '📷 Foto') : text;
	return body.length > max ? `${body.slice(0, max - 1)}…` : body;
}

/** Alternativtext fürs Foto */
export function postPhotoAlt(author: string | null | undefined, text: string): string {
	const who = author ? `Foto von ${author}` : 'Foto';
	return text ? `${who}: ${text.length > 80 ? `${text.slice(0, 79)}…` : text}` : who;
}
