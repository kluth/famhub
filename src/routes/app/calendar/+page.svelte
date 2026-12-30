<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Plus from '@lucide/svelte/icons/plus';
	import Settings from '@lucide/svelte/icons/settings';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Cake from '@lucide/svelte/icons/cake';
	import MapIcon from '@lucide/svelte/icons/map';
	import EventRow from '#lib/components/EventRow.svelte';
	import WasteChip from '#lib/components/WasteChip.svelte';
	import DayOff from '#lib/components/DayOff.svelte';
	import { pickupsByDay } from '#lib/waste.js';
	import { dayLabel, groupByDay } from '#lib/calendar/view.js';
	import { addDays } from '#lib/chores/schedule.js';
	import { enhanced } from '#lib/forms.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const nameOf = (id: string | null) => data.members.find((m) => m.id === id)?.displayName ?? '';
	const now = $derived(new Date(data.now));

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
			href="/app/calendar/karte"
			class="btn-secondary px-3"
			aria-label="Termine auf der Karte"
			title="Termine auf der Karte"
		>
			<MapIcon class="size-4" aria-hidden="true" />
		</a>
		<a
			href="/app/countdowns"
			class="btn-secondary px-3"
			aria-label="Besondere Tage"
			title="Besondere Tage"
		>
			<Cake class="size-4" aria-hidden="true" />
		</a>
		<a
			href="/app/calendar/papierkorb"
			class="btn-secondary px-3"
			aria-label="Papierkorb"
			title="Papierkorb"
		>
			<Trash2 class="size-4" aria-hidden="true" />
		</a>
		<a
			href="/app/calendar/settings"
			class="btn-secondary px-3"
			aria-label="Kalender & Google"
			title="Kalender & Google"
		>
			<Settings class="size-4" aria-hidden="true" />
		</a>
		<a href="/app/calendar/new" class="btn-primary hidden md:inline-flex">
			<Plus class="size-4" aria-hidden="true" />Termin
		</a>
	</div>
</div>

<!-- Am Handy liegt „Neuer Termin“ unten rechts in Daumenreichweite, über der Navigation -->
<a
	href="/app/calendar/new"
	class="fixed right-[max(1rem,env(safe-area-inset-right))] bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 btn-primary min-h-14 rounded-full px-5 text-base shadow-lg shadow-black/50 md:hidden"
	data-testid="calendar-fab"
>
	<Plus class="size-5" aria-hidden="true" />Termin
</a>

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

{#if data.requests.length}
	<section class="space-y-2 card" aria-label="Anfragen" data-testid="event-requests">
		<h2 class="font-semibold">Termin-Anfragen</h2>
		<ul class="space-y-2">
			{#each data.requests as r (r.id)}
				<li class="flex flex-wrap items-center gap-2" data-testid="event-request">
					<span class="min-w-0 grow">
						<span class="block font-semibold">{r.title}</span>
						<span class="block text-sm text-muted">
							{dayLabel(r.day, data.today)}{r.time ? ` · ${r.time}` : ' · ganztägig'}
							{#if r.memberIds.length}· für {r.memberIds.map(nameOf).join(', ')}{/if}
							· von {nameOf(r.fromMemberId) || 'jemandem'}
						</span>
					</span>
					<form method="POST" action="?/request" {@attach enhanced()}>
						<input type="hidden" name="id" value={r.id} />
						<input type="hidden" name="ok" value="1" />
						<button class="btn-primary">Eintragen</button>
					</form>
					<form method="POST" action="?/request" {@attach enhanced()}>
						<input type="hidden" name="id" value={r.id} />
						<input type="hidden" name="ok" value="0" />
						<button class="btn-ghost">Nein</button>
					</form>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if data.events.length === 0 && data.from === data.today}
	<section class="space-y-2 card" aria-label="Noch keine Termine">
		<p class="font-semibold">In den nächsten Wochen stehen keine Termine an.</p>
		<p class="text-sm text-muted">
			Was du einträgst, steht sofort am Tablet. Termine aus Google holst du unter
			<a class="font-semibold text-accent" href="/app/calendar/settings">Kalender &amp; Google</a>.
		</p>
		<a href="/app/calendar/new" class="btn-primary w-full sm:w-auto">
			<Plus class="size-4" aria-hidden="true" />Ersten Termin eintragen
		</a>
	</section>
{:else if withEvents.length === 0}
	<p class="card text-center text-muted">In diesem Zeitraum stehen keine Termine an.</p>
{/if}
{#if withEvents.length > 0}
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
							{now}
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

<div class="h-16 md:hidden" aria-hidden="true"></div>
