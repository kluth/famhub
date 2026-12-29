<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { DEFAULT_BASKET, TRIP_SCREENS } from '#lib/trip.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const basketText = DEFAULT_BASKET.join('\n');
	const dm = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;
	const PHASE = {
		planned: 'geplant',
		away: 'ihr seid unterwegs',
		welcome: 'heute zurück',
		over: 'vorbei'
	} as const;
</script>

<svelte:head><title>Wir sind verreist · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Wir sind verreist</h1>
<p class="text-sm text-muted">
	Für den Urlaub der ganzen Familie: Aufgaben, Garten, Bringen und Abholen ruhen, Müll- und
	Aufgaben-Mitteilungen bleiben still. Das Tablet verrät nicht, dass ihr weg seid, und Kamera und
	Mikro sind aus. Am Tag vor der Rückkehr kommt der Rückkehr-Korb auf die Einkaufsliste, am
	Rückkehrtag begrüßt euch FamHub mit dem Wichtigsten.
</p>

<FormError {form} />
{#if form && 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}

{#if data.trip}
	<section class="space-y-2 card" aria-labelledby="reise-h" data-testid="trip-current">
		<h2 id="reise-h" class="text-lg font-bold">
			🧳 {dm(data.trip.fromDay)} bis {dm(data.trip.toDay)} · {PHASE[data.trip.phase]}
		</h2>
		<p class="text-sm">
			Tablet: {data.trip.screen === 'off' ? 'schwarz' : 'nur die Uhr'}{data.trip.basket.length
				? ` · Rückkehr-Korb: ${data.trip.basket.join(', ')}`
				: ''}
		</p>
		<p class="text-sm">
			Jemand schaut nach dem Rechten?
			<a class="underline" href="/app/uebergabe">Haussitter-Link erstellen</a>
		</p>
		<form method="POST" action="?/end" {@attach enhanced()}>
			<input type="hidden" name="id" value={data.trip.id} />
			<button class="btn-secondary">
				{data.trip.phase === 'planned' ? 'Reise löschen' : 'Wir sind zurück – Reise beenden'}
			</button>
		</form>
	</section>
{:else}
	<form method="POST" action="?/start" class="grid gap-3 card sm:grid-cols-2" {@attach enhanced()}>
		<div>
			<label class="label" for="t-from">Abreise</label>
			<input class="input" id="t-from" name="from" type="date" min={data.today} required />
		</div>
		<div>
			<label class="label" for="t-to">Rückkehr</label>
			<input class="input" id="t-to" name="to" type="date" min={data.today} required />
		</div>
		<fieldset class="sm:col-span-2">
			<legend class="label">Das Tablet zeigt währenddessen</legend>
			{#each Object.entries(TRIP_SCREENS) as [key, label] (key)}
				<label class="flex items-center gap-2">
					<input type="radio" name="screen" value={key} checked={key === 'neutral'} />
					{label}
				</label>
			{/each}
		</fieldset>
		<div class="sm:col-span-2">
			<label class="label" for="t-basket">Rückkehr-Korb (eine Zeile je Artikel)</label>
			<textarea class="input" id="t-basket" name="basket" rows="4" value={basketText}></textarea>
		</div>
		<div class="sm:col-span-2">
			<button class="btn-primary">Reise eintragen</button>
		</div>
	</form>
{/if}
