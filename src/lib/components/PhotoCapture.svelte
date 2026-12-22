<script lang="ts">
	import { cameraError } from '#lib/camera.js';
	import Camera from '@lucide/svelte/icons/camera';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import SwitchCamera from '@lucide/svelte/icons/switch-camera';
	import X from '@lucide/svelte/icons/x';

	/**
	 * Foto mit der Kamera des Tablets: Live-Bild, Countdown, Vorschau, „Nochmal“ oder „Nehmen“.
	 * Die Frontkamera zeigt und speichert spiegelbildlich – so wie man sich selbst sieht.
	 */
	let {
		onpick,
		onclose,
		countdownFrom = 3
	}: {
		onpick: (photo: Blob) => void;
		onclose: () => void;
		countdownFrom?: number;
	} = $props();

	let video: HTMLVideoElement | undefined = $state();
	let facing = $state<'user' | 'environment'>('user');
	let cameras = $state(0);
	let ready = $state(false);
	let error = $state<string | null>(null);
	let countdown = $state(0);
	let shot = $state<{ blob: Blob; url: string } | null>(null);
	let closed = false;

	const mirror = $derived(facing === 'user');
	const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

	$effect(() => {
		// Kamera nur, solange kein Foto in der Vorschau ist; neu starten beim Wechsel
		const mode = facing;
		if (shot) return;
		let stopped = false;
		let stream: MediaStream | null = null;
		ready = false;
		error = null;

		async function open() {
			try {
				if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'SecurityError');
				stream = await navigator.mediaDevices.getUserMedia({
					video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 960 } },
					audio: false
				});
				if (stopped || !video) return;
				video.srcObject = stream;
				await video.play().catch(() => {});
				if (stopped) return;
				ready = true;
				const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
				cameras = devices.filter((d) => d.kind === 'videoinput').length;
			} catch (e) {
				if (!stopped) error = cameraError(e);
			}
		}

		void open();
		return () => {
			stopped = true;
			for (const track of stream?.getTracks() ?? []) track.stop();
		};
	});

	// Vorschau-URL wieder freigeben
	$effect(() => {
		const url = shot?.url;
		return () => {
			if (url) URL.revokeObjectURL(url);
		};
	});

	$effect(() => () => {
		closed = true;
	});

	function grab(): Promise<Blob | null> {
		const v = video;
		if (!v?.videoWidth) return Promise.resolve(null);
		const c = document.createElement('canvas');
		c.width = v.videoWidth;
		c.height = v.videoHeight;
		const ctx = c.getContext('2d');
		if (!ctx) return Promise.resolve(null);
		if (mirror) {
			ctx.translate(c.width, 0);
			ctx.scale(-1, 1);
		}
		ctx.drawImage(v, 0, 0, c.width, c.height);
		return new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.92));
	}

	async function snap() {
		if (countdown > 0 || !ready) return;
		for (let n = countdownFrom; n > 0; n--) {
			countdown = n;
			await sleep(1000);
			if (closed) return;
		}
		countdown = 0;
		const blob = await grab();
		if (closed) return;
		if (!blob) {
			error = 'Das Foto hat nicht geklappt. Bitte nochmal versuchen.';
			return;
		}
		shot = { blob, url: URL.createObjectURL(blob) };
	}

	function again() {
		shot = null;
	}

	function take() {
		if (shot) onpick(shot.blob);
	}

	function flip() {
		facing = facing === 'user' ? 'environment' : 'user';
	}
</script>

<div
	class="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-6"
	role="dialog"
	aria-modal="true"
	aria-labelledby="photo-title"
	data-testid="photo-capture"
>
	<div
		class="flex w-full max-w-3xl flex-col items-center gap-5 rounded-card border border-line bg-surface p-6 shadow-2xl shadow-black/60"
	>
		<div class="flex w-full items-start justify-between gap-3">
			<h2 id="photo-title" class="text-3xl font-bold">
				{shot ? 'Gefällt dir das Foto?' : 'Foto machen'}
			</h2>
			<button
				type="button"
				class="-m-2 btn-ghost size-12 shrink-0 p-0"
				onclick={onclose}
				aria-label="Schließen"
			>
				<X class="size-6" aria-hidden="true" />
			</button>
		</div>

		<div class="relative aspect-[4/3] w-full overflow-hidden rounded-card bg-canvas">
			<video
				bind:this={video}
				class="size-full object-cover {shot ? 'hidden' : ''}"
				style={mirror ? 'transform: scaleX(-1);' : undefined}
				autoplay
				muted
				playsinline
				aria-hidden="true"
			></video>
			{#if shot}
				<img
					src={shot.url}
					alt="Dein Foto"
					class="size-full object-cover"
					data-testid="photo-preview"
				/>
			{/if}
			{#if countdown > 0}
				<span
					class="absolute inset-0 flex items-center justify-center text-[10rem] font-bold text-white drop-shadow-[0_4px_12px_rgba(0,0,0,0.7)]"
					aria-hidden="true"
				>
					{countdown}
				</span>
			{/if}
		</div>

		<p class="min-h-8 text-center text-xl font-semibold" role="status">
			{#if error}
				<span class="text-danger">{error}</span>
			{:else if countdown > 0}
				Gleich … {countdown}
			{:else if shot}
				Nimm es oder mach ein neues.
			{:else if !ready}
				Kamera startet …
			{:else}
				Tipp auf den Knopf – dann zählt das Tablet bis {countdownFrom}.
			{/if}
		</p>

		<div class="flex w-full flex-wrap justify-center gap-3">
			{#if shot}
				<button type="button" class="btn-secondary min-h-14 px-6 text-xl" onclick={again}>
					<RotateCcw class="size-5" aria-hidden="true" />Nochmal
				</button>
				<button type="button" class="btn-primary min-h-14 px-8 text-xl" onclick={take}>
					Nehmen
				</button>
			{:else}
				{#if cameras > 1}
					<button
						type="button"
						class="btn-secondary min-h-14 px-6 text-xl"
						onclick={flip}
						disabled={countdown > 0}
					>
						<SwitchCamera class="size-5" aria-hidden="true" />Andere Kamera
					</button>
				{/if}
				<button
					type="button"
					class="btn-primary min-h-14 px-8 text-xl"
					onclick={snap}
					disabled={!ready || countdown > 0}
				>
					<Camera class="size-6" aria-hidden="true" />Foto machen
				</button>
			{/if}
		</div>
	</div>
</div>
