<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const dateFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'UTC' });
	const day = (d: string) => dateFmt.format(new Date(`${d}T00:00:00Z`));
	const link = (token: string) => `${data.origin}/liste/${token}`;
	let copied = $state('');
	const DEFAULT_ITEMS = ['Kuchen', 'Salat', 'Getränke', 'Fahrt hin', 'Fahrt zurück'].join('\n');

	async function share(title: string, token: string) {
		const url = link(token);
		if (navigator.share) {
			await navigator.share({ title, url }).catch(() => null);
			return;
		}
		await navigator.clipboard?.writeText(url).catch(() => null);
		copied = token;
	}
</script>

<svelte:head><title>Listen per Link · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">🔗 Listen per Link</h1>
<p class="hint text-muted">
	„Wer bringt was?“ fürs Klassenfest, die Fahrgemeinschaft zum Training oder das Grillen mit den
	Nachbarn: andere Haushalte tragen sich ohne Konto über den Link ein. Nach dem Ablaufdatum ist der
	Link tot und die Liste samt fremder Namen gelöscht.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

{#each data.lists as l (l.id)}
	<section class="space-y-3 card" aria-labelledby="l-{l.id}" data-testid="shared-list">
		<div class="flex flex-wrap items-baseline justify-between gap-2">
			<h2 id="l-{l.id}" class="text-lg font-bold">{l.title}</h2>
			<span class="text-sm text-muted">Link gilt bis {day(l.expiresOn)}</span>
		</div>
		{#if l.note}<p class="text-sm">{l.note}</p>{/if}
		<div class="flex flex-wrap items-center gap-2">
			<label class="sr-only" for="link-{l.id}">Link zu {l.title}</label>
			<input
				class="input min-w-0 flex-1"
				id="link-{l.id}"
				readonly
				value={link(l.token)}
				data-testid="shared-list-link"
			/>
			<button class="btn-secondary" type="button" onclick={() => share(l.title, l.token)}>
				Teilen
			</button>
			{#if copied === l.token}<span class="text-sm" role="status">Kopiert.</span>{/if}
		</div>
		<ul class="divide-y divide-line">
			{#each l.items as i (i.id)}
				<li class="flex flex-wrap items-center gap-2 py-2" data-testid="shared-item">
					<span class="flex-1">{i.text}</span>
					{#if i.takenBy}
						<span class="text-sm font-semibold">{i.external ? '👋 ' : ''}{i.takenBy}</span>
					{:else}
						<span class="text-sm text-muted">noch frei</span>
					{/if}
					<form method="POST" action="?/take" {@attach enhanced()}>
						<input type="hidden" name="id" value={i.id} />
						{#if i.takenBy}
							<input type="hidden" name="free" value="1" />
							<button class="btn-secondary" aria-label="Freigeben: {i.text}">Freigeben</button>
						{:else}
							<button class="btn-secondary" aria-label="Übernehmen wir: {i.text}">
								Übernehmen wir
							</button>
						{/if}
					</form>
					<form method="POST" action="?/removeItem" {@attach enhanced()}>
						<input type="hidden" name="id" value={i.id} />
						<button class="btn-secondary" aria-label="Entfernen: {i.text}">✕</button>
					</form>
				</li>
			{/each}
		</ul>
		<form method="POST" action="?/item" class="flex gap-2" {@attach enhanced()}>
			<input type="hidden" name="listId" value={l.id} />
			<label class="sr-only" for="add-{l.id}">Neue Zeile für {l.title}</label>
			<input class="input flex-1" id="add-{l.id}" name="text" maxlength="80" required />
			<button class="btn-secondary">Ergänzen</button>
		</form>
		<form method="POST" action="?/remove" {@attach enhanced()}>
			<input type="hidden" name="id" value={l.id} />
			<button class="btn-secondary" aria-label="Liste löschen: {l.title}">Liste löschen</button>
		</form>
	</section>
{/each}

<section class="space-y-3 card" aria-labelledby="new-h">
	<h2 id="new-h" class="text-lg font-bold">Neue Liste</h2>
	<form
		method="POST"
		action="?/create"
		class="space-y-3"
		{@attach enhanced()}
		data-testid="shared-new"
	>
		<div class="grid gap-3 sm:grid-cols-2">
			<div>
				<label class="label" for="s-title">Titel</label>
				<input
					class="input"
					id="s-title"
					name="title"
					required
					maxlength="60"
					placeholder="Sommerfest Klasse 2b"
				/>
			</div>
			<div>
				<label class="label" for="s-exp">Link gilt bis</label>
				<input class="input" id="s-exp" name="expiresOn" type="date" min={data.today} />
			</div>
		</div>
		<div>
			<label class="label" for="s-note">Hinweis für alle (Ort, Zeit …)</label>
			<input class="input" id="s-note" name="note" maxlength="300" />
		</div>
		<div>
			<label class="label" for="s-items">Was gebraucht wird (eine Zeile je Punkt)</label>
			<textarea class="input" id="s-items" name="items" rows="5" value={DEFAULT_ITEMS}></textarea>
		</div>
		<label class="flex items-center gap-2">
			<input type="checkbox" name="othersAdd" checked /> Andere dürfen eigene Zeilen ergänzen
		</label>
		<button class="btn-primary" data-testid="shared-create">Anlegen</button>
	</form>
</section>
