/**
 * Sprachassistent am Tablet.
 *
 * Ablauf: Mikrofon läuft dauerhaft, ein Offline-Modell (Vosk, im Tablet) wartet auf das
 * Aktivierungswort. Danach wird der Satz aufgenommen, bis eine Pause kommt, und als WAV an
 * den Server geschickt (Whisper). Die Antwort wird vorgelesen. Ohne Whisper-Dienst wird –
 * falls der Browser das kann – die eingebaute Spracherkennung genutzt.
 */
import { concat, downsample, encodeWav, Endpointer, NoiseFloor, RingBuffer, rms } from './audio.js';
import { type KioskPage } from './intents.js';
import { wakeGrammar, wakeHeard } from './wake.js';
import { VOICE_PHRASES } from './phrases.js';
import { speechChunks } from './say.js';
import { LOUD_GAIN, NO_PROFILE, SLOW_SPEECH, replyHoldMs, type A11yProfile } from '../a11y.js';

export type VoiceStatus =
	'off' | 'loading' | 'needs-tap' | 'listening' | 'recording' | 'thinking' | 'speaking' | 'error';

export type VoiceConfig = {
	wakeWord: string;
	/** Namen der Familie – damit „Hallo Lina“ nicht als Aktivierungswort gilt */
	names?: string[];
	/** Whisper-Dienst auf dem Server eingerichtet? */
	server: boolean;
	/** Liest der Server die Antworten vor (Piper/ElevenLabs)? Sonst spricht das Tablet selbst. */
	speech: boolean;
	modelUrl: string;
};

type Reply = {
	transcript: string;
	say: string;
	/** Anzeige statt `say` (Diktat: das Wort nur vorlesen, nicht zeigen) */
	show?: string;
	navigate?: KioskPage;
	/** Freier Pfad am Tablet (Routine: Checkliste unter /kiosk/shopping/…) */
	navigateTo?: string;
	pending?: unknown;
	understood: boolean;
	followUp?: boolean;
	silent?: boolean;
	/** Nachts: nur anzeigen, nicht vorlesen */
	quiet?: boolean;
	timer?: { seconds: number; label: string; id?: string; endsAt?: number };
	timerStop?: string[];
	clean?: boolean;
	undoId?: string;
	/** Wochenbriefing: Band mit allen Tagen */
	week?: { day: string; label: string; items: string[] }[];
};

type Recognizer = {
	on(
		event: 'result' | 'partialresult',
		cb: (m: { result: { text?: string; partial?: string } }) => void
	): void;
	acceptWaveformFloat(buffer: Float32Array, sampleRate: number): void;
	retrieveFinalResult(): void;
	remove(): void;
};
type VoskModel = {
	KaldiRecognizer: new (sampleRate: number, grammar?: string) => Recognizer;
	terminate(): void;
};

/** Fully Kiosk Browser stellt eine eigene Sprachausgabe bereit (JavaScript-Schnittstelle, Plus). */
type Fully = { textToSpeech?: (text: string, locale?: string) => void };
type SpeechRecognitionLike = {
	lang: string;
	interimResults: boolean;
	maxAlternatives: number;
	onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
	onerror: ((e: { error: string }) => void) | null;
	onend: (() => void) | null;
	start(): void;
	abort(): void;
};

/** So viel vor dem Erkennen kommt mit in die Aufnahme (das Aktivierungswort gilt erst, wenn
 * danach ein Wort folgt oder eine Pause kommt) */
const PREROLL_S = 1.8;
const GATE_HANGOVER_MS = 900;
const CLOSE_AFTER_MS = 5000;
/** Nach einer Antwort so lange auf eine Nachfrage warten (ohne Aktivierungswort) */
const FOLLOW_UP_MS = 5000;
/** Zweiklang (0,32 s) plus Nachhall */
const CHIME_DEAF_MS = 550;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class VoiceAssistant {
	status = $state<VoiceStatus>('off');
	message = $state<string | null>(null);
	transcript = $state('');
	reply = $state('');
	/** Die letzte Antwort kam nachts nur als Text */
	quiet = $state(false);
	/** Die letzte Antwort hat etwas geändert – so lässt es sich zurücknehmen */
	undoId = $state<string | null>(null);
	week = $state<{ day: string; label: string; items: string[] }[] | null>(null);
	overlay = $state(false);
	/** Eine Rückfrage ist offen (Ja/Nein, Name …) – für den Ring und die Daumen */
	asking = $state(false);
	/** Wann die letzte Antwort kam (für Daumen hoch/runter als Bewertung) */
	repliedAt = $state(0);
	level = $state(0);
	/** Womit zuletzt gesprochen wurde – für Tests und die Fehlersuche am Tablet */
	spokenVia: 'server' | 'fully' | 'browser' | 'none' | null = null;

	private stream: MediaStream | null = null;
	private ctx: AudioContext | null = null;
	private node: AudioWorkletNode | null = null;
	private model: VoskModel | null = null;
	private rec: Recognizer | null = null;
	private ring = new RingBuffer(48000 * 2);
	private noise = new NoiseFloor();
	private mode: 'idle' | 'listening' | 'recording' = 'idle';
	private gateUntil = 0;
	private gateOpen = false;
	private muteUntil = 0;
	/** Bis dahin zählt in der Aufnahme nichts als Sprache: eigener Zweiklang und Nachhall */
	private deafUntil = 0;
	private recorded: Float32Array[] = [];
	private endpointer = new Endpointer();
	private pending: unknown = null;
	/** Hört gerade ohne Aktivierungswort auf eine Nachfrage */
	followUp = false;
	private closeTimer: ReturnType<typeof setTimeout> | undefined;
	private stopped = false;
	private unlock = () => void this.resume();

	constructor(
		private config: VoiceConfig,
		private readonly hooks: {
			navigate: (page: string) => void;
			activity: () => void;
			changed: () => void;
			timer?: (seconds: number, label: string, id?: string, endsAt?: number) => void;
			timerStop?: (ids: string[]) => void;
			clean?: () => void;
		}
	) {}

	/** Neue Einstellungen (Erkennung/Ausgabe) ohne Neuladen übernehmen */
	configure(config: VoiceConfig) {
		this.config = config;
	}

	get sampleRate() {
		return this.ctx?.sampleRate ?? 48000;
	}

	async start() {
		this.stopped = false;
		if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
			return this.fail('Die Sprachsteuerung braucht eine https-Adresse und Zugriff aufs Mikrofon.');
		}
		this.status = 'loading';
		try {
			await this.openMic();
			const Vosk = (await import('vosk-browser')) as unknown as {
				createModel?: (url: string, logLevel?: number) => Promise<VoskModel>;
				default?: { createModel: (url: string, logLevel?: number) => Promise<VoskModel> };
			};
			const createModel = Vosk.createModel ?? Vosk.default!.createModel;
			this.model = await Promise.race([
				createModel(this.config.modelUrl, -1),
				sleep(120_000).then(() => {
					throw new Error('Zeitüberschreitung beim Laden des Sprachmodells');
				})
			]);
			if (this.stopped) return this.stop();
			this.newRecognizer();
			this.mode = 'listening';
			this.status = this.ctx?.state === 'suspended' ? 'needs-tap' : 'listening';
			if (this.status === 'needs-tap')
				document.addEventListener('pointerdown', this.unlock, { once: true });
			this.message = null;
		} catch (e) {
			const text = e instanceof Error ? e.message : String(e);
			if (/Permission|NotAllowed/i.test(text))
				this.fail('Kein Zugriff aufs Mikrofon. Bitte in den Einstellungen erlauben.');
			else this.fail(`Sprachsteuerung konnte nicht starten: ${text}`);
		}
	}

	stop() {
		this.stopped = true;
		this.mode = 'idle';
		clearTimeout(this.closeTimer);
		document.removeEventListener('pointerdown', this.unlock);
		this.closeMic();
		this.rec?.remove();
		this.rec = null;
		this.model?.terminate();
		this.model = null;
		this.status = 'off';
	}

	/** Antippen des Mikrofon-Symbols: wie das Aktivierungswort */
	trigger() {
		if (this.status === 'needs-tap') return void this.resume();
		if (this.mode === 'listening' && this.status === 'listening') this.wake(false);
	}

	/** Knopf „Rückgängig“ auf der Antwort-Karte */
	async undo() {
		const id = this.undoId;
		if (!id) return;
		this.undoId = null;
		clearTimeout(this.closeTimer);
		let say = 'Das ging leider nicht.';
		try {
			const res = await fetch('/kiosk/voice/undo', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id })
			});
			const body = (await res.json()) as { say?: string };
			if (body.say) say = body.say;
		} catch {
			// bleibt bei der Fehlermeldung
		}
		this.reply = say;
		await this.speak(say);
		this.closeTimer = setTimeout(() => (this.overlay = false), this.hold(CLOSE_AFTER_MS));
	}

	/**
	 * Antwort per Geste (Daumen, Hand ans Ohr, Wischen): eine laufende Aufnahme zählt nicht,
	 * stattdessen geht der Text wie gesprochen an den Server.
	 */
	async gesture(text: string) {
		clearTimeout(this.closeTimer);
		if (this.mode === 'recording') {
			this.recorded = [];
			this.backToListening();
		}
		this.asking = false;
		await this.sendText(text);
	}

	/** Daumen hoch/runter zur letzten Antwort */
	async rate(value: 1 | -1) {
		if (!this.reply) return;
		const subject = this.transcript;
		const answer = this.reply;
		try {
			const res = await fetch('/kiosk/voice/rate', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ subject, answer, value })
			});
			if (!res.ok) return;
			this.rated = value;
		} catch {
			// Bewertung ist nicht wichtig genug für eine Fehlermeldung
		}
	}
	/** Gerade bewertet (zeigt 👍/👎 auf der Antwortkarte) */
	rated = $state<1 | -1 | null>(null);

	close() {
		this.overlay = false;
		this.undoId = null;
		this.week = null;
		this.pending = null;
		this.asking = false;
		this.followUp = false;
		if (this.mode === 'recording') this.backToListening();
	}

	// --- Mikrofon --------------------------------------------------------------

	private async openMic() {
		this.stream = await navigator.mediaDevices.getUserMedia({
			audio: {
				channelCount: 1,
				echoCancellation: true,
				noiseSuppression: true,
				autoGainControl: true
			}
		});
		this.ctx ??= new AudioContext();
		await this.ctx.audioWorklet.addModule('/voice/capture-worklet.js');
		const source = this.ctx.createMediaStreamSource(this.stream);
		this.node = new AudioWorkletNode(this.ctx, 'famhub-capture');
		this.node.port.onmessage = (e: MessageEvent<Float32Array>) => this.onChunk(e.data);
		const sink = this.ctx.createGain();
		sink.gain.value = 0;
		source.connect(this.node);
		this.node.connect(sink);
		sink.connect(this.ctx.destination);
		this.ring = new RingBuffer(Math.round(this.ctx.sampleRate * 3));
		// Mikrofon weg (z. B. Headset abgesteckt) → neu verbinden
		this.stream.getAudioTracks()[0]?.addEventListener('ended', () => {
			if (!this.stopped) void this.restartMic();
		});
	}

	private closeMic() {
		this.node?.disconnect();
		this.node = null;
		this.stream?.getTracks().forEach((t) => t.stop());
		this.stream = null;
		void this.ctx?.close();
		this.ctx = null;
	}

	private async restartMic() {
		this.closeMic();
		await sleep(2000);
		try {
			await this.openMic();
		} catch {
			this.fail('Mikrofon nicht verfügbar.');
		}
	}

	private async resume() {
		await this.ctx?.resume();
		if (this.ctx?.state === 'running' && this.status === 'needs-tap') this.status = 'listening';
	}

	private newRecognizer() {
		this.rec?.remove();
		if (!this.model) return;
		const rec = new this.model.KaldiRecognizer(
			this.sampleRate,
			wakeGrammar(this.config.wakeWord, this.config.names)
		);
		rec.on('partialresult', (m) => this.checkWake(m.result.partial ?? '', false));
		rec.on('result', (m) => this.checkWake(m.result.text ?? '', true));
		this.rec = rec;
	}

	private onChunk(chunk: Float32Array) {
		const level = rms(chunk);
		const speech = this.noise.isSpeech(level);
		this.noise.update(level);
		this.level = Math.min(1, level * 12);
		this.ring.push(chunk);
		const now = performance.now();
		const ms = (chunk.length / this.sampleRate) * 1000;

		if (this.mode === 'recording') {
			this.recorded.push(chunk);
			const state = this.endpointer.push(speech && now >= this.deafUntil, ms);
			if (state === 'done') void this.finishRecording();
			else if (state === 'timeout') void this.nothingHeard();
			return;
		}
		if (this.mode !== 'listening' || now < this.muteUntil || !this.rec) return;

		// Nur bei Geräuschen erkennen – spart im ruhigen Raum fast die ganze Rechenzeit
		if (speech) this.gateUntil = now + GATE_HANGOVER_MS;
		if (now < this.gateUntil) {
			if (!this.gateOpen) {
				this.gateOpen = true;
				for (const c of this.ring.tail(Math.round(this.sampleRate * 0.3)).slice(0, -1)) {
					this.rec.acceptWaveformFloat(c, this.sampleRate);
				}
			}
			this.rec.acceptWaveformFloat(chunk, this.sampleRate);
		} else if (this.gateOpen) {
			this.gateOpen = false;
			this.rec.retrieveFinalResult();
		}
	}

	private checkWake(text: string, final: boolean) {
		if (this.mode !== 'listening' || this.status !== 'listening') return;
		if (text && wakeHeard(text, this.config.wakeWord, final)) this.wake(true);
	}

	// --- Aufnahme und Antwort ---------------------------------------------------

	private wake(withPreroll: boolean) {
		this.hooks.activity();
		clearTimeout(this.closeTimer);
		this.newRecognizer();
		this.gateOpen = false;
		this.gateUntil = 0;
		this.overlay = true;
		this.transcript = '';
		this.reply = '';
		this.rated = null;
		this.pending = null;
		this.followUp = false;
		if (!this.config.server) return void this.browserRecognition();
		this.startRecording(withPreroll);
	}

	private startRecording(withPreroll: boolean, followUp = false) {
		this.followUp = followUp;
		this.recorded = withPreroll ? this.ring.tail(Math.round(this.sampleRate * PREROLL_S)) : [];
		// Auch ohne Mikrofon-Daten (z. B. Mikrofon hängt) nicht ewig warten
		if (followUp)
			setTimeout(() => {
				if (this.mode === 'recording' && this.followUp && this.endpointer.state === 'waiting')
					void this.nothingHeard();
			}, FOLLOW_UP_MS + 500);
		this.endpointer = followUp
			? new Endpointer({
					startTimeoutMs: FOLLOW_UP_MS,
					endSilenceMs: 1100,
					minSpeechMs: 250,
					maxMs: 12000
				})
			: new Endpointer();
		this.mode = 'recording';
		this.status = 'recording';
		// Ohne Vorlauf (Nachfrage, Rückfrage) hört das Mikrofon zuerst nur den eigenen Zweiklang.
		// Zählte der als Sprache, wäre die Aufnahme nach einer Pause schon fertig, bevor jemand
		// „und Brot“ sagt.
		this.deafUntil = withPreroll ? 0 : performance.now() + CHIME_DEAF_MS;
		this.chime();
	}

	private async finishRecording() {
		this.mode = 'idle';
		this.status = 'thinking';
		const samples = downsample(concat(this.recorded), this.sampleRate);
		this.recorded = [];
		const form = new FormData();
		form.set('audio', new Blob([encodeWav(samples)], { type: 'audio/wav' }), 'sprache.wav');
		if (this.pending) form.set('pending', JSON.stringify(this.pending));
		if (this.followUp) form.set('followUp', '1');
		await this.send(fetch('/kiosk/voice', { method: 'POST', body: form }));
	}

	/** Für Tests und die Browser-Spracherkennung: Text statt Aufnahme */
	async sendText(text: string) {
		this.overlay = true;
		this.status = 'thinking';
		this.transcript = text;
		await this.send(
			fetch('/kiosk/voice', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ text, pending: this.pending, followUp: this.followUp })
			})
		);
	}

	private async send(request: Promise<Response>) {
		let reply: Reply;
		try {
			const res = await request;
			reply = (await res.json()) as Reply;
			if (!reply.say && !reply.silent) throw new Error(`HTTP ${res.status}`);
		} catch {
			reply = {
				transcript: this.transcript,
				say: VOICE_PHRASES.failed,
				understood: false
			};
		}
		const wasFollowUp = this.followUp;
		this.followUp = false;
		// Beim Nachhören nur Geräusche aufgefangen: still schließen
		if (reply.silent) {
			this.backToListening();
			if (wasFollowUp) this.overlay = false;
			else this.closeTimer = setTimeout(() => (this.overlay = false), this.hold(CLOSE_AFTER_MS));
			return;
		}
		this.transcript = reply.transcript || this.transcript;
		this.reply = reply.show ?? reply.say;
		this.rated = null;
		this.undoId = reply.undoId ?? null;
		this.week = reply.week ?? null;
		this.pending = reply.pending ?? null;
		this.asking = !!this.pending;
		this.repliedAt = Date.now();
		this.hooks.changed();
		const target = reply.navigateTo ?? reply.navigate;
		if (target?.startsWith('/kiosk')) this.hooks.navigate(target);
		if (reply.timer) {
			const t = reply.timer;
			this.hooks.timer?.(t.seconds, t.label, t.id, t.endsAt);
		}
		if (reply.timerStop?.length) this.hooks.timerStop?.(reply.timerStop);
		if (reply.clean) this.hooks.clean?.();
		this.quiet = !!reply.quiet;
		if (!reply.quiet) await this.speak(reply.say);
		if (this.stopped) return;
		if (this.pending && this.overlay) {
			if (this.config.server) this.startRecording(false);
			else void this.browserRecognition();
			return;
		}
		// Gesprächig bleiben: kurz auf „und morgen?“ warten
		if (reply.followUp && this.overlay && this.config.server) {
			this.startRecording(false, true);
			return;
		}
		this.backToListening();
		// Leise Antworten länger stehen lassen – sie müssen gelesen werden
		const close = reply.quiet
			? Math.min(20_000, CLOSE_AFTER_MS + reply.say.length * 60)
			: CLOSE_AFTER_MS;
		this.closeTimer = setTimeout(() => (this.overlay = false), this.hold(close));
	}

	/**
	 * Etwas von sich aus sagen (Morgen-Ansage, Timer abgelaufen). Nur wenn das Tablet gerade
	 * nicht mitten in einem Gespräch ist. Der Server liest nur Texte vor, die er selbst
	 * geschickt hat, oder feste Ansagen.
	 */
	async announce(text: string, quiet = false): Promise<boolean> {
		if (this.mode === 'recording' || ['thinking', 'speaking'].includes(this.status)) return false;
		clearTimeout(this.closeTimer);
		this.overlay = true;
		this.transcript = '';
		this.reply = text;
		// Leise (z. B. allein zu Hause): nur zeigen, länger stehen lassen
		this.quiet = quiet;
		if (!quiet) await this.speak(text);
		if (this.stopped) return true;
		this.backToListening();
		this.closeTimer = setTimeout(
			() => (this.overlay = false),
			this.hold(quiet ? Math.min(20_000, CLOSE_AFTER_MS + text.length * 60) : CLOSE_AFTER_MS)
		);
		return true;
	}

	private async nothingHeard() {
		this.mode = 'idle';
		this.recorded = [];
		if (this.followUp) {
			// Keine Nachfrage – einfach leise zurück zum Aktivierungswort
			this.followUp = false;
			this.backToListening();
			this.overlay = false;
			return;
		}
		const say = this.pending ? VOICE_PHRASES.nothingHeardAgain : VOICE_PHRASES.nothingHeard;
		this.pending = null;
		this.reply = say;
		await this.speak(say);
		this.backToListening();
		this.closeTimer = setTimeout(() => (this.overlay = false), 2500);
	}

	private backToListening() {
		this.mode = 'listening';
		this.status = this.model ? 'listening' : 'off';
	}

	/** Wie lange eine Antwort stehen bleibt – mit Profil doppelt so lange */
	private hold(ms: number) {
		return replyHoldMs(ms, this.profile);
	}

	/** Barrierefreiheitsprofil der erkannten Person (P14): langsamer, lauter, länger stehen lassen */
	profile: A11yProfile = $state(NO_PROFILE);

	private async speak(text: string) {
		this.status = 'speaking';
		this.muteUntil = Infinity;
		const estimate = (900 + text.length * 70) / (this.profile.slowSpeech ? SLOW_SPEECH : 1);
		const fully = (window as unknown as { fully?: Fully }).fully;
		try {
			// Lange Texte (Geschichten) stückweise vom Server – jedes Stück startet schnell
			const parts = this.config.speech ? speechChunks(text) : [];
			if (parts.length > 0 && (await this.playFromServer(parts[0]))) {
				this.spokenVia = 'server';
				for (const part of parts.slice(1)) {
					// Abgebrochen (z. B. Fenster geschlossen)? Dann nicht weiterlesen
					if (this.status !== 'speaking') break;
					if (!(await this.playFromServer(part))) break;
				}
			} else if (fully?.textToSpeech) {
				this.spokenVia = 'fully';
				fully.textToSpeech(text, 'de_DE');
				await sleep(estimate);
			} else if ('speechSynthesis' in window) {
				this.spokenVia = 'browser';
				await new Promise<void>((resolve) => {
					const u = new SpeechSynthesisUtterance(text);
					u.lang = 'de-DE';
					const voice = speechSynthesis
						.getVoices()
						.find((v) => v.lang.toLowerCase().startsWith('de'));
					if (voice) u.voice = voice;
					u.rate = this.profile.slowSpeech ? SLOW_SPEECH : 0.95;
					u.volume = 1;
					const done = () => resolve();
					u.onend = done;
					u.onerror = done;
					setTimeout(done, estimate * 2);
					speechSynthesis.cancel();
					speechSynthesis.speak(u);
				});
			} else {
				this.spokenVia = 'none';
				await sleep(Math.min(estimate, 4000));
			}
		} finally {
			this.muteUntil = performance.now() + 700;
		}
	}

	/**
	 * Stimme vom Server (Piper oder ElevenLabs) abspielen. Über den AudioContext des Mikrofons,
	 * der schon läuft – so braucht es keinen Fingertipp. false = selbst sprechen.
	 */
	private async playFromServer(text: string): Promise<boolean> {
		let audio: ArrayBuffer;
		try {
			const res = await fetch('/kiosk/voice/speech', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ text, ...(this.profile.slowSpeech ? { slow: true } : {}) }),
				// Beim ersten Mal lädt der Server die Stimme herunter – dann lieber selbst sprechen
				signal: AbortSignal.timeout(15_000)
			});
			if (res.status !== 200) return false;
			audio = await res.arrayBuffer();
		} catch {
			return false;
		}
		const ctx = this.ctx?.state === 'running' ? this.ctx : null;
		if (ctx) {
			try {
				const buffer = await ctx.decodeAudioData(audio);
				const source = ctx.createBufferSource();
				source.buffer = buffer;
				if (this.profile.loudSpeech) {
					const gain = ctx.createGain();
					gain.gain.value = LOUD_GAIN;
					source.connect(gain).connect(ctx.destination);
				} else source.connect(ctx.destination);
				await new Promise<void>((resolve) => {
					source.onended = () => resolve();
					setTimeout(resolve, buffer.duration * 1000 + 1500);
					source.start();
				});
				return true;
			} catch {
				// unten mit <audio> versuchen
			}
		}
		const url = URL.createObjectURL(new Blob([audio], { type: 'audio/mpeg' }));
		try {
			const el = new Audio(url);
			el.volume = 1;
			await new Promise<void>((resolve, reject) => {
				el.onended = () => resolve();
				el.onerror = () => reject(new Error('audio'));
				setTimeout(resolve, 60_000);
				el.play().catch(reject);
			});
			return true;
		} catch {
			return false;
		} finally {
			URL.revokeObjectURL(url);
		}
	}

	/** Kurzer Zweiklang: „Ich höre zu“ */
	private chime() {
		const ctx = this.ctx;
		if (!ctx || ctx.state !== 'running') return;
		const t = ctx.currentTime;
		for (const [i, freq] of [880, 1320].entries()) {
			const osc = ctx.createOscillator();
			const gain = ctx.createGain();
			osc.frequency.value = freq;
			gain.gain.setValueAtTime(0, t + i * 0.12);
			gain.gain.linearRampToValueAtTime(0.15, t + i * 0.12 + 0.02);
			gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.12 + 0.18);
			osc.connect(gain).connect(ctx.destination);
			osc.start(t + i * 0.12);
			osc.stop(t + i * 0.12 + 0.2);
		}
	}

	/** Ohne Whisper: eingebaute Spracherkennung des Browsers (Chrome), falls vorhanden. */
	private async browserRecognition() {
		const w = window as unknown as {
			SpeechRecognition?: new () => SpeechRecognitionLike;
			webkitSpeechRecognition?: new () => SpeechRecognitionLike;
		};
		const Impl = w.SpeechRecognition ?? w.webkitSpeechRecognition;
		if (!Impl) {
			this.reply = 'Die Spracherkennung ist auf dem Server noch nicht eingerichtet.';
			this.backToListening();
			this.closeTimer = setTimeout(() => (this.overlay = false), this.hold(CLOSE_AFTER_MS));
			return;
		}
		this.mode = 'idle';
		this.status = 'recording';
		this.chime();
		// Android gibt das Mikrofon nur an einen Nutzer: kurz freigeben
		this.closeMic();
		const text = await new Promise<string>((resolve) => {
			const sr = new Impl();
			sr.lang = 'de-DE';
			sr.interimResults = false;
			sr.maxAlternatives = 1;
			let result = '';
			sr.onresult = (e) => (result = e.results[0]?.[0]?.transcript ?? '');
			sr.onerror = () => resolve('');
			sr.onend = () => resolve(result);
			sr.start();
		});
		try {
			await this.openMic();
		} catch {
			this.fail('Mikrofon nicht verfügbar.');
		}
		if (!text) return this.nothingHeard();
		await this.sendText(text);
	}

	private fail(message: string) {
		this.status = 'error';
		this.message = message;
		this.mode = 'idle';
	}
}
