import { describe, expect, it } from 'vitest';
import {
	COOLDOWN_MS,
	GestureGate,
	HOLD_MS,
	OPEN_HOLD_MS,
	PLAY_PAUSE_MS,
	faceCounts,
	gestureAction,
	handOwner,
	handPose,
	type GestureFace,
	type GestureFrame,
	type Point
} from './gestures';

/** Hand mit dem Handgelenk bei (x, y), Größe s; Finger gestreckt (nach oben) oder eingerollt */
function hand(
	x: number,
	y: number,
	s: number,
	opts: { fingers: boolean; thumb: 'up' | 'down' | 'side' | 'in' }
): Point[] {
	const k: Point[] = [[x, y]];
	// Daumen 1–4
	const t = (i: number): Point => {
		const step = (i / 4) * s;
		switch (opts.thumb) {
			case 'up':
				return [x - s * 0.3, y - s * 0.2 - step * 1.2];
			case 'down':
				return [x - s * 0.3, y + s * 0.2 + step * 1.2];
			case 'side':
				return [x - s * 0.3 - step, y - s * 0.3];
			case 'in':
				return [x - s * 0.1, y - s * 0.5 - (i / 4) * s * 0.1];
		}
	};
	for (let i = 1; i <= 4; i++) k.push(t(i));
	// Finger 5–20: Grundgelenk, Mittelgelenk, Endgelenk, Spitze
	for (let f = 0; f < 4; f++) {
		const fx = x + (f - 1.5) * s * 0.25;
		const mcp: Point = [fx, y - s];
		if (opts.fingers) {
			k.push(mcp, [fx, y - s * 1.35], [fx, y - s * 1.6], [fx, y - s * 1.8]);
		} else {
			k.push(mcp, [fx, y - s * 1.2], [fx, y - s * 0.95], [fx, y - s * 0.85]);
		}
	}
	return k;
}

const box = (k: Point[]) => {
	const xs = k.map((p) => p[0]);
	const ys = k.map((p) => p[1]);
	const x = Math.min(...xs);
	const y = Math.min(...ys);
	return [x, y, Math.max(...xs) - x, Math.max(...ys) - y] as const;
};

const W = 640;
const FACE: GestureFace = { box: [280, 120, 80, 100] };
const frame = (k: Point[] | null, faces = [FACE]): GestureFrame => ({
	faces,
	hands: k ? [{ keypoints: k, box: box(k) }] : [],
	width: W,
	height: 480
});

const thumbUp = hand(400, 300, 50, { fingers: false, thumb: 'up' });
const thumbDown = hand(400, 230, 50, { fingers: false, thumb: 'down' });
const open = hand(400, 330, 50, { fingers: true, thumb: 'side' });

describe('handPose', () => {
	it('erkennt offene Hand, Daumen hoch/runter und Faust', () => {
		expect(handPose(open)).toBe('open');
		expect(handPose(thumbUp)).toBe('thumbUp');
		expect(handPose(thumbDown)).toBe('thumbDown');
		expect(handPose(hand(0, 300, 50, { fingers: false, thumb: 'in' }))).toBe('fist');
		expect(handPose(hand(0, 300, 50, { fingers: true, thumb: 'in' }))).toBe('other');
		expect(handPose([])).toBe('other');
	});
});

describe('faceCounts und handOwner', () => {
	it('nur in Reichweite und mit Blick zum Tablet', () => {
		expect(faceCounts(FACE, W)).toBe(true);
		expect(faceCounts({ box: [0, 0, 20, 25] }, W)).toBe(false); // zu weit weg
		expect(faceCounts({ box: [0, 0, 300, 350] }, W)).toBe(false); // zu nah
		expect(faceCounts({ ...FACE, yaw: 0.9 }, W)).toBe(false); // schaut weg
	});
	it('ordnet die Hand dem nächsten Gesicht zu, erkennt die Hand am Ohr', () => {
		const h = { keypoints: thumbUp, box: box(thumbUp) };
		expect(handOwner(h, [FACE]).face).toBe(0);
		expect(handOwner(h, [{ box: [20, 120, 80, 100] }]).face).toBe(-1);
		const ear = hand(380, 190, 30, { fingers: true, thumb: 'side' });
		const at = { keypoints: ear, box: [370, 140, 40, 60] as const };
		expect(handOwner(at, [FACE])).toEqual({ face: 0, atEar: true });
	});
});

describe('GestureGate', () => {
	it('Daumen hoch zählt erst nach ruhigem Halten', () => {
		const g = new GestureGate();
		expect(g.update(frame(thumbUp), 0).progress).toEqual({ kind: 'yes', share: 0 });
		expect(g.update(frame(thumbUp), HOLD_MS / 2).event).toBeNull();
		expect(g.update(frame(thumbUp), HOLD_MS).event).toEqual({ kind: 'yes', face: 0 });
		// Danach kurze Pause
		expect(g.update(frame(thumbUp), HOLD_MS + 100).progress).toBeNull();
	});
	it('Bewegung oder Loslassen setzt zurück', () => {
		const g = new GestureGate();
		g.update(frame(thumbUp), 0);
		g.update(frame(null), 400);
		g.update(frame(thumbUp), 500);
		expect(g.update(frame(thumbUp), 1000).event).toBeNull();
		const moved = thumbUp.map((p): Point => [p[0] + 60, p[1]]);
		expect(g.update(frame(moved), 1400).event).toBeNull();
		expect(g.update(frame(moved), 1400 + HOLD_MS).event?.kind).toBe('yes');
	});
	it('offene Hand braucht zwei Sekunden', () => {
		const g = new GestureGate();
		g.update(frame(open), 0);
		expect(g.update(frame(open), HOLD_MS).event).toBeNull();
		expect(g.update(frame(open), OPEN_HOLD_MS).event?.kind).toBe('stop');
	});
	it('ohne Blick, außer Reichweite oder bei jemand anderem zählt nichts', () => {
		const g = new GestureGate();
		const away = [{ ...FACE, yaw: 1 }];
		g.update(frame(thumbUp, away), 0);
		expect(g.update(frame(thumbUp, away), HOLD_MS).event).toBeNull();
		// Die Hand gehört dem kleineren Gesicht, angesprochen ist das größere
		const two: GestureFace[] = [FACE, { box: [40, 100, 120, 150] }];
		g.update(frame(thumbUp, two), 2000);
		expect(g.update(frame(thumbUp, two), 2000 + HOLD_MS).event).toBeNull();
	});
	it('Wischen nach links (im Bild nach rechts) = Zurück', () => {
		const g = new GestureGate();
		const at = (dx: number) => open.map((p): Point => [p[0] - 200 + dx, p[1]]);
		g.update(frame(at(0)), 0);
		g.update(frame(at(90)), 200);
		expect(g.update(frame(at(200)), 400).event?.kind).toBe('back');
	});
	it('wer spielt, hat 30 Sekunden Ruhe', () => {
		const g = new GestureGate();
		let t = 0;
		const kinds: string[] = [];
		for (let i = 0; i < 5; i++) {
			g.update(frame(thumbUp), t);
			const e = g.update(frame(thumbUp), t + HOLD_MS).event;
			if (e) kinds.push(e.kind);
			t += HOLD_MS + COOLDOWN_MS;
		}
		expect(kinds).toEqual(['yes', 'yes', 'yes', 'yes', 'paused']);
		expect(g.paused(t)).toBe(true);
		expect(g.paused(t + PLAY_PAUSE_MS)).toBe(false);
	});
});

describe('gestureAction', () => {
	it('Daumen beantwortet Fragen, sonst bewertet er die Antwort', () => {
		expect(gestureAction('yes', { question: true, answer: true })).toEqual({ say: 'Ja' });
		expect(gestureAction('no', { question: false, answer: true })).toEqual({ rate: -1 });
		expect(gestureAction('yes', { question: false, answer: false })).toBeNull();
		expect(gestureAction('repeat', { question: false, answer: true })).toEqual({ say: 'Nochmal' });
		expect(gestureAction('stop', { question: false, answer: false })).toEqual({ camera: 'off' });
		expect(gestureAction('back', { question: false, answer: false })).toEqual({ say: 'Zurück' });
	});
});
