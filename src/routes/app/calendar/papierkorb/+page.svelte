<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Papierkorb · FamHub</title></svelte:head>

<BackLink href="/app/calendar" label="Kalender" />
<h1 class="text-2xl font-bold">Papierkorb</h1>
<p class="hint text-sm text-muted">
	Gelöschte Termine der letzten 30 Tage – auch die, die bei Google verschwunden sind.
	Wiederhergestellt wird ein neuer Termin, der auch bei Google wieder erscheint.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

{#if data.trash.length === 0}
	<p class="card text-muted">Der Papierkorb ist leer.</p>
{:else}
	<ul class="space-y-2" data-testid="trash">
		{#each data.trash as t (t.id)}
			<li class="flex flex-wrap items-center gap-3 card" data-testid="trashed-event">
				<div class="min-w-0 grow">
					<p class="font-semibold">{t.title}</p>
					<p class="text-sm">{t.when}</p>
					<p class="text-sm text-muted">
						Gelöscht {t.deleted}{#if t.recurring}
							· war Teil einer Serie, zurück kommt nur dieser Termin{/if}
					</p>
				</div>
				{#if data.isParent}
					<form method="POST" action="?/restore" {@attach enhanced()}>
						<input type="hidden" name="id" value={t.id} />
						<button class="btn-secondary">Wiederherstellen</button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
{/if}
