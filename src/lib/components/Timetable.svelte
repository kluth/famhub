<script lang="ts">
	import type { Lesson } from '#lib/school.js';

	let {
		lessons,
		days,
		today,
		large = false
	}: {
		lessons: Lesson[];
		/** Die Tage der Woche (Mo–Fr) */
		days: string[];
		today: string;
		large?: boolean;
	} = $props();

	const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

	function dayLabel(day: string) {
		const d = new Date(`${day}T12:00:00Z`);
		return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()}.${d.getUTCMonth() + 1}.`;
	}

	/** Zeilen: jede Anfangszeit einmal, mit Stundennummer, falls bekannt */
	const rows = $derived.by(() => {
		const rows: Record<string, { start: string; end: string; period: number | null }> = {};
		for (const l of lessons) {
			const row = rows[l.start];
			if (!row) rows[l.start] = { start: l.start, end: l.end, period: l.period };
			else if (l.end > row.end) row.end = l.end;
		}
		return Object.values(rows).sort((a, b) => a.start.localeCompare(b.start));
	});

	function at(day: string, start: string) {
		return lessons.filter((l) => l.day === day && l.start === start);
	}

	const byDay = $derived(
		days.map((day) => ({ day, lessons: lessons.filter((l) => l.day === day) }))
	);

	function tone(l: Lesson) {
		return l.status === 'cancelled'
			? 'border-danger/40 bg-danger-soft text-danger'
			: l.status === 'changed'
				? 'border-warn/40 bg-warn-soft'
				: 'border-line bg-raised';
	}

	function statusText(l: Lesson) {
		return l.status === 'cancelled' ? 'fällt aus' : l.status === 'changed' ? 'geändert' : '';
	}
</script>

{#snippet cell(l: Lesson)}
	<div
		class="rounded-lg border px-2 py-1 leading-tight {tone(l)}"
		data-testid="lesson"
		data-status={l.status}
	>
		<!-- Am Tablet in einer Zeile (Fach · Raum), damit die ganze Woche ohne Blättern passt -->
		<p class={large ? 'flex flex-wrap items-baseline gap-x-2' : ''}>
			<span
				class="font-bold break-words hyphens-auto {l.status === 'cancelled'
					? 'line-through'
					: ''} {large ? 'text-xl' : ''}"
			>
				{large && l.subjectLong && l.subjectLong.length <= 14 ? l.subjectLong : l.subject}
			</span>
			{#if l.status !== 'normal' && (!large || l.note)}<span class="sr-only">
					({statusText(l)})
				</span>{/if}
			{#if large && (l.room || l.teacher)}
				<span class="text-base text-muted {l.status === 'cancelled' ? 'line-through' : ''}">
					{[l.room, l.teacher].filter(Boolean).join(' · ')}
				</span>
			{/if}
		</p>
		{#if !large && (l.room || l.teacher)}
			<p class="truncate text-sm text-muted {l.status === 'cancelled' ? 'line-through' : ''}">
				{[l.room, l.teacher].filter(Boolean).join(' · ')}
			</p>
		{/if}
		{#if l.note}
			<p class="font-semibold {large ? 'text-base' : 'text-sm'}">
				{#if large && l.status === 'cancelled'}<span aria-hidden="true">✕ </span>{/if}{l.note}
			</p>
		{:else if large && l.status !== 'normal'}
			<p class="text-base font-semibold">
				<span aria-hidden="true">{l.status === 'cancelled' ? '✕ ' : '↻ '}</span>{statusText(l)}
			</p>
		{/if}
	</div>
{/snippet}

{#if !lessons.length}
	<p class="text-muted {large ? 'py-8 text-center text-2xl' : ''}">
		{#if large}<span class="mb-2 block text-6xl" aria-hidden="true">🏖️</span>{/if}
		Für diese Woche steht nichts im Stundenplan.
	</p>
{:else if large}
	<div
		class="grid gap-1.5"
		style="grid-template-columns: 4.5rem repeat({days.length}, minmax(0, 1fr));"
		role="table"
		aria-label="Stundenplan"
	>
		<div role="row" class="contents">
			<span role="columnheader"><span class="sr-only">Stunde</span></span>
			{#each days as day (day)}
				<span
					role="columnheader"
					class="rounded-lg py-1 text-center text-xl font-bold {day === today
						? 'bg-accent-soft text-accent'
						: 'text-muted'}"
					aria-current={day === today ? 'date' : undefined}
				>
					{dayLabel(day)}
				</span>
			{/each}
		</div>
		{#each rows as row (row.start)}
			<div role="row" class="contents">
				<span role="rowheader" class="text-right text-sm leading-tight text-muted tabular-nums">
					{#if row.period}<span class="block text-lg leading-tight font-bold text-fg">
							{row.period}.
						</span>{/if}
					{row.start}
				</span>
				{#each days as day (day)}
					<div
						role="cell"
						class="flex flex-col gap-1 {day === today ? 'rounded-lg bg-accent-soft/40' : ''}"
					>
						{#each at(day, row.start) as l (l.key)}
							{@render cell(l)}
						{/each}
					</div>
				{/each}
			</div>
		{/each}
	</div>
{:else}
	<div class="flex flex-col gap-3">
		{#each byDay as d (d.day)}
			{#if d.lessons.length}
				<section
					aria-label={dayLabel(d.day)}
					class="rounded-card border p-3 {d.day === today ? 'border-accent' : 'border-line'}"
				>
					<h3 class="mb-2 font-bold {d.day === today ? 'text-accent' : ''}">
						{dayLabel(d.day)}{d.day === today ? ' · heute' : ''}
					</h3>
					<ul class="flex flex-col gap-1.5">
						{#each d.lessons as l (l.key)}
							<li class="flex items-start gap-3">
								<span class="w-14 shrink-0 pt-1 text-sm text-muted tabular-nums">
									{l.period ? `${l.period}.` : ''}
									{l.start}
								</span>
								<div class="grow">{@render cell(l)}</div>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
		{/each}
	</div>
{/if}
