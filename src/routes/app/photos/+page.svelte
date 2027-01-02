<script lang="ts">
	import ImagePlus from '@lucide/svelte/icons/image-plus';
	import Images from '@lucide/svelte/icons/images';
	import Share2 from '@lucide/svelte/icons/share-2';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Star from '@lucide/svelte/icons/star';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import X from '@lucide/svelte/icons/x';
	import { onMount } from 'svelte';
	import { invalidateAll, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { SCREENSAVER_MINUTES, SLIDE_SECONDS } from '#lib/photos.js';
	import { takeSharedFiles, uploadPhoto } from '#lib/photos-client.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Pick = {
		status: 'waiting' | 'importing' | 'done' | 'error';
		total: number;
		imported: number;
		skipped: number;
		error: string | null;
		pickerUri: string;
	};

	let upload = $state<{ total: number; done: number; failed: string[] } | null>(null);
	// Startwert vom Server, danach fragt die Seite selbst nach
	// svelte-ignore state_referenced_locally
	let pick = $state<Pick | null>(data.pick);

	const busy = $derived(!!upload && upload.done < upload.total);
	/** Foto, das gerade bearbeitet wird */
	let editing = $state<string | null>(null);
	const edited = $derived(data.photos.find((p) => p.id === editing) ?? null);
	const dayFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' });
	const hours = Array.from({ length: 24 }, (_, i) => i);

	/** Rückmeldung erscheint im Abschnitt, in dem abgeschickt wurde */
	let at = $state<string | null>(null);
	const from =
		(key: string, reset = true): SubmitFunction =>
		() => {
			at = key;
			return async ({ update }) => update({ reset });
		};

	function minutesLabel(m: number) {
		return m === 0 ? 'aus' : m === 1 ? 'nach 1 Minute' : `nach ${m} Minuten`;
	}

	async function uploadAll(files: File[]) {
		const images = files.filter((f) => f.type.startsWith('image/') || f.type === '');
		if (!images.length) return;
		upload = { total: images.length, done: 0, failed: [] };
		for (const file of images) {
			const result = await uploadPhoto(file, file.lastModified);
			if (!result.ok) upload.failed.push(`${file.name}: ${result.error}`);
			upload.done++;
		}
		await invalidateAll();
	}

	function onFiles(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		void uploadAll([...(input.files ?? [])]).finally(() => (input.value = ''));
	}

	// Vom Handy geteilte Bilder liegen im Service-Worker-Cache bereit
	onMount(() => {
		if (!data.shared) return;
		takeSharedFiles()
			.then(uploadAll)
			.catch(() => undefined);
		const url = new URL(page.url.href);
		url.searchParams.delete('shared');
		void replaceState(url, page.state);
	});

	// Google-Fotos-Auswahl: Stand abfragen, bis alles übernommen ist
	$effect(() => {
		const id = page.url.searchParams.get('pick');
		if (!id || !pick || pick.status === 'done' || pick.status === 'error') return;
		async function poll() {
			const res = await fetch(`/app/photos/pick/${encodeURIComponent(id!)}`).catch(() => null);
			if (!res?.ok) return;
			const next = (await res.json()) as Pick;
			const finished = next.status === 'done' || next.status === 'error';
			pick = next;
			if (finished) await invalidateAll();
		}
		const timer = setInterval(() => void poll(), 2000);
		return () => clearInterval(timer);
	});
</script>

<svelte:head><title>Fotos · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Fotos & Bildschirmschoner</h1>
<p class="hint text-sm text-muted">
	Wenn am Tablet eine Weile niemand tippt, zeigt es eure Fotos als Diashow – mit Uhrzeit, Wetter und
	was heute ansteht. Antippen weckt es wieder auf.
</p>

{#if at === null}{@render feedback()}{/if}
{#if data.oauthError}
	<p class="alert-error" role="alert">{data.oauthError}</p>
{/if}

<section class="space-y-4 card" aria-labelledby="add-heading">
	<h2 id="add-heading" class="flex items-center gap-2 text-lg font-bold">
		<ImagePlus class="size-5 text-accent" aria-hidden="true" />Fotos hinzufügen
	</h2>
	<div class="flex flex-wrap gap-2">
		<label
			class="btn-primary min-h-12 grow cursor-pointer focus-within-ring sm:grow-0 {busy
				? 'pointer-events-none opacity-60'
				: ''}"
		>
			<ImagePlus class="size-4" aria-hidden="true" />Fotos hochladen
			<input
				class="sr-only"
				type="file"
				accept="image/*"
				multiple
				disabled={busy}
				onchange={onFiles}
				data-testid="photo-input"
			/>
		</label>
		{#if data.google}
			<form method="POST" action="?/google">
				<button class="btn-secondary" data-testid="google-photos">
					<Images class="size-4" aria-hidden="true" />Aus Google Fotos auswählen
				</button>
			</form>
		{/if}
	</div>
	<p class="flex items-start gap-2 text-sm text-muted">
		<Share2 class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
		<span>
			Auf dem Handy geht es auch aus der Galerie: Fotos markieren, <strong>Teilen → FamHub</strong>
			(dafür FamHub als App installieren).
		</span>
	</p>
	{#if !data.google}
		<p class="text-sm text-muted">
			Google Fotos lässt sich nutzen, sobald Google auf diesem Server eingerichtet ist:
			<a class="font-semibold text-accent underline" href="/app/calendar/settings">
				Kalender → Einstellungen
			</a>.
		</p>
	{/if}

	{#if upload}
		<div class="space-y-1" role="status" data-testid="upload-status">
			<p class="font-semibold">
				{upload.done < upload.total
					? `Lade hoch … ${upload.done} von ${upload.total}`
					: `${upload.total - upload.failed.length} von ${upload.total} Fotos hinzugefügt.`}
			</p>
			<progress class="w-full accent-accent" max={upload.total} value={upload.done}></progress>
			{#each upload.failed as line (line)}
				<p class="text-sm text-danger">{line}</p>
			{/each}
		</div>
	{/if}

	{#if pick}
		<div
			class="space-y-2 rounded-control border border-line bg-raised p-4"
			role="status"
			data-testid="pick-status"
		>
			{#if pick.status === 'waiting'}
				<p class="font-semibold">Wähle jetzt in Google Fotos die Bilder aus.</p>
				<p class="text-sm text-muted">
					Danach einfach hierher zurückkommen – FamHub übernimmt die Fotos von selbst.
				</p>
				<a
					class="btn-primary"
					href="{pick.pickerUri}/autoclose"
					target="_blank"
					rel="noopener noreferrer"
					data-testid="picker-link"
				>
					<Images class="size-4" aria-hidden="true" />Google Fotos öffnen
				</a>
			{:else if pick.status === 'importing'}
				<p class="font-semibold">Übernehme Fotos … {pick.imported} von {pick.total}</p>
				<progress class="w-full accent-accent" max={pick.total || 1} value={pick.imported}
				></progress>
			{:else if pick.status === 'done'}
				<p class="font-semibold text-success">
					{pick.imported === 1 ? '1 Foto' : `${pick.imported} Fotos`} aus Google Fotos übernommen.
				</p>
				{#if pick.skipped > 0}
					<p class="text-sm text-muted">
						{pick.skipped} übersprungen (Videos oder schon vorhanden).
					</p>
				{/if}
			{:else}
				<p class="text-danger">{pick.error}</p>
			{/if}
		</div>
	{/if}
</section>

<section class="space-y-3" aria-labelledby="photos-heading">
	<div class="flex items-center justify-between gap-2">
		<h2 id="photos-heading" class="text-lg font-bold">
			{data.photos.length === 1 ? '1 Foto' : `${data.photos.length} Fotos`}
			<span class="text-sm font-normal text-muted">(höchstens {data.max})</span>
		</h2>
		{#if data.isParent && data.photos.length > 0}
			<form
				method="POST"
				action="?/deleteAll"
				{@attach enhanced(({ cancel }) => {
					if (!confirm('Wirklich alle Fotos löschen?')) return cancel();
					at = 'photos';
				})}
			>
				<button class="btn-ghost text-danger">Alle löschen</button>
			</form>
		{/if}
	</div>
	{#if at === 'photos'}{@render feedback()}{/if}
	{#if data.photos.length === 0}
		<div class="card text-center">
			<p class="font-semibold">Noch keine Fotos.</p>
			<p class="hint mt-1 text-sm text-muted">
				Ohne Fotos bleibt das Tablet einfach beim Startbildschirm. Oben „Fotos hochladen“ antippen –
				Landschaften und Ausflüge wirken am besten.
			</p>
		</div>
	{:else}
		<ul class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
			{#each data.photos as photo (photo.id)}
				<li
					class="group relative aspect-square overflow-hidden rounded-control bg-raised"
					data-testid="photo"
				>
					<button
						type="button"
						class="block size-full"
						aria-label="Foto bearbeiten{photo.names.length ? ` (${photo.names.join(', ')})` : ''}"
						onclick={() => (editing = photo.id)}
					>
						<img
							src="/media/photo/{photo.id}?thumb"
							alt=""
							loading="lazy"
							class="size-full object-cover {photo.shown ? '' : 'opacity-40'}"
						/>
					</button>
					<span class="pointer-events-none absolute bottom-1 left-1 flex gap-1">
						{#if photo.keep}
							<span
								class="flex size-7 items-center justify-center rounded-full bg-black/75 text-warn"
								title="Gemerkt"
								data-testid="photo-kept"
							>
								<Star class="size-4" aria-hidden="true" /><span class="sr-only">Gemerkt</span>
							</span>
						{/if}
						{#if !photo.shown}
							<span
								class="flex size-7 items-center justify-center rounded-full bg-black/75 text-white"
								title="Wird nicht gezeigt"
								data-testid="photo-hidden"
							>
								<EyeOff class="size-4" aria-hidden="true" /><span class="sr-only">
									Wird nicht gezeigt
								</span>
							</span>
						{/if}
					</span>
					{#if photo.canDelete}
						<form
							method="POST"
							action="?/delete"
							class="absolute top-0 right-0"
							{@attach enhanced(from('photos'))}
						>
							<input type="hidden" name="id" value={photo.id} />
							<button
								class="flex size-11 items-center justify-center"
								aria-label="Foto löschen"
								title="Foto löschen"
							>
								<span
									class="flex size-8 items-center justify-center rounded-full bg-black/75 text-white"
								>
									<Trash2 class="size-4" aria-hidden="true" />
								</span>
							</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if edited}
		<div
			class="space-y-4 card"
			data-testid="photo-editor"
			role="group"
			aria-label="Foto bearbeiten"
		>
			<div class="flex items-start justify-between gap-3">
				<div class="flex items-center gap-3">
					<img
						src="/media/photo/{edited.id}?thumb"
						alt=""
						class="size-20 rounded-control object-cover"
					/>
					<p class="text-sm text-muted">
						{dayFmt.format(new Date(edited.takenAt ?? edited.createdAt))}
						{#if edited.by}· von {edited.by}{/if}
					</p>
				</div>
				<button
					type="button"
					class="btn-ghost size-11 p-0"
					aria-label="Schließen"
					onclick={() => (editing = null)}
				>
					<X class="size-5" aria-hidden="true" />
				</button>
			</div>
			{#if edited.canDelete}
				<form
					method="POST"
					action="?/meta"
					class="space-y-3"
					{@attach enhanced(from('photos', false))}
				>
					<input type="hidden" name="id" value={edited.id} />
					<fieldset>
						<legend class="label">Wer ist drauf?</legend>
						<div class="flex flex-wrap gap-x-4 gap-y-2">
							{#each data.people as person (person.id)}
								<label class="flex min-h-11 items-center gap-2">
									<input
										type="checkbox"
										name="people"
										value={person.id}
										class="size-5 rounded"
										checked={edited.people.includes(person.id)}
									/>
									{person.name}
								</label>
							{/each}
						</div>
					</fieldset>
					<label class="flex min-h-11 items-center gap-2">
						<input type="checkbox" name="keep" class="size-5 rounded" checked={edited.keep} />
						Moment merken – bleibt beim Aufräumen und kommt in den Jahresrückblick
					</label>
					<label class="flex min-h-11 items-center gap-2">
						<input type="checkbox" name="hidden" class="size-5 rounded" checked={edited.hidden} />
						Nicht im Bildschirmschoner und nicht in „Heute vor einem Jahr“
					</label>
					<button class="btn-primary">Foto speichern</button>
				</form>
			{/if}
			{#if edited.onIt}
				<form method="POST" action="?/veto" {@attach enhanced(from('photos', false))}>
					<input type="hidden" name="id" value={edited.id} />
					<input type="hidden" name="on" value={edited.myVeto ? 'false' : 'true'} />
					<p class="mb-2 text-sm text-muted">
						Du bist auf diesem Foto. Wenn du nicht möchtest, dass es gezeigt wird, zählt dein Wort –
						nur du kannst das zurücknehmen.
					</p>
					<button class="btn-secondary">
						{edited.myVeto ? 'Darf wieder gezeigt werden' : 'Bitte nicht zeigen'}
					</button>
				</form>
			{/if}
		</div>
	{/if}
</section>

{#if data.isParent}
	<section class="space-y-4 card" aria-labelledby="keep-heading" data-testid="photo-keep">
		<h2 id="keep-heading" class="text-lg font-bold">Aufbewahren und aufräumen</h2>
		<form
			method="POST"
			action="?/keep"
			class="flex flex-wrap items-end gap-3"
			{@attach enhanced(from('keep', false))}
		>
			<div>
				<label class="label" for="months">Fotos behalten</label>
				<select class="input" id="months" name="months">
					{#each data.keep.options as o (o.value)}
						<option value={o.value} selected={(data.keep.months ?? '') === o.value}>
							{o.label}
						</option>
					{/each}
				</select>
			</div>
			<button class="btn-primary">Aufbewahrung speichern</button>
		</form>
		<p class="text-sm text-muted">
			Ältere Fotos löscht FamHub dann von selbst. Gemerkte Momente bleiben, und die Zahlen des
			Jahres wandern vorher in den <a class="underline" href="/app/rueckblick">Jahresrückblick</a>.
		</p>
		<form
			method="POST"
			action="?/deleteBefore"
			class="flex flex-wrap items-end gap-3"
			{@attach enhanced(({ cancel }) => {
				if (!confirm('Alle nicht gemerkten Fotos vor diesem Tag löschen?')) return cancel();
				at = 'keep';
			})}
		>
			<div>
				<label class="label" for="before">Fotos löschen, aufgenommen vor dem</label>
				<input class="input" type="date" id="before" name="before" required />
			</div>
			<button class="btn-ghost text-danger">Löschen</button>
		</form>
		{#if at === 'keep'}{@render feedback()}{/if}
	</section>
{/if}

{#if data.isParent}
	<section class="space-y-4 card" aria-labelledby="saver-heading">
		<h2 id="saver-heading" class="text-lg font-bold">Bildschirmschoner</h2>
		<form
			method="POST"
			action="?/settings"
			class="grid gap-3 sm:grid-cols-2"
			{@attach enhanced(from('saver', false))}
		>
			<div>
				<label class="label" for="minutes">Starten</label>
				<select class="input" id="minutes" name="minutes">
					{#each SCREENSAVER_MINUTES as m (m)}
						<option value={m} selected={m === data.settings.minutes}>{minutesLabel(m)}</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="seconds">Jedes Foto zeigen</label>
				<select class="input" id="seconds" name="seconds">
					{#each SLIDE_SECONDS as s (s)}
						<option value={s} selected={s === data.settings.seconds}>{s} Sekunden</option>
					{/each}
				</select>
			</div>
			<h3 class="pt-2 font-semibold sm:col-span-2">Nachtruhe</h3>
			<div>
				<label class="label" for="nightStart">Nachtruhe ab</label>
				<select class="input" id="nightStart" name="nightStart">
					{#each hours as h (h)}
						<option value={h} selected={h === data.settings.nightStart}>{h} Uhr</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="nightEnd">Nachtruhe bis</label>
				<select class="input" id="nightEnd" name="nightEnd">
					{#each hours as h (h)}
						<option value={h} selected={h === data.settings.nightEnd}>{h} Uhr</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="holidayNightEnd">In den Ferien bis</label>
				<select class="input" id="holidayNightEnd" name="holidayNightEnd">
					<option value="" selected={data.settings.holidayNightEnd === null}>wie sonst</option>
					{#each hours as h (h)}
						<option value={h} selected={h === data.settings.holidayNightEnd}>{h} Uhr</option>
					{/each}
				</select>
			</div>
			<p class="hint text-sm text-muted sm:col-span-2">
				In der Nachtruhe zeigt das Tablet keine Fotos, dunkelt den Bildschirm ab und spricht nicht.
				Gleiche Uhrzeit bei Beginn und Ende heißt: keine Nachtruhe. In den Schulferien und an
				Feiertagen darf sie länger dauern.
			</p>
			{#if at === 'saver'}<div class="sm:col-span-2">{@render feedback()}</div>{/if}
			<div class="sm:col-span-2">
				<button class="btn-primary w-full sm:w-auto">Speichern</button>
			</div>
		</form>
	</section>
{/if}

{#snippet feedback()}
	<FormError {form} />
	{#if form && 'saved' in form}
		<p class="alert-success" role="status">{form.saved}</p>
	{/if}
{/snippet}
