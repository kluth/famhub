<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	// svelte-ignore state_referenced_locally
	let rsvp = $state(data.guest.rsvp === 'open' ? 'yes' : data.guest.rsvp);
</script>

<svelte:head>
	<title>Einladung · {data.party.title}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="mx-auto max-w-xl space-y-4 p-4">
	<h1 class="text-2xl font-bold">🎉 {data.party.title}</h1>
	<p class="card" data-testid="invite-when">
		{data.party.when}{data.party.startTime ? `, ${data.party.startTime}` : ''}{data.party.endTime
			? `–${data.party.endTime} Uhr`
			: data.party.startTime
				? ' Uhr'
				: ''}{data.party.place ? ` · ${data.party.place}` : ''}
	</p>
	<p class="text-muted">
		{data.family} freut sich auf <strong>{data.guest.name}</strong>. Bitte kurz zu- oder absagen –
		die Angaben sehen nur die Gastgeber, eine Woche nach dem Fest werden sie gelöscht.
	</p>
	<FormError {form} />
	{#if form && 'answered' in form}
		<p class="alert-success" role="status">
			Danke! {form.answered === 'no'
				? 'Schade – die Absage ist angekommen.'
				: 'Die Antwort ist angekommen.'}
		</p>
	{/if}
	<form
		method="POST"
		action="?/answer"
		class="space-y-3 card"
		{@attach enhanced(
			() =>
				async ({ update }) =>
					update({ reset: false })
		)}
	>
		<fieldset class="flex flex-wrap gap-4">
			<legend class="label">Kommt {data.guest.name}?</legend>
			<label class="flex items-center gap-2">
				<input type="radio" name="rsvp" value="yes" bind:group={rsvp} /> Ja
			</label>
			<label class="flex items-center gap-2">
				<input type="radio" name="rsvp" value="maybe" bind:group={rsvp} /> Vielleicht
			</label>
			<label class="flex items-center gap-2">
				<input type="radio" name="rsvp" value="no" bind:group={rsvp} /> Nein
			</label>
		</fieldset>
		{#if rsvp !== 'no'}
			<div>
				<label class="label" for="inv-allergies">
					Allergien oder was {data.guest.name} nicht essen darf
				</label>
				<input
					class="input"
					id="inv-allergies"
					name="allergies"
					maxlength="120"
					value={data.guest.allergies ?? ''}
				/>
			</div>
			<div class="grid gap-3 sm:grid-cols-2">
				<div>
					<label class="label" for="inv-pickup">Wer holt ab?</label>
					<input
						class="input"
						id="inv-pickup"
						name="pickupBy"
						maxlength="120"
						value={data.guest.pickupBy ?? ''}
					/>
				</div>
				<div>
					<label class="label" for="inv-pickup-at">Um wie viel Uhr?</label>
					<input
						class="input"
						id="inv-pickup-at"
						name="pickupAt"
						type="time"
						value={data.guest.pickupAt ?? ''}
					/>
				</div>
			</div>
		{/if}
		<div>
			<label class="label" for="inv-contact">Telefon für Notfälle (optional)</label>
			<input
				class="input"
				id="inv-contact"
				name="contact"
				maxlength="120"
				inputmode="tel"
				value={data.guest.contact ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="inv-note">Nachricht (optional)</label>
			<input class="input" id="inv-note" name="note" maxlength="300" />
		</div>
		<button class="btn-primary">Antwort senden</button>
	</form>
</main>
