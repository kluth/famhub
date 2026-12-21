<script lang="ts">
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Geteilt · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Geteilt mit FamHub</h1>
<FormError {form} />

{#if !data.note}
	<p class="card text-stone-600">
		Hier landet, was du in einer anderen App über <strong>Teilen → FamHub</strong> schickst, zum Beispiel
		eine Einkaufsliste aus dem Messenger oder ein Link für die Pinnwand.
	</p>
{:else}
	{#if data.items.length > 0}
		<form method="POST" action="?/shopping" class="space-y-4 card">
			<h2 class="font-semibold">🛒 Auf die Einkaufsliste</h2>
			<ul class="space-y-1" aria-label="Artikel">
				{#each data.items as item, i (i)}
					<li>
						<label class="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-stone-50">
							<input type="checkbox" name="item" value={item} checked class="size-5 rounded" />
							{item}
						</label>
					</li>
				{/each}
			</ul>
			<div class="flex flex-wrap items-end gap-3">
				<label class="block grow">
					<span class="label">Liste</span>
					<select name="listId" class="input">
						{#each data.lists as l (l.id)}
							<option value={l.id}>{l.icon} {l.name}</option>
						{/each}
					</select>
				</label>
				<button class="btn-primary">Hinzufügen</button>
			</div>
		</form>
	{/if}

	<form method="POST" action="?/board" class="space-y-3 card">
		<h2 class="font-semibold">📌 An die Pinnwand</h2>
		<label class="block">
			<span class="label">Nachricht</span>
			<textarea name="text" rows="4" maxlength="500" class="input">{data.note}</textarea>
		</label>
		<button class="btn-primary">Anheften</button>
	</form>
{/if}
