<script lang="ts">
	import MapPin from '@lucide/svelte/icons/map-pin';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Lock from '@lucide/svelte/icons/lock';
	import Avatar from './Avatar.svelte';
	import { eventColor, eventMemberIds, timeLabel, type ViewEvent } from '#lib/calendar/view.js';

	let {
		event,
		day,
		timezone,
		members,
		href,
		onclick,
		large = false
	}: {
		event: ViewEvent & { location?: string | null; pending?: boolean; onlyFor?: string | null };
		day: string;
		timezone: string;
		members: { id: string; displayName: string; avatar: string; color: string }[];
		href?: string;
		onclick?: () => void;
		large?: boolean;
	} = $props();

	const color = $derived(eventColor(event, members));
	const people = $derived(
		eventMemberIds(event)
			.map((id) => members.find((m) => m.id === id))
			.filter((m) => m !== undefined)
	);
	const classes = $derived(
		`flex min-h-12 w-full items-center gap-3 rounded-control border border-l-4 border-line bg-raised py-2 pr-3 pl-3 text-left transition-colors ${large ? 'text-lg' : ''}`
	);
</script>

{#snippet content()}
	<span class="w-24 shrink-0 text-sm text-muted tabular-nums {large ? 'text-base' : ''}">
		{timeLabel(event, day, timezone)}
	</span>
	<span class="min-w-0 grow">
		<span class="block font-bold break-words hyphens-auto">{event.title}</span>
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
			<Avatar member={m} size="sm" />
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
