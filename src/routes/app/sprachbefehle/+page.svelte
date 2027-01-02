<script lang="ts">
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Fold from '#lib/components/Fold.svelte';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import type { SubmitFunction } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const keep: SubmitFunction =
		() =>
		async ({ update }) => {
			await update({ reset: false });
		};
	let query = $state('');
	/** Von Hand aufgeklappte Bereiche; beim Suchen ist alles offen */
	let areaOpen = $state<Record<string, boolean>>({});
	const needle = $derived(query.trim().toLowerCase());
	const shown = $derived(
		data.areas
			.map((a) => ({
				area: a.area,
				commands: a.commands.filter(
					(c) =>
						!needle ||
						[c.label, c.example, ...c.phrases, ...c.aiPhrases, ...c.ownPhrases].some((t) =>
							t.toLowerCase().includes(needle)
						)
				)
			}))
			.filter((a) => a.commands.length > 0)
	);
	const total = $derived(data.areas.reduce((n, a) => n + a.commands.length, 0));
</script>

<svelte:head><title>Sprachbefehle · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">🎙️ Sprachbefehle</h1>
<p class="text-muted">{total} Befehle fürs Tablet – nach Bereich sortiert.</p>
<p class="hint text-muted">
	Alles, was ihr dem Tablet sagen könnt – {total} Befehle. Jeder Befehl versteht seine Wörter, die von
	der KI ergänzten Alternativen und eure eigenen. Fehlt eine Angabe („Bis wann?“), fragt das Tablet nach.
	Was nur Eltern dürfen, ist markiert.
</p>
{#if !data.voice}
	<p class="alert-error" role="alert">
		Sprache ist am Tablet noch aus. Ihr schaltet sie unter <a
			class="underline"
			href="/app/settings"
		>
			Einstellungen
		</a> ein.
	</p>
{/if}

<FormError {form} />
{#if form && 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}

{#if data.isParent}
	<Fold title="Alternativwörter mit KI" summary={data.ai ? 'KI ergänzt Formulierungen' : 'Ohne KI'}>
		{#if data.ai}
			<p class="text-muted">
				Die KI schlägt für jeden Befehl weitere Formulierungen vor („Streich die Milch“, „Milch ist
				gekauft“). Sie laufen danach ganz ohne KI am Tablet.
			</p>
			<div class="flex flex-wrap gap-2">
				<form method="POST" action="?/fill" {@attach enhanced()}>
					<button class="btn-primary" data-testid="commands-fill">
						<Sparkles class="size-4" aria-hidden="true" /> Fehlende ergänzen
					</button>
				</form>
				<form method="POST" action="?/fill" {@attach enhanced()}>
					<input type="hidden" name="all" value="1" />
					<button class="btn-secondary">Alle neu erzeugen</button>
				</form>
			</div>
		{:else}
			<p class="text-muted">
				Ohne KI gelten die eingebauten und eure eigenen Wörter. Die KI richtet ihr unter <a
					class="underline"
					href="/app/settings"
				>
					Einstellungen
				</a> ein.
			</p>
		{/if}
	</Fold>
{/if}

<Fold
	title="📖 Familien-Wörterbuch"
	summary="{data.words.filter((w) => w.confirmed).length} Wörter{data.words.some(
		(w) => !w.confirmed
	)
		? ' · neue Vorschläge'
		: ''}"
	open={data.words.some((w) => !w.confirmed)}
	testid="voice-words"
>
	<p class="hint text-muted">
		Dialekt, Kosenamen und eure eigenen Wörter: Was links gehört wird, versteht das Tablet wie das
		Wort rechts („Brötle“ → „Brötchen“, „Mimi“ → „Lina“). Sagt jemand etwas gleich noch einmal
		anders, schlägt FamHub das Wortpaar hier vor.
	</p>
	{#if data.words.some((w) => !w.confirmed)}
		<ul class="space-y-2" aria-label="Vorschläge aus Korrekturen">
			{#each data.words.filter((w) => !w.confirmed) as w (w.id)}
				<li
					class="flex flex-wrap items-center gap-2 rounded-lg border border-line p-2"
					data-testid="word-suggestion"
				>
					<span class="grow">💡 „{w.heard}“ heißt wohl „{w.means}“</span>
					{#if data.isParent}
						<form method="POST" action="?/wordConfirm" {@attach enhanced(keep)}>
							<input type="hidden" name="id" value={w.id} />
							<button class="btn-primary" aria-label="Merken: {w.heard} heißt {w.means}">
								Merken
							</button>
						</form>
						<form method="POST" action="?/wordRemove" {@attach enhanced(keep)}>
							<input type="hidden" name="id" value={w.id} />
							<button class="btn-ghost" aria-label="Verwerfen: {w.heard}">Verwerfen</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if data.words.some((w) => w.confirmed)}
		<ul class="divide-y divide-line">
			{#each data.words.filter((w) => w.confirmed) as w (w.id)}
				<li class="flex items-center gap-2 py-2" data-testid="word">
					<span class="grow"><strong>{w.heard}</strong> → {w.means}</span>
					{#if data.isParent}
						<form method="POST" action="?/wordRemove" {@attach enhanced(keep)}>
							<input type="hidden" name="id" value={w.id} />
							<button class="btn-ghost" aria-label="Entfernen: {w.heard}">Entfernen</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if data.isParent}
		<form
			method="POST"
			action="?/wordAdd"
			class="flex flex-wrap items-end gap-2"
			{@attach enhanced()}
		>
			<div>
				<label class="label" for="word-heard">Gehört</label>
				<input class="input" id="word-heard" name="heard" maxlength="40" required />
			</div>
			<div>
				<label class="label" for="word-means">Gemeint</label>
				<input class="input" id="word-means" name="means" maxlength="40" required />
			</div>
			<button class="btn-secondary" data-testid="word-add">Eintragen</button>
		</form>
	{/if}
</Fold>

<label class="block">
	<span class="label">Befehl suchen</span>
	<input class="input" type="search" bind:value={query} placeholder="z. B. Frist, Punkte, Essen" />
</label>

{#each shown as a (a.area)}
	<details
		class="group space-y-3"
		bind:open={
			() => query.trim() !== '' || (areaOpen[a.area] ?? false), (v) => (areaOpen[a.area] = v)
		}
		data-fold
	>
		<summary
			class="flex min-h-12 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden"
		>
			<h2 class="grow text-xl font-bold">{a.area}</h2>
			<span class="text-sm text-muted">{a.commands.length}</span>
			<ChevronDown
				class="size-5 text-subtle transition-transform group-open:rotate-180"
				aria-hidden="true"
			/>
		</summary>
		{#each a.commands as c (c.id)}
			<article
				class="space-y-2 card {c.disabled ? 'border-dashed' : ''}"
				data-testid="command-{c.id}"
				aria-labelledby="cmd-{c.id}"
			>
				<div class="flex flex-wrap items-center gap-2">
					<h3 id="cmd-{c.id}" class="grow font-semibold">
						{c.label}
						{#if c.parentOnly}<span class="ml-1 rounded-full bg-warn-soft px-2 text-sm text-warn">
								nur Eltern
							</span>{/if}
						{#if c.disabled}<span class="ml-1 rounded-full bg-raised px-2 text-sm text-muted">
								aus
							</span>{/if}
					</h3>
					{#if data.isParent}
						<form method="POST" action="?/toggle" {@attach enhanced()}>
							<input type="hidden" name="id" value={c.id} />
							<input type="hidden" name="off" value={c.disabled ? '0' : '1'} />
							<button class="btn-ghost" aria-pressed={!c.disabled}>
								{c.disabled ? 'Einschalten' : 'Ausschalten'}
							</button>
						</form>
					{/if}
				</div>
				<p>„{c.example}“</p>
				{#if c.asks.length}
					<p class="text-sm text-muted">Fragt nach, wenn es fehlt: {c.asks.join(' · ')}</p>
				{/if}
				<details>
					<summary class="cursor-pointer text-sm text-accent">
						Wörter ({c.phrases.length + c.aiPhrases.length + c.ownPhrases.length})
					</summary>
					<ul class="mt-2 flex flex-wrap gap-1 text-sm" aria-label="Wörter für {c.label}">
						{#each c.phrases as p (p)}<li class="rounded-full bg-raised px-2">{p}</li>{/each}
						{#each c.aiPhrases as p (p)}<li class="rounded-full bg-raised px-2 text-accent">
								✨ {p}
							</li>{/each}
						{#each c.ownPhrases as p (p)}<li class="rounded-full bg-success-soft px-2 text-success">
								{p}
							</li>{/each}
					</ul>
					{#if data.isParent}
						<form method="POST" action="?/phrases" class="mt-2 space-y-2" {@attach enhanced(keep)}>
							<input type="hidden" name="id" value={c.id} />
							<label class="block">
								<span class="label">Eigene Wörter (eins pro Zeile)</span>
								<textarea
									class="input"
									name="phrases"
									rows="3"
									value={c.ownPhrases.join('\n')}
									data-testid="own-{c.id}"></textarea>
							</label>
							<button class="btn-secondary">Speichern</button>
						</form>
					{/if}
				</details>
			</article>
		{/each}
	</details>
{:else}
	<p class="card text-muted">Kein Befehl passt zu „{query}“.</p>
{/each}
