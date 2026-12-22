import { describe, expect, it } from 'vitest';
import {
	MAX_POST_PHOTO_BYTES,
	MAX_POST_THUMB_BYTES,
	postPhotoAlt,
	postPhotoProblem,
	postSummary
} from './post-photo';

const jpeg = (size = 10) => {
	const b = new Uint8Array(size);
	b.set([0xff, 0xd8, 0xff]);
	return b;
};
const ok = { data: jpeg(), thumb: jpeg(), width: 1280, height: 960 };

describe('postPhotoProblem', () => {
	it('nimmt ein gültiges Foto an', () => {
		expect(postPhotoProblem(ok)).toBeNull();
	});

	it('lehnt Nicht-Bilder ab (Foto oder Vorschau)', () => {
		const text = new TextEncoder().encode('<svg></svg>');
		expect(postPhotoProblem({ ...ok, data: text })).toMatch(/kein Foto/);
		expect(postPhotoProblem({ ...ok, thumb: text })).toMatch(/kein Foto/);
	});

	it('lehnt zu große Dateien ab, die Grenze selbst ist erlaubt', () => {
		expect(postPhotoProblem({ ...ok, data: jpeg(MAX_POST_PHOTO_BYTES) })).toBeNull();
		expect(postPhotoProblem({ ...ok, data: jpeg(MAX_POST_PHOTO_BYTES + 1) })).toMatch(/zu groß/);
		expect(postPhotoProblem({ ...ok, thumb: jpeg(MAX_POST_THUMB_BYTES) })).toBeNull();
		expect(postPhotoProblem({ ...ok, thumb: jpeg(MAX_POST_THUMB_BYTES + 1) })).toMatch(/zu groß/);
	});

	it('prüft die Maße', () => {
		expect(postPhotoProblem({ ...ok, width: 4096, height: 1 })).toBeNull();
		for (const [width, height] of [
			[0, 960],
			[1280, 0],
			[4097, 960],
			[1280, 4097],
			[12.5, 960],
			[Number.NaN, 960],
			[-1, 960]
		]) {
			expect(postPhotoProblem({ ...ok, width, height })).toBe('Ungültige Bildgröße.');
		}
	});
});

describe('postSummary', () => {
	it('kennzeichnet Fotos', () => {
		expect(postSummary('', true)).toBe('📷 Foto');
		expect(postSummary('Schau mal!', true)).toBe('📷 Schau mal!');
		expect(postSummary('Nur Text', false)).toBe('Nur Text');
	});

	it('kürzt lange Texte', () => {
		expect(postSummary('a'.repeat(140), false)).toBe('a'.repeat(140));
		const long = postSummary('a'.repeat(141), false);
		expect(long).toHaveLength(140);
		expect(long.endsWith('…')).toBe(true);
		expect(postSummary('x'.repeat(10), true, 8)).toBe('📷 xxxx…');
	});
});

describe('postPhotoAlt', () => {
	it('nennt, wer es geschickt hat, und den Text', () => {
		expect(postPhotoAlt('Lina', '')).toBe('Foto von Lina');
		expect(postPhotoAlt(null, '')).toBe('Foto');
		expect(postPhotoAlt('Lina', 'Mein Bild')).toBe('Foto von Lina: Mein Bild');
		const alt = postPhotoAlt(undefined, 'b'.repeat(100));
		expect(alt).toBe(`Foto: ${'b'.repeat(79)}…`);
		expect(postPhotoAlt('Ben', 'c'.repeat(80))).toBe(`Foto von Ben: ${'c'.repeat(80)}`);
	});
});
