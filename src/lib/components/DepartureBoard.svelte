<script lang="ts">
	import {
		delayMinutes,
		departureIn,
		leaveIn,
		minutesUntil,
		modeIcon,
		upcoming,
		type Departure
	} from '#lib/departures.js';

	let {
		name,
		walkMinutes,
		departures,
		now,
		timeZone,
		count = 4,
		large = false
	}: {
		name: string;
		walkMinutes: number;
		departures: Departure[] | null;
		now: Date;
		timeZone: string;
		count?: number;
		large?: boolean;
	} = $props();

	const list = $derived(departures ? upcoming(departures, walkMinutes, now, count) : null);
	const clock = $derived(
		new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone })
	);

	/** Schrift auf der Linienfarbe: dunkel auf hellen Farben (z. B. gelbe Linien), sonst weiß */
	function onLine(hex: string | null) {
		const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
		if (!m) return '#fff';
		const [r, g, b] = [0, 2, 4].map((i) => {
			const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
			return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
		});
		const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
		// Kontrast zu Weiß vs. zu Fast-Schwarz (#121312) vergleichen
		return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.057 ? '#fff' : '#121312';
	}

	function leaveText(d: Departure) {
		const m = leaveIn(d, walkMinutes, now);
		if (m <= 1) return 'Jetzt los!';
		return `los in ${m} Min.`;
	}
</script>

<section aria-label="Abfahrten {name}" data-testid="departure-board">
	<h2 class="mb-2 font-bold {large ? 'text-2xl' : 'text-lg'}">
		🚏 {name}
		{#if walkMinutes}<span class="font-normal text-muted {large ? 'text-lg' : 'text-sm'}">
				· {walkMinutes} Min. zu Fuß
			</span>{/if}
	</h2>
	{#if list === null}
		<p class="text-muted {large ? 'text-lg' : ''}">
			<span aria-hidden="true">⚠️</span> Fahrplan gerade nicht erreichbar.
		</p>
	{:else if !list.length}
		<p class="text-muted {large ? 'text-lg' : ''}">
			In nächster Zeit fährt hier nichts, was noch zu schaffen ist.
		</p>
	{:else}
		<ul class="flex flex-col gap-1.5">
			{#each list as d (`${d.line}-${d.planned}`)}
				{@render row(d)}
			{/each}
		</ul>
	{/if}
</section>

{#snippet row(d: Departure)}
	<li
		class="flex items-center gap-3 rounded-lg border border-line bg-raised px-3 py-2 {large
			? 'text-xl'
			: ''}"
		data-testid="departure"
	>
		<span
			class="min-w-14 shrink-0 rounded-md px-2 py-0.5 text-center font-bold"
			style="background-color: {d.color ?? '#3a4150'}; color: {onLine(d.color ?? '#3a4150')}"
		>
			<span aria-hidden="true">{modeIcon(d.mode)}</span>
			{d.line}
		</span>
		<span class="min-w-0 grow truncate {d.cancelled ? 'text-muted line-through' : ''}">
			{d.headsign}
			{#if d.track}<span class="text-muted {large ? 'text-base' : 'text-sm'}">
					· Gl. {d.track}
				</span>{/if}
		</span>
		<span class="shrink-0 text-right tabular-nums">
			{#if d.cancelled}
				<span class="font-bold text-danger">fällt aus</span>
			{:else}
				<span class="block font-bold">
					{departureIn(minutesUntil(d, now), clock.format(new Date(d.expected)))}
				</span>
				<span class="block {large ? 'text-base' : 'text-sm'}">
					{#if delayMinutes(d) > 0}
						<span class="text-warn">+{delayMinutes(d)}</span>
					{/if}
					<span class={leaveIn(d, walkMinutes, now) <= 2 ? 'font-bold text-accent' : 'text-muted'}>
						{leaveText(d)}
					</span>
				</span>
			{/if}
		</span>
	</li>
{/snippet}
