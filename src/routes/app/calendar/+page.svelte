<script lang="ts">
	import EventRow from '#lib/components/EventRow.svelte';
	import { dayLabel, groupByDay } from '#lib/calendar/view.js';
	import { addDays } from '#lib/chores/schedule.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const days = $derived(Array.from({ length: data.days }, (_, i) => addDays(data.from, i)));
	const byDay = $derived(groupByDay(data.events, days, data.timezone));
	const withEvents = $derived(days.filter((d) => (byDay.get(d)?.length ?? 0) > 0));
</script>

<svelte:head><title>Kalender · FamHub</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-2">
	<h1 class="text-2xl font-bold">Kalender</h1>
	<div class="flex gap-2">
		<a href="/app/countdowns" class="btn-secondary">🎂 Besondere Tage</a>
		<a href="/app/calendar/settings" class="btn-secondary">Kalender & Google</a>
		<a href="/app/calendar/new" class="btn-primary">+ Termin</a>
	</div>
</div>

<nav class="flex items-center justify-between text-sm" aria-label="Zeitraum">
	<a href="?from={addDays(data.from, -data.days)}" class="text-teal-800">← Früher</a>
	{#if data.from !== data.today}
		<a href="?" class="text-teal-800">Heute</a>
	{/if}
	<a href="?from={addDays(data.from, data.days)}" class="text-teal-800">Später →</a>
</nav>

{#if withEvents.length === 0}
	<p class="card text-center text-stone-500">In den nächsten Wochen stehen keine Termine an.</p>
{:else}
	<div class="space-y-5">
		{#each withEvents as day (day)}
			<section aria-label={dayLabel(day, data.today)}>
				<h2 class="mb-2 text-sm font-semibold text-stone-600">{dayLabel(day, data.today)}</h2>
				<div class="space-y-2">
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
