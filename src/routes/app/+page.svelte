<script lang="ts">
	import Avatar from '#lib/components/Avatar.svelte';
	import InstallCard from '#lib/components/InstallCard.svelte';
	import Note from '#lib/components/Note.svelte';
	import WeatherCard from '#lib/components/WeatherCard.svelte';
	import EventRow from '#lib/components/EventRow.svelte';
	import { dayLabel, groupByDay } from '#lib/calendar/view.js';
	import { addDays } from '#lib/chores/schedule.js';
	import { specialTitle } from '#lib/special-days.js';
	import { SLOT_LABELS } from '#lib/meals.js';
	import { WASTE_TYPES, pickupLabel } from '#lib/waste.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const parentsWithoutPin = $derived(data.members.filter((m) => m.role === 'parent' && !m.hasPin));
	const meWithoutPin = $derived(data.member && !data.member.hasPin);
	const days = $derived([data.today, addDays(data.today, 1)]);
	const byDay = $derived(groupByDay(data.events, days, data.timezone));

	function memberOf(id: string | null) {
		return id ? data.members.find((m) => m.id === id) : undefined;
	}
</script>

{#snippet openEntry(count: number, m: (typeof data.members)[number] | undefined)}
	<li class="flex items-center gap-2 rounded-full bg-stone-100 py-1 pr-3 pl-1 text-sm">
		{#if m}<Avatar member={m} size="sm" />{:else}<span class="px-1">🙋</span>{/if}
		<span>{m?.displayName ?? 'Wer mag?'}: <strong>{count}</strong> offen</span>
	</li>
{/snippet}

<h1 class="text-2xl font-bold">Hallo {data.user.displayName} 👋</h1>
<InstallCard dismissible />

{#if data.deviceCount === 0 || meWithoutPin || data.members.length < 2}
	<section class="space-y-3 card">
		<h2 class="text-lg font-semibold">Erste Schritte</h2>
		<ol class="space-y-2 text-sm">
			<li class={data.members.length >= 2 ? 'text-stone-400 line-through' : ''}>
				1. <a class="font-semibold text-teal-700" href="/app/members">
					Kinder und weitere Erwachsene hinzufügen
				</a>
			</li>
			<li class={meWithoutPin ? '' : 'text-stone-400 line-through'}>
				2. <a class="font-semibold text-teal-700" href="/app/members/{data.member?.id}">
					Eigene PIN für das Tablet festlegen
				</a>
			</li>
			<li class={data.deviceCount === 0 ? '' : 'text-stone-400 line-through'}>
				3. <a class="font-semibold text-teal-700" href="/app/devices">Tablet koppeln</a>
			</li>
		</ol>
	</section>
{/if}

<div class="grid gap-4 md:grid-cols-2">
	<section class="space-y-3 card" aria-labelledby="agenda-heading">
		<div class="flex items-center justify-between">
			<h2 id="agenda-heading" class="text-lg font-semibold">📅 Termine</h2>
			<a href="/app/calendar/new" class="text-sm font-semibold text-teal-700">+ Neu</a>
		</div>
		{#each days as day (day)}
			<div aria-label={dayLabel(day, data.today)}>
				<h3 class="mb-1 text-sm font-semibold text-stone-500">{dayLabel(day, data.today)}</h3>
				{#if (byDay.get(day) ?? []).length === 0}
					<p class="text-sm text-stone-400">Keine Termine</p>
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
		<a href="/app/calendar" class="inline-block text-sm font-semibold text-teal-700">
			Alle Termine ›
		</a>
	</section>

	<div class="space-y-4">
		<a href="/app/chores" class="block card hover:bg-stone-50" data-testid="app-chores">
			<h2 class="mb-2 text-lg font-semibold">✅ Aufgaben heute</h2>
			{#if data.chores.total === 0}
				<p class="text-sm text-stone-500">Heute nichts zu tun.</p>
			{:else if data.chores.open.length === 0}
				<p class="text-teal-800">Alles erledigt! 🎉</p>
			{:else}
				<ul class="flex flex-wrap gap-3">
					{#each data.chores.open as entry (entry.memberId)}
						{@render openEntry(entry.count, memberOf(entry.memberId))}
					{/each}
				</ul>
			{/if}
		</a>

		<a href="/app/shopping" class="block card hover:bg-stone-50" data-testid="app-shopping">
			<h2 class="mb-2 text-lg font-semibold">🛒 Einkauf</h2>
			{#if data.lists.length === 0}
				<p class="text-sm text-stone-500">Alle Listen sind leer.</p>
			{:else}
				<ul class="space-y-1 text-sm">
					{#each data.lists as list (list.id)}
						<li>{list.icon} {list.name}: <strong>{list.openCount}</strong> offen</li>
					{/each}
				</ul>
			{/if}
		</a>

		{#if data.waste}
			<a href="/app/waste" class="block card hover:bg-stone-50" data-testid="app-waste">
				<h2 class="text-lg font-semibold">
					{data.waste.pickups.map((p) => WASTE_TYPES[p.type].icon).join('')}
					{data.waste.when}: {data.waste.pickups.map(pickupLabel).join(', ')}
				</h2>
				{#if data.waste.when === 'Morgen'}
					<p class="text-sm text-stone-500">Heute Abend rausstellen.</p>
				{/if}
			</a>
		{/if}

		<a href="/app/meals" class="block card hover:bg-stone-50" data-testid="app-meals">
			<h2 class="mb-2 text-lg font-semibold">🍽️ Heute gibt's</h2>
			{#if data.meals.length === 0}
				<p class="text-sm text-stone-500">Noch nichts geplant ›</p>
			{:else}
				<ul class="space-y-1 text-sm">
					{#each data.meals as meal (meal.slot)}
						<li>
							<span class="text-stone-500">{SLOT_LABELS[meal.slot]}:</span>
							{meal.icon}
							<strong>{meal.title}</strong>
						</li>
					{/each}
				</ul>
			{/if}
		</a>

		{#if data.special.length > 0}
			<a href="/app/countdowns" class="block card hover:bg-stone-50" data-testid="app-special">
				<h2 class="mb-2 text-lg font-semibold">🎂 Bald</h2>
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
			<a href="/app/notifications" class="block card text-sm hover:bg-stone-50">
				🔔 <strong>Mitteilungen aktivieren</strong> – Erinnerungen an Termine und neue Nachrichten aufs
				Handy ›
			</a>
		{/if}
	</div>
</div>

<section class="card">
	<h2 class="mb-4 text-lg font-semibold">{data.family?.name}</h2>
	<div class="flex flex-wrap gap-4">
		{#each data.members as m (m.id)}
			<a
				href="/app/members/{m.id}"
				class="flex w-20 flex-col items-center gap-1 text-center text-sm"
			>
				<Avatar member={m} size="lg" />
				<span class="font-medium">{m.displayName}</span>
			</a>
		{/each}
	</div>
	{#if parentsWithoutPin.length > 0}
		<p class="mt-4 text-sm text-stone-500">
			Ohne PIN können sich Eltern nicht am Tablet anmelden: {parentsWithoutPin
				.map((m) => m.displayName)
				.join(', ')}
		</p>
	{/if}
</section>

<section class="card">
	<WeatherCard weather={data.weather} locationName={data.family?.locationName ?? null} />
	{#if !data.family?.locationName && data.member?.role === 'parent'}
		<a href="/app/settings" class="mt-2 inline-block text-sm font-semibold text-teal-700">
			Standort festlegen ›
		</a>
	{/if}
</section>

<section class="space-y-3">
	<div class="flex items-center justify-between">
		<h2 class="text-lg font-semibold">Pinnwand</h2>
		<a href="/app/board" class="text-sm font-semibold text-teal-700">Alle & neue Nachricht ›</a>
	</div>
	{#if data.posts.length === 0}
		<p class="text-sm text-stone-500">Noch keine Nachrichten.</p>
	{:else}
		<div class="grid gap-3 sm:grid-cols-3">
			{#each data.posts as post (post.id)}
				<Note {post} timezone={data.family?.timezone ?? 'Europe/Berlin'} />
			{/each}
		</div>
	{/if}
</section>
