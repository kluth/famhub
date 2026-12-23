<script lang="ts">
	import { untrack } from 'svelte';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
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
		large = false,
		error = null
	}: {
		calendars: { id: string; name: string; color: string; isDefault: boolean }[];
		members: { id: string; displayName: string; avatar: string; color: string }[];
		initial: EventFormValues;
		/** Beim Bearbeiten kann der Kalender nicht gewechselt werden */
		lockCalendar?: boolean;
		large?: boolean;
		/** Antwort des Servers nach einem Fehler: die Meldung erscheint am betroffenen Feld */
		error?: { error?: string; field?: string } | null;
	} = $props();

	const uid = $props.id();

	// Startwerte nur einmal übernehmen
	const start = untrack(() => initial);
	let allDay = $state(start.allDay);
	let date = $state(start.date);
	let endDate = $state(start.endDate || start.date);

	const input = $derived(large ? 'input rounded-card px-4 py-3 text-xl' : 'input');

	/**
	 * Fehler stehen als Text direkt am Feld (statt der Browser-Sprechblase): beim Absenden für alle
	 * Pflichtfelder, danach sofort beim Korrigieren.
	 */
	const MESSAGES: Record<string, string> = {
		title: 'Bitte eintragen, worum es geht – z. B. „Turnen“.',
		date: 'Bitte ein Datum wählen.',
		startTime: 'Bitte eine Uhrzeit wählen – oder „Ganztägig“ ankreuzen.',
		endDate: 'Das Ende liegt vor dem Beginn.'
	};
	let errors = $state<Record<string, string>>({});
	let focusPending = false;
	$effect(() => {
		const field = error?.field;
		const message = error?.error;
		if (field && message) untrack(() => (errors = { ...errors, [field]: message }));
	});

	function invalid(e: Event) {
		const el = e.currentTarget as HTMLInputElement;
		e.preventDefault();
		errors = { ...errors, [el.name]: MESSAGES[el.name] ?? el.validationMessage };
		// Nur das erste ungültige Feld bekommt den Fokus
		if (!focusPending) {
			focusPending = true;
			el.focus();
			queueMicrotask(() => (focusPending = false));
		}
	}
	function recheck(e: Event) {
		const el = e.currentTarget as HTMLInputElement;
		if (!errors[el.name]) return;
		if (el.checkValidity()) {
			const rest = { ...errors };
			delete rest[el.name];
			errors = rest;
		}
	}
	const described = (name: string) => (errors[name] ? `${uid}-${name}-error` : undefined);
	const lockedCalendar = $derived(calendars.find((c) => c.id === start.calendarId));
</script>

{#snippet fieldError(name: string)}
	{#if errors[name]}
		<span
			id="{uid}-{name}-error"
			class="mt-1.5 flex items-start gap-1.5 font-semibold text-danger {large
				? 'text-lg'
				: 'text-sm'}"
			data-testid="field-error"
		>
			<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{errors[name]}
		</span>
	{/if}
{/snippet}

<label class="block">
	<span class="label">Was?</span>
	<input
		class={input}
		name="title"
		value={start.title}
		maxlength="120"
		required
		autocomplete="off"
		autocapitalize="sentences"
		enterkeyhint="next"
		placeholder="z. B. Turnen, Zahnarzt, Oma kommt"
		aria-invalid={errors.title ? 'true' : undefined}
		aria-describedby={described('title')}
		oninvalid={invalid}
		oninput={recheck}
	/>
	{@render fieldError('title')}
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
			aria-invalid={errors.date ? 'true' : undefined}
			aria-describedby={described('date')}
			oninvalid={invalid}
			oninput={recheck}
			onchange={(e) => {
				if (endDate < date) endDate = date;
				recheck(e);
			}}
		/>
		{@render fieldError('date')}
	</label>
	{#if allDay}
		<label class="block">
			<span class="label">Bis</span>
			<input
				class={input}
				type="date"
				name="endDate"
				bind:value={endDate}
				min={date}
				aria-invalid={errors.endDate ? 'true' : undefined}
				aria-describedby={described('endDate')}
				oninvalid={invalid}
				onchange={recheck}
			/>
			{@render fieldError('endDate')}
		</label>
	{:else}
		<label class="block">
			<span class="label">Beginn</span>
			<input
				class={input}
				type="time"
				name="startTime"
				value={start.startTime}
				required
				aria-invalid={errors.startTime ? 'true' : undefined}
				aria-describedby={described('startTime')}
				oninvalid={invalid}
				oninput={recheck}
				onchange={recheck}
			/>
			{@render fieldError('startTime')}
		</label>
		<label class="block">
			<span class="label">Ende</span>
			<input class={input} type="time" name="endTime" value={start.endTime} />
		</label>
	{/if}
	<label class="flex min-h-11 cursor-pointer items-center gap-2 self-end">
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
		<input
			class={input}
			name="location"
			value={start.location}
			maxlength="300"
			autocomplete="off"
			enterkeyhint="next"
			placeholder="z. B. Turnhalle"
		/>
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
