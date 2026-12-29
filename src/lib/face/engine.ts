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
	/** Kopf zur Seite gedreht (Bogenmaß, 0 = schaut her) */
	yaw?: number;
};

/** Eine Hand im Bild: 21 Punkte (x, y) und Rahmen in Pixeln */
export type HandShot = {
	keypoints: [number, number][];
	box: [number, number, number, number];
	score: number;
};

export interface FaceEngine {
	detect(video: HTMLVideoElement): Promise<FaceShot | null>;
	/** Alle Gesichter im Bild, das größte zuerst (für „Wer ist im Raum?“) */
	detectAll?(video: HTMLVideoElement): Promise<FaceShot[]>;
	/** Hände (für Gesten); lädt das Handmodell erst beim ersten Aufruf */
	detectHands?(video: HTMLVideoElement): Promise<HandShot[]>;
}

/** Alle Gesichter – auch mit einem Ersatz, der nur `detect` kann */
export async function detectFaces(engine: FaceEngine, video: HTMLVideoElement) {
	if (engine.detectAll) return engine.detectAll(video);
	const one = await engine.detect(video);
	return one ? [one] : [];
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
		detector: { rotation: true, maxDetected: 4, minConfidence: 0.5, return: false },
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
	// Hände nur auf Abruf (detectHands): sonst kostet jedes Bild doppelt
	hand: {
		enabled: false,
		rotation: true,
		maxDetected: 2,
		minConfidence: 0.6,
		landmarks: true,
		detector: { modelPath: 'handtrack.json' },
		skeleton: { modelPath: 'handlandmark-lite.json' }
	},
	object: { enabled: false },
	gesture: { enabled: false },
	segmentation: { enabled: false }
};

/**
 * Human übernimmt die Einstellung jedes `detect(…, config)`-Aufrufs dauerhaft. Darum sagt
 * jeder Aufruf vollständig, was er braucht – sonst bliebe nach der ersten Gesten-Abfrage
 * die Gesichtserkennung aus, und niemand würde mehr erkannt.
 */
export const FACE_RUN: Partial<Config> = {
	face: { ...CONFIG.face, enabled: true },
	hand: { ...CONFIG.hand, enabled: false }
};
export const HAND_RUN: Partial<Config> = {
	face: { ...CONFIG.face, enabled: false },
	hand: { ...CONFIG.hand, enabled: true }
};

let human: Promise<Human> | null = null;
/** Nacheinander – auch über mehrere Bausteine hinweg: gleichzeitige Aufrufe würden sich die Einstellung umstellen */
let busy: Promise<unknown> = Promise.resolve();

export async function loadFaceEngine(): Promise<FaceEngine> {
	if (typeof window === 'undefined') throw new Error('Gesichtserkennung nur im Browser');
	if (window.__famhubFace) return window.__famhubFace;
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
	const run = (video: HTMLVideoElement, config: Partial<Config>) => {
		const next = busy.then(() => h.detect(video, config));
		busy = next.catch(() => undefined);
		return next;
	};
	async function all(video: HTMLVideoElement): Promise<FaceShot[]> {
		if (!video.videoWidth) return [];
		const result = await run(video, FACE_RUN);
		return result.face
			.filter((face) => face.embedding?.length)
			.map((face) => ({
				embedding: Array.from(face.embedding!),
				box: face.box,
				score: face.score ?? 0,
				width: video.videoWidth,
				height: video.videoHeight,
				real: face.real ?? 0,
				live: face.live ?? 0,
				yaw: face.rotation?.angle.yaw
			}))
			.sort((a, b) => b.box[2] - a.box[2]);
	}
	return {
		detectAll: all,
		async detect(video) {
			return (await all(video))[0] ?? null;
		},
		async detectHands(video) {
			if (!video.videoWidth) return [];
			const result = await run(video, HAND_RUN);
			return result.hand
				.filter((hand) => hand.keypoints.length >= 21)
				.map((hand) => ({
					keypoints: hand.keypoints.map((p): [number, number] => [p[0], p[1]]),
					box: hand.box,
					score: hand.score
				}));
		}
	};
}
