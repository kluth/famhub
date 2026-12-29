<script lang="ts">
	import Share2 from '@lucide/svelte/icons/share-2';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Geteilt · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Geteilt mit FamHub</h1>
<FormError {form} />

{#if data.sent}
	<p class="alert-success" role="status" data-testid="share-sent">
		Danke! Mama und Papa bekommen Bescheid und schauen drüber.
	</p>
{/if}

{#if !data.note && !data.sent}
	<section class="card text-center">
		<span
			class="mx-auto flex size-14 items-center justify-center rounded-full bg-raised text-muted"
			aria-hidden="true"
		>
			<Share2 class="size-7" />
		</span>
		<h2 class="mt-4 text-lg font-bold">Noch nichts geteilt</h2>
		<p class="mt-2 text-muted">
			Hier landet, was du in einer anderen App über <strong class="text-fg">Teilen → FamHub</strong>
			schickst, zum Beispiel eine Einkaufsliste aus dem Messenger oder ein Link für die Pinnwand.
		</p>
		<div class="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
			<a href="/app/shopping" class="btn-primary">Zur Einkaufsliste</a>
			<a href="/app/board" class="btn-secondary">Zur Pinnwand</a>
		</div>
	</section>
{:else if data.note}
	{#if data.hints > 0}
		<form method="POST" action="?/analyze" class="space-y-3 card" data-testid="share-analyze">
			<h2 class="text-lg font-bold">💬 Auswerten</h2>
			<p class="text-sm text-muted">
				Darin steckt {data.hints === 1 ? 'ein Hinweis' : `etwa ${data.hints} Hinweise`} – Termine, Mitbringsel,
				Geld oder früher Schluss. Vor dem Übernehmen prüfen die Eltern alles.
			</p>
			<input type="hidden" name="text" value={data.chatText} />
			<button class="btn-primary">Auswerten</button>
		</form>
	{/if}
	{#if data.items.length > 0 && !data.isChild}
		<form method="POST" action="?/shopping" class="space-y-4 card">
			<h2 class="text-lg font-bold">Auf die Einkaufsliste</h2>
			<ul class="space-y-1" aria-label="Artikel">
				{#each data.items as item, i (i)}
					<li>
						<label
							class="-mx-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-2 py-1.5 hover:bg-raised"
						>
							<input type="checkbox" name="item" value={item} checked class="size-5 rounded" />
							{item}
						</label>
					</li>
				{/each}
			</ul>
			{#if data.lists.length > 0}
				<div class="flex flex-wrap items-end gap-3">
					<label class="block min-w-48 grow">
						<span class="label">Liste</span>
						<select name="listId" class="input">
							{#each data.lists as l (l.id)}
								<option value={l.id}>{l.icon} {l.name}</option>
							{/each}
						</select>
					</label>
					<button class="btn-primary">Hinzufügen</button>
				</div>
			{:else}
				<p class="text-sm text-muted">
					Es gibt noch keine Einkaufsliste.
					<a class="font-semibold text-accent underline" href="/app/shopping">Liste anlegen</a>
					und dann noch einmal teilen.
				</p>
			{/if}
		</form>
	{/if}

	<form method="POST" action="?/board" class="space-y-3 card">
		<h2 class="text-lg font-bold">An die Pinnwand</h2>
		<label class="block">
			<span class="label">Nachricht</span>
			<textarea name="text" rows="4" maxlength="500" class="input">{data.note}</textarea>
		</label>
		<button class="btn-primary">Anheften</button>
	</form>
{/if}
