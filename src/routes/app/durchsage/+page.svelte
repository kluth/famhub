<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let text = $state('');
	const keep =
		() =>
		async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
			update({ reset: false });
</script>

<svelte:head><title>Durchsage · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">📣 Durchsage</h1>
<p class="hint text-muted">Das Tablet sagt es laut an und zeigt es groß – wie eine Sprechanlage.</p>

<FormError {form} />
{#if form && 'sent' in form}
	<p class="alert-success" role="status">{form.sent}</p>
{/if}

<section class="space-y-3 card" aria-labelledby="say-h">
	<h2 id="say-h" class="text-lg font-bold">Was soll durchgesagt werden?</h2>
	<div class="flex flex-wrap gap-2" data-testid="announce-presets">
		{#each data.presets as p (p)}
			<button type="button" class="btn-secondary" onclick={() => (text = p)}>{p}</button>
		{/each}
	</div>
	<form method="POST" action="?/send" class="space-y-3" {@attach enhanced(keep)}>
		<div>
			<label class="label" for="a-text">Text</label>
			<input class="input" id="a-text" name="text" maxlength="140" bind:value={text} />
		</div>
		{#if data.tablets.length > 1}
			<div>
				<label class="label" for="a-device">Auf welchem Tablet?</label>
				<select class="input" id="a-device" name="deviceId">
					<option value="">Auf allen</option>
					{#each data.tablets as t (t.id)}
						<option value={t.id}>{t.name}</option>
					{/each}
				</select>
			</div>
		{/if}
		<label class="flex items-center gap-2">
			<input type="checkbox" name="gong" checked />
			Gong vorher
		</label>
		<button class="btn-primary" data-testid="announce-send">📣 Durchsagen</button>
	</form>
</section>

<section class="space-y-2 card" aria-labelledby="candle-h" data-testid="candles">
	<h2 id="candle-h" class="text-lg font-bold">🕯️ Kerzen-Wächter</h2>
	{#if data.candlesSince}
		<p>Kerzen brennen seit {data.candlesSince} Uhr.</p>
		<form method="POST" action="?/candlesOff" {@attach enhanced()}>
			<button class="btn-primary" data-testid="candles-off">Kerzen sind aus</button>
		</form>
	{:else}
		<p class="text-muted">
			Zündet ihr Kerzen an, schaltet den Wächter ein – auch per Sprache: „Kerzen an“. Sieht das
			Tablet 10 Minuten niemanden, oder ist es halb zehn, fragen eure Handys nach.
		</p>
		<form method="POST" action="?/candlesOn" {@attach enhanced()}>
			<button class="btn-secondary" data-testid="candles-on">Kerzen brennen</button>
		</form>
	{/if}
</section>
