import { describe, expect, it, vi } from 'vitest';

/**
 * Nachbau von Human: Wie das Original übernimmt `detect(…, config)` die Einstellung
 * dauerhaft. Gesichter gibt es nur, wenn die Gesichtserkennung gerade an ist.
 */
vi.mock('@vladmandic/human', () => {
	type Cfg = { face: { enabled: boolean }; hand: { enabled: boolean } };
	class Human {
		config: Cfg;
		constructor(config: Cfg) {
			this.config = structuredClone(config);
		}
		async load() {}
		async detect(_video: unknown, user?: Partial<Cfg>) {
			if (user) {
				this.config = {
					face: { ...this.config.face, ...user.face },
					hand: { ...this.config.hand, ...user.hand }
				};
			}
			await new Promise((r) => setTimeout(r, 1));
			const face = this.config.face.enabled
				? [{ embedding: [1, 0], box: [0, 0, 10, 10], score: 0.9, real: 0.9, live: 0.9 }]
				: [];
			const hand = this.config.hand.enabled
				? [{ keypoints: Array.from({ length: 21 }, () => [1, 1]), box: [0, 0, 5, 5], score: 0.9 }]
				: [];
			return { face, hand };
		}
	}
	return { Human };
});

describe('Gesichtserkennung und Gesten teilen sich eine Engine', () => {
	it('erkennt Gesichter auch nach einer Gesten-Abfrage (und gleichzeitig) weiter', async () => {
		vi.stubGlobal('window', {});
		const { loadFaceEngine } = await import('./engine');
		const engine = await loadFaceEngine();
		const video = { videoWidth: 640, videoHeight: 480 } as HTMLVideoElement;
		expect(await engine.detect(video)).not.toBeNull();
		expect(await engine.detectHands!(video)).toHaveLength(1);
		expect(await engine.detect(video)).not.toBeNull();
		const [face, hands, again] = await Promise.all([
			engine.detect(video),
			engine.detectHands!(video),
			engine.detect(video)
		]);
		expect(face).not.toBeNull();
		expect(hands).toHaveLength(1);
		expect(again).not.toBeNull();
		vi.unstubAllGlobals();
	});
});
