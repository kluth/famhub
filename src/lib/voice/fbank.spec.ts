import { describe, expect, it } from 'vitest';
import { encodeWav } from './audio';
import { FBANK_BINS, fbank, frameCount, readWav } from './fbank';

const tone = (hz: number, seconds = 1, rate = 16000) =>
	Float32Array.from(
		{ length: seconds * rate },
		(_, i) => 0.3 * Math.sin((2 * Math.PI * hz * i) / rate)
	);

describe('readWav', () => {
	it('liest, was der Browser schickt', () => {
		const samples = Float32Array.from([0, 0.5, -0.5, 1, -1]);
		const wav = readWav(new Uint8Array(encodeWav(samples, 16000)));
		expect(wav?.rate).toBe(16000);
		expect(wav?.samples.length).toBe(5);
		expect(wav?.samples[1]).toBeCloseTo(0.5, 3);
		expect(wav?.samples[2]).toBeCloseTo(-0.5, 3);
		expect(wav?.samples[4]).toBeCloseTo(-1, 3);
	});

	it('überspringt fremde Abschnitte vor den Daten', () => {
		const plain = new Uint8Array(encodeWav(Float32Array.from([0.25, -0.25]), 16000));
		const list = new Uint8Array([...new TextEncoder().encode('LIST'), 3, 0, 0, 0, 1, 2, 3, 0]);
		const bytes = new Uint8Array([...plain.subarray(0, 36), ...list, ...plain.subarray(36)]);
		expect(readWav(bytes)?.samples[0]).toBeCloseTo(0.25, 3);
	});

	it('nimmt bei Stereo den ersten Kanal', () => {
		const bytes = new Uint8Array(encodeWav(Float32Array.from([0.5, -0.5, 0.25, -0.25]), 16000));
		const view = new DataView(bytes.buffer);
		view.setUint16(22, 2, true);
		const wav = readWav(bytes);
		expect(wav?.samples.length).toBe(2);
		expect(wav?.samples[1]).toBeCloseTo(0.25, 3);
	});

	it('lehnt anderes ab', () => {
		expect(readWav(new Uint8Array(10))).toBeNull();
		expect(readWav(new TextEncoder().encode('x'.repeat(60)))).toBeNull();
		const float = new Uint8Array(encodeWav(Float32Array.from([0.1]), 16000));
		new DataView(float.buffer).setUint16(20, 3, true);
		expect(readWav(float)).toBeNull();
		const eight = new Uint8Array(encodeWav(Float32Array.from([0.1]), 16000));
		new DataView(eight.buffer).setUint16(34, 8, true);
		expect(readWav(eight)).toBeNull();
		// Kopf ohne Daten-Abschnitt
		expect(
			readWav(new Uint8Array(encodeWav(new Float32Array(0), 16000)).subarray(0, 36))
		).toBeNull();
	});
});

describe('fbank', () => {
	it('zählt Frames wie Kaldi (10 ms Schritt, Ränder gespiegelt)', () => {
		expect(frameCount(16000)).toBe(100);
		expect(frameCount(16079)).toBe(100);
		expect(frameCount(16080)).toBe(101);
		expect(fbank(tone(440)).frames).toBe(100);
		expect(fbank(new Float32Array(0))).toEqual({ frames: 0, data: new Float32Array(0) });
	});

	it('liefert 80 Bänder je Frame, im Mittel null', () => {
		const { frames, data } = fbank(tone(440));
		expect(data.length).toBe(frames * FBANK_BINS);
		for (const b of [0, 40, 79]) {
			let sum = 0;
			for (let f = 0; f < frames; f++) sum += data[f * FBANK_BINS + b];
			expect(Math.abs(sum / frames)).toBeLessThan(1e-4);
		}
		expect(data.every(Number.isFinite)).toBe(true);
	});

	it('findet einen hohen Ton weiter oben als einen tiefen', () => {
		// Mittelwert wird abgezogen – also das Band suchen, das sich zwischen zwei Tönen am meisten unterscheidet
		const peak = (hz: number) => {
			const half = new Float32Array(32000);
			half.set(tone(hz));
			const { frames, data } = fbank(half);
			// erster Frame mit Ton minus letzter (Stille)
			let best = 0;
			for (let b = 1; b < FBANK_BINS; b++) {
				const d = (k: number) => data[10 * FBANK_BINS + k] - data[(frames - 10) * FBANK_BINS + k];
				if (d(b) > d(best)) best = b;
			}
			return best;
		};
		const low = peak(300);
		const high = peak(3000);
		expect(low).toBeGreaterThan(5);
		expect(low).toBeLessThan(25);
		expect(high).toBeGreaterThan(50);
		expect(high).toBeLessThan(65);
	});
});
