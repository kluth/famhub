/**
 * Gesten vor dem Tablet (P5), so gebaut, dass sie nicht aus Versehen auslösen:
 * - zählen nur, wenn die Person zum Tablet schaut und 0,5–2,5 m entfernt ist,
 * - die Hand gehört zu einem Gesicht; bei mehreren zählt nur die angesprochene (größte) Person,
 * - die Hand hält still: Daumen 0,8 s, offene Hand 2 s, Hand ans Ohr 0,8 s,
 * - danach 1,5 s Pause; wer mit Gesten spielt (mehr als 4 in 10 s), hat 30 s Ruhe.
 *
 * Die Hand-Punkte folgen dem üblichen Schema mit 21 Punkten: 0 Handgelenk, 1–4 Daumen,
 * 5–8 Zeigefinger, 9–12 Mittelfinger, 13–16 Ringfinger, 17–20 kleiner Finger.
 * Bildkoordinaten: x nach rechts, y nach unten (Kamera nicht gespiegelt).
 */

export type Point = readonly [number, number, ...number[]];
export type Box = readonly [number, number, number, number];

export type HandPose = 'open' | 'thumbUp' | 'thumbDown' | 'fist' | 'other';
export type GestureKind = 'yes' | 'no' | 'stop' | 'repeat' | 'back';
export type GestureEvent = { kind: GestureKind | 'paused'; face: number };

export type GestureFace = { box: Box; yaw?: number };
export type GestureHand = { keypoints: readonly Point[]; box: Box };
export type GestureFrame = {
	faces: readonly GestureFace[];
	hands: readonly GestureHand[];
	width: number;
	height: number;
};

/** Daumen, Hand ans Ohr: so lange ruhig halten */
export const HOLD_MS = 800;
/** Offene Hand (Kamera und Mikro aus): länger, damit Winken nicht reicht */
export const OPEN_HOLD_MS = 2000;
export const COOLDOWN_MS = 1500;
/** Spielen erkennen: mehr als so viele Gesten im Fenster … */
export const PLAY_COUNT = 4;
export const PLAY_WINDOW_MS = 10_000;
/** … dann so lange keine Gesten */
export const PLAY_PAUSE_MS = 30_000;
/** Entfernung über die Gesichtsbreite im Bild: ca. 2,5 m … 0,5 m */
export const FACE_MIN_SHARE = 0.05;
export const FACE_MAX_SHARE = 0.32;
/** Kopf mehr als so weit zur Seite gedreht (Bogenmaß) = schaut nicht zum Tablet */
export const MAX_YAW = 0.5;
/** Wischen: so weit (Anteil der Bildbreite) in so kurzer Zeit */
export const SWIPE_SHARE = 0.25;
export const SWIPE_MS = 700;

const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const center = (b: Box): [number, number] => [b[0] + b[2] / 2, b[1] + b[3] / 2];

/** Haltung der Hand aus den 21 Punkten */
export function handPose(k: readonly Point[]): HandPose {
	if (k.length < 21) return 'other';
	const wrist = k[0];
	const size = dist(wrist, k[9]);
	if (size <= 0) return 'other';
	// Finger gestreckt: Spitze deutlich weiter vom Handgelenk als das Mittelgelenk
	const straight = (tip: number, pip: number) => dist(wrist, k[tip]) > dist(wrist, k[pip]) * 1.15;
	const fingers = [straight(8, 6), straight(12, 10), straight(16, 14), straight(20, 18)];
	// Daumen abgespreizt: Spitze weg vom Zeigefinger-Grundgelenk und weit weg vom Handgelenk
	const thumbOut = dist(k[4], k[5]) > dist(k[2], k[5]) * 1.25 && dist(k[4], wrist) > size * 0.9;
	const extended = fingers.filter(Boolean).length;
	if (extended === 4 && thumbOut) return 'open';
	if (extended === 0 && thumbOut) {
		const dx = k[4][0] - k[2][0];
		const dy = k[4][1] - k[2][1];
		if (Math.abs(dy) > Math.abs(dx) * 1.2) {
			if (dy < 0 && k[4][1] < wrist[1] - size * 0.3) return 'thumbUp';
			if (dy > 0 && k[4][1] > wrist[1] + size * 0.3) return 'thumbDown';
		}
		return 'other';
	}
	if (extended === 0) return 'fist';
	return 'other';
}

/** Steht die Person in Reichweite und schaut her? */
export function faceCounts(face: GestureFace, width: number) {
	const share = face.box[2] / width;
	if (share < FACE_MIN_SHARE || share > FACE_MAX_SHARE) return false;
	return face.yaw === undefined || Math.abs(face.yaw) <= MAX_YAW;
}

/**
 * Zu welchem Gesicht gehört die Hand? Nächstes Gesicht, die Hand höchstens 1,8 Gesichtsbreiten
 * daneben und nicht weit über dem Kopf oder unter der Brust. `atEar`: neben dem Gesicht auf
 * Kopfhöhe, ohne es zu verdecken.
 */
export function handOwner(hand: GestureHand, faces: readonly GestureFace[]) {
	const [hx, hy] = center(hand.box);
	let best = -1;
	let bestDist = Infinity;
	faces.forEach((f, i) => {
		const [fx, fy] = center(f.box);
		const fw = f.box[2];
		if (Math.abs(hx - fx) > fw * 1.8) return;
		if (hy < f.box[1] - fw * 0.8 || hy > f.box[1] + f.box[3] + fw * 2.5) return;
		const d = Math.hypot(hx - fx, hy - fy);
		if (d < bestDist) {
			bestDist = d;
			best = i;
		}
	});
	if (best < 0) return { face: -1, atEar: false };
	const f = faces[best].box;
	const besideX = hx < f[0] || hx > f[0] + f[2];
	const nearX = hx > f[0] - f[2] * 0.9 && hx < f[0] + f[2] * 1.9;
	const atHeadY = hy > f[1] && hy < f[1] + f[3];
	return { face: best, atEar: besideX && nearX && atHeadY };
}

const KIND: Partial<Record<HandPose, GestureKind>> = {
	thumbUp: 'yes',
	thumbDown: 'no',
	open: 'stop'
};

/**
 * Beruhigt die Bilder zu Gesten. `update` je Bild; liefert höchstens ein Ereignis und den
 * Fortschritt der gerade gehaltenen Geste (für den Ring am Tablet).
 */
export class GestureGate {
	private holding: { kind: GestureKind; face: number; since: number; at: [number, number] } | null =
		null;
	private trail: { t: number; x: number; y: number }[] = [];
	private quietUntil = 0;
	private pausedUntil = 0;
	private history: number[] = [];

	/** Gesten gerade wegen Spielens aus? */
	paused(now: number) {
		return now < this.pausedUntil;
	}

	update(
		frame: GestureFrame,
		now: number
	): {
		event: GestureEvent | null;
		progress: { kind: GestureKind; share: number } | null;
	} {
		const none = { event: null, progress: null };
		if (now < this.pausedUntil) return none;
		// Angesprochen ist die größte Person (die nächste); nur ihre Hand zählt
		let addressed = -1;
		frame.faces.forEach((f, i) => {
			if (addressed < 0 || f.box[2] > frame.faces[addressed].box[2]) addressed = i;
		});
		const candidates = frame.hands
			.map((hand) => ({ hand, pose: handPose(hand.keypoints), ...handOwner(hand, frame.faces) }))
			.filter(
				(c) => c.face >= 0 && c.face === addressed && faceCounts(frame.faces[c.face], frame.width)
			);
		const c = candidates[0];
		if (!c) {
			this.holding = null;
			this.trail = [];
			return none;
		}

		// Wischen mit offener Hand (zur eigenen Linken = im Kamerabild nach rechts): „Zurück!“
		const [x, y] = center(c.hand.box);
		if (c.pose === 'open' && !c.atEar) {
			this.trail.push({ t: now, x, y });
			this.trail = this.trail.filter((p) => now - p.t <= SWIPE_MS);
			const first = this.trail[0];
			if (
				now >= this.quietUntil &&
				x - first.x > frame.width * SWIPE_SHARE &&
				Math.abs(y - first.y) < frame.width * SWIPE_SHARE * 0.5
			) {
				return { event: this.fire('back', c.face, now), progress: null };
			}
		} else {
			this.trail = [];
		}

		const kind: GestureKind | undefined = c.atEar ? 'repeat' : KIND[c.pose];
		if (!kind || now < this.quietUntil) {
			this.holding = null;
			return none;
		}
		const steady =
			this.holding &&
			this.holding.kind === kind &&
			this.holding.face === c.face &&
			Math.hypot(x - this.holding.at[0], y - this.holding.at[1]) < c.hand.box[2] * 0.35;
		if (!steady || !this.holding) {
			this.holding = { kind, face: c.face, since: now, at: [x, y] };
			return { event: null, progress: { kind, share: 0 } };
		}
		this.holding.at = [x, y];
		const need = kind === 'stop' ? OPEN_HOLD_MS : HOLD_MS;
		const share = Math.min(1, (now - this.holding.since) / need);
		if (share < 1) return { event: null, progress: { kind, share } };
		return { event: this.fire(kind, c.face, now), progress: null };
	}

	private fire(kind: GestureKind, face: number, now: number): GestureEvent {
		this.holding = null;
		this.trail = [];
		this.quietUntil = now + COOLDOWN_MS;
		this.history = [...this.history.filter((t) => now - t < PLAY_WINDOW_MS), now];
		if (this.history.length > PLAY_COUNT) {
			this.history = [];
			this.pausedUntil = now + PLAY_PAUSE_MS;
			return { kind: 'paused', face };
		}
		return { kind, face };
	}
}

/** Was das Tablet mit einer Geste macht – je nachdem, ob gerade eine Frage offen ist */
export function gestureAction(
	kind: GestureKind,
	ctx: { question: boolean; answer: boolean }
): { say: string } | { rate: 1 | -1 } | { camera: 'off' } | null {
	switch (kind) {
		case 'yes':
			return ctx.question ? { say: 'Ja' } : ctx.answer ? { rate: 1 } : null;
		case 'no':
			return ctx.question ? { say: 'Nein' } : ctx.answer ? { rate: -1 } : null;
		case 'repeat':
			return ctx.answer || ctx.question ? { say: 'Nochmal' } : null;
		case 'back':
			return { say: 'Zurück' };
		case 'stop':
			return { camera: 'off' };
	}
}
