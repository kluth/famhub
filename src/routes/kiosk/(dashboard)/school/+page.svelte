<script lang="ts">
	import Timetable from '#lib/components/Timetable.svelte';
	import { isUnusual, schoolDay, schoolDayText } from '#lib/school.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const linked = $derived(
		data.links
			.map((l) => ({ ...l, person: data.members.find((m) => m.id === l.memberId) }))
			.filter((l) => !!l.person)
	);
	let chosen = $state<string | null>(null);
	const current = $derived(
		linked.find((l) => l.memberId === (chosen ?? data.activeMemberId)) ?? linked[0] ?? null
	);
	const lessons = $derived(
		current ? data.lessons.filter((l) => l.memberId === current.memberId) : []
	);
	const todayNote = $derived.by(() => {
		const d = schoolDay(lessons, data.today);
		return d && isUnusual(d) ? schoolDayText(d) : null;
	});
</script>

<svelte:head><title>Stundenplan · FamHub</title></svelte:head>

<div class="flex min-h-0 grow flex-col gap-4">
	<div class="flex flex-wrap items-center gap-3">
		<h1 class="text-3xl font-bold">Stundenplan</h1>
		<div class="flex flex-wrap gap-2" role="group" aria-label="Kind">
			{#each linked as l (l.memberId)}
				<button
					type="button"
					class="rounded-card px-4 py-2 text-lg font-bold {current?.memberId === l.memberId
						? 'bg-accent text-on-accent'
						: 'bg-raised text-fg'}"
					aria-pressed={current?.memberId === l.memberId}
					onclick={() => (chosen = l.memberId)}
				>
					{l.person?.avatar}
					{l.person?.displayName}
				</button>
			{/each}
		</div>
	</div>
	{#if todayNote}
		<p class="rounded-card bg-warn-soft p-3 text-xl font-semibold" data-testid="school-today">
			🎒 Heute: {todayNote}
		</p>
	{/if}
	<!-- Scrollbereich ohne Bedienelemente: per Tastatur erreichbar (axe scrollable-region-focusable) -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="min-h-0 grow overflow-y-auto" tabindex="0" role="region" aria-label="Wochenplan">
		{#if current}
			<Timetable {lessons} days={data.days} today={data.today} large />
		{:else}
			<p class="text-xl text-muted">
				Noch kein Stundenplan verbunden – das geht in der App unter „Stundenplan“.
			</p>
		{/if}
	</div>
</div>
