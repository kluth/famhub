<script lang="ts">
	import { untrack } from 'svelte';
	import { CHORE_ICONS, CHORE_TEMPLATES, POINT_PRESETS } from '#lib/chores/icons.js';
	import { WEEKDAYS, type Assignment, type Recurrence } from '#lib/chores/schedule.js';
	import Avatar from './Avatar.svelte';

	type Initial = {
		title: string;
		icon: string;
		points: number;
		recurrence: Recurrence;
		weekdays: number[];
		assignment: Assignment;
		assigneeIds: string[];
	};

	let {
		members,
		initial
	}: {
		members: { id: string; displayName: string; avatar: string; color: string; role: string }[];
		initial?: Initial;
	} = $props();

	// Startwerte bewusst nur einmal übernehmen (Formular)
	const start: Initial = untrack(() => initial) ?? {
		title: '',
		icon: '🛏️',
		points: 5,
		recurrence: 'daily',
		weekdays: [1, 2, 3, 4, 5],
		assignment: 'each',
		assigneeIds: untrack(() => members)
			.filter((m) => m.role === 'child')
			.map((m) => m.id)
	};

	let title = $state(start.title);
	let icon = $state(start.icon);
	let points = $state(start.points);
	let recurrence = $state<Recurrence>(start.recurrence);
	let assignment = $state<Assignment>(start.assignment);

	const recurrences: { value: Recurrence; label: string }[] = [
		{ value: 'daily', label: 'Täglich' },
		{ value: 'weekdays', label: 'An Wochentagen' },
		{ value: 'weekly', label: 'Einmal pro Woche' },
		{ value: 'once', label: 'Einmalig' }
	];
	const assignments: { value: Assignment; label: string; hint: string }[] = [
		{ value: 'each', label: 'Jeder für sich', hint: 'Alle Ausgewählten erledigen es selbst' },
		{ value: 'rotating', label: 'Reihum', hint: 'Abwechselnd, immer einer ist dran' },
		{ value: 'anyone', label: 'Wer zuerst kommt', hint: 'Einer erledigt es für alle' }
	];

	const chip =
		'rounded-full px-3 py-1.5 text-sm ring-1 ring-stone-200 has-checked:bg-teal-700 has-checked:text-white has-checked:ring-teal-700';
</script>

{#if !initial}
	<div>
		<p class="label">Vorlagen</p>
		<div class="flex flex-wrap gap-2">
			{#each CHORE_TEMPLATES as t (t.title)}
				<button
					type="button"
					class="rounded-full bg-stone-50 px-3 py-1 text-sm ring-1 ring-stone-200 hover:bg-teal-50"
					onclick={() => {
						title = t.title;
						icon = t.icon;
					}}
				>
					{t.icon}
					{t.title}
				</button>
			{/each}
		</div>
	</div>
{/if}

<label class="block">
	<span class="label">Aufgabe</span>
	<input class="input" name="title" bind:value={title} maxlength="60" required />
</label>

<fieldset>
	<legend class="label">Bild (für Kinder, die noch nicht lesen)</legend>
	<div class="flex flex-wrap gap-1.5">
		{#each CHORE_ICONS as i (i)}
			<label
				class="flex size-11 items-center justify-center rounded-xl text-2xl ring-1 ring-stone-200 has-checked:bg-teal-50 has-checked:ring-2 has-checked:ring-teal-600"
			>
				<input type="radio" name="icon" value={i} bind:group={icon} class="sr-only" />
				{i}
			</label>
		{/each}
	</div>
</fieldset>

<fieldset>
	<legend class="label">Punkte</legend>
	<div class="flex flex-wrap items-center gap-2">
		{#each POINT_PRESETS as p (p)}
			<button
				type="button"
				class="rounded-full px-3 py-1.5 text-sm ring-1 {points === p
					? 'bg-amber-400 ring-amber-500'
					: 'ring-stone-200'}"
				onclick={() => (points = p)}
			>
				⭐ {p}
			</button>
		{/each}
		<input
			class="input w-24"
			type="number"
			name="points"
			min="0"
			max="1000"
			bind:value={points}
			aria-label="Punkte"
		/>
	</div>
</fieldset>

<fieldset>
	<legend class="label">Wie oft?</legend>
	<div class="flex flex-wrap gap-2">
		{#each recurrences as r (r.value)}
			<label class={chip}>
				<input
					type="radio"
					name="recurrence"
					value={r.value}
					bind:group={recurrence}
					class="sr-only"
				/>
				{r.label}
			</label>
		{/each}
	</div>
	{#if recurrence === 'weekdays'}
		<div class="mt-3 flex flex-wrap gap-2" role="group" aria-label="Wochentage">
			{#each WEEKDAYS as d (d.value)}
				<label class={chip} title={d.long}>
					<input
						type="checkbox"
						name="weekdays"
						value={d.value}
						checked={start.weekdays.includes(d.value)}
						class="sr-only"
					/>
					{d.short}
				</label>
			{/each}
		</div>
	{/if}
</fieldset>

<fieldset>
	<legend class="label">Wer?</legend>
	<div class="flex flex-wrap gap-2">
		{#each members as m (m.id)}
			<label
				class="flex items-center gap-2 rounded-full py-1 pr-3 pl-1 ring-1 ring-stone-200 has-checked:bg-teal-50 has-checked:ring-2 has-checked:ring-teal-600"
			>
				<input
					type="checkbox"
					name="assigneeIds"
					value={m.id}
					checked={start.assigneeIds.includes(m.id)}
					class="sr-only"
				/>
				<Avatar member={m} size="sm" />
				<span class="text-sm">{m.displayName}</span>
			</label>
		{/each}
	</div>
	<div class="mt-3 grid gap-2 sm:grid-cols-3">
		{#each assignments as a (a.value)}
			<label
				class="rounded-xl p-3 ring-1 ring-stone-200 has-checked:bg-teal-50 has-checked:ring-2 has-checked:ring-teal-600"
			>
				<input
					type="radio"
					name="assignment"
					value={a.value}
					bind:group={assignment}
					class="sr-only"
				/>
				<span class="block text-sm font-semibold">{a.label}</span>
				<span class="block text-xs text-stone-500">{a.hint}</span>
			</label>
		{/each}
	</div>
	{#if assignment === 'anyone'}
		<p class="mt-2 text-xs text-stone-500">Niemand ausgewählt = alle dürfen.</p>
	{/if}
</fieldset>
