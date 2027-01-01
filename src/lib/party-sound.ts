/**
 * Spieleabend-Sound: Effekte und Spielshow-Musik, komplett im Browser erzeugt (WebAudio) –
 * keine Audiodateien, keine Lizenzen, funktioniert offline. Alles leise genug fürs Wohnzimmer.
 */

export type Sfx =
	| 'join'
	| 'pop'
	| 'tick'
	| 'tock'
	| 'lock'
	| 'whoosh'
	| 'reveal'
	| 'correct'
	| 'wrong'
	| 'drumroll'
	| 'fanfare'
	| 'start'
	| 'near';

export type Track = 'lobby' | 'tension' | 'sketch' | null;

const NOTE = (semitonesFromA4: number) => 440 * 2 ** (semitonesFromA4 / 12);
// Akkordfolge C – a – F – G (Grundton relativ zu A4)
const PROGRESSION = [
	{ bass: -33, chord: [3, 7, 10] },
	{ bass: -36, chord: [0, 3, 7] },
	{ bass: -40, chord: [-4, 0, 3] },
	{ bass: -38, chord: [-2, 2, 5] }
];

export class PartySound {
	private ctx: AudioContext | null = null;
	private master: GainNode | null = null;
	private musicBus: GainNode | null = null;
	private timer: ReturnType<typeof setInterval> | null = null;
	private track: Track = null;
	private nextAt = 0;
	private step = 0;
	private noiseBuffer: AudioBuffer | null = null;
	muted = false;

	/** Nach dem ersten Fingertipp (oder sofort im Kiosk-Browser) */
	ensure(): AudioContext | null {
		if (typeof window === 'undefined') return null;
		if (!this.ctx) {
			const Ctor =
				window.AudioContext ??
				(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
			if (!Ctor) return null;
			try {
				this.ctx = new Ctor();
			} catch {
				return null;
			}
			this.master = this.ctx.createGain();
			this.master.gain.value = this.muted ? 0 : 0.55;
			this.master.connect(this.ctx.destination);
			this.musicBus = this.ctx.createGain();
			this.musicBus.gain.value = 0.16;
			this.musicBus.connect(this.master);
		}
		if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
		return this.ctx;
	}

	setMuted(muted: boolean) {
		this.muted = muted;
		if (this.master && this.ctx) {
			this.master.gain.setTargetAtTime(muted ? 0 : 0.55, this.ctx.currentTime, 0.05);
		}
	}

	/** Musik leiser, solange der Moderator spricht */
	duck(on: boolean) {
		if (this.musicBus && this.ctx) {
			this.musicBus.gain.setTargetAtTime(on ? 0.04 : 0.16, this.ctx.currentTime, 0.2);
		}
	}

	private tone(
		freq: number,
		at: number,
		dur: number,
		opts: { type?: OscillatorType; vol?: number; to?: number; bus?: AudioNode } = {}
	) {
		const ctx = this.ctx;
		if (!ctx || !this.master) return;
		const osc = ctx.createOscillator();
		const gain = ctx.createGain();
		osc.type = opts.type ?? 'sine';
		osc.frequency.setValueAtTime(freq, at);
		if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, at + dur);
		const vol = opts.vol ?? 0.3;
		gain.gain.setValueAtTime(0.0001, at);
		gain.gain.exponentialRampToValueAtTime(vol, at + 0.012);
		gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
		osc.connect(gain).connect(opts.bus ?? this.master);
		osc.start(at);
		osc.stop(at + dur + 0.05);
	}

	private noise(at: number, dur: number, vol: number, freq: number, bus?: AudioNode) {
		const ctx = this.ctx;
		if (!ctx || !this.master) return;
		if (!this.noiseBuffer) {
			this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
			const data = this.noiseBuffer.getChannelData(0);
			for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
		}
		const src = ctx.createBufferSource();
		src.buffer = this.noiseBuffer;
		const filter = ctx.createBiquadFilter();
		filter.type = 'bandpass';
		filter.frequency.value = freq;
		filter.Q.value = 0.8;
		const gain = ctx.createGain();
		gain.gain.setValueAtTime(vol, at);
		gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
		src
			.connect(filter)
			.connect(gain)
			.connect(bus ?? this.master);
		src.start(at, Math.random() * 0.5);
		src.stop(at + dur + 0.05);
	}

	play(name: Sfx) {
		const ctx = this.ensure();
		if (!ctx || this.muted) return;
		const t = ctx.currentTime + 0.01;
		switch (name) {
			case 'join':
				this.tone(NOTE(3), t, 0.12, { type: 'triangle', vol: 0.25 });
				this.tone(NOTE(10), t + 0.08, 0.2, { type: 'triangle', vol: 0.25 });
				this.tone(NOTE(15), t + 0.16, 0.3, { type: 'triangle', vol: 0.22 });
				break;
			case 'pop':
				this.tone(600, t, 0.09, { vol: 0.2, to: 1400 });
				break;
			case 'tick':
				this.tone(1800, t, 0.05, { type: 'square', vol: 0.06 });
				break;
			case 'tock':
				this.tone(900, t, 0.09, { type: 'square', vol: 0.12 });
				this.tone(450, t, 0.2, { type: 'sine', vol: 0.2 });
				break;
			case 'lock':
				this.tone(NOTE(7), t, 0.08, { type: 'square', vol: 0.12 });
				this.tone(NOTE(14), t + 0.06, 0.12, { type: 'square', vol: 0.1 });
				break;
			case 'whoosh':
				this.noise(t, 0.5, 0.25, 800);
				this.tone(200, t, 0.45, { type: 'sawtooth', vol: 0.05, to: 1200 });
				break;
			case 'reveal':
				this.tone(NOTE(-12), t, 0.6, { type: 'sawtooth', vol: 0.08, to: NOTE(0) });
				this.noise(t + 0.45, 0.6, 0.3, 3000);
				this.tone(NOTE(3), t + 0.5, 0.5, { type: 'triangle', vol: 0.25 });
				this.tone(NOTE(7), t + 0.5, 0.5, { type: 'triangle', vol: 0.2 });
				this.tone(NOTE(10), t + 0.5, 0.6, { type: 'triangle', vol: 0.2 });
				break;
			case 'correct':
				this.tone(NOTE(7), t, 0.12, { type: 'triangle', vol: 0.3 });
				this.tone(NOTE(11), t + 0.1, 0.12, { type: 'triangle', vol: 0.3 });
				this.tone(NOTE(14), t + 0.2, 0.35, { type: 'triangle', vol: 0.3 });
				break;
			case 'near':
				this.tone(NOTE(5), t, 0.12, { type: 'triangle', vol: 0.2 });
				this.tone(NOTE(6), t + 0.1, 0.2, { type: 'triangle', vol: 0.2 });
				break;
			case 'wrong':
				this.tone(NOTE(-14), t, 0.35, { type: 'sawtooth', vol: 0.12, to: NOTE(-20) });
				break;
			case 'drumroll':
				for (let i = 0; i < 28; i++) {
					this.noise(t + i * 0.055, 0.08, 0.05 + i * 0.008, 1800);
				}
				this.noise(t + 1.6, 1.2, 0.35, 5000);
				this.tone(NOTE(-24), t + 1.6, 0.6, { vol: 0.35, to: NOTE(-36) });
				break;
			case 'fanfare': {
				const notes = [3, 7, 10, 15];
				notes.forEach((n, i) => {
					this.tone(NOTE(n), t + i * 0.13, 0.2, { type: 'square', vol: 0.1 });
					this.tone(NOTE(n - 12), t + i * 0.13, 0.2, { type: 'triangle', vol: 0.15 });
				});
				for (const n of [3, 7, 10, 15]) {
					this.tone(NOTE(n), t + 0.6, 1.2, { type: 'sawtooth', vol: 0.06 });
				}
				this.tone(NOTE(-21), t + 0.6, 1.2, { type: 'triangle', vol: 0.25 });
				this.noise(t + 0.6, 1, 0.2, 6000);
				break;
			}
			case 'start':
				[0, 4, 7, 12, 16].forEach((n, i) =>
					this.tone(NOTE(n + 3), t + i * 0.07, 0.15, { type: 'square', vol: 0.08 })
				);
				this.noise(t + 0.35, 0.4, 0.2, 4000);
				break;
		}
	}

	/** Hintergrundmusik: Lobby-Groove, Spannungs-Puls während der Fragen, ruhiger beim Malen */
	setMusic(track: Track) {
		if (track === this.track) return;
		this.track = track;
		if (this.timer) clearInterval(this.timer);
		this.timer = null;
		if (!track) return;
		const ctx = this.ensure();
		if (!ctx) return;
		this.nextAt = ctx.currentTime + 0.1;
		this.step = 0;
		this.timer = setInterval(() => this.schedule(), 40);
	}

	private schedule() {
		const ctx = this.ctx;
		if (!ctx || !this.musicBus || !this.track) return;
		const bpm = this.track === 'tension' ? 138 : this.track === 'sketch' ? 96 : 112;
		const stepDur = 60 / bpm / 2; // Achtel
		while (this.nextAt < ctx.currentTime + 0.2) {
			this.beat(this.step, this.nextAt, stepDur);
			this.nextAt += stepDur;
			this.step++;
		}
	}

	private beat(step: number, at: number, dur: number) {
		const bus = this.musicBus ?? undefined;
		const bar = Math.floor(step / 8) % PROGRESSION.length;
		const pos = step % 8;
		const { bass, chord } = PROGRESSION[bar];
		if (this.track === 'tension') {
			// Pochender Bass, Ticken, alle zwei Takte einen Halbton höher
			const lift = Math.floor(step / 16) % 4;
			this.tone(NOTE(-36 + lift), at, dur * 0.9, { type: 'sawtooth', vol: 0.18, bus });
			if (pos % 2 === 0) this.noise(at, 0.04, 0.12, 7000, bus);
			if (pos === 0) this.tone(70, at, 0.18, { vol: 0.5, to: 40, bus });
			if (pos === 4) this.tone(NOTE(-12 + lift), at, dur, { type: 'square', vol: 0.05, bus });
			return;
		}
		if (pos === 0 || pos === 4) this.tone(80, at, 0.16, { vol: 0.45, to: 45, bus });
		if (pos % 2 === 1) this.noise(at, 0.05, 0.08, 8000, bus);
		if (pos === 0 || pos === 3 || pos === 6) {
			this.tone(NOTE(bass), at, dur * 1.6, { type: 'triangle', vol: 0.32, bus });
		}
		if (this.track === 'lobby') {
			const arp = chord[pos % 3] + (pos >= 4 ? 12 : 0);
			this.tone(NOTE(arp), at, dur * 0.8, { type: 'square', vol: 0.05, bus });
		} else if (pos === 0) {
			for (const n of chord) this.tone(NOTE(n), at, dur * 7, { type: 'sine', vol: 0.06, bus });
		}
	}

	dispose() {
		this.setMusic(null);
		void this.ctx?.close().catch(() => {});
		this.ctx = null;
	}
}
