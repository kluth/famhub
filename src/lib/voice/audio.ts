/**
 * Audio-Hilfen für die Sprachsteuerung (im Browser und in Tests nutzbar):
 * Lautstärke, WAV-Kodierung für Whisper und Satzende-Erkennung.
 */

export const STT_SAMPLE_RATE = 16_000;

/** Effektivwert (Lautstärke) eines Blocks */
export function rms(samples: Float32Array): number {
	let sum = 0;
	for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
	return Math.sqrt(sum / Math.max(1, samples.length));
}

/** Herunterrechnen durch Mittelwertbildung – für Sprache völlig ausreichend. */
export function downsample(
	input: Float32Array,
	fromRate: number,
	toRate = STT_SAMPLE_RATE
): Float32Array {
	if (fromRate === toRate) return input;
	const ratio = fromRate / toRate;
	const out = new Float32Array(Math.floor(input.length / ratio));
	for (let i = 0; i < out.length; i++) {
		const start = Math.floor(i * ratio);
		const end = Math.min(input.length, Math.floor((i + 1) * ratio));
		let sum = 0;
		for (let j = start; j < end; j++) sum += input[j];
		out[i] = sum / Math.max(1, end - start);
	}
	return out;
}

/** 16-Bit-PCM-WAV (mono) */
export function encodeWav(samples: Float32Array, sampleRate = STT_SAMPLE_RATE): ArrayBuffer {
	const buffer = new ArrayBuffer(44 + samples.length * 2);
	const view = new DataView(buffer);
	const text = (offset: number, s: string) => {
		for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
	};
	text(0, 'RIFF');
	view.setUint32(4, 36 + samples.length * 2, true);
	text(8, 'WAVE');
	text(12, 'fmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true); // PCM
	view.setUint16(22, 1, true); // mono
	view.setUint32(24, sampleRate, true);
	view.setUint32(28, sampleRate * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	text(36, 'data');
	view.setUint32(40, samples.length * 2, true);
	for (let i = 0; i < samples.length; i++) {
		const s = Math.max(-1, Math.min(1, samples[i]));
		view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
	}
	return buffer;
}

/** Hängt Blöcke aneinander */
export function concat(chunks: Float32Array[]): Float32Array {
	const out = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
	let offset = 0;
	for (const c of chunks) {
		out.set(c, offset);
		offset += c.length;
	}
	return out;
}

/** Hält die letzten `seconds` Sekunden Audio vor (Vorlauf vor dem Aktivierungswort). */
export class RingBuffer {
	private chunks: Float32Array[] = [];
	private length = 0;
	constructor(private readonly maxSamples: number) {}

	push(chunk: Float32Array) {
		this.chunks.push(chunk);
		this.length += chunk.length;
		while (this.chunks.length > 1 && this.length - this.chunks[0].length >= this.maxSamples) {
			this.length -= this.chunks.shift()!.length;
		}
	}

	/** Die letzten `samples` Werte (oder weniger) */
	tail(samples: number): Float32Array[] {
		const out: Float32Array[] = [];
		let n = 0;
		for (let i = this.chunks.length - 1; i >= 0 && n < samples; i--) {
			out.unshift(this.chunks[i]);
			n += this.chunks[i].length;
		}
		return out;
	}

	clear() {
		this.chunks = [];
		this.length = 0;
	}
}

/** Grundrauschen mitverfolgen: sinkt schnell, steigt langsam. */
export class NoiseFloor {
	value = 0.003;
	update(level: number) {
		this.value =
			level < this.value ? this.value * 0.7 + level * 0.3 : this.value * 0.995 + level * 0.005;
		this.value = Math.min(Math.max(this.value, 0.0015), 0.05);
	}
	isSpeech(level: number) {
		return level > Math.max(this.value * 3, 0.006);
	}
}

export type EndpointState = 'waiting' | 'speaking' | 'done' | 'timeout';

/**
 * Wann hat jemand fertig gesprochen? Nach dem Aktivierungswort warten wir auf Sprache,
 * dann auf eine Pause. Zu lange Stille vorher → Abbruch, zu lange Rede → Ende.
 */
export class Endpointer {
	state: EndpointState = 'waiting';
	private elapsed = 0;
	private speech = 0;
	private silence = 0;

	constructor(
		private readonly opts = {
			/** So lange auf den ersten Laut warten */
			startTimeoutMs: 6000,
			/** Pause, die einen Satz beendet */
			endSilenceMs: 1100,
			/** Mindestens so viel Sprache, bevor eine Pause zählt */
			minSpeechMs: 250,
			maxMs: 12000
		}
	) {}

	push(isSpeech: boolean, ms: number): EndpointState {
		if (this.state === 'done' || this.state === 'timeout') return this.state;
		this.elapsed += ms;
		if (isSpeech) {
			this.speech += ms;
			this.silence = 0;
			if (this.speech >= this.opts.minSpeechMs) this.state = 'speaking';
		} else {
			this.silence += ms;
		}
		// Auch kurze Reste („…Kalender“) nach dem Aktivierungswort zählen, wenn danach Pause ist
		const spoke = this.state === 'speaking' || this.speech >= 100;
		if (spoke && this.silence >= this.opts.endSilenceMs) this.state = 'done';
		else if (this.state === 'waiting' && this.elapsed >= this.opts.startTimeoutMs)
			this.state = 'timeout';
		else if (this.elapsed >= this.opts.maxMs)
			this.state = this.state === 'speaking' ? 'done' : 'timeout';
		return this.state;
	}
}
