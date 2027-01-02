<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import Trash from '@lucide/svelte/icons/trash-2';
	import X from '@lucide/svelte/icons/x';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { enhanced } from '#lib/forms.js';
	import { CHORE_ICONS } from '#lib/chores/icons.js';
	import {
		ITEM_MAX,
		LIST_NAME_MAX,
		TEMPLATE_TITLE_MAX,
		placeholders
	} from '#lib/chores/templates.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** Wo die letzte Meldung hingehört (Vorlagen, neue Liste oder eine bestimmte Liste) */
	const at = $derived<string | undefined>(
		form ? ('at' in form ? form.at : form.values?.at) : undefined
	);

	let draft = $state('');
	let titleInput: HTMLInputElement | undefined = $state();

	/** Platzhalter an der Cursorstelle einfügen */
	function insert(name: string) {
		const el = titleInput;
		const pos = el?.selectionStart ?? draft.length;
		draft = `${draft.slice(0, pos)}{${name}}${draft.slice(pos)}`;
		el?.focus();
	}
</script>

<svelte:head><title>Aufgaben-Vorlagen · FamHub</title></svelte:head>

<BackLink href="/app/chores" label="Aufgaben" />
<h1 class="text-2xl font-bold">Vorlagen & Auswahllisten</h1>
<p class="hint text-sm text-muted">
	Eine Vorlage wie <strong>„&#123;Raum&#125; aufräumen“</strong> hat einen Platzhalter in geschweiften
	Klammern. Beim Anlegen einer Aufgabe wählt ihr dann aus der Liste „Raum“ – ein Zimmer oder mehrere auf
	einmal. Auch per Sprache: „Neue Aufgabe für Ben: Bad und Flur aufräumen“.
</p>

<section class="space-y-3 card" aria-labelledby="tpl-heading" data-testid="templates-card">
	<h2 id="tpl-heading" class="text-lg font-bold">Vorlagen</h2>
	<ul class="flex flex-wrap gap-2">
		{#each data.templates as t (t.id)}
			<li
				class="flex items-center gap-1 rounded-full border py-1 pr-1 pl-3 text-sm {placeholders(
					t.title
				).length
					? 'border-accent/60 bg-accent-soft/40'
					: 'border-line bg-raised'}"
				data-testid="template-row"
			>
				<span aria-hidden="true">{t.icon}</span>
				<span>{t.title}</span>
				<span class="text-muted">· ⭐ {t.points}</span>
				<form method="POST" action="?/removeTemplate" {@attach enhanced()}>
					<input type="hidden" name="id" value={t.id} />
					<button class="btn-ghost size-8 p-0" aria-label="{t.title} löschen">
						<X class="size-4" aria-hidden="true" />
					</button>
				</form>
			</li>
		{:else}
			<li class="text-sm text-muted">Noch keine Vorlagen.</li>
		{/each}
	</ul>

	<form
		method="POST"
		action="?/addTemplate"
		class="space-y-3 border-t border-line pt-3"
		{@attach enhanced(() => async ({ result, update }) => {
			await update({ reset: false });
			if (result.type === 'success') draft = '';
		})}
	>
		<div>
			<label class="label" for="tpl-title">Neue Vorlage</label>
			<input
				class="input"
				id="tpl-title"
				name="title"
				bind:value={draft}
				bind:this={titleInput}
				maxlength={TEMPLATE_TITLE_MAX}
				placeholder="z. B. &#123;Raum&#125; staubwischen"
				autocomplete="off"
				required
			/>
		</div>
		{#if data.lists.length}
			<div class="flex flex-wrap items-center gap-2 text-sm">
				<span class="text-muted">Platzhalter einfügen:</span>
				{#each data.lists as l (l.id)}
					<button type="button" class="chip px-3" onclick={() => insert(l.name)}>
						&#123;{l.name}&#125;
					</button>
				{/each}
			</div>
		{/if}
		<div class="grid grid-cols-[auto_8rem] gap-2">
			<div>
				<label class="label" for="tpl-icon">Bild</label>
				<select class="input text-xl" id="tpl-icon" name="icon">
					{#each CHORE_ICONS as i (i)}<option value={i}>{i}</option>{/each}
				</select>
			</div>
			<div>
				<label class="label" for="tpl-points">Punkte</label>
				<input
					class="input"
					id="tpl-points"
					name="points"
					type="number"
					inputmode="numeric"
					min="0"
					max="1000"
					value="5"
				/>
			</div>
		</div>
		{#if at === 'template'}{@render feedback()}{/if}
		<button class="btn-primary"><Plus class="size-4" aria-hidden="true" />Vorlage speichern</button>
	</form>
</section>

<section class="space-y-3" aria-labelledby="lists-heading">
	<h2 id="lists-heading" class="text-lg font-bold">Auswahllisten</h2>
	{#each data.lists as l (l.id)}
		<div class="space-y-3 card" data-testid="list-{l.name}">
			<div class="flex items-center justify-between gap-2">
				<h3 class="font-bold">&#123;{l.name}&#125;</h3>
				<form method="POST" action="?/removeList" {@attach enhanced()}>
					<input type="hidden" name="id" value={l.id} />
					<button class="btn-ghost px-2 text-sm" aria-label="Liste {l.name} löschen">
						<Trash class="size-4" aria-hidden="true" />
					</button>
				</form>
			</div>
			<ul class="flex flex-wrap gap-2">
				{#each l.items as item (item)}
					<li
						class="flex items-center gap-1 rounded-full border border-line bg-raised py-1 pr-1 pl-3 text-sm"
					>
						{item}
						<form method="POST" action="?/removeItem" {@attach enhanced()}>
							<input type="hidden" name="id" value={l.id} />
							<input type="hidden" name="item" value={item} />
							<button class="btn-ghost size-8 p-0" aria-label="{item} entfernen">
								<X class="size-4" aria-hidden="true" />
							</button>
						</form>
					</li>
				{:else}
					<li class="text-sm text-muted">Noch leer.</li>
				{/each}
			</ul>
			<form
				method="POST"
				action="?/addItem"
				class="flex gap-2"
				{@attach enhanced(() => async ({ result, update }) => {
					await update({ reset: result.type === 'success' });
				})}
			>
				<input type="hidden" name="id" value={l.id} />
				<input
					class="input grow"
					name="item"
					maxlength={ITEM_MAX * 4}
					placeholder="Neuer Eintrag, mehrere mit Komma"
					aria-label="Neu in {l.name}"
					autocomplete="off"
					required
				/>
				<button class="btn-secondary">Hinzufügen</button>
			</form>
			{#if at === l.id}{@render feedback()}{/if}
		</div>
	{/each}

	<form
		method="POST"
		action="?/addList"
		class="space-y-3 card"
		{@attach enhanced(() => async ({ result, update }) => {
			await update({ reset: result.type === 'success' });
		})}
	>
		<h3 class="font-bold">Neue Auswahlliste</h3>
		<div>
			<label class="label" for="list-name">Name (wird zum Platzhalter)</label>
			<input
				class="input"
				id="list-name"
				name="name"
				maxlength={LIST_NAME_MAX}
				placeholder="z. B. Fenster"
				autocomplete="off"
				required
			/>
		</div>
		<div>
			<label class="label" for="list-items">Einträge, mit Komma getrennt</label>
			<input
				class="input"
				id="list-items"
				name="items"
				placeholder="Küchenfenster, Wohnzimmerfenster"
				autocomplete="off"
			/>
		</div>
		{#if at === 'list'}{@render feedback()}{/if}
		<button class="btn-primary"><Plus class="size-4" aria-hidden="true" />Liste anlegen</button>
	</form>
</section>

{#snippet feedback()}
	<FormError {form} />
	{#if form && 'saved' in form}
		<p class="alert-success" role="status">{form.saved}</p>
	{/if}
{/snippet}
