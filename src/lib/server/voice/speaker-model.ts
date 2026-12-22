import { FBANK_BINS, FBANK_RATE, fbank, readWav } from '#lib/voice/fbank.js';
import { VECTOR_SIZE } from '#lib/biometrics.js';

/**
 * Stimmerkennung: aus einer Aufnahme ein Stimm-Merkmal (256 Zahlen) berechnen.
 * Das Modell (WeSpeaker ResNet34) läuft mit onnxruntime-web (WebAssembly) direkt im
 * Node-Prozess – ohne native Bibliotheken, also auch im Alpine-Image und auf arm64.
 */

/** Kürzer lässt sich eine Stimme nicht verlässlich erkennen */
export const MIN_SPEECH_SECONDS = 1;
/** Längeres wird abgeschnitten (Rechenzeit) */
const MAX_SECONDS = 10;

type Ort = typeof import('onnxruntime-web');
type Session = import('onnxruntime-web').InferenceSession;

const sessions = new Map<string, Promise<{ ort: Ort; session: Session }>>();
/** Eine Berechnung nach der anderen – WebAssembly läuft ohnehin auf einem Kern */
let queue: Promise<unknown> = Promise.resolve();

function load(path: string) {
	let session = sessions.get(path);
	if (!session) {
		session = (async () => {
			const ort = await import('onnxruntime-web');
			ort.env.wasm.numThreads = 1;
			ort.env.logLevel = 'error';
			return { ort, session: await ort.InferenceSession.create(path) };
		})();
		session.catch(() => sessions.delete(path));
		sessions.set(path, session);
	}
	return session;
}

export class SpeakerError extends Error {}

/** Abtastwerte (16 kHz) → normiertes Stimm-Merkmal */
export async function embedSamples(samples: Float32Array, modelPath: string): Promise<number[]> {
	if (samples.length < MIN_SPEECH_SECONDS * FBANK_RATE) {
		throw new SpeakerError('Die Aufnahme ist zu kurz.');
	}
	const clipped = samples.subarray(0, MAX_SECONDS * FBANK_RATE);
	const { ort, session: model } = await load(modelPath);
	const run = queue.then(async () => {
		const { frames, data } = fbank(clipped);
		const input = new ort.Tensor('float32', data, [1, frames, FBANK_BINS]);
		const out = await model.run({ [model.inputNames[0]]: input });
		return out[model.outputNames[0]].data as Float32Array;
	});
	queue = run.catch(() => {});
	const raw = await run;
	if (raw.length !== VECTOR_SIZE.voice) throw new SpeakerError('Unerwartetes Sprecher-Modell.');
	const norm = Math.hypot(...raw) || 1;
	return Array.from(raw, (v) => v / norm);
}

/** WAV-Aufnahme (16 kHz, 16 bit) → Stimm-Merkmal */
export async function embedWav(bytes: Uint8Array, modelPath: string): Promise<number[]> {
	const wav = readWav(bytes);
	if (!wav) throw new SpeakerError('Die Aufnahme lässt sich nicht lesen.');
	if (wav.rate !== FBANK_RATE) throw new SpeakerError('Die Aufnahme braucht 16 kHz.');
	return embedSamples(wav.samples, modelPath);
}
