<script lang="ts">
	import { sleepLabel, specialTitle } from '#lib/special-days.js';
	import { SLOT_LABELS } from '#lib/meals.js';
	import { WASTE_TYPES, pickupLabel } from '#lib/waste.js';
	import { enhanced } from '#lib/forms.js';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import Note from '#lib/components/Note.svelte';
	import NoteComposer from '#lib/components/NoteComposer.svelte';
	import WeatherCard from '#lib/components/WeatherCard.svelte';
	import { addDays } from '#lib/chores/schedule.js';
	import { eventColor, groupByDay, timeLabel } from '#lib/calendar/view.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();

	type Post = (typeof data.posts)[number];

	let composing = $state(false);
	let openPostId = $state<string | null>(null);

	const activeMember = $derived(ctx.activeMember);
	const eventsByDay = $derived(
		groupByDay(data.events, [data.today, addDays(data.today, 1)], data.family.timezone)
	);
	const openPost = $derived(data.posts.find((p) => p.id === openPostId) ?? null);

	// Bei automatischer Abmeldung offene Dialoge schließen
	$effect(() => {
		if (!activeMember) composing = false;
	});

	function startCompose() {
		ctx.withMember(() => (composing = true), 'Wer schreibt? Tippe unten auf dein Bild 👇');
	}

	function memberOf(id: string | null) {
		return data.members.find((m) => m.id === id) ?? null;
	}

	function canDelete(post: Post) {
		return (
			!!activeMember && (activeMember.role === 'parent' || post.author?.id === activeMember.id)
		);
	}
</script>

<div class="grid min-h-0 grow grid-cols-3 grid-rows-[minmax(0,1fr)] gap-5">
	<section class="flex flex-col gap-4 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
		<h2 class="text-2xl font-bold">Heute</h2>
		<WeatherCard weather={data.weather} locationName={data.family.locationName} variant="kiosk" />
		<a href="/kiosk/calendar" class="block min-h-0 overflow-y-auto" data-testid="today-events">
			{#each [data.today, addDays(data.today, 1)] as day (day)}
				{@render dayEvents(day, eventsByDay.get(day) ?? [])}
			{/each}
		</a>
		{#if data.waste}
			<p
				class="flex shrink-0 items-center gap-3 rounded-2xl bg-lime-50 px-3 py-1.5 ring-1 ring-lime-200"
				data-testid="waste-hint"
			>
				<span class="shrink-0 text-2xl whitespace-nowrap" aria-hidden="true">
					{data.waste.pickups.map((p) => WASTE_TYPES[p.type].icon).join('')}
				</span>
				<span class="min-w-0 grow leading-tight">
					<span class="block text-sm font-semibold text-lime-800">
						{data.waste.when === 'Morgen' ? 'Morgen rausstellen:' : 'Heute Müllabfuhr:'}
					</span>
					<span class="block text-lg font-semibold">
						{data.waste.pickups.map(pickupLabel).join(', ')}
					</span>
				</span>
			</p>
		{/if}
		{#if data.meal}
			<a
				href="/kiosk/meals"
				class="flex shrink-0 items-center gap-3 rounded-2xl bg-orange-50 px-3 py-1.5 ring-1 ring-orange-100 active:bg-orange-100"
				data-testid="today-meal"
			>
				<span class="text-2xl" aria-hidden="true">{data.meal.icon}</span>
				<span class="min-w-0 grow truncate">
					<span class="text-sm font-semibold text-orange-800">
						Heute {SLOT_LABELS[data.meal.slot]}:
					</span>
					<span class="text-lg font-semibold">{data.meal.title}</span>
				</span>
			</a>
		{/if}
		{#if data.special.length > 0}
			<ul class="shrink-0 space-y-2" aria-label="Bald">
				{#each data.special as day (day.key)}
					<li
						class="flex items-center gap-3 rounded-2xl px-3 py-1.5 ring-1 {day.days === 0
							? 'bg-amber-200 ring-amber-300'
							: 'bg-amber-50 ring-amber-100'}"
						data-testid="special-chip"
					>
						<span class="text-2xl" aria-hidden="true">{day.icon}</span>
						<span class="min-w-0 grow truncate font-semibold">{specialTitle(day)}</span>
						<span class="shrink-0 text-stone-600">{sleepLabel(day.days)}</span>
					</li>
				{/each}
			</ul>
		{/if}
		<a
			href="/kiosk/chores"
			class="mt-auto block shrink-0 rounded-2xl bg-stone-50 p-4 ring-1 ring-stone-200 active:bg-stone-100"
			data-testid="chores-summary"
		>
			<p class="mb-2 text-lg font-semibold">✅ Aufgaben</p>
			{#if data.chores.total === 0}
				<p class="text-stone-500">Heute nichts zu tun.</p>
			{:else if data.chores.open.length === 0}
				<p class="text-lg text-teal-800">Alles erledigt! 🎉</p>
			{:else}
				<ul class="flex flex-wrap gap-3">
					{#each data.chores.open as entry (entry.memberId)}
						{@render openEntry(entry.count, memberOf(entry.memberId))}
					{/each}
				</ul>
			{/if}
		</a>
	</section>

	<section
		class="col-span-2 flex min-h-0 flex-col rounded-3xl bg-white/70 p-6 ring-1 ring-stone-200"
	>
		<div class="mb-4 flex items-center justify-between">
			<h2 class="text-2xl font-bold">📌 Pinnwand</h2>
			<button
				type="button"
				class="rounded-full bg-teal-700 px-6 py-3 text-xl font-semibold text-white shadow active:bg-teal-900"
				onclick={startCompose}
			>
				+ Notiz
			</button>
		</div>
		{#if data.posts.length === 0}
			<p class="m-auto text-xl text-stone-500">Noch keine Nachrichten – schreib die erste!</p>
		{:else}
			<div class="grid min-h-0 grid-cols-2 content-start gap-4 overflow-y-auto p-1">
				{#each data.posts as post (post.id)}
					<Note
						{post}
						timezone={data.family.timezone}
						size="lg"
						onclick={() => (openPostId = post.id)}
					/>
				{/each}
			</div>
		{/if}
	</section>
</div>

{#snippet dayEvents(day: string, list: typeof data.events)}
	<p class="mt-2 mb-1 text-lg font-semibold">{day === data.today ? '📅 Heute' : 'Morgen'}</p>
	{#if list.length === 0}
		<p class="text-stone-500">{day === data.today ? 'Keine Termine.' : 'Nichts geplant.'}</p>
	{:else}
		<ul class="space-y-1">
			{#each list.slice(0, day === data.today ? 5 : 3) as e (e.id)}
				<li class="flex items-center gap-2">
					<span
						class="size-3 shrink-0 rounded-full"
						style="background: {eventColor(e, data.members)}"
					></span>
					<span class="w-28 shrink-0 text-sm whitespace-nowrap text-stone-500 tabular-nums">
						{timeLabel(e, day, data.family.timezone)}
					</span>
					<span class="truncate text-lg">{e.title}</span>
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

{#snippet openEntry(count: number, m: ReturnType<typeof memberOf>)}
	<li class="flex items-center gap-2">
		{#if m}
			<Avatar member={m} size="sm" />
		{:else}
			<span class="text-2xl" aria-hidden="true">🙌</span>
		{/if}
		<span class="text-lg">{count} offen</span>
	</li>
{/snippet}

{#if composing && activeMember}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-6"
		role="dialog"
		aria-modal="true"
		aria-label="Neue Notiz"
	>
		<form
			method="POST"
			action="?/createPost"
			class="w-[44rem] space-y-5 rounded-3xl bg-white p-8 shadow-2xl"
			{@attach enhanced(() => async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'success') composing = false;
			})}
		>
			<div class="flex items-center gap-3">
				<Avatar member={activeMember} size="md" />
				<h2 class="text-2xl font-bold">Neue Notiz von {activeMember.displayName}</h2>
			</div>
			<NoteComposer large />
			<div class="flex justify-end gap-3">
				<button
					type="button"
					class="rounded-full px-6 py-3 text-xl text-stone-600"
					onclick={() => (composing = false)}
				>
					Abbrechen
				</button>
				<button
					class="rounded-full bg-teal-700 px-8 py-3 text-xl font-semibold text-white active:bg-teal-900"
				>
					Anheften
				</button>
			</div>
		</form>
	</div>
{/if}

{#if openPost}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-6"
		role="dialog"
		aria-modal="true"
		aria-label="Notiz"
	>
		<div class="w-[40rem] space-y-5 rounded-3xl bg-white p-8 shadow-2xl">
			<Note post={openPost} timezone={data.family.timezone} size="lg" />
			<div class="flex flex-wrap justify-end gap-3">
				{#if activeMember?.role === 'parent'}
					<form method="POST" action="?/pinPost" {@attach enhanced(kioskSubmit(ctx))}>
						<input type="hidden" name="id" value={openPost.id} />
						<input type="hidden" name="pinned" value={String(!openPost.pinned)} />
						<button class="rounded-full bg-white px-6 py-3 text-xl ring-1 ring-stone-300">
							{openPost.pinned ? 'Lösen' : '📌 Anheften'}
						</button>
					</form>
				{/if}
				{#if canDelete(openPost)}
					<form
						method="POST"
						action="?/deletePost"
						{@attach enhanced(kioskSubmit(ctx, () => (openPostId = null)))}
					>
						<input type="hidden" name="id" value={openPost.id} />
						<button
							class="rounded-full bg-white px-6 py-3 text-xl text-rose-700 ring-1 ring-rose-300"
						>
							🗑️ Löschen
						</button>
					</form>
				{:else if !activeMember}
					<p class="mr-auto self-center text-stone-500">Zum Löschen zuerst unten anmelden.</p>
				{/if}
				<button
					type="button"
					class="rounded-full bg-teal-700 px-8 py-3 text-xl font-semibold text-white"
					onclick={() => (openPostId = null)}
				>
					Schließen
				</button>
			</div>
		</div>
	</div>
{/if}
