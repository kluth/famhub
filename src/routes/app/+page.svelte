<script lang="ts">
	import { mayOpen } from '#lib/roles.js';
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
	import { greetingFor } from '#lib/time.js';
	import WastePanel from '#lib/components/WastePanel.svelte';
	import type { PageProps } from './$types';
	import type { Snippet } from 'svelte';
	import SectionTitle from '#lib/components/SectionTitle.svelte';
	import Bell from '@lucide/svelte/icons/bell';
	import Cake from '@lucide/svelte/icons/cake';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ListChecks from '@lucide/svelte/icons/list-checks';
	import Plus from '@lucide/svelte/icons/plus';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import ShoppingCart from '@lucide/svelte/icons/shopping-cart';
	import StickyNote from '@lucide/svelte/icons/sticky-note';
	import Utensils from '@lucide/svelte/icons/utensils';

	let { data }: PageProps = $props();

	const parentsWithoutPin = $derived(data.members.filter((m) => m.role === 'parent' && !m.hasPin));
	const meWithoutPin = $derived(data.member && !data.member.hasPin);
	const days = $derived([data.today, addDays(data.today, 1)]);
	const byDay = $derived(groupByDay(data.events, days, data.timezone));

	const now = $derived(new Date(data.now));
	const tomorrow = $derived(addDays(data.today, 1));
	/** Abends und nachts zählt das Wetter von morgen (Kleidung rauslegen), früh das von heute */
	const forecastDay = $derived(data.hour >= 12 && data.phase !== 'tag' ? tomorrow : data.today);
	const forecast = $derived(data.weather?.days.find((d) => d.date === forecastDay) ?? null);

	type Section =
		| 'setup'
		| 'agenda'
		| 'chores'
		| 'turns'
		| 'shopping'
		| 'waste'
		| 'meals'
		| 'special'
		| 'push'
		| 'weather'
		| 'board'
		| 'family';
	/**
	 * Reihenfolge je Tageszeit: morgens Wetter und Aufbruch, tagsüber Termine und Aufgaben,
	 * abends die Tonne und der nächste Tag, nachts nur noch, was morgen früh wichtig ist.
	 */
	const ORDER: Record<typeof data.phase, Section[]> = {
		morgen: ['setup', 'weather', 'agenda', 'chores', 'waste', 'turns', 'meals', 'shopping'],
		tag: ['setup', 'agenda', 'chores', 'turns', 'shopping', 'waste', 'meals', 'weather'],
		abend: ['setup', 'waste', 'agenda', 'weather', 'meals', 'chores', 'turns', 'shopping'],
		nacht: ['setup', 'agenda', 'waste', 'weather', 'board', 'chores', 'shopping', 'meals']
	};
	const SECTION_HREF: Partial<Record<Section, string>> = {
		setup: '/app/settings',
		shopping: '/app/shopping',
		waste: '/app/waste',
		meals: '/app/meals',
		family: '/app/members'
	};
	const ALL: Section[] = ['agenda', 'chores', 'turns', 'shopping', 'waste', 'meals', 'special'];
	const order = $derived.by(() => {
		// Die Tonne rückt nur nach oben, wenn heute oder morgen eine raus muss
		const first = ORDER[data.phase].filter((k) => k !== 'waste' || data.waste);
		const rest = [...ALL, 'push', 'weather', 'board', 'family'] as Section[];
		const role = data.member?.role ?? 'parent';
		// Gäste und Kinder mit eigenem Handy (P18): nur Bereiche, die sie öffnen dürfen
		return [...first, ...rest.filter((k) => !first.includes(k))].filter(
			(k) => !SECTION_HREF[k] || mayOpen(role, SECTION_HREF[k])
		);
	});

	/** Heute schon beendete Termine klappen ein, damit oben steht, was als Nächstes kommt */
	function split(day: string) {
		const list = byDay.get(day) ?? [];
		if (day !== data.today) return { past: [], coming: list };
		return {
			past: list.filter((e) => !e.allDay && e.endAt <= now),
			coming: list.filter((e) => e.allDay || e.endAt > now)
		};
	}
	/** Nach dem Abendessen ist „heute“ vorbei: ohne offene Termine zeigt die Übersicht nur noch morgen */
	const shownDays = $derived(
		data.phase === 'nacht' && data.hour >= 12 && split(data.today).coming.length === 0
			? [tomorrow]
			: days
	);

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

	const sections: Record<Section, Snippet> = {
		setup,
		agenda,
		chores,
		turns,
		shopping,
		waste,
		meals,
		special,
		push,
		weather,
		board,
		family
	};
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

{#snippet more(label: string)}
	<span class="mt-3 inline-flex items-center gap-1 text-sm font-bold text-accent">
		{label}<ChevronRight class="size-4" aria-hidden="true" />
	</span>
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
				class="shrink-0"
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
				<button
					class="btn-secondary px-3 whitespace-nowrap"
					aria-label="{turn.title}: weiter zu {next.displayName}"
				>
					Weiter →
				</button>
			</form>
		{/if}
	</li>
{/snippet}

{#snippet eventList(list: typeof data.events, day: string)}
	<div class="space-y-2">
		{#each list as event (event.id)}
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
{/snippet}

{#snippet setup()}
	{#if data.deviceCount === 0 || meWithoutPin || data.members.length < 2}
		<section class="space-y-3 card md:col-span-2" aria-labelledby="setup-heading">
			<h2 id="setup-heading" class="text-lg font-bold">Erste Schritte</h2>
			<ol class="space-y-1 text-sm">
				<li class={data.members.length >= 2 ? 'text-subtle line-through' : ''}>
					<a
						class="flex min-h-11 items-center gap-2 font-semibold text-accent in-[.line-through]:text-subtle"
						href="/app/members"
					>
						1. Kinder und weitere Erwachsene hinzufügen
					</a>
				</li>
				<li class={meWithoutPin ? '' : 'text-subtle line-through'}>
					<a
						class="flex min-h-11 items-center gap-2 font-semibold text-accent in-[.line-through]:text-subtle"
						href="/app/members/{data.member?.id}"
					>
						2. Eigene PIN für das Tablet festlegen
					</a>
				</li>
				<li class={data.deviceCount === 0 ? '' : 'text-subtle line-through'}>
					<a
						class="flex min-h-11 items-center gap-2 font-semibold text-accent in-[.line-through]:text-subtle"
						href="/app/devices"
					>
						3. Tablet koppeln
					</a>
				</li>
			</ol>
		</section>
	{/if}
{/snippet}

{#snippet agenda()}
	<section class="space-y-3 card" aria-labelledby="agenda-heading">
		<SectionTitle icon={CalendarDays} id="agenda-heading">
			Termine
			{#snippet action()}
				<a href="/app/calendar/new" class="-my-2 btn-ghost px-3 text-accent">
					<Plus class="size-4" aria-hidden="true" />Neu
				</a>
			{/snippet}
		</SectionTitle>
		{#each shownDays as day (day)}
			<div aria-label={dayLabel(day, data.today)}>
				<h3 class="mb-2 eyebrow {day === data.today ? 'text-accent' : ''}">
					{dayLabel(day, data.today)}
				</h3>
				{@render agendaDay(day, split(day))}
			</div>
		{/each}
		<a
			href="/app/calendar"
			class="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-accent"
		>
			Alle Termine <ChevronRight class="size-4" aria-hidden="true" />
		</a>
	</section>
{/snippet}

{#snippet agendaDay(day: string, parts: ReturnType<typeof split>)}
	{#if parts.past.length === 0 && parts.coming.length === 0}
		<p class="flex flex-wrap items-center justify-between gap-x-3 text-sm text-muted">
			Keine Termine
			<a
				href="/app/calendar/new?date={day}"
				class="inline-flex min-h-11 items-center gap-1 font-bold text-accent"
			>
				<Plus class="size-4" aria-hidden="true" />Eintragen
			</a>
		</p>
	{:else}
		{#if parts.coming.length}
			{@render eventList(parts.coming, day)}
		{:else}
			<p class="text-sm text-muted">Für heute ist alles vorbei.</p>
		{/if}
		{#if parts.past.length}
			<details class="group mt-2">
				<summary
					class="flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-semibold text-muted [&::-webkit-details-marker]:hidden"
				>
					<ChevronRight
						class="size-4 transition-transform group-open:rotate-90"
						aria-hidden="true"
					/>
					{parts.past.length === 1 ? '1 Termin' : `${parts.past.length} Termine`} schon vorbei
				</summary>
				{@render eventList(parts.past, day)}
			</details>
		{/if}
	{/if}
{/snippet}

{#snippet chores()}
	<a
		href="/app/chores"
		class="block card transition-colors hover:border-line-strong"
		data-testid="app-chores"
	>
		<div class="mb-3"><SectionTitle icon={ListChecks}>Aufgaben heute</SectionTitle></div>
		{#if data.chores.total === 0}
			<p class="text-sm text-muted">Heute nichts zu tun.</p>
			{@render more('Aufgaben anlegen')}
		{:else if data.chores.open.length === 0}
			<p class="font-bold text-success">Alles erledigt!</p>
		{:else}
			<ul class="flex flex-wrap gap-2">
				{#each data.chores.open as entry (entry.memberId)}
					{@render openEntry(entry.count, memberOf(entry.memberId))}
				{/each}
			</ul>
		{/if}
	</a>
{/snippet}

{#snippet turns()}
	<section class="card" aria-labelledby="turns-heading" data-testid="app-turns">
		<div class="mb-2 flex items-center justify-between gap-2">
			<h2 id="turns-heading" class="flex items-center gap-2.5 text-lg font-bold">
				<span aria-hidden="true">🙋</span>Wer ist dran?
			</h2>
			<a
				href="/app/turns"
				class="-my-2 inline-flex min-h-11 items-center gap-1 text-sm font-bold text-accent"
			>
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
{/snippet}

{#snippet shopping()}
	<a
		href="/app/shopping"
		class="block card transition-colors hover:border-line-strong"
		data-testid="app-shopping"
	>
		<div class="mb-3"><SectionTitle icon={ShoppingCart}>Einkauf</SectionTitle></div>
		{#if data.lists.length === 0}
			<p class="text-sm text-muted">Alle Listen sind leer.</p>
			{@render more('Etwas aufschreiben')}
		{:else}
			<ul class="space-y-1 text-sm">
				{#each data.lists as list (list.id)}
					<li class="flex items-center justify-between gap-2">
						<span class="min-w-0 break-words">{list.icon} {list.name}</span>
						<span class="shrink-0 text-muted">
							<strong class="text-fg tabular-nums">{list.openCount}</strong> offen
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	</a>
{/snippet}

{#snippet waste()}
	{#if data.pickupDays.length}
		<a
			href="/app/waste"
			class="block card transition-colors hover:border-line-strong {data.waste
				? 'border-warn/60! bg-warn-soft!'
				: ''}"
			data-testid="app-waste"
		>
			<WastePanel
				hint={data.waste}
				days={data.pickupDays}
				today={data.today}
				hour={data.hour}
				variant="app"
			/>
		</a>
	{/if}
{/snippet}

{#snippet meals()}
	<a
		href="/app/meals"
		class="block card transition-colors hover:border-line-strong"
		data-testid="app-meals"
	>
		<div class="mb-3"><SectionTitle icon={Utensils}>Heute gibt's</SectionTitle></div>
		{#if data.meals.length === 0}
			<p class="text-sm text-muted">Noch nichts geplant.</p>
			{@render more('Essen planen')}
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
{/snippet}

{#snippet special()}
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
{/snippet}

{#snippet push()}
	{#if !data.pushEnabled}
		<a
			href="/app/notifications"
			class="flex items-center gap-3 card text-sm transition-colors hover:bg-raised"
		>
			<Bell class="size-5 shrink-0 text-info" aria-hidden="true" />
			<span class="grow">
				<strong>Mitteilungen aktivieren</strong> – Erinnerungen an Termine und neue Nachrichten aufs Handy
			</span>
			<ChevronRight class="size-5 shrink-0 text-subtle" aria-hidden="true" />
		</a>
	{/if}
{/snippet}

{#snippet weather()}
	<section class="card" aria-label="Wetter">
		<WeatherCard weather={data.weather} locationName={data.family?.locationName ?? null} />
		{#if forecast && forecastDay === tomorrow}
			<p class="mt-3 border-t border-line pt-3 text-sm" data-testid="weather-tomorrow">
				<span class="font-bold">Morgen:</span>
				<span aria-hidden="true">{forecast.icon}</span>
				{forecast.label} · {forecast.tempMax}° / {forecast.tempMin}°{#if forecast.precipitationProbability}
					· {forecast.precipitationProbability} % Regen{/if}
			</p>
		{/if}
		{#if !data.family?.locationName && data.member?.role === 'parent'}
			<a
				href="/app/settings"
				class="mt-1 inline-flex min-h-11 items-center text-sm font-bold text-accent"
			>
				Standort festlegen
			</a>
		{/if}
	</section>
{/snippet}

{#snippet board()}
	<section class="space-y-3 md:col-span-2" aria-labelledby="board-heading">
		<SectionTitle icon={StickyNote} id="board-heading">
			Pinnwand
			{#snippet action()}
				<a
					href="/app/board"
					class="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-accent"
				>
					Alle & neue Nachricht <ChevronRight class="size-4" aria-hidden="true" />
				</a>
			{/snippet}
		</SectionTitle>
		{#if data.posts.length === 0}
			<p class="card text-sm text-muted">
				Noch keine Nachrichten.
				<a href="/app/board" class="font-bold text-accent">Die erste schreiben</a>
			</p>
		{:else}
			<div class="grid gap-3 sm:grid-cols-3">
				{#each data.posts as post (post.id)}
					<Note {post} timezone={data.family?.timezone ?? 'Europe/Berlin'} />
				{/each}
			</div>
		{/if}
	</section>
{/snippet}

{#snippet family()}
	<section class="card md:col-span-2" aria-labelledby="family-heading">
		<h2 id="family-heading" class="mb-3 text-lg font-bold">{data.family?.name}</h2>
		<div class="flex flex-wrap gap-3">
			{#each data.members as m (m.id)}
				<a
					href="/app/members/{m.id}"
					class="flex w-18 flex-col items-center gap-1 text-center text-sm"
				>
					<Avatar member={m} size="lg" />
					<span class="w-full truncate font-semibold">{m.displayName}</span>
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
{/snippet}

<header>
	<p class="text-sm text-muted">{todayLong}</p>
	<h1 class="text-3xl font-bold">{greetingFor(data.hour)} {data.user.displayName}</h1>
</header>
<InstallCard dismissible />
{#if data.news.length}
	<section class="space-y-3 card" aria-labelledby="news-heading" data-testid="news">
		<h2 id="news-heading" class="flex items-center gap-2 text-lg font-bold">
			<Sparkles class="size-5 text-accent" aria-hidden="true" />Was ist neu?
		</h2>
		<ul class="space-y-3">
			{#each data.news as n (n.title)}
				<li>
					<p class="font-semibold">{n.title}</p>
					<p class="text-sm text-muted">{n.text}</p>
					{#if n.href}
						<a
							class="inline-flex min-h-11 items-center text-sm font-semibold text-accent"
							href={n.href}
						>
							Ansehen
						</a>
					{/if}
				</li>
			{/each}
		</ul>
		<form method="POST" action="?/newsSeen" {@attach enhanced()}>
			<button class="btn-secondary">Gelesen</button>
		</form>
	</section>
{/if}

<div class="grid items-start gap-4 md:grid-cols-2">
	{#each order as key (key)}
		{@render sections[key]()}
	{/each}
</div>
