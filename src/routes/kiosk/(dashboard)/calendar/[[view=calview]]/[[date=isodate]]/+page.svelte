<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import EventForm from '#lib/components/EventForm.svelte';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import { eventToValues, newEventValues } from '#lib/calendar/form.js';
	import {
		dayLabel,
		dayOfMonth,
		eventColor,
		eventMemberIds,
		groupByDay,
		monthLabel,
		rangeLabel,
		shiftMonth,
		timeLabel,
		weekdayShort,
		WEEKDAY_SHORT
	} from '#lib/calendar/view.js';
	import { addDays } from '#lib/chores/schedule.js';
	import { WASTE_TYPES, pickupLabel, pickupsByDay } from '#lib/waste.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();

	type Event = (typeof data.events)[number];

	let openId = $state<string | null>(null);
	let openDay = $state<string | null>(null);
	let editing = $state<'new' | 'edit' | null>(null);
	let newDate = $state('');

	const tz = $derived(data.family.timezone);
	const byDay = $derived(groupByDay(data.events, data.days, tz));
	const openEvent = $derived(data.events.find((e) => e.id === openId) ?? null);
	const isParent = $derived(ctx.activeMember?.role === 'parent');
	const wasteByDay = $derived(pickupsByDay(data.pickups));
	const month = $derived(data.date.slice(0, 7));
	const weeks = $derived(
		Array.from({ length: data.days.length / 7 }, (_, i) => data.days.slice(i * 7, i * 7 + 7))
	);
	const title = $derived(
		data.view === 'week' ? rangeLabel(data.days[0], data.days[6]) : monthLabel(data.date)
	);
	const prev = $derived(data.view === 'week' ? addDays(data.date, -7) : shiftMonth(data.date, -1));
	const next = $derived(data.view === 'week' ? addDays(data.date, 7) : shiftMonth(data.date, 1));
	const defaultCalendar = $derived(
		(data.calendars.find((c) => c.isDefault) ?? data.calendars[0])?.id ?? ''
	);

	$effect(() => {
		if (!ctx.activeMember) editing = null;
	});

	function href(view: string, date: string) {
		return `/kiosk/calendar/${view}/${date}`;
	}

	function color(e: Event) {
		return eventColor(e, data.members);
	}

	function people(e: Event) {
		return eventMemberIds(e)
			.map((id) => data.members.find((m) => m.id === id))
			.filter((m) => m !== undefined);
	}

	function startNew(date: string) {
		ctx.withMember(() => {
			newDate = date;
			editing = 'new';
		}, 'Wer trägt den Termin ein? Tippe unten auf dein Bild 👇');
	}

	function closeAll() {
		openId = null;
		openDay = null;
		editing = null;
	}
</script>

<div class="flex min-h-0 grow flex-col gap-3">
	<div class="flex items-center gap-3">
		<div
			class="flex rounded-full bg-white p-1 ring-1 ring-stone-200"
			role="group"
			aria-label="Ansicht"
		>
			{#each [['week', 'Woche'], ['month', 'Monat']] as [view, label] (view)}
				<a
					href={href(view, data.date)}
					class="rounded-full px-5 py-2 text-lg font-semibold {data.view === view
						? 'bg-teal-700 text-white'
						: 'text-stone-600'}"
					aria-current={data.view === view ? 'page' : undefined}
				>
					{label}
				</a>
			{/each}
		</div>
		<a
			href={href(data.view, prev)}
			class="rounded-full bg-white px-4 py-2 text-2xl ring-1 ring-stone-200"
			aria-label="Zurück"
		>
			‹
		</a>
		<a
			href={href(data.view, next)}
			class="rounded-full bg-white px-4 py-2 text-2xl ring-1 ring-stone-200"
			aria-label="Weiter"
		>
			›
		</a>
		<h2 class="grow text-3xl font-bold">{title}</h2>
		{#if !data.days.includes(data.today) || data.view === 'month'}
			<a
				href={href(data.view, data.today)}
				class="rounded-full bg-white px-5 py-2 text-lg font-semibold ring-1 ring-stone-200"
			>
				Heute
			</a>
		{/if}
		<button
			type="button"
			class="rounded-full bg-teal-700 px-6 py-3 text-xl font-semibold text-white shadow active:bg-teal-900"
			onclick={() =>
				startNew(
					data.days.includes(data.today)
						? data.today
						: data.view === 'week'
							? data.days[0]
							: `${month}-01`
				)}
		>
			+ Termin
		</button>
	</div>

	{#if data.view === 'week'}
		<div class="grid min-h-0 grow grid-cols-7 gap-2">
			{#each data.days as day (day)}
				<section
					class="flex min-h-0 flex-col rounded-2xl p-2 ring-1 {day === data.today
						? 'bg-teal-50 ring-2 ring-teal-500'
						: 'bg-white/70 ring-stone-200'}"
					aria-label={dayLabel(day, data.today)}
				>
					<button
						type="button"
						class="mb-2 flex items-baseline gap-1.5 px-1 text-left"
						onclick={() => startNew(day)}
						aria-label="Termin am {dayLabel(day, data.today)} eintragen"
					>
						<span class="text-lg font-semibold text-stone-500">{weekdayShort(day)}</span>
						<span class="text-2xl font-bold">{dayOfMonth(day)}.</span>
						{@render wasteIcons(day)}
					</button>
					<div class="flex min-h-0 flex-col gap-1.5 overflow-y-auto">
						{#each byDay.get(day) ?? [] as e (e.id)}
							<button
								type="button"
								class="rounded-lg border-l-4 px-2 py-1.5 text-left"
								style="border-left-color: {color(e)}; background: {color(e)}1f"
								onclick={() => (openId = e.id)}
								data-testid="event"
							>
								<span class="block text-xs text-stone-600 tabular-nums">
									{timeLabel(e, day, tz)}
								</span>
								<span class="line-clamp-2 text-base leading-tight font-semibold">{e.title}</span>
							</button>
						{/each}
					</div>
				</section>
			{/each}
		</div>
	{:else}
		<div class="grid grid-cols-7 gap-1 px-1 text-center font-semibold text-stone-500">
			{#each WEEKDAY_SHORT as d (d)}<span>{d}</span>{/each}
		</div>
		<div class="grid min-h-0 grow auto-rows-fr gap-1">
			{#each weeks as week (week[0])}
				<div class="grid min-h-0 grid-cols-7 gap-1">
					{#each week as day (day)}
						{@render monthCell(day, byDay.get(day) ?? [])}
					{/each}
				</div>
			{/each}
		</div>
	{/if}
</div>

{#snippet wasteIcons(day: string)}
	{#if wasteByDay.has(day)}
		{@render wasteBadge(wasteByDay.get(day) ?? [])}
	{/if}
{/snippet}

{#snippet wasteBadge(list: typeof data.pickups)}
	<span
		class="ml-auto shrink-0 text-base leading-none"
		role="img"
		aria-label="Müllabfuhr: {list.map(pickupLabel).join(', ')}"
		title={list.map(pickupLabel).join(', ')}
		data-testid="waste-icons"
	>
		{list.map((p) => WASTE_TYPES[p.type].icon).join('')}
	</span>
{/snippet}

{#snippet monthCell(day: string, list: Event[])}
	<button
		type="button"
		class="flex min-h-0 flex-col gap-0.5 overflow-hidden rounded-xl p-1.5 text-left ring-1 {day ===
		data.today
			? 'bg-teal-50 ring-2 ring-teal-500'
			: day.slice(0, 7) === month
				? 'bg-white/80 ring-stone-200'
				: 'bg-stone-100/60 text-stone-400 ring-stone-200'}"
		onclick={() => (openDay = day)}
		aria-label="{dayLabel(day, data.today)}: {list.length} Termine"
	>
		<span class="flex items-baseline justify-between gap-1">
			<span class="text-lg font-bold">{dayOfMonth(day)}</span>
			{@render wasteIcons(day)}
		</span>
		{#each list.slice(0, 3) as e (e.id)}
			<span class="flex items-center gap-1 truncate text-sm leading-tight">
				<span class="size-2.5 shrink-0 rounded-full" style="background: {color(e)}"></span>
				<span class="truncate">{e.title}</span>
			</span>
		{/each}
		{#if list.length > 3}
			<span class="text-xs text-stone-500">+{list.length - 3} mehr</span>
		{/if}
	</button>
{/snippet}

{#if openDay && !openEvent && !editing}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-6"
		role="dialog"
		aria-modal="true"
		aria-label={dayLabel(openDay, data.today)}
	>
		<div class="w-[40rem] space-y-4 rounded-3xl bg-white p-8 shadow-2xl">
			<h2 class="text-2xl font-bold">{dayLabel(openDay, data.today)}</h2>
			{#if (byDay.get(openDay) ?? []).length === 0}
				<p class="text-lg text-stone-500">Keine Termine.</p>
			{/if}
			<div class="max-h-96 space-y-2 overflow-y-auto">
				{#each byDay.get(openDay) ?? [] as e (e.id)}
					<button
						type="button"
						class="flex w-full items-center gap-3 rounded-xl border-l-4 bg-stone-50 px-3 py-2 text-left text-lg"
						style="border-left-color: {color(e)}"
						onclick={() => (openId = e.id)}
					>
						<span class="w-28 shrink-0 text-base text-stone-500">{timeLabel(e, openDay, tz)}</span>
						<span class="grow font-semibold">{e.title}</span>
					</button>
				{/each}
			</div>
			<div class="flex justify-end gap-3">
				<button
					type="button"
					class="rounded-full bg-white px-6 py-3 text-xl ring-1 ring-stone-300"
					onclick={() => startNew(openDay!)}
				>
					+ Termin
				</button>
				<a
					href={href('week', openDay)}
					class="rounded-full bg-white px-6 py-3 text-xl ring-1 ring-stone-300"
					onclick={() => (openDay = null)}
				>
					Woche zeigen
				</a>
				<button
					type="button"
					class="rounded-full bg-teal-700 px-8 py-3 text-xl font-semibold text-white"
					onclick={() => (openDay = null)}
				>
					Schließen
				</button>
			</div>
		</div>
	</div>
{/if}

{#if openEvent && !editing}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-6"
		role="dialog"
		aria-modal="true"
		aria-label="Termin"
	>
		<div
			class="w-[40rem] space-y-4 rounded-3xl border-t-8 bg-white p-8 shadow-2xl"
			style="border-top-color: {color(openEvent)}"
		>
			<h2 class="text-3xl font-bold">{openEvent.title}</h2>
			<p class="text-xl text-stone-600">
				{dayLabel(
					openEvent.allDay && openEvent.startDate ? openEvent.startDate : (openDay ?? data.date),
					data.today
				)}
				· {timeLabel(openEvent, openEvent.startDate ?? openDay ?? '', tz)}
			</p>
			{#if openEvent.location}<p class="text-lg">📍 {openEvent.location}</p>{/if}
			{#if openEvent.description}
				<p class="text-lg whitespace-pre-line text-stone-700">{openEvent.description}</p>
			{/if}
			<div class="flex flex-wrap gap-3">
				{#each people(openEvent) as m (m.id)}
					<span class="flex items-center gap-2 text-lg">
						<Avatar member={m} size="md" />
						{m.displayName}
					</span>
				{/each}
			</div>
			<div class="flex flex-wrap justify-end gap-3 pt-2">
				{#if isParent && openEvent.writable}
					<button
						type="button"
						class="rounded-full bg-white px-6 py-3 text-xl ring-1 ring-stone-300"
						onclick={() => (editing = 'edit')}
					>
						✏️ Ändern
					</button>
					<form method="POST" action="?/delete" {@attach enhanced(kioskSubmit(ctx, closeAll))}>
						<input type="hidden" name="id" value={openEvent.id} />
						<button
							class="rounded-full bg-white px-6 py-3 text-xl text-rose-700 ring-1 ring-rose-300"
						>
							🗑️ Löschen
						</button>
					</form>
				{/if}
				<button
					type="button"
					class="rounded-full bg-teal-700 px-8 py-3 text-xl font-semibold text-white"
					onclick={() => (openId = null)}
				>
					Schließen
				</button>
			</div>
		</div>
	</div>
{/if}

{#if editing && ctx.activeMember}
	<div
		class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-stone-900/60 p-6"
		role="dialog"
		aria-modal="true"
		aria-label={editing === 'new' ? 'Neuer Termin' : 'Termin ändern'}
	>
		<form
			method="POST"
			action={editing === 'new' ? '?/create' : '?/update'}
			class="w-[52rem] space-y-4 rounded-3xl bg-white p-8 shadow-2xl"
			{@attach enhanced(kioskSubmit(ctx, closeAll))}
		>
			<h2 class="text-2xl font-bold">{editing === 'new' ? 'Neuer Termin' : 'Termin ändern'}</h2>
			{#if editing === 'edit' && openEvent}
				<input type="hidden" name="id" value={openEvent.id} />
				<EventForm
					calendars={data.calendars}
					members={data.members}
					initial={eventToValues(openEvent, tz)}
					lockCalendar
					large
				/>
			{:else}
				<EventForm
					calendars={data.calendars}
					members={data.members}
					initial={newEventValues(newDate, defaultCalendar, new Date(), tz, [ctx.activeMember.id])}
					large
				/>
			{/if}
			<div class="flex justify-end gap-3">
				<button
					type="button"
					class="rounded-full px-6 py-3 text-xl text-stone-600"
					onclick={() => (editing = null)}
				>
					Abbrechen
				</button>
				<button class="rounded-full bg-teal-700 px-8 py-3 text-xl font-semibold text-white">
					Speichern
				</button>
			</div>
		</form>
	</div>
{/if}
