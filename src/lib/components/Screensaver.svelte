<script lang="ts">
	import { fade } from 'svelte/transition';
	import ThumbsDown from '@lucide/svelte/icons/thumbs-down';
	import { shuffled } from '#lib/photos.js';
	import type { SaverData } from '#lib/screensaver.js';

	/**
	 * Diashow am Tablet. Antippen (oder Sprache) weckt auf.
	 * `dim`: abends gedimmt und wärmer – keine hellen, blauen Flächen vor dem Schlafengehen.
	 */
	let {
		data,
		seconds,
		now,
		timezone,
		dim = false,
		onwake
	}: {
		data: SaverData;
		seconds: number;
		now: Date;
		timezone: string;
		dim?: boolean;
		onwake: () => void;
	} = $props();

	// Reihenfolge einmal mischen; neue Fotos kommen beim nächsten Start dazu
	// svelte-ignore state_referenced_locally
	let order = $state([
		...(data.memories ?? []).map((m) => m.id),
		...shuffled(data.photos.filter((id) => !data.memories?.some((m) => m.id === id)))
	]);
	const caption = $derived(data.memories?.find((m) => m.id === current)?.caption ?? null);
	let index = $state(0);
	const current = $derived(order[index % Math.max(order.length, 1)]);

	const timeFmt = $derived(
		new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: timezone })
	);
	const dateFmt = $derived(
		new Intl.DateTimeFormat('de-DE', {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			timeZone: timezone
		})
	);

	const src = (id: string) => `/media/photo/${id}`;

	/** Nächstes Foto erst zeigen, wenn es geladen ist – kein Flackern */
	async function advance() {
		if (order.length < 2) return;
		const next = (index + 1) % order.length;
		const img = new Image();
		img.src = src(order[next]);
		await img.decode().catch(() => undefined);
		index = next;
		if (next === order.length - 1) order = [...order.slice(-1), ...shuffled(order.slice(0, -1))];
	}

	$effect(() => {
		const timer = setInterval(() => void advance(), seconds * 1000);
		return () => clearInterval(timer);
	});

	/** Daumen runter: dieses Foto nicht mehr zeigen, gleich das nächste */
	async function hide() {
		const id = current;
		if (!id) return;
		await fetch('/kiosk/screensaver/hide', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ id })
		}).catch(() => null);
		const at = order.indexOf(id);
		order = order.filter((x) => x !== id);
		if (at >= 0 && at < index) index--;
		if (order.length) index = index % order.length;
	}
</script>

<div class="fixed inset-0 z-[75]" data-testid="screensaver" data-dim={dim}>
	<button
		type="button"
		class="absolute inset-0 block cursor-default overflow-hidden bg-black text-left text-fg"
		aria-label="Bildschirmschoner – antippen zum Aufwecken"
		onclick={onwake}
	>
		{#key current}
			<span
				class="absolute inset-0"
				style={dim ? 'filter: brightness(0.5) sepia(0.45) saturate(0.8);' : undefined}
				transition:fade={{ duration: 1500 }}
			>
				<!-- Unscharfer Hintergrund füllt die Ränder bei Hochkant-Fotos -->
				<img
					src={src(current)}
					alt=""
					class="absolute inset-0 size-full scale-110 object-cover opacity-50 blur-2xl"
				/>
				<img
					src={src(current)}
					alt=""
					class="absolute inset-0 size-full object-contain motion-safe:animate-saver-zoom"
					style="animation-duration: {seconds + 2}s"
					data-testid="saver-photo"
				/>
			</span>
		{/key}

		{#if caption}
			<span
				class="absolute top-8 left-10 rounded-full bg-black/50 px-5 py-2 text-2xl font-semibold drop-shadow"
				data-testid="saver-memory"
			>
				📸 {caption}
			</span>
		{/if}

		<span
			class="absolute inset-x-0 bottom-0 flex items-end justify-between gap-8 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-12 pt-32 pb-10"
		>
			<span class="block">
				<span
					class="block text-[9.5rem] leading-none font-light tracking-tight tabular-nums drop-shadow-lg"
				>
					{timeFmt.format(now)}
				</span>
				<span class="mt-3 block text-2xl font-semibold drop-shadow">{dateFmt.format(now)}</span>
			</span>
			<span class="block max-w-[45%] text-right">
				{#if data.weather}
					<span class="block text-4xl font-semibold drop-shadow" data-testid="saver-weather">
						<span aria-hidden="true">{data.weather.icon}</span>
						{data.weather.temperature}°
						<span class="sr-only">{data.weather.label}</span>
					</span>
				{/if}
				{#each data.lines as line (line)}
					<span
						class="mt-2 block text-2xl leading-snug font-semibold drop-shadow"
						data-testid="saver-line"
					>
						{line}
					</span>
				{/each}
			</span>
		</span>
	</button>
	{#if current}
		<button
			type="button"
			class="absolute top-6 right-6 flex size-14 items-center justify-center rounded-full bg-black/40 text-white/70 active:scale-95"
			aria-label="Dieses Foto nicht mehr zeigen"
			data-testid="saver-hide"
			onclick={() => void hide()}
		>
			<ThumbsDown class="size-6" aria-hidden="true" />
		</button>
	{/if}
</div>
