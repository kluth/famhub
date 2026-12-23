<script lang="ts" module>
	/** Für Tests: Ersatz für Mikrofon und MediaRecorder */
	export type RecorderStub = { start(): Promise<void>; stop(): Promise<Blob> };
	declare global {
		interface Window {
			__famhubRecorder?: RecorderStub;
		}
	}
</script>

<script lang="ts">
	import Mic from '@lucide/svelte/icons/mic';
	import Square from '@lucide/svelte/icons/square';
	import { micError } from '#lib/voice/record.js';
	import { VOICE_MAX_SECONDS, durationText } from '#lib/together.js';

	/**
	 * Sprachnachricht aufnehmen und schicken. Einmal tippen startet, nochmal tippen schickt.
	 * Nach zwei Minuten wird automatisch geschickt.
	 */
	let {
		endpoint,
		to = '',
		big = false,
		wide = false,
		label = 'Sprachnachricht aufnehmen',
		onsent,
		onfail
	}: {
		endpoint: string;
		to?: string;
		big?: boolean;
		/** Volle Breite (Handy: Daumenzone, M9) */
		wide?: boolean;
		label?: string;
		onsent?: () => void;
		onfail?: (message: string) => void;
	} = $props();

	let phase = $state<'idle' | 'recording' | 'sending'>('idle');
	let startedAt = 0;
	let elapsed = $state(0);
	let tick: ReturnType<typeof setInterval> | undefined;
	let active: RecorderStub | null = null;

	function browserRecorder(): RecorderStub {
		let stream: MediaStream | null = null;
		let rec: MediaRecorder | null = null;
		const chunks: Blob[] = [];
		return {
			async start() {
				if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'SecurityError');
				stream = await navigator.mediaDevices.getUserMedia({
					audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
				});
				const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) =>
					MediaRecorder.isTypeSupported(t)
				);
				rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : {});
				rec.ondataavailable = (e) => {
					if (e.data.size) chunks.push(e.data);
				};
				rec.start(1000);
			},
			stop() {
				return new Promise<Blob>((resolve) => {
					if (!rec) return resolve(new Blob());
					rec.onstop = () => {
						stream?.getTracks().forEach((t) => t.stop());
						resolve(new Blob(chunks, { type: rec?.mimeType || 'audio/webm' }));
					};
					rec.stop();
				});
			}
		};
	}

	async function start() {
		try {
			active = window.__famhubRecorder ?? browserRecorder();
			await active.start();
			startedAt = Date.now();
			elapsed = 0;
			phase = 'recording';
			tick = setInterval(() => {
				elapsed = Date.now() - startedAt;
				if (elapsed >= VOICE_MAX_SECONDS * 1000) void finish();
			}, 250);
		} catch (e) {
			active = null;
			onfail?.(micError(e));
		}
	}

	async function finish() {
		if (phase !== 'recording' || !active) return;
		clearInterval(tick);
		phase = 'sending';
		const durationMs = Date.now() - startedAt;
		const blob = await active.stop();
		active = null;
		if (durationMs < 800) {
			phase = 'idle';
			onfail?.('Zu kurz – zum Aufnehmen tippen, sprechen, dann nochmal tippen.');
			return;
		}
		const body = new FormData();
		body.set('audio', blob, 'nachricht');
		body.set('durationMs', String(durationMs));
		body.set('to', to);
		try {
			const res = await fetch(endpoint, { method: 'POST', body });
			const out = (await res.json().catch(() => ({}))) as { error?: string };
			if (!res.ok) throw new Error(out.error ?? 'Senden hat nicht geklappt.');
			onsent?.();
		} catch (e) {
			onfail?.(e instanceof Error ? e.message : 'Senden hat nicht geklappt.');
		} finally {
			phase = 'idle';
		}
	}

	$effect(() => () => {
		clearInterval(tick);
		void active?.stop();
	});
</script>

<button
	type="button"
	class="{phase === 'recording'
		? 'btn-danger animate-pulse'
		: 'btn-primary'} flex items-center gap-2 {big ? 'min-h-16 px-6 text-xl' : 'min-h-12'} {wide
		? 'w-full'
		: ''}"
	disabled={phase === 'sending'}
	aria-label={phase === 'recording' ? `Aufnahme läuft – tippen zum Senden` : label}
	onclick={() => (phase === 'recording' ? void finish() : void start())}
	data-testid="record"
>
	{#if phase === 'recording'}
		<Square class="size-5" aria-hidden="true" />
		<span class="tabular-nums">
			{durationText(elapsed)}<span class="opacity-70">
				/ {durationText(VOICE_MAX_SECONDS * 1000)}
			</span>
			· Senden
		</span>
	{:else if phase === 'sending'}
		<span>Wird geschickt …</span>
	{:else}
		<Mic class="size-5" aria-hidden="true" />
		<span>{label}</span>
	{/if}
</button>
