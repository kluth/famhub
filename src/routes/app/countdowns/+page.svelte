<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import {
		COUNTDOWN_ICONS,
		KIND_LABELS,
		specialTitle,
		type SpecialKind
	} from '#lib/special-days.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');

	let icon = $state('🏖️');
	let kind = $state<SpecialKind>('once');

	const dateFmt = new Intl.DateTimeFormat('de-DE', {
		weekday: 'short',
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});

	function when(days: number) {
		if (days === 0) return 'heute 🎉';
		if (days === 1) return 'morgen';
		if (days < 60) return `in ${days} Tagen`;
		return `in ${Math.round(days / 30.4)} Monaten`;
	}

	function longDate(date: string) {
		return dateFmt.format(new Date(`${date}T00:00:00Z`));
	}
</script>

<svelte:head><title>Besondere Tage · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Besondere Tage</h1>
<p class="text-sm text-stone-600">
	Geburtstage und Countdowns erscheinen am Tablet („Noch 5× schlafen“). Am Vorabend gibt es eine
	Mitteilung. Geburtstage der Familie trägst du im <a
		class="font-semibold text-teal-700"
		href="/app/members"
	>
		Profil
	</a> ein.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success">{form.saved}</p>
{/if}

<section class="card p-0" aria-label="Demnächst">
	{#if data.days.length === 0}
		<p class="p-4 text-sm text-stone-500">Noch nichts eingetragen.</p>
	{:else}
		<ul class="divide-y divide-stone-100">
			{#each data.days as day (day.key)}
				<li class="flex items-center gap-4 p-4" data-testid="special-day">
					<span class="text-3xl" aria-hidden="true">{day.icon}</span>
					<span class="grow">
						<span class="block font-semibold">{specialTitle(day)}</span>
						<span class="block text-sm text-stone-500">
							{longDate(day.on)} · {when(day.days)}{day.kind !== 'birthday' || !day.memberId
								? ` · ${KIND_LABELS[day.kind]}`
								: ''}
						</span>
					</span>
					{#if isParent && day.key.startsWith('countdown:')}
						<form method="POST" action="?/remove" {@attach enhanced()}>
							<input type="hidden" name="id" value={day.key.slice('countdown:'.length)} />
							<button class="btn-secondary" aria-label="{day.title} löschen">Löschen</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>

{#if isParent}
	<section class="card">
		<form method="POST" action="?/create" {@attach enhanced()} class="space-y-4">
			<h2 class="text-lg font-semibold">Neu</h2>
			<div>
				<label class="label" for="title">Was?</label>
				<input
					class="input"
					id="title"
					name="title"
					required
					maxlength="40"
					placeholder="z. B. Urlaub in Italien, Omas Geburtstag"
				/>
			</div>
			<fieldset>
				<legend class="label">Art</legend>
				<div class="flex flex-wrap gap-2">
					{#each Object.entries(KIND_LABELS) as [value, label] (value)}
						<label
							class="cursor-pointer rounded-full px-4 py-2 text-sm font-medium ring-1 ring-stone-300 has-checked:bg-teal-700 has-checked:text-white has-checked:ring-teal-700"
						>
							<input type="radio" class="sr-only" name="kind" {value} bind:group={kind} />
							{label}
						</label>
					{/each}
				</div>
			</fieldset>
			<div>
				<label class="label" for="date">
					{kind === 'birthday' ? 'Geburtsdatum' : kind === 'yearly' ? 'Erstes Datum' : 'Datum'}
				</label>
				<input class="input max-w-xs" id="date" name="date" type="date" required />
				{#if kind !== 'once'}
					<p class="mt-1 text-sm text-stone-500">
						Mit dem richtigen Jahr zeigt FamHub das Alter bzw. den wievielten Jahrestag.
					</p>
				{/if}
			</div>
			<fieldset>
				<legend class="label">Bild</legend>
				<div class="flex flex-wrap gap-2">
					{#each COUNTDOWN_ICONS as option (option)}
						<label
							class="flex size-12 cursor-pointer items-center justify-center rounded-xl text-2xl ring-1 ring-stone-200 has-checked:bg-teal-100 has-checked:ring-2 has-checked:ring-teal-700"
						>
							<input
								type="radio"
								class="sr-only"
								name="icon"
								value={option}
								bind:group={icon}
								aria-label={option}
							/>
							{option}
						</label>
					{/each}
				</div>
			</fieldset>
			<button class="btn-primary">Speichern</button>
		</form>
	</section>
{/if}
