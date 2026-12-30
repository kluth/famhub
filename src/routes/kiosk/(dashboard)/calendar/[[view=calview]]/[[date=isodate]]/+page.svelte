<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import MapPin from '@lucide/svelte/icons/map-pin';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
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
		everyoneAway,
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
	import WasteChip from '#lib/components/WasteChip.svelte';
	import DayOff from '#lib/components/DayOff.svelte';
	import ScrollMore from '#lib/components/ScrollMore.svelte';
	import MapView from '#lib/components/MapView.svelte';
	import PlaceRecheck from '#lib/components/PlaceRecheck.svelte';
	import { distanceLabel } from '#lib/maps.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();

	type Event = (typeof data.events)[number];

	let openId = $state<string | null>(null);
	let openDay = $state<string | null>(null);
	let editing = $state<'new' | 'edit' | null>(null);
	/** Vor dem Löschen fragt das Tablet nach – auch laut */
	let confirmDelete = $state<string | null>(null);
	function askDelete(id: string, title: string) {
		confirmDelete = id;
		ctx.say(`${title} wirklich löschen? Tippe auf Ja, löschen.`);
	}
	let newDate = $state('');

	const tz = $derived(data.family.timezone);
	/** Für „vorbei“ und „läuft gerade“ – minutengenau reicht */
	let now = $state(Date.now());
	$effect(() => {
		const timer = setInterval(() => (now = Date.now()), 60_000);
		return () => clearInterval(timer);
	});
	const byDay = $derived(groupByDay(data.events, data.days, tz));
	const openEvent = $derived(data.events.find((e) => e.id === openId) ?? null);
	const isParent = $derived(ctx.activeMember?.role === 'parent');
	const wasteByDay = $derived(pickupsByDay(data.pickups));

	/** Platz im Monatsfeld: Müll steht neben dem Datum, Feiertage brauchen eine Zeile */
	function maxEvents(day: string) {
		return (weeks.length > 5 ? 2 : 3) - (data.off[day] ? 1 : 0);
	}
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

	/** Vorbei: blasser, damit das Kommende hervorsticht (vor allem abends) */
	function past(e: Event) {
		return e.allDay ? (e.endDate ?? '') <= data.today : e.endAt.getTime() <= now;
	}

	function running(e: Event) {
		return !e.allDay && e.startAt.getTime() <= now && e.endAt.getTime() > now;
	}

	/** In der schmalen Wochenspalte reicht der Beginn – die volle Zeit steht im Termin */
	function shortTime(e: Event, day: string) {
		if (running(e)) return 'jetzt';
		return timeLabel(e, day, tz).split('–')[0];
	}

	function awayNote(e: Event) {
		if (everyoneAway(e)) return 'Fällt aus';
		const names = (e.away ?? []).map((id) => data.members.find((m) => m.id === id)?.displayName);
		return `${names.filter(Boolean).join(', ')} fällt aus`;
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
		confirmDelete = null;
	}
</script>

<div class="flex min-h-0 grow flex-col gap-3">
	<div class="flex items-center gap-3">
		<div
			class="flex rounded-full border border-line bg-surface p-1"
			role="group"
			aria-label="Ansicht"
		>
			{#each [['week', 'Woche'], ['month', 'Monat']] as [view, label] (view)}
				<a
					href={href(view, data.date)}
					class="flex min-h-14 items-center rounded-full px-6 text-xl font-semibold {data.view ===
					view
						? 'bg-accent text-on-accent'
						: 'text-muted'}"
					aria-current={data.view === view ? 'page' : undefined}
				>
					{label}
				</a>
			{/each}
		</div>
		<a
			href={href(data.view, prev)}
			class="btn-secondary min-h-14 rounded-full px-4"
			aria-label="Zurück"
		>
			<ChevronLeft class="size-6" aria-hidden="true" />
		</a>
		<a
			href={href(data.view, next)}
			class="btn-secondary min-h-14 rounded-full px-4"
			aria-label="Weiter"
		>
			<ChevronRight class="size-6" aria-hidden="true" />
		</a>
		<h2 class="grow text-3xl font-bold">{title}</h2>
		{#if !data.days.includes(data.today) || data.view === 'month'}
			<a
				href={href(data.view, data.today)}
				class="btn-secondary min-h-14 rounded-full px-5 text-lg"
			>
				Heute
			</a>
		{/if}
		<button
			type="button"
			class="btn-primary min-h-14 px-7 text-xl"
			onclick={() =>
				startNew(
					data.days.includes(data.today)
						? data.today
						: data.view === 'week'
							? data.days[0]
							: `${month}-01`
				)}
		>
			<Plus class="size-6" aria-hidden="true" />Neuer Termin
		</button>
	</div>

	{#if data.view === 'week'}
		<div class="grid min-h-0 grow grid-cols-7 gap-2">
			{#each data.days as day (day)}
				<section
					class="flex min-h-0 flex-col rounded-card border p-2 {day === data.today
						? 'border-accent/60 bg-accent-soft'
						: 'border-line bg-surface'}"
					aria-label={dayLabel(day, data.today)}
				>
					<button
						type="button"
						class="mb-1 flex min-h-11 items-baseline gap-1.5 px-1 pt-1.5 text-left"
						onclick={() => startNew(day)}
					>
						<span class="text-lg font-semibold {day === data.today ? 'text-accent' : 'text-muted'}">
							{weekdayShort(day)}
						</span>
						<span class="text-2xl font-bold tabular-nums">{dayOfMonth(day)}.</span>
						<span class="sr-only">Termin eintragen</span>
					</button>
					{#if data.off[day]}<div class="mb-2"><DayOff list={data.off[day]} size="sm" /></div>{/if}
					{@render wasteIcons(day, 'sm')}
					<ScrollMore class="flex flex-col gap-1.5" size="sm">
						{#each byDay.get(day) ?? [] as e (e.id)}
							<button
								type="button"
								class="shrink-0 rounded-md border-l-4 px-2 py-1.5 text-left {past(e)
									? 'text-subtle'
									: ''} {running(e) ? 'ring-2 ring-fg/70' : ''}"
								style="border-left-color: {color(e)}; background: {past(e)
									? 'transparent'
									: `${color(e)}1f`}"
								onclick={() => (openId = e.id)}
								data-testid="event"
							>
								<span class="flex items-center justify-between gap-1">
									<span
										class="min-w-0 text-base font-semibold tabular-nums {past(e)
											? ''
											: 'text-muted'}"
									>
										{shortTime(e, day)}
									</span>
									{#if people(e).length}
										<span class="flex shrink-0 -space-x-2">
											{#each people(e).slice(0, 2) as m (m.id)}<Avatar
													member={m}
													size="xs"
												/>{/each}
										</span>
									{/if}
								</span>
								<span
									class={[
										'block text-lg leading-tight font-semibold break-words hyphens-auto',
										everyoneAway(e) && 'text-muted line-through'
									]}
								>
									{e.title}
								</span>
								{#if e.away?.length}
									<span class="block text-sm font-semibold text-warn" data-testid="event-away-note">
										{awayNote(e)}
									</span>
								{/if}
							</button>
						{:else}
							{#if day >= data.today}
								<button
									type="button"
									class="flex min-h-16 grow flex-col items-center justify-center gap-1 rounded-md text-subtle active:bg-raised"
									onclick={() => startNew(day)}
									aria-label="Termin am {dayLabel(day, data.today)} eintragen"
									data-testid="day-free"
								>
									<Plus class="size-7" aria-hidden="true" />
									{#if day === data.today}<span class="text-base">noch frei</span>{/if}
								</button>
							{/if}
						{/each}
					</ScrollMore>
				</section>
			{/each}
		</div>
	{:else}
		<div class="grid grid-cols-7 gap-1 px-1 text-center text-lg font-semibold text-muted">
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

{#snippet wasteIcons(day: string, size: 'xs' | 'sm')}
	{#if wasteByDay.has(day)}
		{@render wasteChips(wasteByDay.get(day) ?? [], size)}
	{/if}
{/snippet}

{#snippet wasteChips(list: typeof data.pickups, size: 'xs' | 'sm')}
	<span
		class={size === 'sm'
			? 'mb-2 flex min-w-0 flex-wrap gap-1'
			: 'flex min-w-0 items-center gap-1 rounded-full border border-line-strong bg-raised px-1.5 text-sm leading-5 font-semibold'}
		role="img"
		aria-label="Müllabfuhr: {list.map(pickupLabel).join(', ')}"
		title="Müllabfuhr: {list.map(pickupLabel).join(', ')}"
		data-testid="waste-icons"
	>
		{#if size === 'sm'}
			{#each list as p (p.type)}<WasteChip pickup={p} {size} />{/each}
		{:else}
			{#each list as p (p.type)}
				<span class="size-2.5 shrink-0 rounded-full {WASTE_TYPES[p.type].dot}"></span>
			{/each}
			<span class="min-w-0 truncate">{list.map(pickupLabel).join(', ')}</span>
		{/if}
	</span>
{/snippet}

{#snippet monthCell(day: string, list: Event[])}
	<button
		type="button"
		class="flex min-h-0 flex-col gap-0.5 overflow-hidden rounded-control border p-1.5 text-left {day ===
		data.today
			? 'border-accent/60 bg-accent-soft'
			: day.slice(0, 7) === month
				? 'border-line bg-surface'
				: 'border-transparent bg-canvas text-subtle'}"
		onclick={() => (openDay = day)}
	>
		<span class="sr-only">
			{dayLabel(day, data.today)}, {list.length === 1 ? '1 Termin' : `${list.length} Termine`}
		</span>
		<span class="flex min-w-0 items-center gap-1.5">
			<span
				class="shrink-0 text-xl leading-6 font-bold tabular-nums {day < data.today &&
				day.slice(0, 7) === month
					? 'text-muted'
					: ''}"
				aria-hidden="true"
			>
				{dayOfMonth(day)}
			</span>
			{@render wasteIcons(day, 'xs')}
			{#if list.length > maxEvents(day)}
				<span
					class="ml-auto shrink-0 rounded-full bg-overlay px-2 text-sm leading-6 font-bold text-fg"
					aria-hidden="true"
				>
					+{list.length - maxEvents(day)}
				</span>
			{/if}
		</span>
		{#if data.off[day]}<DayOff list={data.off[day]} size="xs" />{/if}
		{#each list.slice(0, maxEvents(day)) as e (e.id)}
			<span
				class="flex min-w-0 items-center gap-1.5 text-base leading-tight {past(e)
					? 'text-subtle'
					: ''}"
			>
				<span class="size-3 shrink-0 rounded-full" style="background: {color(e)}"></span>
				<span class={['truncate', everyoneAway(e) && 'line-through']}>{e.title}</span>
			</span>
		{/each}
	</button>
{/snippet}

{#if openDay && !openEvent && !editing}
	<div class="scrim" role="dialog" aria-modal="true" aria-label={dayLabel(openDay, data.today)}>
		<div class="w-[40rem] space-y-4 panel p-8">
			<h2 class="text-2xl font-bold">{dayLabel(openDay, data.today)}</h2>
			{#if data.off[openDay]}<DayOff list={data.off[openDay]} size="md" />{/if}
			{#if wasteByDay.has(openDay)}
				<p class="flex flex-wrap items-center gap-2" data-testid="day-waste">
					<span class="text-lg font-semibold text-warn">Müllabfuhr:</span>
					{#each wasteByDay.get(openDay) ?? [] as p, i (p.type)}
						{#if i > 0}<span class="sr-only">, </span>{/if}
						<WasteChip pickup={p} size="md" />
					{/each}
				</p>
			{/if}
			{#if (byDay.get(openDay) ?? []).length === 0}
				<p class="text-lg text-muted">Keine Termine.</p>
			{/if}
			<div class="max-h-96 space-y-2 overflow-y-auto">
				{#each byDay.get(openDay) ?? [] as e (e.id)}
					<button
						type="button"
						class="flex w-full items-center gap-3 rounded-control border-l-4 bg-raised px-3 py-2 text-left text-lg"
						style="border-left-color: {color(e)}"
						onclick={() => (openId = e.id)}
					>
						<span class="w-28 shrink-0 text-base text-muted">{timeLabel(e, openDay, tz)}</span>
						<span class="grow font-semibold">
							<span class={[everyoneAway(e) && 'text-muted line-through']}>{e.title}</span>
							{#if e.away?.length}<span class="block text-base text-warn">{awayNote(e)}</span>{/if}
						</span>
					</button>
				{/each}
			</div>
			<div class="flex justify-end gap-3">
				<button
					type="button"
					class="btn-secondary min-h-14 px-6 text-xl"
					onclick={() => startNew(openDay!)}
				>
					<Plus class="size-6" aria-hidden="true" />Neuer Termin
				</button>
				<a
					href={href('week', openDay)}
					class="btn-secondary min-h-14 px-6 text-xl"
					onclick={() => (openDay = null)}
				>
					Woche zeigen
				</a>
				<button
					type="button"
					class="btn-primary min-h-14 px-7 text-xl"
					onclick={() => (openDay = null)}
				>
					Schließen
				</button>
			</div>
		</div>
	</div>
{/if}

{#if openEvent && !editing}
	<div class="scrim" role="dialog" aria-modal="true" aria-label="Termin">
		<div
			class="w-[40rem] space-y-4 panel border-t-8 p-8"
			style="border-top-color: {color(openEvent)}"
		>
			<h2 class="text-3xl font-bold">{openEvent.title}</h2>
			<p class="text-xl text-muted">
				{dayLabel(
					openEvent.allDay && openEvent.startDate ? openEvent.startDate : (openDay ?? data.date),
					data.today
				)}
				· {timeLabel(openEvent, openEvent.startDate ?? openDay ?? '', tz)}
			</p>
			{#if openEvent.location}<p class="flex items-center gap-2 text-lg">
					<MapPin class="size-5 text-muted" aria-hidden="true" /><span class="sr-only">Ort:</span>
					{openEvent.location}{#if data.places[openEvent.id]?.km != null}<span
							class="text-muted"
							data-testid="kiosk-place-distance"
						>
							· {distanceLabel(data.places[openEvent.id].km ?? 0)}
						</span>{/if}{#if data.places[openEvent.id]?.far}<span
							class="text-warn"
							data-testid="kiosk-place-far"
						>
							· weit weg – Ort prüfen
						</span>{/if}
				</p>{/if}
			{#if data.places[openEvent.id]}
				<MapView
					points={[
						{
							id: openEvent.id,
							title: openEvent.title,
							lat: data.places[openEvent.id].lat,
							lon: data.places[openEvent.id].lon,
							color: color(openEvent)
						}
					]}
					home={data.home}
					attribution={data.mapAttribution}
					label="Karte: {openEvent.title}"
					class="h-56"
					big
				/>
			{/if}
			{#if openEvent.description}
				<p class="text-lg whitespace-pre-line text-fg">{openEvent.description}</p>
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
						class="btn-secondary min-h-14 px-6 text-xl"
						onclick={() => (editing = 'edit')}
					>
						<Pencil class="size-5" aria-hidden="true" />Ändern
					</button>
					{#if confirmDelete === openEvent.id}
						<p class="w-full text-right text-xl font-semibold" role="alert">
							„{openEvent.title}“ wirklich löschen? Er liegt danach 30 Tage im Papierkorb.
						</p>
						<button
							type="button"
							class="btn-secondary min-h-14 px-6 text-xl"
							onclick={() => (confirmDelete = null)}
						>
							Nein, behalten
						</button>
						<form method="POST" action="?/delete" {@attach enhanced(kioskSubmit(ctx, closeAll))}>
							<input type="hidden" name="id" value={openEvent.id} />
							<button class="btn-danger min-h-14 px-6 text-xl">
								<Trash2 class="size-5" aria-hidden="true" />Ja, löschen
							</button>
						</form>
					{:else}
						<button
							type="button"
							class="btn-danger min-h-14 px-6 text-xl"
							onclick={() => askDelete(openEvent.id, openEvent.title)}
						>
							<Trash2 class="size-5" aria-hidden="true" />Löschen
						</button>
					{/if}
				{/if}
				<button
					type="button"
					class="btn-primary min-h-14 px-7 text-xl"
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
		class="scrim items-start overflow-y-auto p-6"
		role="dialog"
		aria-modal="true"
		aria-label={editing === 'new' ? 'Neuer Termin' : 'Termin ändern'}
	>
		<form
			method="POST"
			action={editing === 'new' ? '?/create' : '?/update'}
			class="w-[52rem] space-y-4 panel p-8"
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
					class="btn-ghost min-h-14 px-6 text-xl"
					onclick={() => (editing = null)}
				>
					Abbrechen
				</button>
				<button class="btn-primary min-h-14 px-7 text-xl"> Speichern </button>
			</div>
		</form>
	</div>
{/if}

<PlaceRecheck active={data.placesSearching} />
