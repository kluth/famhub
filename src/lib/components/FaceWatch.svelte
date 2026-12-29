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
	import { detectFaces, loadFaceEngine } from '#lib/face/engine.js';
	import { checkShot } from '#lib/face/quality.js';
	import { FaceTracks, isNear, usableFace } from '#lib/presence.js';
	import { GestureGate, faceCounts, type GestureEvent, type GestureKind } from '#lib/gestures.js';

	let {
		paused,
		onseen,
		onpresence,
		onfaces,
		group = false,
		onoff,
		gestures = false,
		ongesture,
		onholding
	}: {
		paused: boolean;
		/** Merkmale prüfen lassen; liefert, wie lange danach Ruhe ist (ms) */
		onseen: (vectors: number[][]) => Promise<number>;
		/** Irgendjemand ist vor der Kamera (z. B. Bildschirmschoner beenden) */
		onpresence?: () => void;
		/** Alle Gesichter im Bild, etwa alle 3 Sekunden (auch leer) – für „Wer ist im Raum?“ */
		onfaces?: (faces: { vectors: number[][]; near: boolean }[]) => void;
		/** Mehrere im Raum: nur wer nah dran ist, wird persönlich erkannt und angemeldet */
		group?: boolean;
		/** Antippen schaltet Kamera und Mikro aus */
		onoff?: () => void;
		/** Gesten erkennen (nur, wenn jemand in Reichweite herschaut) */
		gestures?: boolean;
		ongesture?: (event: GestureEvent) => void;
		/** Gerade gehaltene Geste und wie weit (0–1), für den Ring; null = keine */
		onholding?: (progress: { kind: GestureKind; share: number } | null) => void;
	} = $props();

	const PROBES = 3;
	/** Wie oft ohne Gesicht nachgeschaut wird */
	const IDLE_MS = 900;
	/** So oft geht die Anwesenheit an den Server */
	const PRESENCE_MS = 3000;
	/** Mit Gesten: so oft schauen, solange jemand herschaut */
	const GESTURE_MS = 200;
	/** Nach einem Fehler (Kamera belegt, keine Erlaubnis) später erneut versuchen */
	const RETRY_MS = 60_000;

	let video = $state<HTMLVideoElement>();
	let phase = $state<'starting' | 'watching' | 'error'>('starting');
	let problem = $state('');
	let hidden = $state(false);

	const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
					/** Bis dahin keine Anmeldung (nach einer Begrüßung), Anwesenheit läuft weiter */
					let quietUntil = 0;
					let reportedAt = 0;
					const gate = new GestureGate();
					const tracks = new FaceTracks();
					let holding = false;
					while (!stopped) {
						const faces = video ? await detectFaces(engine, video).catch(() => []) : [];
						if (stopped) return;
						const now = Date.now();
						if (onfaces && now - reportedAt >= PRESENCE_MS) {
							reportedAt = now;
							// Nur brauchbare Gesichter, je Gesicht die letzten Bilder (sonst gilt Papa im
							// Gegenlicht als fremd)
							onfaces(tracks.update(faces.filter(usableFace), now));
						}
						// Gesten nur, wenn jemand in Reichweite herschaut – sonst kostet das Handmodell nur Strom
						const watching =
							gestures &&
							!!engine.detectHands &&
							!!video &&
							faces.some((f) => faceCounts(f, f.width));
						if (watching && video && engine.detectHands) {
							const hands = await engine.detectHands(video).catch(() => []);
							if (stopped) return;
							const result = gate.update(
								{
									faces: faces.map((f) => ({ box: f.box, yaw: f.yaw })),
									hands,
									width: faces[0].width,
									height: faces[0].height
								},
								Date.now()
							);
							holding = !!result.progress;
							onholding?.(result.progress);
							if (result.event) ongesture?.(result.event);
						} else if (holding) {
							holding = false;
							onholding?.(null);
						}
						const sleep = (ms: number) => wait(watching ? Math.min(ms, GESTURE_MS) : ms);
						const shot = faces[0];
						if (!shot) {
							shots = [];
							await sleep(IDLE_MS);
							continue;
						}
						onpresence?.();
						// Am Tisch: nur wer nah ans Tablet kommt, bekommt seine eigene Ansicht
						const personal = !group || isNear(shot.box[2], shot.width);
						if (now < quietUntil || !personal || !checkShot(shot).ok) {
							shots = [];
							await sleep(now < quietUntil ? PRESENCE_MS : 300);
							continue;
						}
						shots.push(shot.embedding);
						if (shots.length < PROBES) {
							await sleep(250);
							continue;
						}
						const pause = await onseen(shots).catch(() => 30_000);
						shots = [];
						quietUntil = Date.now() + pause;
					}
				} catch (e) {
					release();
					if (stopped) return;
					phase = 'error';
					problem =
						e instanceof DOMException ? cameraError(e) : 'Die Gesichtserkennung lädt nicht.';
					await wait(RETRY_MS);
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

<!-- Klein, aber gut sichtbar: Alle sollen wissen, dass die Kamera an ist. Antippen schaltet sie aus. -->
<button
	type="button"
	class="flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-sm {phase ===
	'error'
		? 'text-warn'
		: 'text-muted'}"
	title={phase === 'error' ? problem : 'Die Kamera erkennt, wer vorbeikommt, und sagt Hallo.'}
	data-testid="face-watch"
	data-state={paused || hidden ? 'paused' : phase}
	disabled={!onoff}
	onclick={() => onoff?.()}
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
			: {phase === 'error' ? problem : 'erkennt, wer vorbeikommt'}{onoff
				? ' – antippen: Kamera und Mikro eine Stunde aus'
				: ''}
		</span>
	</span>
</button>
<!-- Das Videobild selbst bleibt unsichtbar; ganz ausgeblendet liefern manche Browser keine Bilder -->
<video
	bind:this={video}
	class="pointer-events-none fixed top-0 left-0 size-px opacity-0"
	muted
	playsinline
	aria-hidden="true"
></video>
