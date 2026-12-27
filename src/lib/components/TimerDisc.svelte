<script lang="ts">
	import Minimize2 from '@lucide/svelte/icons/minimize-2';
	import X from '@lucide/svelte/icons/x';

	let {
		total,
		endsAt,
		label,
		now,
		onclose,
		onhide
	}: {
		total: number;
		endsAt: number;
		label: string;
		now: Date;
		onclose: () => void;
		/** Verkleinern: der Timer läuft weiter (im Schnellzugriff) */
		onhide?: () => void;
	} = $props();

	const remaining = $derived(Math.max(0, Math.ceil((endsAt - now.getTime()) / 1000)));
	const fraction = $derived(total > 0 ? remaining / total : 0);
	const text = $derived(
		remaining >= 60
			? `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`
			: `${remaining} s`
	);
	const C = 2 * Math.PI * 25;
</script>

<aside
	class="fixed right-8 bottom-32 z-[65] flex w-80 flex-col items-center gap-2 rounded-card border border-line-strong bg-overlay p-5 shadow-2xl shadow-black/60"
	aria-label="Timer {label}"
	data-testid="timer"
>
	{#if onhide && remaining > 0}
		<button
			type="button"
			class="absolute top-1 left-1 flex size-12 items-center justify-center rounded-full text-muted active:bg-raised"
			onclick={onhide}
			aria-label="Timer verkleinern"
		>
			<Minimize2 class="size-6" aria-hidden="true" />
		</button>
	{/if}
	<button
		type="button"
		class="absolute top-1 right-1 flex size-12 items-center justify-center rounded-full text-muted active:bg-raised"
		onclick={onclose}
		aria-label="Timer beenden"
	>
		<X class="size-6" aria-hidden="true" />
	</button>
	{#if label}<p class="text-2xl font-bold break-words hyphens-auto">{label}</p>{/if}
	<svg
		viewBox="0 0 100 100"
		class="size-48 {remaining === 0
			? 'text-success'
			: remaining <= 10
				? 'text-danger'
				: 'text-accent'}"
		aria-hidden="true"
	>
		<circle cx="50" cy="50" r="48" class="fill-raised" />
		<circle
			cx="50"
			cy="50"
			r="25"
			fill="none"
			stroke="currentColor"
			stroke-width="50"
			stroke-dasharray="{fraction * C} {C}"
			transform="rotate(-90 50 50)"
			class="transition-[stroke-dasharray] duration-1000 ease-linear"
		/>
	</svg>
	<p class="text-4xl font-bold tabular-nums" role="timer" data-testid="timer-left">
		{remaining === 0 ? 'Fertig! 🎉' : text}
	</p>
</aside>
