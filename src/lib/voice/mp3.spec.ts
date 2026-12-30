import { describe, expect, it } from 'vitest';
import { audioFrames, frameAt, joinMp3 } from './mp3';

/** MPEG1 Layer III, 128 kbit/s, 44,1 kHz, Stereo: 417 Bytes je Frame */
function frame(fill: number, tag?: string) {
	const f = new Uint8Array(417).fill(fill);
	f.set([0xff, 0xfb, 0x90, 0x00]);
	if (tag)
		f.set(
			[...tag].map((c) => c.charCodeAt(0)),
			36
		);
	return f;
}
const cat = (...parts: Uint8Array[]) => {
	const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
	let at = 0;
	for (const p of parts) {
		out.set(p, at);
		at += p.length;
	}
	return out;
};

describe('MP3 zusammenfügen', () => {
	it('liest Frame-Köpfe', () => {
		expect(frameAt(frame(1), 0)).toEqual({ length: 417, sideInfo: 32 });
		// MPEG2, 64 kbit/s, 24 kHz, Mono
		expect(frameAt(new Uint8Array([0xff, 0xf3, 0x84, 0xc0]), 0)).toEqual({
			length: 192,
			sideInfo: 9
		});
		expect(frameAt(new Uint8Array([0x49, 0x44, 0x33, 0x04]), 0)).toBe(null);
		expect(frameAt(new Uint8Array([0xff, 0xfb]), 0)).toBe(null);
	});

	it('entfernt ID3 und den Xing-Kopf', () => {
		const id3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 5, 1, 2, 3, 4, 5]);
		const file = cat(id3, frame(0, 'Xing'), frame(7), frame(8));
		expect(audioFrames(file)).toEqual(cat(frame(7), frame(8)));
		expect(audioFrames(cat(frame(0, 'Info'), frame(7)))).toEqual(frame(7));
		const v1 = new Uint8Array(128).fill(0x20);
		v1.set([0x54, 0x41, 0x47]);
		expect(audioFrames(cat(frame(7), v1))).toEqual(frame(7));
		expect(audioFrames(frame(7))).toEqual(frame(7));
	});

	it('hängt Stücke aneinander', () => {
		const a = cat(frame(0, 'Xing'), frame(1));
		const b = cat(frame(0, 'Info'), frame(2), frame(3));
		expect(joinMp3([a, b])).toEqual(cat(frame(1), frame(2), frame(3)));
		expect(joinMp3([a])).toBe(a);
	});
});
