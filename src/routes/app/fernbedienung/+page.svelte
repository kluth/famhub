<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import { REMOTE_AREAS, REMOTE_TEXT_MAX } from '#lib/tv.js';
	import FormError from '#lib/components/FormError.svelte';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import House from '@lucide/svelte/icons/house';
	import Mic from '@lucide/svelte/icons/mic';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	// svelte-ignore state_referenced_locally
	let deviceId = $state(data.chosen ?? '');
	let text = $state('');
	let listening = $state(false);
	let sayForm = $state<HTMLFormElement>();

	/** Tasten schicken, ohne die Seite neu zu laden */
	const quick =
		() =>
		async ({
			update
		}: {
			update: (o?: { reset?: boolean; invalidateAll?: boolean }) => Promise<void>;
		}) =>
			update({ reset: false, invalidateAll: false });
	const sent =
		() =>
		async ({
			update
		}: {
			update: (o?: { reset?: boolean; invalidateAll?: boolean }) => Promise<void>;
		}) => {
			await update({ reset: false, invalidateAll: false });
			text = '';
		};

	type Recognition = {
		lang: string;
		interimResults: boolean;
		onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
		onend: (() => void) | null;
		onerror: (() => void) | null;
		start(): void;
	};
	const Speech = $derived(
		typeof window === 'undefined'
			? null
			: ((
					window as unknown as {
						SpeechRecognition?: new () => Recognition;
						webkitSpeechRecognition?: new () => Recognition;
					}
				).SpeechRecognition ??
					(window as unknown as { webkitSpeechRecognition?: new () => Recognition })
						.webkitSpeechRecognition ??
					null)
	);

	/** Spracherkennung des Handy-Browsers: das Gesagte geht als Text an den Fernseher */
	function listen() {
		if (!Speech) return;
		const rec = new Speech();
		rec.lang = 'de-DE';
		rec.interimResults = false;
		rec.onresult = (e) => {
			text = e.results[0]?.[0]?.transcript ?? '';
			if (text.trim()) sayForm?.requestSubmit();
		};
		rec.onend = () => (listening = false);
		rec.onerror = () => (listening = false);
		listening = true;
		rec.start();
	}

	const chosenName = $derived(data.devices.find((d) => d.id === deviceId)?.name ?? '');
</script>

<svelte:head><title>Fernbedienung · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">📺 Fernbedienung</h1>
<p class="text-muted">
	Steuere den Fernseher oder ein Tablet vom Handy aus – praktisch, wenn der Fernseher in der
	Ferienwohnung weder Touch noch Kamera oder Mikro hat.
</p>

<FormError {form} />

{#if data.devices.length === 0}
	<p class="card">
		Noch kein Gerät gekoppelt. Unter <a class="text-accent underline" href="/app/devices">
			Tablets & Fernseher
		</a> koppeln – im Urlaub gerne „nur auf Zeit“.
	</p>
{:else}
	{#if data.devices.length > 1}
		<div class="card">
			<label class="label" for="remote-device">Welches Gerät?</label>
			<select class="input" id="remote-device" bind:value={deviceId}>
				{#each data.devices as d (d.id)}
					<option value={d.id}>{d.kind === 'tv' ? '📺' : '📱'} {d.name}</option>
				{/each}
			</select>
		</div>
	{/if}

	<section class="space-y-4 card" aria-labelledby="pad-h" data-testid="remote-pad">
		<h2 id="pad-h" class="text-lg font-bold">Steuern: {chosenName}</h2>
		<form method="POST" action="?/send" {@attach enhanced(quick)}>
			<input type="hidden" name="deviceId" value={deviceId} />
			<div class="mx-auto grid w-64 grid-cols-3 gap-2">
				<span></span>
				<button class="btn-secondary h-16" name="cmd" value="key:up" aria-label="Hoch">
					<ChevronUp class="size-8" aria-hidden="true" />
				</button>
				<span></span>
				<button class="btn-secondary h-16" name="cmd" value="key:left" aria-label="Links">
					<ChevronLeft class="size-8" aria-hidden="true" />
				</button>
				<button class="btn-primary h-16 text-xl font-black" name="cmd" value="key:ok">OK</button>
				<button class="btn-secondary h-16" name="cmd" value="key:right" aria-label="Rechts">
					<ChevronRight class="size-8" aria-hidden="true" />
				</button>
				<button class="btn-secondary h-16" name="cmd" value="key:back" aria-label="Zurück">
					<Undo2 class="size-6" aria-hidden="true" />
				</button>
				<button class="btn-secondary h-16" name="cmd" value="key:down" aria-label="Runter">
					<ChevronDown class="size-8" aria-hidden="true" />
				</button>
				<button class="btn-secondary h-16" name="cmd" value="key:home" aria-label="Start">
					<House class="size-6" aria-hidden="true" />
				</button>
			</div>
			<p class="mt-4 mb-2 font-semibold">Direkt öffnen</p>
			<div class="flex flex-wrap gap-2" data-testid="remote-areas">
				{#each REMOTE_AREAS.filter((a) => a.key !== 'home') as a (a.key)}
					<button class="btn-secondary" name="cmd" value="go:{a.key}">{a.label}</button>
				{/each}
			</div>
		</form>
	</section>

	<section class="space-y-3 card" aria-labelledby="say-h">
		<h2 id="say-h" class="text-lg font-bold">Sag es dem Fernseher</h2>
		<p class="text-sm text-muted">
			Wie ein Sprachbefehl am Tablet – „Was gibt es heute zu essen?“, „Setz Milch auf die Liste“,
			„Timer 10 Minuten“. Die Antwort erscheint auf dem Fernseher. Sprechen geht auch über das
			Mikrofon deiner Handy-Tastatur.
		</p>
		{#if form && 'sent' in form && form.sent}
			<p class="alert-success" role="status">{form.sent}</p>
		{/if}
		<form
			method="POST"
			action="?/send"
			class="flex flex-wrap items-end gap-2"
			bind:this={sayForm}
			{@attach enhanced(sent)}
		>
			<input type="hidden" name="deviceId" value={deviceId} />
			<input type="hidden" name="cmd" value="say" />
			<div class="min-w-56 grow">
				<label class="label" for="say-text">Befehl</label>
				<input
					class="input"
					id="say-text"
					name="text"
					maxlength={REMOTE_TEXT_MAX}
					bind:value={text}
					autocomplete="off"
					enterkeyhint="send"
					required
				/>
			</div>
			{#if Speech}
				<button
					type="button"
					class="btn-secondary"
					onclick={listen}
					disabled={listening}
					data-testid="remote-listen"
				>
					<Mic class="size-5" aria-hidden="true" />{listening ? 'Ich höre …' : 'Sprechen'}
				</button>
			{/if}
			<button class="btn-primary" data-testid="remote-say">Senden</button>
		</form>
	</section>
{/if}
