<script lang="ts">
	import Avatar from '#lib/components/Avatar.svelte';
	import { enhanced } from '#lib/forms.js';
	import InstallCard from '#lib/components/InstallCard.svelte';
	import Note from '#lib/components/Note.svelte';
	import WeatherCard from '#lib/components/WeatherCard.svelte';
	import EventRow from '#lib/components/EventRow.svelte';
	import { dayLabel, groupByDay } from '#lib/calendar/view.js';
	import { addDays } from '#lib/chores/schedule.js';
	import { specialTitle } from '#lib/special-days.js';
	import { SLOT_LABELS } from '#lib/meals.js';
	import WastePanel from '#lib/components/WastePanel.svelte';
	import type { PageProps } from './$types';
	import SectionTitle from '#lib/components/SectionTitle.svelte';
	import Bell from '@lucide/svelte/icons/bell';
	import Cake from '@lucide/svelte/icons/cake';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ListChecks from '@lucide/svelte/icons/list-checks';
	import Plus from '@lucide/svelte/icons/plus';
	import ShoppingCart from '@lucide/svelte/icons/shopping-cart';
	import StickyNote from '@lucide/svelte/icons/sticky-note';
	import Utensils from '@lucide/svelte/icons/utensils';

	let { data }: PageProps = $props();

	const parentsWithoutPin = $derived(data.members.filter((m) => m.role === 'parent' && !m.hasPin));
	const meWithoutPin = $derived(data.member && !data.member.hasPin);
	const days = $derived([data.today, addDays(data.today, 1)]);
	const byDay = $derived(groupByDay(data.events, days, data.timezone));

	const todayLong = $derived(
		new Intl.DateTimeFormat('de-DE', {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			timeZone: data.timezone
		}).format(new Date())
	);

	let turnError = $state<string | null>(null);

	function memberOf(id: string | null) {
		return id ? data.members.find((m) => m.id === id) : undefined;
	}
</script>

{#snippet openEntry(count: number, m: (typeof data.members)[number] | undefined)}
	<li class="flex items-center gap-2 rounded-full bg-raised py-1 pr-3 pl-1 text-sm">
		{#if m}<Avatar member={m} size="sm" />{:else}<span
				class="inline-flex size-8 items-center justify-center rounded-full bg-overlay text-xs font-bold"
				aria-hidden="true"
			>
				?
			</span>{/if}
		<span>{m?.displayName ?? 'Wer mag?'}: <strong>{count}</strong> offen</span>
	</li>
{/snippet}

{#snippet turnRow(
	turn: (typeof data.turns)[number],
	current: ReturnType<typeof memberOf>,
	next: ReturnType<typeof memberOf>
)}
	<li class="flex items-center gap-3 py-2" data-testid="app-turn">
		<span class="text-2xl" aria-hidden="true">{turn.icon}</span>
		<span class="min-w-0 grow">
			<span class="block text-sm leading-tight break-words text-muted">
				{turn.title}
			</span>
			<span class="flex flex-wrap items-center gap-1.5">
				{#if current}<Avatar member={current} size="sm" />{/if}
				<strong data-testid="app-turn-current">{current?.displayName ?? '–'}</strong>
				{#if next}<span class="text-xs text-muted">· danach {next.displayName}</span>{/if}
			</span>
		</span>
		{#if next}
			<form
				method="POST"
				action="?/turn"
				{@attach enhanced(() => async ({ result, update }) => {
					await update();
					turnError =
						result.type === 'failure'
							? ((result.data as { error?: string } | undefined)?.error ??
								'Das hat nicht geklappt.')
							: null;
				})}
			>
				<input type="hidden" name="id" value={turn.id} />
				<input type="hidden" name="expect" value={turn.current ?? ''} />
				<button class="btn-secondary" aria-label="{turn.title}: weiter zu {next.displayName}">
					Weiter →
				</button>
			</form>
		{/if}
	</li>
{/snippet}

<header>
	<p class="text-sm text-muted">{todayLong}</p>
	<h1 class="text-3xl font-bold">Hallo {data.user.displayName}</h1>
</header>
<InstallCard dismissible />

{#if data.deviceCount === 0 || meWithoutPin || data.members.length < 2}
	<section class="space-y-3 card">
		<h2 class="text-lg font-bold">Erste Schritte</h2>
		<ol class="space-y-2 text-sm">
			<li class={data.members.length >= 2 ? 'text-subtle line-through' : ''}>
				1. <a class="font-semibold text-accent in-[.line-through]:text-subtle" href="/app/members">
					Kinder und weitere Erwachsene hinzufügen
				</a>
			</li>
			<li class={meWithoutPin ? '' : 'text-subtle line-through'}>
				2. <a
					class="font-semibold text-accent in-[.line-through]:text-subtle"
					href="/app/members/{data.member?.id}"
				>
					Eigene PIN für das Tablet festlegen
				</a>
			</li>
			<li class={data.deviceCount === 0 ? '' : 'text-subtle line-through'}>
				3. <a class="font-semibold text-accent in-[.line-through]:text-subtle" href="/app/devices">
					Tablet koppeln
				</a>
			</li>
		</ol>
	</section>
{/if}

<div class="grid gap-4 md:grid-cols-2">
	<section class="space-y-3 card" aria-labelledby="agenda-heading">
		<SectionTitle icon={CalendarDays} id="agenda-heading">
			Termine
			{#snippet action()}
				<a href="/app/calendar/new" class="-my-2 btn-ghost px-3 text-accent">
					<Plus class="size-4" aria-hidden="true" />Neu
				</a>
			{/snippet}
		</SectionTitle>
		{#each days as day (day)}
			<div aria-label={dayLabel(day, data.today)}>
				<h3 class="mb-2 eyebrow">{dayLabel(day, data.today)}</h3>
				{#if (byDay.get(day) ?? []).length === 0}
					<p class="text-sm text-subtle">Keine Termine</p>
				{:else}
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
				{/if}
			</div>
		{/each}
		<a href="/app/calendar" class="inline-flex items-center gap-1 text-sm font-bold text-accent">
			Alle Termine <ChevronRight class="size-4" aria-hidden="true" />
		</a>
	</section>

	<div class="space-y-4">
		<a
			href="/app/chores"
			class="block card transition-colors hover:border-line-strong"
			data-testid="app-chores"
		>
			<div class="mb-3"><SectionTitle icon={ListChecks}>Aufgaben heute</SectionTitle></div>
			{#if data.chores.total === 0}
				<p class="text-sm text-muted">Heute nichts zu tun.</p>
			{:else if data.chores.open.length === 0}
				<p class="font-bold text-success">Alles erledigt!</p>
			{:else}
				<ul class="flex flex-wrap gap-3">
					{#each data.chores.open as entry (entry.memberId)}
						{@render openEntry(entry.count, memberOf(entry.memberId))}
					{/each}
				</ul>
			{/if}
		</a>

		<section class="card" aria-labelledby="turns-heading" data-testid="app-turns">
			<div class="mb-3 flex items-center justify-between gap-2">
				<h2 id="turns-heading" class="flex items-center gap-2.5 text-lg font-bold">
					<span aria-hidden="true">🙋</span>Wer ist dran?
				</h2>
				<a href="/app/turns" class="inline-flex items-center gap-1 text-sm font-bold text-accent">
					{data.turns.length ? 'Alle' : 'Anlegen'}
					<ChevronRight class="size-4" aria-hidden="true" />
				</a>
			</div>
			{#if data.turns.length === 0}
				<p class="text-sm text-muted">
					Noch keine Reihenfolge – etwa fürs Vorne-Sitzen oder Geschichte-Aussuchen.
				</p>
			{:else}
				<ul class="divide-y divide-line">
					{#each data.turns as turn (turn.id)}
						{@render turnRow(turn, memberOf(turn.current), memberOf(turn.next))}
					{/each}
				</ul>
				{#if turnError}<p class="mt-2 text-sm text-danger" role="alert">{turnError}</p>{/if}
			{/if}
		</section>

		<a
			href="/app/shopping"
			class="block card transition-colors hover:border-line-strong"
			data-testid="app-shopping"
		>
			<div class="mb-3"><SectionTitle icon={ShoppingCart}>Einkauf</SectionTitle></div>
			{#if data.lists.length === 0}
				<p class="text-sm text-muted">Alle Listen sind leer.</p>
			{:else}
				<ul class="space-y-1 text-sm">
					{#each data.lists as list (list.id)}
						<li class="flex items-center justify-between gap-2">
							<span>{list.icon} {list.name}</span>
							<span class="text-muted">
								<strong class="text-fg tabular-nums">{list.openCount}</strong> offen
							</span>
						</li>
					{/each}
				</ul>
			{/if}
		</a>

		{#if data.pickupDays.length}
			<a
				href="/app/waste"
				class="block card transition-colors hover:border-line-strong {data.waste
					? 'border-warn/60! bg-warn-soft!'
					: ''}"
				data-testid="app-waste"
			>
				<WastePanel hint={data.waste} days={data.pickupDays} today={data.today} variant="app" />
			</a>
		{/if}

		<a
			href="/app/meals"
			class="block card transition-colors hover:border-line-strong"
			data-testid="app-meals"
		>
			<div class="mb-3"><SectionTitle icon={Utensils}>Heute gibt's</SectionTitle></div>
			{#if data.meals.length === 0}
				<p class="text-sm text-muted">Noch nichts geplant.</p>
			{:else}
				<ul class="space-y-1 text-sm">
					{#each data.meals as meal (meal.slot)}
						<li>
							<span class="text-muted">{SLOT_LABELS[meal.slot]}:</span>
							{meal.icon}
							<strong>{meal.title}</strong>
						</li>
					{/each}
				</ul>
			{/if}
		</a>

		{#if data.special.length > 0}
			<a
				href="/app/countdowns"
				class="block card transition-colors hover:border-line-strong"
				data-testid="app-special"
			>
				<div class="mb-3"><SectionTitle icon={Cake}>Bald</SectionTitle></div>
				<ul class="space-y-1 text-sm">
					{#each data.special as day (day.key)}
						<li>
							{day.icon}
							{specialTitle(day)} ·
							<strong>
								{day.days === 0 ? 'heute' : day.days === 1 ? 'morgen' : `in ${day.days} Tagen`}
							</strong>
						</li>
					{/each}
				</ul>
			</a>
		{/if}

		{#if !data.pushEnabled}
			<a
				href="/app/notifications"
				class="flex items-center gap-3 card text-sm transition-colors hover:bg-raised"
			>
				<Bell class="size-5 shrink-0 text-info" aria-hidden="true" />
				<span class="grow">
					<strong>Mitteilungen aktivieren</strong> – Erinnerungen an Termine und neue Nachrichten aufs
					Handy
				</span>
				<ChevronRight class="size-5 shrink-0 text-subtle" aria-hidden="true" />
			</a>
		{/if}
	</div>
</div>

<section class="card">
	<h2 class="mb-4 text-lg font-bold">{data.family?.name}</h2>
	<div class="flex flex-wrap gap-4">
		{#each data.members as m (m.id)}
			<a
				href="/app/members/{m.id}"
				class="flex w-20 flex-col items-center gap-1 text-center text-sm"
			>
				<Avatar member={m} size="lg" />
				<span class="font-semibold">{m.displayName}</span>
			</a>
		{/each}
	</div>
	{#if parentsWithoutPin.length > 0}
		<p class="mt-4 text-sm text-muted">
			Ohne PIN können sich Eltern nicht am Tablet anmelden: {parentsWithoutPin
				.map((m) => m.displayName)
				.join(', ')}
		</p>
	{/if}
</section>

<section class="card">
	<WeatherCard weather={data.weather} locationName={data.family?.locationName ?? null} />
	{#if !data.family?.locationName && data.member?.role === 'parent'}
		<a href="/app/settings" class="mt-2 inline-block text-sm font-bold text-accent">
			Standort festlegen
		</a>
	{/if}
</section>

<section class="space-y-3">
	<SectionTitle icon={StickyNote}>
		Pinnwand
		{#snippet action()}
			<a href="/app/board" class="inline-flex items-center gap-1 text-sm font-bold text-accent">
				Alle & neue Nachricht <ChevronRight class="size-4" aria-hidden="true" />
			</a>
		{/snippet}
	</SectionTitle>
	{#if data.posts.length === 0}
		<p class="text-sm text-muted">Noch keine Nachrichten.</p>
	{:else}
		<div class="grid gap-3 sm:grid-cols-3">
			{#each data.posts as post (post.id)}
				<Note {post} timezone={data.family?.timezone ?? 'Europe/Berlin'} />
			{/each}
		</div>
	{/if}
</section>
