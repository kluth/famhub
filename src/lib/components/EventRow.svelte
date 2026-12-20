<script lang="ts">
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
		event: ViewEvent & { location?: string | null; pending?: boolean };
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
		`flex w-full items-center gap-3 rounded-xl border-l-4 bg-white py-2 pr-3 pl-3 text-left ring-1 ring-stone-200 ${large ? 'text-lg' : ''}`
	);
</script>

{#snippet content()}
	<span class="w-24 shrink-0 text-sm text-stone-500 tabular-nums {large ? 'text-base' : ''}">
		{timeLabel(event, day, timezone)}
	</span>
	<span class="min-w-0 grow">
		<span class="block truncate font-medium">{event.title}</span>
		{#if event.location}
			<span class="block truncate text-xs text-stone-500">📍 {event.location}</span>
		{/if}
	</span>
	{#if event.pending}
		<span class="text-xs text-stone-400" title="Wird mit Google abgeglichen">⏳</span>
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
		class="{classes} hover:bg-stone-50"
		style="border-left-color: {color}"
		data-testid="event"
	>
		{@render content()}
	</a>
{:else if onclick}
	<button
		type="button"
		class="{classes} active:bg-stone-50"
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
