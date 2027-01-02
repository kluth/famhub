<script lang="ts">
	import {
		EXPIRY_OPTIONS,
		NOTE_COLORS,
		NOTE_STYLES,
		POST_MAX_LENGTH,
		QUICK_EMOJIS
	} from '#lib/notes.js';
	import { POST_PHOTO_EDGE, POST_PHOTO_TARGET } from '#lib/post-photo.js';
	import { preparePhoto, type PreparedPhoto } from '#lib/photos-client.js';
	import PhotoCapture from './PhotoCapture.svelte';
	import Camera from '@lucide/svelte/icons/camera';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Trash2 from '@lucide/svelte/icons/trash-2';

	/**
	 * Nur die Eingabefelder – das umgebende <form> (enctype multipart) stellt die Seite bereit
	 * und hängt das Foto mit `attach(formData)` an.
	 * camera: „live“ = Kamera des Tablets im Dialog, „file“ = Handy-Kamera oder Galerie.
	 */
	let {
		large = false,
		camera = 'file',
		busy = $bindable(false)
	}: {
		large?: boolean;
		camera?: 'live' | 'file';
		/** Foto wird noch verkleinert – Absenden solange sperren */
		busy?: boolean;
	} = $props();

	let text = $state('');
	let color = $state<(typeof NOTE_COLORS)[number]>('yellow');
	let expiry = $state<string>('none');
	let textarea: HTMLTextAreaElement;
	let fileInput: HTMLInputElement | undefined = $state();
	let photo = $state<PreparedPhoto | null>(null);
	let capturing = $state(false);
	let photoError = $state<string | null>(null);
	const photoUrl = $derived(photo ? URL.createObjectURL(photo.photo) : null);

	$effect(() => {
		const url = photoUrl;
		return () => {
			if (url) URL.revokeObjectURL(url);
		};
	});

	export function reset() {
		text = '';
		color = 'yellow';
		expiry = 'none';
		photo = null;
		photoError = null;
	}

	/** Foto (falls gewählt) ans Formular hängen */
	export function attach(form: FormData) {
		if (!photo) return;
		form.set('photo', photo.photo, 'foto.jpg');
		form.set('thumb', photo.thumb, 'vorschau.jpg');
		form.set('photoWidth', String(photo.width));
		form.set('photoHeight', String(photo.height));
	}

	async function usePhoto(blob: Blob) {
		capturing = false;
		busy = true;
		photoError = null;
		try {
			photo = await preparePhoto(blob, { edge: POST_PHOTO_EDGE, target: POST_PHOTO_TARGET });
		} catch {
			photoError = 'Dieses Bild kann der Browser nicht lesen.';
		} finally {
			busy = false;
		}
	}

	/** Per Sprache („Mach ein Foto für die Pinnwand“): gleich die Kamera öffnen */
	export function startCamera() {
		pickPhoto();
	}

	function pickPhoto() {
		if (camera === 'live') capturing = true;
		else fileInput?.click();
	}

	function onFile(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (file) void usePhoto(file);
	}

	function addEmoji(e: string) {
		text = (text + (text && !text.endsWith(' ') ? ' ' : '') + e).slice(0, POST_MAX_LENGTH);
		textarea?.focus();
	}

	const btn = $derived(large ? 'h-14 min-w-14 text-3xl' : 'h-11 min-w-11 text-xl');
</script>

<div class="space-y-4">
	<div>
		<label class="label {large ? 'text-lg' : ''}" for="note-text">Nachricht</label>
		<textarea
			bind:this={textarea}
			bind:value={text}
			id="note-text"
			data-quick-focus
			name="text"
			rows={large ? (photo ? 2 : 3) : 3}
			autocapitalize="sentences"
			maxlength={POST_MAX_LENGTH}
			required={!photo}
			class="input {large ? 'text-xl' : ''}"
			placeholder={photo
				? 'Schreib etwas dazu (geht auch ohne)'
				: 'Was möchtest du der Familie sagen?'}></textarea>
		<p class="mt-1 text-right text-xs text-muted tabular-nums">{text.length}/{POST_MAX_LENGTH}</p>
	</div>

	<div class="flex flex-wrap items-center gap-3">
		{#if photo && photoUrl}
			<img
				src={photoUrl}
				alt="Foto für die Nachricht"
				class="rounded-control border border-line object-cover {large ? 'h-24' : 'h-28'}"
				data-testid="note-photo"
			/>
			<button
				type="button"
				class="btn-secondary {large ? 'min-h-14 px-5 text-lg' : ''}"
				onclick={pickPhoto}
			>
				<Camera class="size-5" aria-hidden="true" />Anderes Foto
			</button>
			<button
				type="button"
				class="btn-ghost {large ? 'min-h-14 px-5 text-lg' : ''}"
				onclick={() => (photo = null)}
			>
				<Trash2 class="size-5" aria-hidden="true" />Foto entfernen
			</button>
		{:else}
			<button
				type="button"
				class="btn-secondary {large ? 'min-h-14 px-6 text-lg' : ''}"
				onclick={pickPhoto}
				disabled={busy}
			>
				<Camera class="size-5" aria-hidden="true" />{busy ? 'Foto wird vorbereitet …' : 'Foto'}
			</button>
		{/if}
		{#if camera === 'file'}
			<input
				bind:this={fileInput}
				type="file"
				accept="image/*"
				class="sr-only"
				tabindex="-1"
				aria-hidden="true"
				onchange={onFile}
				data-testid="note-photo-input"
			/>
		{/if}
		{#if photoError}<p class="text-danger" role="alert">{photoError}</p>{/if}
	</div>

	<div class="flex flex-wrap gap-2" aria-label="Emojis einfügen">
		{#each QUICK_EMOJIS as e (e)}
			<button
				type="button"
				class="rounded-control border border-line bg-raised active:bg-overlay {btn}"
				onclick={() => addEmoji(e)}
			>
				{e}
			</button>
		{/each}
	</div>

	{#if large}
		{@render colorAndExpiry()}
	{:else}
		<!-- Am Handy eingeklappt: die Zusammenfassung zeigt, was gerade gilt -->
		<details class="group rounded-control border border-line">
			<summary
				class="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm [&::-webkit-details-marker]:hidden"
			>
				<span class="size-4 shrink-0 rounded-full {NOTE_STYLES[color].dot}" aria-hidden="true"
				></span>
				<span class="grow">
					<span class="font-semibold">Farbe &amp; Dauer:</span>
					{NOTE_STYLES[color].label} · {EXPIRY_OPTIONS.find((o) => o.value === expiry)?.label}
				</span>
				<ChevronDown
					class="size-4 shrink-0 text-muted transition-transform group-open:rotate-180"
					aria-hidden="true"
				/>
			</summary>
			<div class="space-y-4 border-t border-line p-3">{@render colorAndExpiry()}</div>
		</details>
	{/if}
</div>

{#snippet colorAndExpiry()}
	<fieldset class="flex flex-wrap items-center gap-3">
		<legend class="label {large ? 'text-lg' : ''}">Farbe</legend>
		{#each NOTE_COLORS as c (c)}
			<label
				class="cursor-pointer rounded-full ring-2 ring-offset-4 ring-offset-surface focus-within-ring {NOTE_STYLES[
					c
				].dot} {large ? 'size-12' : 'size-11'} {color === c ? 'ring-fg' : 'ring-transparent'}"
			>
				<input type="radio" name="color" value={c} bind:group={color} class="sr-only" />
				<span class="sr-only">{NOTE_STYLES[c].label}</span>
			</label>
		{/each}
	</fieldset>

	<fieldset>
		<legend class="label {large ? 'text-lg' : ''}">Wie lange?</legend>
		<div class="flex flex-wrap gap-2">
			{#each EXPIRY_OPTIONS as o (o.value)}
				<label class="chip {large ? 'min-h-14 text-lg' : ''}">
					<input
						type="radio"
						name="expiry"
						value={o.value}
						bind:group={expiry}
						class="sr-only"
					/>{o.label}
				</label>
			{/each}
		</div>
	</fieldset>
{/snippet}

{#if capturing}
	<PhotoCapture onpick={(blob: Blob) => void usePhoto(blob)} onclose={() => (capturing = false)} />
{/if}
