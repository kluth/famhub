<script lang="ts">
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import MessageCircle from '@lucide/svelte/icons/message-circle';
	import Mic from '@lucide/svelte/icons/mic';
	import MicOff from '@lucide/svelte/icons/mic-off';
	import X from '@lucide/svelte/icons/x';
	import { VoiceAssistant, type VoiceConfig } from '#lib/voice/assistant.svelte.js';
	import { VOICE_WAKE_WORDS, type KioskPage } from '#lib/voice/intents.js';

	let {
		config,
		onnavigate,
		onactivity,
		onchanged,
		ontimer
	}: {
		config: VoiceConfig;
		onnavigate: (page: KioskPage) => void;
		onactivity: () => void;
		onchanged: () => void;
		ontimer?: (seconds: number, label: string) => void;
	} = $props();

	// Die Konfiguration ändert sich nur mit einem Neuladen; das Objekt wird einmal erzeugt
	// svelte-ignore state_referenced_locally
	const voice = new VoiceAssistant(config, {
		navigate: (p) => onnavigate(p),
		activity: () => onactivity(),
		changed: () => onchanged(),
		timer: (seconds, label) => ontimer?.(seconds, label)
	});

	/** Von außen etwas ansagen lassen (Morgen-Ansage, Timer abgelaufen) */
	export function announce(text: string) {
		return voice.announce(text);
	}

	// svelte-ignore state_referenced_locally
	const wakeLabel =
		VOICE_WAKE_WORDS.find((w) => w.value === config.wakeWord)?.label ?? config.wakeWord;

	// Wechsel von Erkennung und Ausgabe in den Einstellungen gilt sofort
	$effect(() => {
		voice.configure(config);
	});

	$effect(() => {
		void voice.start();
		// Für E2E-Tests und zur Fehlersuche am Tablet
		(window as unknown as { famhubVoice?: VoiceAssistant }).famhubVoice = voice;
		return () => voice.stop();
	});

	const busy = $derived(['recording', 'thinking', 'speaking'].includes(voice.status));
	const STATUS_TEXT: Record<string, string> = {
		off: 'Sprache aus',
		loading: 'Lädt …',
		'needs-tap': 'Antippen',
		listening: `„${wakeLabel}“`,
		recording: 'Ich höre …',
		thinking: 'Moment …',
		speaking: 'Antwort',
		error: 'Sprache gestört'
	};
</script>

<button
	type="button"
	class="flex w-28 flex-col items-center gap-1 rounded-card px-2 py-2 text-sm font-semibold transition-transform active:scale-95 {voice.status ===
	'error'
		? 'bg-danger-soft text-danger'
		: voice.status === 'needs-tap'
			? 'bg-warn-soft text-warn'
			: 'bg-raised text-fg ring-1 ring-line'}"
	onclick={() => voice.trigger()}
	title={voice.message ?? `Sag „${wakeLabel}“ oder tippe hier`}
	data-testid="voice-mic"
	data-status={voice.status}
>
	<span
		class="relative flex size-12 items-center justify-center rounded-full border {voice.status ===
		'listening'
			? 'border-accent/60 bg-accent-soft text-accent'
			: busy
				? 'border-accent bg-accent text-on-accent'
				: voice.status === 'error'
					? 'border-danger/40 bg-danger-soft text-danger'
					: 'border-line bg-raised text-muted'}"
		aria-hidden="true"
	>
		{#if voice.status === 'listening'}
			<span
				class="absolute inset-0 rounded-full bg-accent/30 transition-transform duration-100"
				style="transform: scale({1 + voice.level * 0.6})"
			></span>
		{/if}
		<span class="relative">
			{#if voice.status === 'error'}<MicOff class="size-6" />{:else}<Mic class="size-6" />{/if}
		</span>
	</span>
	<span class="w-full text-center leading-tight break-words hyphens-auto">
		{STATUS_TEXT[voice.status]}
	</span>
</button>

{#if voice.overlay}
	<div
		class="scrim z-[70] p-10"
		role="presentation"
		onpointerdown={(e) => {
			if (e.target === e.currentTarget) voice.close();
		}}
	>
		<div
			class="relative flex w-full max-w-3xl flex-col items-center gap-6 panel px-10 py-12 text-center"
			role="dialog"
			aria-modal="true"
			aria-label="Sprachsteuerung"
			data-testid="voice-overlay"
		>
			<button
				type="button"
				class="absolute top-4 right-4 flex size-14 items-center justify-center rounded-full text-muted active:bg-raised"
				onclick={() => voice.close()}
				aria-label="Schließen"
			>
				<X class="size-7" aria-hidden="true" />
			</button>
			<div class="relative flex size-32 items-center justify-center" aria-hidden="true">
				{#if voice.status === 'recording'}
					<span
						class="absolute inset-0 rounded-full bg-accent/30 transition-transform duration-100"
						style="transform: scale({1 + voice.level})"
					></span>
				{:else if voice.status === 'thinking'}
					<span class="absolute inset-0 animate-ping rounded-full bg-accent/20"></span>
				{/if}
				<span
					class="relative flex size-28 items-center justify-center rounded-full {voice.status ===
					'recording'
						? 'bg-accent text-on-accent'
						: 'border border-accent/50 bg-accent-soft text-accent'}"
				>
					{#if voice.status === 'speaking'}<MessageCircle
							class="size-12"
						/>{:else if voice.status === 'thinking'}<LoaderCircle
							class="size-12 animate-spin"
						/>{:else}<Mic class="size-12" />{/if}
				</span>
			</div>

			{#if voice.status === 'recording' && !voice.reply}
				<p class="text-3xl font-bold text-accent">Ich höre zu …</p>
			{:else if voice.status === 'recording'}
				<p class="text-2xl font-semibold text-accent">Ich höre zu …</p>
			{/if}
			{#if voice.transcript}
				<p class="text-2xl text-muted italic" data-testid="voice-transcript">
					„{voice.transcript}“
				</p>
			{/if}
			{#if voice.reply}
				<p class="text-3xl leading-snug font-bold text-fg" data-testid="voice-reply">
					{voice.reply}
				</p>
			{/if}
		</div>
	</div>
{/if}
