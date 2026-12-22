/**
 * Einen Satz aufnehmen (für die Stimmerkennung): wartet auf Sprache, endet nach einer
 * Pause und liefert eine WAV-Datei (16 kHz). Läuft nur im Browser.
 *
 * Für Tests lässt sich ein Ersatz unter `window.__famhubVoice` einhängen.
 */
import { concat, downsample, encodeWav, Endpointer, NoiseFloor, rms } from './audio.js';

export type VoiceRecorder = {
	/** Nimmt einen Satz auf; `onlevel` bekommt laufend die Lautstärke (0–1) */
	record(opts: { signal: AbortSignal; onlevel?: (level: number) => void }): Promise<Blob>;
};

declare global {
	interface Window {
		__famhubVoice?: VoiceRecorder;
	}
}

export class RecordError extends Error {
	constructor(
		message: string,
		readonly reason: 'silence' | 'mic' | 'aborted'
	) {
		super(message);
	}
}

export function micError(e: unknown): string {
	if (e instanceof RecordError) return e.message;
	const name = e instanceof DOMException ? e.name : '';
	if (name === 'NotAllowedError' || name === 'SecurityError') {
		return 'Das Mikrofon ist nicht freigegeben. Bitte im Browser (bei Fully Kiosk: Einstellungen → Web Content → „Enable Microphone Access“) erlauben.';
	}
	if (name === 'NotFoundError') return 'Kein Mikrofon gefunden.';
	if (!window.isSecureContext) return 'Das Mikrofon geht nur über eine sichere Verbindung (https).';
	return 'Das Mikrofon lässt sich gerade nicht öffnen.';
}

const browserRecorder: VoiceRecorder = {
	async record({ signal, onlevel }) {
		if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'SecurityError');
		const stream = await navigator.mediaDevices.getUserMedia({
			audio: {
				channelCount: 1,
				echoCancellation: true,
				noiseSuppression: true,
				autoGainControl: true
			}
		});
		const ctx = new AudioContext();
		try {
			await ctx.audioWorklet.addModule('/voice/capture-worklet.js');
			const source = ctx.createMediaStreamSource(stream);
			const node = new AudioWorkletNode(ctx, 'famhub-capture');
			const sink = ctx.createGain();
			sink.gain.value = 0;
			source.connect(node);
			node.connect(sink);
			sink.connect(ctx.destination);
			const noise = new NoiseFloor();
			const endpointer = new Endpointer({
				startTimeoutMs: 8000,
				endSilenceMs: 900,
				minSpeechMs: 600,
				maxMs: 8000
			});
			const chunks: Float32Array[] = [];
			const done = await new Promise<'done' | 'timeout'>((resolve, reject) => {
				signal.addEventListener('abort', () => reject(new RecordError('Abgebrochen.', 'aborted')));
				node.port.onmessage = (e: MessageEvent<Float32Array>) => {
					const chunk = e.data;
					const level = rms(chunk);
					onlevel?.(Math.min(1, level * 12));
					const speech = noise.isSpeech(level);
					noise.update(level);
					const state = endpointer.push(speech, (chunk.length / ctx.sampleRate) * 1000);
					if (state !== 'waiting') chunks.push(chunk);
					else chunks.splice(0, chunks.length, chunk);
					if (state === 'done' || state === 'timeout') resolve(state);
				};
			});
			node.disconnect();
			if (done === 'timeout') throw new RecordError('Ich habe nichts gehört.', 'silence');
			return new Blob([encodeWav(downsample(concat(chunks), ctx.sampleRate))], {
				type: 'audio/wav'
			});
		} finally {
			stream.getTracks().forEach((t) => t.stop());
			void ctx.close();
		}
	}
};

export const voiceRecorder = (): VoiceRecorder => window.__famhubVoice ?? browserRecorder;

/** Sätze zum Einlernen – der Inhalt ist egal, es zählt nur die Stimme */
export const VOICE_ENROLL_STEPS = [
	'Hallo Tablet, ich bin {name}!',
	'Heute ist ein schöner Tag.',
	'Ich mag Eis mit Schokolade.',
	'Eins, zwei, drei, vier, fünf, sechs.',
	'Was gibt es heute zu essen?'
] as const;
