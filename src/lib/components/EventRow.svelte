<script lang="ts">
	import MapPin from '@lucide/svelte/icons/map-pin';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Lock from '@lucide/svelte/icons/lock';
	import Avatar from './Avatar.svelte';
	import {
		eventColor,
		eventMemberIds,
		everyoneAway,
		timeLabel,
		type ViewEvent
	} from '#lib/calendar/view.js';

	let {
		event,
		day,
		timezone,
		members,
		href,
		onclick,
		large = false,
		now
	}: {
		event: ViewEvent & { location?: string | null; pending?: boolean; onlyFor?: string | null };
		day: string;
		timezone: string;
		members: { id: string; displayName: string; avatar: string; color: string }[];
		href?: string;
		onclick?: () => void;
		large?: boolean;
		/** Mit Uhrzeit: vorbei (gedämpft) und „läuft“ (markiert) unterscheiden */
		now?: Date;
	} = $props();

	const color = $derived(eventColor(event, members));
	const off = $derived(everyoneAway(event));
	const awayNames = $derived(
		(event.away ?? []).map((id) => members.find((m) => m.id === id)?.displayName).filter(Boolean)
	);
	const people = $derived(
		eventMemberIds(event)
			.map((id) => members.find((m) => m.id === id))
			.filter((m) => m !== undefined)
	);
	const state = $derived(
		!now || event.allDay
			? 'later'
			: event.endAt <= now
				? 'past'
				: event.startAt <= now
					? 'running'
					: 'later'
	);
	// Uhrzeit zweizeilig: Beginn groß, Ende darunter – so bleibt dem Titel die ganze Breite
	const time = $derived.by(() => {
		const label = timeLabel(event, day, timezone);
		const dash = label.indexOf('–');
		return dash > 0 ? { start: label.slice(0, dash), end: label.slice(dash) } : { start: label };
	});
	const classes = $derived(
		`flex min-h-14 w-full items-center gap-3 rounded-control border border-l-4 py-2 pr-3 pl-3 text-left transition-colors ${
			state === 'running' ? 'border-accent/60 bg-accent-soft' : 'border-line bg-raised'
		} ${large ? 'text-lg' : ''}`
	);
</script>

{#snippet content()}
	<span
		class="flex w-14 shrink-0 flex-col leading-tight tabular-nums {large
			? 'w-20 text-lg'
			: ''} {state === 'past' ? 'text-subtle' : 'text-fg'}"
	>
		<span class="font-bold {time.end ? '' : 'text-xs font-semibold text-muted'}">
			{time.start}
		</span>{#if time.end}<span class="text-xs text-muted">{time.end}</span>{/if}
	</span>
	<span class="min-w-0 grow">
		{#if state !== 'later'}
			<span
				class="block text-xs font-bold tracking-wide uppercase {state === 'running'
					? 'text-accent'
					: 'text-subtle'}"
			>
				{state === 'running' ? 'Läuft gerade' : 'Vorbei'}
			</span>
		{/if}
		<span
			class="block font-bold break-words hyphens-auto {state === 'past'
				? 'font-semibold text-muted'
				: ''} {off ? 'text-muted line-through' : ''}"
		>
			{event.title}
		</span>
		{#if awayNames.length}
			<span class="block text-xs font-semibold text-warn" data-testid="event-away-note">
				{off ? 'Fällt aus' : `${awayNames.join(', ')} fällt aus`}
			</span>
		{/if}
		{#if event.location}
			<span class="flex items-start gap-1 text-xs break-words hyphens-auto text-muted">
				<MapPin class="size-3 shrink-0" aria-hidden="true" /><span class="sr-only">Ort:</span>
				{event.location}
			</span>
		{/if}
	</span>
	{#if event.onlyFor}
		<span class="text-subtle" title="Nur für dich sichtbar – nicht am Tablet">
			<Lock class="size-3.5" aria-hidden="true" /><span class="sr-only">
				Nur für dich sichtbar
			</span>
		</span>
	{/if}
	{#if event.pending}
		<span class="text-subtle" title="Wird mit Google abgeglichen">
			<RefreshCw class="size-3.5" aria-hidden="true" /><span class="sr-only">
				Wird mit Google abgeglichen
			</span>
		</span>
	{/if}
	<span class="flex shrink-0 -space-x-2">
		{#each people as m (m.id)}
			<span class={[event.away?.includes(m.id) && 'opacity-35 grayscale']}>
				<Avatar member={m} size="sm" />
			</span>
		{/each}
	</span>
{/snippet}

{#if href}
	<a
		{href}
		class="{classes} hover:bg-overlay"
		style="border-left-color: {color}"
		data-testid="event"
	>
		{@render content()}
	</a>
{:else if onclick}
	<button
		type="button"
		class="{classes} active:bg-overlay"
		style="border-left-color: {color}"
		{onclick}
		data-testid="event"
	>
		{@render content()}
	</button>
{:else}
	<div class={classes} style="border-left-color: {color}" data-testid="event">
		{@render content()}
	</div>
{/if}
