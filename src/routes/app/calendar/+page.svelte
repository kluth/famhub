<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Plus from '@lucide/svelte/icons/plus';
	import Settings from '@lucide/svelte/icons/settings';
	import Cake from '@lucide/svelte/icons/cake';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import EventRow from '#lib/components/EventRow.svelte';
	import WasteChip from '#lib/components/WasteChip.svelte';
	import DayOff from '#lib/components/DayOff.svelte';
	import { pickupsByDay } from '#lib/waste.js';
	import { dayLabel, groupByDay } from '#lib/calendar/view.js';
	import { addDays } from '#lib/chores/schedule.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const days = $derived(Array.from({ length: data.days }, (_, i) => addDays(data.from, i)));
	const byDay = $derived(groupByDay(data.events, days, data.timezone));
	const wasteByDay = $derived(pickupsByDay(data.pickups));

	function schoolOn(day: string, name: string) {
		return (data.off[day] ?? []).some((o) => o.kind === 'school' && o.name === name);
	}
	const withEvents = $derived(
		days.filter(
			(d) =>
				(byDay.get(d)?.length ?? 0) > 0 ||
				wasteByDay.has(d) ||
				// Feiertage immer, Ferien nur am ersten Tag (sonst steht zwei Wochen lang dasselbe da)
				(data.off[d] ?? []).some(
					(o) => o.kind === 'public' || d === data.from || !schoolOn(addDays(d, -1), o.name)
				)
		)
	);
</script>

<svelte:head><title>Kalender · FamHub</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-2">
	<h1 class="text-2xl font-bold">Kalender</h1>
	<div class="flex gap-2">
		<a
			href="/app/countdowns"
			class="btn-secondary px-3"
			aria-label="Besondere Tage"
			title="Besondere Tage"
		>
			<Cake class="size-4" aria-hidden="true" />
		</a>
		<a
			href="/app/calendar/settings"
			class="btn-secondary px-3"
			aria-label="Kalender & Google"
			title="Kalender & Google"
		>
			<Settings class="size-4" aria-hidden="true" />
		</a>
		<a href="/app/calendar/new" class="btn-primary">
			<Plus class="size-4" aria-hidden="true" />Termin
		</a>
	</div>
</div>

<nav class="flex items-center justify-between text-sm" aria-label="Zeitraum">
	<a href="?from={addDays(data.from, -data.days)}" class="btn-ghost px-2 text-accent">
		<ChevronLeft class="size-4" aria-hidden="true" />Früher
	</a>
	{#if data.from !== data.today}
		<a href="?" class="btn-ghost text-accent">Heute</a>
	{/if}
	<a href="?from={addDays(data.from, data.days)}" class="btn-ghost px-2 text-accent">
		Später<ChevronRight class="size-4" aria-hidden="true" />
	</a>
</nav>

{#if withEvents.length === 0}
	<p class="card text-center text-muted">In den nächsten Wochen stehen keine Termine an.</p>
{:else}
	<div class="space-y-5">
		{#each withEvents as day (day)}
			<section aria-label={dayLabel(day, data.today)}>
				<h2 class="mb-2 eyebrow {day === data.today ? 'text-accent' : ''}">
					{dayLabel(day, data.today)}
				</h2>
				<div class="space-y-2">
					{#if data.off[day]}
						<DayOff list={data.off[day]} />
					{/if}
					{#if wasteByDay.has(day)}
						<p
							class="flex flex-wrap items-center gap-2 rounded-control border border-line bg-surface px-3 py-2"
							data-testid="calendar-waste"
						>
							<Trash2 class="size-4 shrink-0 text-warn" aria-hidden="true" />
							<span class="text-sm font-semibold text-muted">Müllabfuhr:</span>
							{#each wasteByDay.get(day) ?? [] as p, i (p.type)}
								{#if i > 0}<span class="sr-only">, </span>{/if}
								<WasteChip pickup={p} size="sm" />
							{/each}
						</p>
					{/if}
					{#each byDay.get(day) ?? [] as event (event.id)}
						<EventRow
							{event}
							{day}
							timezone={data.timezone}
							members={data.members}
							href="/app/calendar/{event.id}"
						/>
					{/each}
				</div>
			</section>
		{/each}
	</div>
{/if}
