<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Änderungsprotokoll · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Änderungsprotokoll</h1>
<p class="text-sm text-muted">
	{#if data.isParent}
		Was in den letzten 90 Tagen per Sprache, am Tablet oder in der App geändert wurde – mit Person
		und wie sicher FamHub sie erkannt hat. Fast alles lässt sich hier zurücknehmen; am Tablet reicht
		in den ersten 10 Minuten „Zurück!“.
	{:else}
		Was du in den letzten 90 Tagen per Sprache oder am Tablet geändert hast.
	{/if}
	Gelöschte Termine liegen 30 Tage im
	<a class="underline" href="/app/calendar/papierkorb">Papierkorb</a>.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

{#if data.changes.length === 0}
	<p class="card text-muted">Noch nichts geändert.</p>
{:else}
	<ul class="space-y-2" data-testid="change-log">
		{#each data.changes as c (c.id)}
			<li class="flex flex-wrap items-start gap-3 card" data-testid="change">
				<div class="min-w-0 grow">
					<p class={['font-semibold', c.undone && 'line-through']}>{c.summary}</p>
					<p class="text-sm text-muted">
						{c.at} · {c.who} ({c.how}) · {c.channel}
					</p>
					{#if c.before || c.after}
						<p class="text-sm">
							{#if c.before}<span class="text-muted">vorher:</span> {c.before}{/if}
							{#if c.before && c.after}·{/if}
							{#if c.after}<span class="text-muted">nachher:</span> {c.after}{/if}
						</p>
					{/if}
					{#if c.undone}
						<p class="text-sm text-muted">Zurückgenommen von {c.undone}</p>
					{/if}
				</div>
				{#if c.canUndo}
					<form method="POST" action="?/undo" {@attach enhanced()}>
						<input type="hidden" name="id" value={c.id} />
						<button class="btn-secondary">Rückgängig</button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
{/if}
