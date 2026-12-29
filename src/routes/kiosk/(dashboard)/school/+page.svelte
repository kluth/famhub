<script lang="ts">
	import Avatar from '#lib/components/Avatar.svelte';
	import KioskEmpty from '#lib/components/KioskEmpty.svelte';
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
		<h2 class="flex items-center gap-3 text-2xl font-bold">
			<span aria-hidden="true">🎒</span>Stundenplan
		</h2>
		<a
			href="/kiosk/ueben"
			class="ml-auto flex min-h-14 items-center rounded-full border border-line bg-raised px-5 text-xl"
			data-testid="to-drill"
		>
			📚 Üben
		</a>
		<a
			href="/kiosk/lesen"
			class="flex min-h-14 items-center rounded-full border border-line bg-raised px-5 text-xl"
			data-testid="to-reading"
		>
			📖 Hör mir zu
		</a>
		<a
			href="/kiosk/brief"
			class="flex min-h-14 items-center rounded-full border border-line bg-raised px-5 text-xl"
			data-testid="to-letter"
		>
			📄 Elternbrief
		</a>
		{#if linked.length > 1}
			<div class="flex flex-wrap gap-2" role="group" aria-label="Kind">
				{#each linked as l (l.memberId)}
					<button
						type="button"
						class="flex min-h-14 items-center gap-2 rounded-full border px-3 pr-5 text-xl font-bold {current?.memberId ===
						l.memberId
							? 'border-accent bg-accent-soft text-fg'
							: 'border-line text-muted'}"
						aria-pressed={current?.memberId === l.memberId}
						onclick={() => (chosen = l.memberId)}
					>
						{#if l.person}<Avatar member={l.person} size="sm" />{/if}
						{l.person?.displayName}
					</button>
				{/each}
			</div>
		{:else if current?.person}
			<span class="flex items-center gap-2 text-xl font-bold text-muted">
				<Avatar member={current.person} size="sm" />{current.person.displayName}
			</span>
		{/if}
	</div>
	{#if todayNote}
		<p
			class="flex items-center gap-3 rounded-card border border-warn/40 bg-warn-soft px-4 py-3 text-xl font-semibold"
			data-testid="school-today"
		>
			<span class="text-3xl" aria-hidden="true">⚠️</span>Heute: {todayNote}
		</p>
	{/if}
	{#if current}
		<!-- Scrollbereich ohne Bedienelemente: per Tastatur erreichbar (axe scrollable-region-focusable) -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="min-h-0 grow overflow-y-auto" tabindex="0" role="region" aria-label="Wochenplan">
			<Timetable {lessons} days={data.days} today={data.today} large />
		</div>
	{:else}
		<KioskEmpty
			icon="🎒"
			title="Noch kein Stundenplan verbunden."
			text="Mit WebUntis stehen hier die Stunden der Woche – Ausfälle sind gleich markiert."
			app="Stundenplan"
		/>
	{/if}
</div>
