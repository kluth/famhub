<script lang="ts">
	import { untrack } from 'svelte';
	import Avatar from './Avatar.svelte';

	export type EventFormValues = {
		title: string;
		date: string;
		allDay: boolean;
		startTime: string;
		endTime: string;
		endDate: string;
		calendarId: string;
		memberIds: string[];
		location: string;
		description: string;
	};

	let {
		calendars,
		members,
		initial,
		lockCalendar = false,
		large = false
	}: {
		calendars: { id: string; name: string; color: string; isDefault: boolean }[];
		members: { id: string; displayName: string; avatar: string; color: string }[];
		initial: EventFormValues;
		/** Beim Bearbeiten kann der Kalender nicht gewechselt werden */
		lockCalendar?: boolean;
		large?: boolean;
	} = $props();

	// Startwerte nur einmal übernehmen
	const start = untrack(() => initial);
	let allDay = $state(start.allDay);
	let date = $state(start.date);
	let endDate = $state(start.endDate || start.date);

	const input = $derived(large ? 'input rounded-card px-4 py-3 text-xl' : 'input');
	const lockedCalendar = $derived(calendars.find((c) => c.id === start.calendarId));
</script>

<label class="block">
	<span class="label">Was?</span>
	<input
		class={input}
		name="title"
		value={start.title}
		maxlength="120"
		required
		placeholder="z. B. Turnen, Zahnarzt, Oma kommt"
	/>
</label>

<div class="grid gap-3 {large ? 'grid-cols-4' : 'grid-cols-2 sm:grid-cols-4'}">
	<label class="block">
		<span class="label">{allDay ? 'Von' : 'Datum'}</span>
		<input
			class={input}
			type="date"
			name="date"
			bind:value={date}
			required
			onchange={() => {
				if (endDate < date) endDate = date;
			}}
		/>
	</label>
	{#if allDay}
		<label class="block">
			<span class="label">Bis</span>
			<input class={input} type="date" name="endDate" bind:value={endDate} min={date} />
		</label>
	{:else}
		<label class="block">
			<span class="label">Beginn</span>
			<input class={input} type="time" name="startTime" value={start.startTime} required />
		</label>
		<label class="block">
			<span class="label">Ende</span>
			<input class={input} type="time" name="endTime" value={start.endTime} />
		</label>
	{/if}
	<label class="flex items-end gap-2 pb-2">
		<input
			type="checkbox"
			name="allDay"
			bind:checked={allDay}
			class="rounded {large ? 'size-7' : 'size-5'}"
		/>
		<span class={large ? 'text-xl' : ''}>Ganztägig</span>
	</label>
</div>

<fieldset>
	<legend class="label">Wer ist dabei?</legend>
	<div class="flex flex-wrap gap-2">
		{#each members as m (m.id)}
			<label
				class="flex cursor-pointer items-center gap-2 rounded-full border border-line py-1 pr-3 pl-1 focus-within-ring has-checked:border-accent has-checked:bg-accent-soft"
			>
				<input
					type="checkbox"
					name="memberIds"
					value={m.id}
					checked={start.memberIds.includes(m.id)}
					class="sr-only"
				/>
				<Avatar member={m} size={large ? 'md' : 'sm'} />
				<span class={large ? 'text-lg' : 'text-sm'}>{m.displayName}</span>
			</label>
		{/each}
	</div>
</fieldset>

{#if lockCalendar}
	<input type="hidden" name="calendarId" value={start.calendarId} />
	{#if lockedCalendar}
		<p class="text-sm text-muted">
			Kalender: <span style="color: {lockedCalendar.color}">●</span>
			{lockedCalendar.name}
		</p>
	{/if}
{:else if calendars.length > 1}
	<label class="block">
		<span class="label">Kalender</span>
		<select class={input} name="calendarId">
			{#each calendars as c (c.id)}
				<option value={c.id} selected={c.id === start.calendarId}>{c.name}</option>
			{/each}
		</select>
	</label>
{:else}
	<input type="hidden" name="calendarId" value={calendars[0]?.id ?? ''} />
{/if}

{#if !large}
	<label class="block">
		<span class="label">Ort (optional)</span>
		<input class={input} name="location" value={start.location} maxlength="300" />
	</label>
	<label class="block">
		<span class="label">Notiz (optional)</span>
		<textarea class={input} name="description" rows="2" maxlength="4000"
			>{start.description}</textarea
		>
	</label>
{:else}
	<input type="hidden" name="location" value={start.location} />
	<input type="hidden" name="description" value={start.description} />
{/if}
