<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import SecretPicker from '#lib/components/SecretPicker.svelte';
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
<p class="text-sm text-muted">
	Geburtstage und Countdowns erscheinen am Tablet („Noch 5× schlafen“). Am Vorabend gibt es eine
	Mitteilung. Geburtstage der Familie trägst du im <a
		class="font-semibold text-accent"
		href="/app/members"
	>
		Profil
	</a> ein.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

<section class="card p-0" aria-label="Demnächst">
	{#if data.days.length === 0}
		<div class="space-y-1 p-4">
			<p class="font-semibold">Noch nichts eingetragen.</p>
			<p class="hint text-sm text-muted">
				Urlaub, Einschulung oder Omas Geburtstag – das Tablet zählt die Tage mit.
			</p>
			{#if isParent}
				<a href="#title" class="inline-flex min-h-11 items-center font-bold text-accent">
					Ersten Tag eintragen
				</a>
			{/if}
		</div>
	{:else}
		<ul class="divide-y divide-line">
			{#each data.days as day (day.key)}
				<li class="flex items-center gap-4 p-4" data-testid="special-day">
					<span class="text-3xl" aria-hidden="true">{day.icon}</span>
					<span class="min-w-0 grow">
						<span class="block font-semibold break-words">{specialTitle(day)}</span>
						<span class="block text-sm text-muted">
							{longDate(day.on)} · {when(day.days)}{day.kind !== 'birthday' || !day.memberId
								? ` · ${KIND_LABELS[day.kind]}`
								: ''}
						</span>
					</span>
					{#if isParent && day.key.startsWith('countdown:')}
						<form
							method="POST"
							action="?/remove"
							class="shrink-0"
							{@attach enhanced(({ cancel }) => {
								if (!confirm(`„${day.title}“ löschen?`)) cancel();
							})}
						>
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
			<h2 class="text-lg font-bold">Neu</h2>
			<div>
				<label class="label" for="title">Was?</label>
				<input
					class="input"
					id="title"
					name="title"
					required
					maxlength="40"
					autocomplete="off"
					autocapitalize="sentences"
					enterkeyhint="next"
					placeholder="z. B. Urlaub in Italien, Omas Geburtstag"
				/>
			</div>
			<fieldset>
				<legend class="label">Art</legend>
				<div class="flex flex-wrap gap-2">
					{#each Object.entries(KIND_LABELS) as [value, label] (value)}
						<label class="chip">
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
					<p class="mt-1 text-sm text-muted">
						Mit dem richtigen Jahr zeigt FamHub das Alter bzw. den wievielten Jahrestag.
					</p>
				{/if}
			</div>
			<fieldset>
				<legend class="label">Bild</legend>
				<div class="flex flex-wrap gap-2">
					{#each COUNTDOWN_ICONS as option (option)}
						<label
							class="flex size-12 cursor-pointer items-center justify-center rounded-control border border-line text-2xl focus-within-ring has-checked:border-accent has-checked:bg-accent-soft"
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
			<SecretPicker members={data.members} me={data.me} />
			<button class="btn-primary w-full sm:w-auto">Speichern</button>
		</form>
	</section>
{/if}
