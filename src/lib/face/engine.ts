/**
 * Gesichtserkennung im Browser (Human / TensorFlow.js, WebGL). Wird erst geladen, wenn die
 * Kamera aufgeht. Die Modelle liegen unter /models/face/ (scripts/copy-face-models.mjs).
 *
 * Für Tests lässt sich ein Ersatz unter `window.__famhubFace` einhängen.
 */
import type { Config, Human } from '@vladmandic/human';

export type FaceShot = {
	embedding: number[];
	/** x, y, Breite, Höhe in Pixeln des Videobilds */
	box: [number, number, number, number];
	score: number;
	width: number;
	height: number;
	/** Antispoof: echtes Gesicht (0–1) */
	real?: number;
	/** Liveness: lebendig (0–1) */
	live?: number;
};

export interface FaceEngine {
	detect(video: HTMLVideoElement): Promise<FaceShot | null>;
}

declare global {
	interface Window {
		__famhubFace?: FaceEngine;
	}
}

const CONFIG: Partial<Config> = {
	modelBasePath: '/models/face/',
	backend: 'webgl',
	warmup: 'none',
	debug: false,
	cacheSensitivity: 0,
	filter: { enabled: false },
	face: {
		enabled: true,
		detector: { rotation: true, maxDetected: 1, minConfidence: 0.5, return: false },
		mesh: { enabled: true },
		iris: { enabled: false },
		emotion: { enabled: false },
		description: { enabled: true },
		// Gegen Fotos und Bildschirme: ohne diese zwei meldet ein Handyfoto jemanden an
		antispoof: { enabled: true },
		liveness: { enabled: true },
		attention: { enabled: false },
		gear: { enabled: false }
	},
	body: { enabled: false },
	hand: { enabled: false },
	object: { enabled: false },
	gesture: { enabled: false },
	segmentation: { enabled: false }
};

let human: Promise<Human> | null = null;

export async function loadFaceEngine(): Promise<FaceEngine> {
	if (window.__famhubFace) return window.__famhubFace;
	if (import.meta.env.SSR) throw new Error('Gesichtserkennung nur im Browser');
	human ??= (async () => {
		const { Human } = await import('@vladmandic/human');
		const h = new Human(CONFIG);
		await h.load();
		return h;
	})().catch((e: unknown) => {
		human = null;
		throw e;
	});
	const h = await human;
	return {
		async detect(video) {
			if (!video.videoWidth) return null;
			const result = await h.detect(video);
			const face = result.face[0];
			if (!face?.embedding?.length) return null;
			return {
				embedding: Array.from(face.embedding),
				box: face.box,
				score: face.score ?? 0,
				width: video.videoWidth,
				height: video.videoHeight,
				real: face.real ?? 0,
				live: face.live ?? 0
			};
		}
	};
}
