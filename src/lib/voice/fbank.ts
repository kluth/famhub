/**
 * Merkmale für die Stimmerkennung: Kaldi-kompatible Mel-Filterbank (80 Bänder, 25 ms
 * Fenster, 10 ms Schritt), so wie sie das Sprecher-Modell (WeSpeaker) beim Training sah.
 * Rein rechnerisch, ohne Abhängigkeiten – läuft im Server und im Test.
 */

export const FBANK_RATE = 16_000;
export const FBANK_BINS = 80;
const FRAME_LENGTH = 400; // 25 ms
const FRAME_SHIFT = 160; // 10 ms
const FFT_SIZE = 512;
const PREEMPH = 0.97;
const LOW_FREQ = 20;
const HIGH_FREQ = FBANK_RATE / 2 - 400;
const EPSILON = 1.1920928955078125e-7;

/** 16-bit-PCM-WAV (mono) lesen; liefert Abtastwerte in [-1, 1] oder null */
export function readWav(bytes: Uint8Array): { rate: number; samples: Float32Array } | null {
	if (bytes.length < 44) return null;
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
	if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
	let at = 12;
	let rate = 0;
	let channels = 0;
	let bits = 0;
	let format = 0;
	while (at + 8 <= bytes.length) {
		const id = tag(at);
		const size = view.getUint32(at + 4, true);
		const body = at + 8;
		if (id === 'fmt ' && size >= 16) {
			format = view.getUint16(body, true);
			channels = view.getUint16(body + 2, true);
			rate = view.getUint32(body + 4, true);
			bits = view.getUint16(body + 14, true);
		} else if (id === 'data') {
			if (format !== 1 || bits !== 16 || channels < 1) return null;
			const end = Math.min(bytes.length, body + size);
			const count = Math.floor((end - body) / (2 * channels));
			const samples = new Float32Array(count);
			for (let i = 0; i < count; i++) {
				samples[i] = view.getInt16(body + i * 2 * channels, true) / 32768;
			}
			return { rate, samples };
		}
		at = body + size + (size % 2);
	}
	return null;
}

const mel = (hz: number) => 1127 * Math.log(1 + hz / 700);

function melBanks(): { start: number; weights: Float64Array }[] {
	const binWidth = FBANK_RATE / FFT_SIZE;
	const low = mel(LOW_FREQ);
	const high = mel(HIGH_FREQ);
	const delta = (high - low) / (FBANK_BINS + 1);
	const banks = [];
	for (let b = 0; b < FBANK_BINS; b++) {
		const left = low + b * delta;
		const center = left + delta;
		const right = center + delta;
		let start = -1;
		const all: number[] = [];
		for (let i = 0; i < FFT_SIZE / 2; i++) {
			const m = mel(binWidth * i);
			if (m > left && m < right) {
				if (start < 0) start = i;
				all.push(m <= center ? (m - left) / (center - left) : (right - m) / (right - center));
			}
		}
		banks.push({ start: Math.max(start, 0), weights: Float64Array.from(all) });
	}
	return banks;
}

let cachedBanks: ReturnType<typeof melBanks> | null = null;
let cachedWindow: Float64Array | null = null;

function poveyWindow(): Float64Array {
	const w = new Float64Array(FRAME_LENGTH);
	const a = (2 * Math.PI) / (FRAME_LENGTH - 1);
	for (let i = 0; i < FRAME_LENGTH; i++) w[i] = Math.pow(0.5 - 0.5 * Math.cos(a * i), 0.85);
	return w;
}

/** In-place-FFT (Radix 2) */
function fft(re: Float64Array, im: Float64Array) {
	const n = re.length;
	for (let i = 1, j = 0; i < n; i++) {
		let bit = n >> 1;
		for (; j & bit; bit >>= 1) j ^= bit;
		j ^= bit;
		if (i < j) {
			[re[i], re[j]] = [re[j], re[i]];
			[im[i], im[j]] = [im[j], im[i]];
		}
	}
	for (let len = 2; len <= n; len <<= 1) {
		const angle = (-2 * Math.PI) / len;
		const wr = Math.cos(angle);
		const wi = Math.sin(angle);
		for (let i = 0; i < n; i += len) {
			let cr = 1;
			let ci = 0;
			for (let k = 0; k < len / 2; k++) {
				const a = i + k;
				const b = a + len / 2;
				const tr = re[b] * cr - im[b] * ci;
				const ti = re[b] * ci + im[b] * cr;
				re[b] = re[a] - tr;
				im[b] = im[a] - ti;
				re[a] += tr;
				im[a] += ti;
				const next = cr * wr - ci * wi;
				ci = cr * wi + ci * wr;
				cr = next;
			}
		}
	}
}

/** Anzahl der Frames (Kaldi, snip_edges = false) */
export const frameCount = (samples: number) =>
	Math.floor((samples + FRAME_SHIFT / 2) / FRAME_SHIFT);

/**
 * Log-Mel-Filterbank, je Frame 80 Werte, Mittelwert über die Zeit abgezogen.
 * `samples` in [-1, 1] bei 16 kHz.
 */
export function fbank(samples: Float32Array): { frames: number; data: Float32Array } {
	cachedBanks ??= melBanks();
	cachedWindow ??= poveyWindow();
	const banks = cachedBanks;
	const window = cachedWindow;
	const n = samples.length;
	const frames = n > 0 ? frameCount(n) : 0;
	const data = new Float32Array(frames * FBANK_BINS);
	const re = new Float64Array(FFT_SIZE);
	const im = new Float64Array(FFT_SIZE);
	const frame = new Float64Array(FRAME_LENGTH);
	for (let f = 0; f < frames; f++) {
		const start = f * FRAME_SHIFT + FRAME_SHIFT / 2 - FRAME_LENGTH / 2;
		let sum = 0;
		for (let s = 0; s < FRAME_LENGTH; s++) {
			let at = start + s;
			// an den Rändern spiegeln
			while (at < 0 || at >= n) at = at < 0 ? -at - 1 : 2 * n - 1 - at;
			frame[s] = samples[at] * 32768;
			sum += frame[s];
		}
		const mean = sum / FRAME_LENGTH;
		for (let s = 0; s < FRAME_LENGTH; s++) frame[s] -= mean;
		for (let s = FRAME_LENGTH - 1; s > 0; s--) frame[s] -= PREEMPH * frame[s - 1];
		frame[0] -= PREEMPH * frame[0];
		re.fill(0);
		im.fill(0);
		for (let s = 0; s < FRAME_LENGTH; s++) re[s] = frame[s] * window[s];
		fft(re, im);
		const row = f * FBANK_BINS;
		for (let b = 0; b < FBANK_BINS; b++) {
			const { start: first, weights } = banks[b];
			let energy = 0;
			for (let k = 0; k < weights.length; k++) {
				const i = first + k;
				energy += weights[k] * (re[i] * re[i] + im[i] * im[i]);
			}
			data[row + b] = Math.log(Math.max(energy, EPSILON));
		}
	}
	// Mittelwert je Band abziehen (wie WeSpeaker)
	if (frames > 0) {
		for (let b = 0; b < FBANK_BINS; b++) {
			let sum = 0;
			for (let f = 0; f < frames; f++) sum += data[f * FBANK_BINS + b];
			const mean = sum / frames;
			for (let f = 0; f < frames; f++) data[f * FBANK_BINS + b] -= mean;
		}
	}
	return { frames, data };
}
