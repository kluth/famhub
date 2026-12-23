<script lang="ts">
	/**
	 * „Kamera bleibt an“: schaut unauffällig, ob jemand vor dem Tablet steht, und schickt die
	 * Merkmale zum Erkennen. Nichts wird gespeichert oder hochgeladen außer den Merkmalen
	 * (Zahlen, kein Bild). Während `paused` (Anmelde-Kamera offen, Nachtruhe, Tab im Hintergrund)
	 * ist die Kamera wirklich aus.
	 */
	import Camera from '@lucide/svelte/icons/camera';
	import CameraOff from '@lucide/svelte/icons/camera-off';
	import { cameraError } from '#lib/camera.js';
	import { loadFaceEngine } from '#lib/face/engine.js';
	import { checkShot } from '#lib/face/quality.js';

	let {
		paused,
		onseen,
		onpresence
	}: {
		paused: boolean;
		/** Merkmale prüfen lassen; liefert, wie lange danach Ruhe ist (ms) */
		onseen: (vectors: number[][]) => Promise<number>;
		/** Irgendjemand ist vor der Kamera (z. B. Bildschirmschoner beenden) */
		onpresence?: () => void;
	} = $props();

	const PROBES = 3;
	/** Wie oft ohne Gesicht nachgeschaut wird */
	const IDLE_MS = 900;
	/** Nach einem Fehler (Kamera belegt, keine Erlaubnis) später erneut versuchen */
	const RETRY_MS = 60_000;

	let video = $state<HTMLVideoElement>();
	let phase = $state<'starting' | 'watching' | 'error'>('starting');
	let problem = $state('');
	let hidden = $state(false);

	const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

	$effect(() => {
		const update = () => (hidden = document.visibilityState === 'hidden');
		update();
		document.addEventListener('visibilitychange', update);
		return () => document.removeEventListener('visibilitychange', update);
	});

	$effect(() => {
		if (paused || hidden) return;
		let stopped = false;
		let stream: MediaStream | null = null;
		const release = () => {
			for (const track of stream?.getTracks() ?? []) track.stop();
			stream = null;
		};

		async function run() {
			while (!stopped) {
				try {
					if (!navigator.mediaDevices?.getUserMedia) {
						throw new DOMException('', 'SecurityError');
					}
					phase = 'starting';
					stream = await navigator.mediaDevices.getUserMedia({
						video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
						audio: false
					});
					if (stopped || !video) return release();
					video.srcObject = stream;
					await video.play().catch(() => {});
					const engine = await loadFaceEngine();
					phase = 'watching';
					let shots: number[][] = [];
					while (!stopped) {
						const shot = video ? await engine.detect(video).catch(() => null) : null;
						if (stopped) return;
						if (!shot) {
							shots = [];
							await sleep(IDLE_MS);
							continue;
						}
						onpresence?.();
						if (!checkShot(shot).ok) {
							await sleep(300);
							continue;
						}
						shots.push(shot.embedding);
						if (shots.length < PROBES) {
							await sleep(250);
							continue;
						}
						const pause = await onseen(shots).catch(() => 30_000);
						shots = [];
						await sleep(pause);
					}
				} catch (e) {
					release();
					if (stopped) return;
					phase = 'error';
					problem =
						e instanceof DOMException ? cameraError(e) : 'Die Gesichtserkennung lädt nicht.';
					await sleep(RETRY_MS);
				}
			}
		}
		void run();
		return () => {
			stopped = true;
			release();
		};
	});
</script>

<!-- Klein und unscheinbar, aber sichtbar: Alle sollen wissen, dass die Kamera an ist -->
<span
	class="flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-sm {phase ===
	'error'
		? 'text-warn'
		: 'text-muted'}"
	title={phase === 'error' ? problem : 'Die Kamera erkennt, wer vorbeikommt, und sagt Hallo.'}
	data-testid="face-watch"
	data-state={paused || hidden ? 'paused' : phase}
>
	{#if phase === 'error' || paused}
		<CameraOff class="size-4" aria-hidden="true" />
	{:else}
		<Camera class="size-4" aria-hidden="true" />
	{/if}
	<span>
		{phase === 'error' ? 'Kamera aus' : paused ? 'Kamera pausiert' : 'Kamera an'}<span
			class="sr-only"
		>
			: {phase === 'error' ? problem : 'erkennt, wer vorbeikommt'}
		</span>
	</span>
</span>
<!-- Das Videobild selbst bleibt unsichtbar; ganz ausgeblendet liefern manche Browser keine Bilder -->
<video
	bind:this={video}
	class="pointer-events-none fixed top-0 left-0 size-px opacity-0"
	muted
	playsinline
	aria-hidden="true"
></video>
