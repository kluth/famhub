<script lang="ts" module>
	/** Meldungen von SvelteKit selbst: englisch und technisch, nie so anzeigen */
	const TECHNICAL = new Set([
		'Not Found',
		'Internal Error',
		'Forbidden',
		'Unauthorized',
		'Bad Request',
		'Method Not Allowed',
		'Too Many Requests',
		'Payload Too Large'
	]);

	export type ErrorText = { title: string; text: string; detail: string | null; retry: boolean };

	/** Verständlicher Titel und Erklärung zum Statuscode; eigene deutsche Meldungen bleiben stehen. */
	export function describeError(status: number, message: string | undefined): ErrorText {
		const own = message && !TECHNICAL.has(message) && status < 500 ? message : null;
		if (status === 404) {
			return {
				title: 'Diese Seite gibt es nicht',
				text: 'Vielleicht ist der Link alt, oder die Seite wurde gelöscht.',
				detail: own,
				retry: false
			};
		}
		if (status === 401 || status === 403) {
			return {
				title: 'Kein Zugriff',
				text: 'Diese Seite ist für dieses Konto oder Gerät nicht freigegeben.',
				detail: own,
				retry: false
			};
		}
		if (status === 429) {
			return {
				title: 'Kurz warten',
				text: 'Gerade kamen zu viele Anfragen auf einmal. In einer Minute geht es weiter.',
				detail: own,
				retry: true
			};
		}
		if (status < 500) {
			return {
				title: 'Das hat nicht geklappt',
				text: 'Die Anfrage konnte so nicht bearbeitet werden.',
				detail: own,
				retry: false
			};
		}
		return {
			title: 'Da ist etwas schiefgelaufen',
			text: 'Das liegt an FamHub, nicht an dir. Versuch es gleich noch einmal.',
			detail: null,
			retry: true
		};
	}
</script>

<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import House from '@lucide/svelte/icons/house';
	import MapPinOff from '@lucide/svelte/icons/map-pin-off';
	import Lock from '@lucide/svelte/icons/lock';
	import RotateCw from '@lucide/svelte/icons/rotate-cw';
	import CloudAlert from '@lucide/svelte/icons/cloud-alert';
	import { onMount } from 'svelte';

	/**
	 * Fehlerseite für alle Bereiche.
	 * - phone: Handy und PC, als Karte (in der App innerhalb der Navigation)
	 * - tablet: Wandtablet – groß, mit Haus-Symbol für Kinder, die nicht lesen
	 * night: am Tablet nachts nur gedimmtes Amber auf Schwarz
	 */
	let {
		status,
		message,
		variant = 'phone',
		home,
		homeLabel,
		night = false,
		fullscreen = false
	}: {
		status: number;
		message?: string;
		variant?: 'phone' | 'tablet';
		home: string;
		homeLabel: string;
		night?: boolean;
		fullscreen?: boolean;
	} = $props();

	const t = $derived(describeError(status, message));
	const Icon = $derived(
		status === 404 ? MapPinOff : status === 401 || status === 403 ? Lock : CloudAlert
	);

	// „Zurück“ nur, wenn es ein Vorher gibt (nicht beim direkt geöffneten Link)
	let canGoBack = $state(false);
	onMount(() => {
		canGoBack = history.length > 1;
	});
</script>

{#if variant === 'tablet'}
	<div
		class={[
			'flex grow flex-col items-center justify-center gap-8 p-10 text-center',
			fullscreen && 'min-h-screen',
			night ? 'bg-black text-[#b07a1e]' : ''
		]}
		data-testid="error-view"
		data-night={night ? '' : undefined}
	>
		<span
			class={[
				'flex size-32 items-center justify-center rounded-full',
				night ? 'bg-transparent ring-2 ring-[#8a5a10]' : 'bg-raised text-muted'
			]}
			aria-hidden="true"
		>
			<Icon class="size-16" />
		</span>
		<div class="max-w-3xl space-y-4">
			<h1 class="text-5xl font-bold">{t.title}</h1>
			<p class={['text-3xl', night ? '' : 'text-muted']}>{t.detail ?? t.text}</p>
		</div>
		<div class="flex flex-wrap items-center justify-center gap-5">
			<a
				href={home}
				class={[
					'inline-flex min-h-24 items-center gap-4 rounded-card px-10 text-3xl font-bold',
					night
						? 'border-2 border-[#8a5a10] text-[#b07a1e]'
						: 'bg-accent text-on-accent hover:bg-accent-strong'
				]}
			>
				<House class="size-12" aria-hidden="true" />{homeLabel}
			</a>
			{#if t.retry}
				<button
					type="button"
					class={[
						'inline-flex min-h-24 items-center gap-4 rounded-card border-2 px-8 text-3xl font-bold',
						night ? 'border-[#8a5a10] text-[#b07a1e]' : 'border-line-strong bg-raised text-fg'
					]}
					onclick={() => location.reload()}
				>
					<RotateCw class="size-10" aria-hidden="true" />Nochmal
				</button>
			{/if}
		</div>
		<p class={['text-xl', night ? '' : 'text-subtle']}>Fehler {status}</p>
	</div>
{:else}
	<div
		class={['flex flex-col justify-center', fullscreen && 'min-h-screen p-4 pb-safe sm:p-6']}
		data-testid="error-view"
	>
		<div class="mx-auto w-full max-w-md card text-center">
			<span
				class="mx-auto flex size-16 items-center justify-center rounded-full bg-raised text-muted"
				aria-hidden="true"
			>
				<Icon class="size-8" />
			</span>
			<h1 class="mt-5 text-2xl font-bold">{t.title}</h1>
			<p class="mt-2 text-muted">{t.text}</p>
			{#if t.detail}<p class="mt-2 font-semibold">{t.detail}</p>{/if}
			<div class="mt-6 flex flex-col gap-3">
				{#if t.retry}
					<button type="button" class="btn-primary w-full" onclick={() => location.reload()}>
						<RotateCw class="size-4" aria-hidden="true" />Nochmal versuchen
					</button>
					<a href={home} class="btn-secondary w-full">
						<House class="size-4" aria-hidden="true" />{homeLabel}
					</a>
				{:else}
					<a href={home} class="btn-primary w-full">
						<House class="size-4" aria-hidden="true" />{homeLabel}
					</a>
				{/if}
				{#if canGoBack}
					<button type="button" class="btn-ghost w-full" onclick={() => history.back()}>
						<ArrowLeft class="size-4" aria-hidden="true" />Zurück
					</button>
				{/if}
			</div>
			<p class="mt-5 text-xs text-subtle">Fehler {status}</p>
		</div>
	</div>
{/if}
