<script lang="ts">
	import { cameraError } from '#lib/camera.js';
	import { cleanBarcode } from '#lib/pantry.js';
	import X from '@lucide/svelte/icons/x';

	/**
	 * Strichcode mit der Kamera lesen (BarcodeDetector des Browsers). Geräte ohne diese
	 * Funktion bekommen einen Hinweis – der Code lässt sich dann eintippen.
	 */
	let {
		onscan,
		onclose,
		continuous = false,
		seen = []
	}: {
		onscan: (code: string) => void;
		onclose: () => void;
		/** Einräum-Modus: weiter scannen statt nach dem ersten Code zu schließen */
		continuous?: boolean;
		/** Im Einräum-Modus schon Erkanntes (zur Anzeige) */
		seen?: string[];
	} = $props();

	type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
	type DetectorClass = new (opts: { formats: string[] }) => Detector;

	const REPEAT_MS = 3000;
	let video: HTMLVideoElement | undefined = $state();
	let error = $state<string | null>(null);
	let ready = $state(false);

	$effect(() => {
		let stopped = false;
		let stream: MediaStream | null = null;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let last = { code: '', at: 0 };

		async function open() {
			const BarcodeDetector = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
			if (!BarcodeDetector) {
				error =
					'Dieses Gerät kann keine Strichcodes lesen. Bitte den Code unter dem Strichcode eintippen.';
				return;
			}
			try {
				if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'SecurityError');
				stream = await navigator.mediaDevices.getUserMedia({
					video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
					audio: false
				});
				if (stopped || !video) return;
				video.srcObject = stream;
				await video.play().catch(() => {});
				if (stopped) return;
				ready = true;
			} catch (e) {
				if (!stopped) error = cameraError(e);
				return;
			}
			const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
			const look = async () => {
				if (stopped || !video) return;
				try {
					for (const found of await detector.detect(video)) {
						const code = cleanBarcode(found.rawValue);
						if (!code || stopped) continue;
						if (continuous) {
							// Dieselbe Packung nicht doppelt zählen, solange sie im Bild ist
							const now = Date.now();
							if (code === last.code && now - last.at < REPEAT_MS) {
								last.at = now;
								continue;
							}
							last = { code, at: now };
							navigator.vibrate?.(60);
							onscan(code);
							break;
						}
						stopped = true;
						navigator.vibrate?.(60);
						onscan(code);
						return;
					}
				} catch {
					// Einzelbild nicht lesbar – einfach weiter versuchen
				}
				timer = setTimeout(() => void look(), 250);
			};
			void look();
		}

		void open();
		return () => {
			stopped = true;
			clearTimeout(timer);
			for (const track of stream?.getTracks() ?? []) track.stop();
		};
	});
</script>

<div
	class="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-6"
	role="dialog"
	aria-modal="true"
	aria-labelledby="scan-title"
	data-testid="barcode-scanner"
>
	<div
		class="flex w-full max-w-2xl flex-col items-center gap-4 rounded-card border border-line bg-surface p-6 shadow-2xl shadow-black/60"
	>
		<div class="flex w-full items-start justify-between gap-3">
			<h2 id="scan-title" class="text-2xl font-bold">
				{continuous ? 'Einräumen: Packung für Packung' : 'Strichcode scannen'}
			</h2>
			{#if continuous}
				<button type="button" class="btn-primary min-h-12 shrink-0 text-lg" onclick={onclose}>
					Fertig ({seen.length})
				</button>
			{:else}
				<button
					type="button"
					class="-m-2 btn-ghost size-12 shrink-0 p-0"
					onclick={onclose}
					aria-label="Schließen"
				>
					<X class="size-6" aria-hidden="true" />
				</button>
			{/if}
		</div>
		{#if error}
			<p class="alert-error" role="alert">{error}</p>
		{:else}
			<div class="relative w-full overflow-hidden rounded-control bg-black">
				<video bind:this={video} class="aspect-video w-full object-cover" playsinline muted></video>
				<div
					class="pointer-events-none absolute inset-x-[12%] top-1/2 h-1/3 -translate-y-1/2 rounded-control border-4 border-accent/80"
					aria-hidden="true"
				></div>
			</div>
			<p class="text-muted" role="status">
				{ready ? 'Strichcode in den Rahmen halten …' : 'Kamera startet …'}
			</p>
			{#if continuous && seen.length > 0}
				<p class="w-full text-lg" aria-live="polite" data-testid="scan-seen">
					Erkannt: {seen.slice(-4).join(', ')}{seen.length > 4 ? ' …' : ''}
				</p>
			{/if}
		{/if}
	</div>
</div>
