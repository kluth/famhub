<script lang="ts">
	import { MAX_CHAT } from '#lib/chat.js';
	import Camera from '@lucide/svelte/icons/camera';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ScanText from '@lucide/svelte/icons/scan-text';
	import Settings from '@lucide/svelte/icons/settings';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { MAX_PAGES } from '#lib/letters.js';
	import { shrinkPage } from '#lib/letters-client.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let input = $state<HTMLInputElement>();
	let preparing = $state(false);
	let reading = $state(false);
	let count = $state(0);
	let problem = $state('');

	async function prepare() {
		if (!input?.files) return;
		problem = '';
		const files = [...input.files];
		if (files.length > MAX_PAGES) {
			problem = `Höchstens ${MAX_PAGES} Seiten auf einmal.`;
			input.value = '';
			count = 0;
			return;
		}
		preparing = true;
		try {
			const dt = new DataTransfer();
			for (const f of files) dt.items.add(await shrinkPage(f));
			input.files = dt.files;
			count = dt.files.length;
		} catch {
			problem = 'Ein Foto ließ sich nicht öffnen. Bitte ein anderes wählen.';
			input.value = '';
			count = 0;
		} finally {
			preparing = false;
		}
	}

	const dateFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' });
</script>

<svelte:head><title>Elternbrief lesen · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Elternbrief lesen</h1>
<p class="hint text-sm text-muted">
	Foto vom Elternbrief, Aushang, Zettel oder einer Rechnung machen – Claude liest ihn und schlägt
	Termine, Mitbringsel, Fristen und Rechnungen fürs Haushaltsbuch vor. Du prüfst alles und
	übernimmst nur, was passt.
</p>

{#if !data.hasKey}
	<div class="space-y-3 card" data-testid="letters-no-key">
		<p class="font-semibold">Noch nicht eingerichtet</p>
		<p class="text-sm text-muted">
			Zum Lesen braucht FamHub einen Anthropic-Schlüssel. Einmal unter Einstellungen → Verstehen
			eintragen, dann geht es hier mit einem Foto los.
		</p>
		<a class="btn-primary" href="/app/settings#verstehen">
			<Settings class="size-4" aria-hidden="true" />Schlüssel eintragen
		</a>
	</div>
{:else}
	<FormError {form} />
	{#if problem}<p class="alert-error">{problem}</p>{/if}

	<form
		method="POST"
		action="?/scan"
		enctype="multipart/form-data"
		class="space-y-4 card"
		{@attach enhanced(() => {
			reading = true;
			return async ({ update }) => {
				await update();
				reading = false;
			};
		})}
	>
		<label
			class="flex cursor-pointer flex-col items-center gap-2 rounded-card border-2 border-dashed border-line-strong p-6 text-center focus-within-ring"
		>
			<Camera class="size-10 text-accent" aria-hidden="true" />
			<span class="font-semibold">Fotos auswählen oder aufnehmen</span>
			<span class="text-sm text-muted">Bis zu {MAX_PAGES} Seiten oder ein PDF</span>
			<input
				bind:this={input}
				class="sr-only"
				type="file"
				name="pages"
				accept="image/*,application/pdf"
				multiple
				required
				onchange={prepare}
				data-testid="letter-file"
			/>
		</label>
		<p class="text-sm" role="status" data-testid="letter-pages">
			{#if preparing}
				Fotos werden vorbereitet …
			{:else if count}
				{count === 1 ? '1 Seite' : `${count} Seiten`} bereit.
			{/if}
		</p>
		<button class="btn-primary w-full sm:w-auto" disabled={preparing || reading || !count}>
			<ScanText class="size-4" aria-hidden="true" />
			{reading ? 'Claude liest den Brief …' : 'Brief lesen'}
		</button>
		{#if reading}
			<p class="text-sm text-muted" role="status">Das dauert meist 10 bis 30 Sekunden.</p>
		{/if}
		<p class="text-xs text-muted">
			Die Fotos gehen zum Lesen an Anthropic und werden in FamHub nicht gespeichert.
		</p>
	</form>
{/if}

<form method="POST" action="?/chat" class="space-y-3 card" {@attach enhanced()}>
	<h2 class="text-lg font-bold">💬 Text aus dem Klassenchat</h2>
	<p class="text-sm text-muted">
		Nachrichten im Messenger markieren, kopieren und hier einfügen – oder direkt aus WhatsApp über
		<strong class="text-fg">Teilen → FamHub</strong>. FamHub sucht Termine, Mitbringsel, Geld,
		Fristen und früheren Schluss{data.hasKey ? '' : ' (ohne KI-Schlüssel mit einfachen Regeln)'}.
	</p>
	<label class="block">
		<span class="label">Chat-Text</span>
		<textarea name="text" rows="5" maxlength={MAX_CHAT} class="input" required></textarea>
	</label>
	<button class="btn-primary">Auswerten</button>
</form>

<form
	method="GET"
	class="flex gap-2"
	role="search"
	data-sveltekit-keepfocus
	data-sveltekit-replacestate
>
	<label class="sr-only" for="letter-q">In Briefen suchen</label>
	<input
		id="letter-q"
		class="input grow"
		name="q"
		type="search"
		maxlength="60"
		value={data.q}
		placeholder="In Briefen suchen, z. B. Sportfest"
	/>
	<button class="btn-secondary">Suchen</button>
</form>
{#if data.q && !data.scans.length}
	<p class="card text-sm text-muted" data-testid="letter-none">
		Kein Brief zu „{data.q}“ in diesem Schuljahr.
	</p>
{/if}
{#if data.scans.length}
	<section class="card p-0" aria-labelledby="scans-heading">
		<h2 id="scans-heading" class="px-4 pt-4 text-lg font-bold">
			{data.q ? `Gefunden: „${data.q}“` : 'Zuletzt gelesen'}
		</h2>
		<p class="hint px-4 text-xs text-muted">Briefe bleiben bis zum Ende des Schuljahres hier.</p>
		<ul class="divide-y divide-line">
			{#each data.scans as scan (scan.id)}
				<li>
					<a
						href="/app/letters/{scan.id}"
						class="flex items-center gap-3 px-4 py-3 active:bg-raised"
						data-testid="letter-scan"
					>
						<span class="min-w-0 grow">
							<span class="block font-semibold break-words">
								{scan.source === 'chat' ? '💬 ' : ''}{scan.title}{scan.sensitive ? ' 🔒' : ''}
							</span>
							{#if data.q && scan.summary}
								<span class="block text-sm break-words" data-testid="letter-hit">
									{scan.summary}
								</span>
							{/if}
							<span class="block text-sm text-muted">
								{dateFmt.format(new Date(scan.createdAt))} · {scan.status === 'done'
									? 'übernommen'
									: 'noch offen'}
							</span>
						</span>
						<ChevronRight class="size-4 shrink-0 text-muted" aria-hidden="true" />
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/if}
