<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { loadFaceEngine, type FaceEngine } from '#lib/face/engine.js';
	import { ENROLL_STEPS, HINTS, checkShot } from '#lib/face/quality.js';

	type Reply = { done: boolean; message?: string };

	let {
		mode,
		title,
		onshots,
		onclose,
		fallback,
		large = false
	}: {
		/** recognize: Bilder sammeln und prüfen lassen · enroll: geführt mehrere Aufnahmen */
		mode: 'recognize' | 'enroll';
		title: string;
		/** Bekommt die Merkmale; `done` beendet, sonst wird mit `message` weiter gesucht. */
		onshots: (vectors: number[][]) => Promise<Reply>;
		onclose: () => void;
		/** Zusätzlicher Knopf, z. B. „Mit PIN“ */
		fallback?: { label: string; onclick: () => void };
		/** Tablet: große Schrift */
		large?: boolean;
	} = $props();

	/** So viele gute Bilder werden zum Erkennen gesammelt */
	const PROBES = 3;
	/** Nach so vielen erfolglosen Runden aufgeben */
	const MAX_ROUNDS = 4;
	/** Gesamtzeit, danach schließt sich die Kamera */
	const TIMEOUT_MS = 25_000;

	let video = $state<HTMLVideoElement>();
	let status = $state('Kamera startet …');
	let tone = $state<'wait' | 'search' | 'found' | 'ok' | 'error'>('wait');
	let step = $state(0);
	let message = $state<string | null>(null);

	const steps = $derived(mode === 'enroll' ? ENROLL_STEPS : []);
	const ring = $derived(
		{
			wait: 'ring-line',
			search: 'ring-line-strong',
			found: 'ring-accent',
			ok: 'ring-success',
			error: 'ring-danger'
		}[tone]
	);

	const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

	function cameraError(e: unknown): string {
		const name = e instanceof DOMException ? e.name : '';
		if (name === 'NotAllowedError' || name === 'SecurityError') {
			return 'Die Kamera ist nicht freigegeben. Bitte im Browser (bei Fully Kiosk: Einstellungen → Web Content → „Enable Webcam Access“) erlauben.';
		}
		if (name === 'NotFoundError' || name === 'OverconstrainedError') {
			return 'Keine Kamera gefunden.';
		}
		if (!window.isSecureContext) {
			return 'Die Kamera geht nur über eine sichere Verbindung (https).';
		}
		return 'Die Kamera lässt sich gerade nicht öffnen.';
	}

	$effect(() => {
		let stopped = false;
		let stream: MediaStream | null = null;
		const deadline = Date.now() + TIMEOUT_MS * (mode === 'enroll' ? 2 : 1);

		async function run() {
			let engine: FaceEngine;
			try {
				if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'SecurityError');
				stream = await navigator.mediaDevices.getUserMedia({
					video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
					audio: false
				});
				if (stopped || !video) return;
				video.srcObject = stream;
				await video.play().catch(() => {});
			} catch (e) {
				tone = 'error';
				status = cameraError(e);
				return;
			}
			try {
				status = 'Einen Moment …';
				engine = await loadFaceEngine();
			} catch {
				tone = 'error';
				status = 'Die Gesichtserkennung lässt sich nicht laden.';
				return;
			}

			let rounds = 0;
			let shots: number[][] = [];
			let lastShot = 0;
			while (!stopped && Date.now() < deadline) {
				const shot = video ? await engine.detect(video).catch(() => null) : null;
				if (stopped) return;
				const check = checkShot(shot);
				if (!check.ok || !shot) {
					tone = 'search';
					status =
						mode === 'enroll' && check.ok === false && check.hint === 'none'
							? steps[step]
							: HINTS[check.ok ? 'none' : check.hint];
					await sleep(150);
					continue;
				}
				tone = 'found';
				// Beim Einlernen etwas Zeit lassen, damit sich Kopf und Ausdruck ändern
				const gap = mode === 'enroll' ? 900 : 200;
				if (Date.now() - lastShot < gap) {
					status = mode === 'enroll' ? steps[step] : 'Gleich …';
					await sleep(100);
					continue;
				}
				lastShot = Date.now();
				shots.push(shot.embedding);

				if (mode === 'enroll') {
					step = shots.length;
					if (shots.length < steps.length) {
						status = steps[step];
						continue;
					}
				} else if (shots.length < PROBES) {
					status = 'Gleich …';
					continue;
				}

				status = mode === 'enroll' ? 'Wird gespeichert …' : 'Ich schaue nach …';
				const reply = await onshots(shots).catch(() => ({
					done: false,
					message: 'Keine Verbindung zum Server.'
				}));
				if (stopped) return;
				if (reply.done) {
					tone = 'ok';
					status = reply.message ?? 'Fertig!';
					return;
				}
				rounds++;
				shots = [];
				step = 0;
				message = reply.message ?? null;
				if (rounds >= MAX_ROUNDS || mode === 'enroll') {
					tone = 'error';
					status = message ?? 'Das hat nicht geklappt.';
					return;
				}
				await sleep(1200);
			}
			if (!stopped && tone !== 'ok') {
				tone = 'error';
				status = message ?? 'Ich sehe niemanden. Versuch es noch einmal.';
			}
		}

		void run();
		return () => {
			stopped = true;
			for (const track of stream?.getTracks() ?? []) track.stop();
		};
	});
</script>

<div
	class="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-6"
	role="dialog"
	aria-modal="true"
	aria-labelledby="face-title"
	data-testid="face-scan"
>
	<div
		class="flex w-full max-w-md flex-col items-center gap-5 rounded-card border border-line bg-surface p-6 shadow-2xl shadow-black/60"
	>
		<div class="flex w-full items-start justify-between gap-3">
			<h2 id="face-title" class="font-bold {large ? 'text-3xl' : 'text-xl'}">{title}</h2>
			<button
				type="button"
				class="-m-2 btn-ghost size-12 shrink-0 p-0"
				onclick={onclose}
				aria-label="Schließen"
			>
				<X class="size-6" aria-hidden="true" />
			</button>
		</div>

		<div class="relative">
			<!-- Spiegelbildlich wie ein Spiegel – so finden Kinder die Mitte leichter -->
			<video
				bind:this={video}
				class="aspect-square w-72 rounded-full bg-canvas object-cover ring-8 transition-colors {ring}"
				style="transform: scaleX(-1);"
				autoplay
				muted
				playsinline
				aria-hidden="true"
			></video>
			{#if tone === 'ok'}
				<span class="absolute inset-0 flex items-center justify-center text-8xl" aria-hidden="true">
					✅
				</span>
			{/if}
		</div>

		{#if mode === 'enroll'}
			<ol class="flex gap-2" aria-label="Fortschritt">
				{#each steps as s, i (s)}
					<li
						class="size-3 rounded-full {i < step ? 'bg-accent' : 'bg-overlay'}"
						aria-label="{i + 1}. {s}{i < step ? ' (fertig)' : ''}"
					></li>
				{/each}
			</ol>
		{/if}

		<p
			class="min-h-16 text-center font-semibold {large ? 'text-2xl' : 'text-lg'} {tone === 'error'
				? 'text-danger'
				: tone === 'ok'
					? 'text-success'
					: ''}"
			role="status"
			data-testid="face-status"
		>
			{status}
		</p>

		<div class="flex w-full flex-wrap justify-center gap-3">
			{#if fallback}
				<button
					type="button"
					class="btn-secondary {large ? 'min-h-14 px-6 text-lg' : ''}"
					onclick={fallback.onclick}
				>
					{fallback.label}
				</button>
			{/if}
			<button
				type="button"
				class="btn-secondary {large ? 'min-h-14 px-6 text-lg' : ''}"
				onclick={onclose}
			>
				{tone === 'ok' ? 'Schließen' : 'Abbrechen'}
			</button>
		</div>
	</div>
</div>
