<script lang="ts">
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import MessageCircle from '@lucide/svelte/icons/message-circle';
	import Mic from '@lucide/svelte/icons/mic';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import MicOff from '@lucide/svelte/icons/mic-off';
	import X from '@lucide/svelte/icons/x';
	import { VoiceAssistant, type VoiceConfig } from '#lib/voice/assistant.svelte.js';
	import { VOICE_WAKE_WORDS, type KioskPage } from '#lib/voice/intents.js';

	let {
		config,
		onnavigate,
		onactivity,
		onchanged,
		ontimer,
		onclean
	}: {
		config: VoiceConfig;
		onnavigate: (page: KioskPage) => void;
		onactivity: () => void;
		onchanged: () => void;
		ontimer?: (seconds: number, label: string, id?: string, endsAt?: number) => void;
		onclean?: () => void;
	} = $props();

	// Die Konfiguration ändert sich nur mit einem Neuladen; das Objekt wird einmal erzeugt
	// svelte-ignore state_referenced_locally
	const voice = new VoiceAssistant(config, {
		navigate: (p) => onnavigate(p),
		activity: () => onactivity(),
		changed: () => onchanged(),
		timer: (seconds, label, id, endsAt) => ontimer?.(seconds, label, id, endsAt),
		clean: () => onclean?.()
	});

	/** Wie gesprochen: z. B. „Erzähl einen Witz“ vom Party-Bildschirm */
	export function ask(text: string) {
		return voice.sendText(text);
	}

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
	class="flex h-16 max-w-52 shrink-0 items-center gap-2 rounded-full pr-4 pl-2 text-base leading-tight font-extrabold transition-transform active:scale-95 {voice.status ===
	'error'
		? 'bg-danger-soft text-danger'
		: voice.status === 'needs-tap'
			? 'bg-warn-soft text-warn'
			: 'bg-fg text-canvas'}"
	onclick={() => voice.trigger()}
	title={voice.message ?? `Sag „${wakeLabel}“ oder tippe hier`}
	data-testid="voice-mic"
	data-status={voice.status}
>
	<span
		class="relative flex size-12 shrink-0 items-center justify-center rounded-full {busy
			? 'bg-tile-green text-on-tile'
			: voice.status === 'error'
				? 'bg-danger/25'
				: 'bg-canvas text-fg'}"
		aria-hidden="true"
	>
		{#if voice.status === 'listening' || voice.status === 'recording'}
			<span
				class="absolute inset-0 rounded-full bg-tile-green/50 transition-transform duration-100"
				style="transform: scale({1 + voice.level * 0.6})"
			></span>
		{/if}
		<span class="relative">
			{#if voice.status === 'error'}<MicOff class="size-6" />{:else}<Mic class="size-6" />{/if}
		</span>
	</span>
	<span class="min-w-0 break-words hyphens-auto">{STATUS_TEXT[voice.status]}</span>
</button>

{#if voice.overlay}
	<!-- Gespräch: die Frage als Sprechblase, die Antwort als große Kachel -->
	<div
		class="scrim z-[70] p-10"
		role="presentation"
		onpointerdown={(e) => {
			if (e.target === e.currentTarget) voice.close();
		}}
	>
		<div
			class="flex w-full max-w-[62.5rem] flex-col gap-4"
			role="dialog"
			aria-modal="true"
			aria-label="Sprachsteuerung"
			data-testid="voice-overlay"
		>
			{#if voice.transcript}
				<p
					class="max-w-[80%] self-end rounded-[1.75rem] bg-raised px-6 py-3 text-2xl font-extrabold text-fg"
					data-testid="voice-transcript"
				>
					„{voice.transcript}“
				</p>
			{/if}
			<section
				class="tile min-h-[26rem] gap-6 rounded-[2.5rem] p-10 {voice.reply
					? 'bg-tile-pink'
					: 'bg-tile-green'}"
				aria-live="polite"
			>
				<div class="flex items-center gap-4">
					<span
						class="relative flex size-16 shrink-0 items-center justify-center"
						aria-hidden="true"
					>
						{#if voice.status === 'recording'}
							<span
								class="absolute inset-0 rounded-full bg-white/60 transition-transform duration-100"
								style="transform: scale({1 + voice.level})"
							></span>
						{:else if voice.status === 'thinking'}
							<span class="absolute inset-0 animate-ping rounded-full bg-white/40"></span>
						{/if}
						<span
							class="relative flex size-16 items-center justify-center rounded-full bg-on-tile text-white"
						>
							{#if voice.status === 'speaking'}<MessageCircle
									class="size-8"
								/>{:else if voice.status === 'thinking'}<LoaderCircle
									class="size-8 animate-spin"
								/>{:else}<Mic class="size-8" />{/if}
						</span>
					</span>
					<p class="grow text-2xl font-black text-muted">
						{#if voice.status === 'recording'}
							Ich höre zu …
						{:else if voice.status === 'thinking'}
							Moment …
						{:else if voice.reply}
							Antwort
						{/if}
					</p>
					<button
						type="button"
						class="flex size-14 shrink-0 items-center justify-center rounded-full bg-white/50 active:bg-white/80"
						onclick={() => voice.close()}
						aria-label="Schließen"
					>
						<X class="size-7" aria-hidden="true" />
					</button>
				</div>
				{#if voice.reply}
					<p
						class="text-[2.6rem] leading-[1.15] font-black [overflow-wrap:anywhere]"
						data-testid="voice-reply"
					>
						{voice.reply}
					</p>
					{#if voice.undoId}
						<button
							type="button"
							class="flex h-16 items-center justify-center gap-3 self-start rounded-[1.5rem] bg-white/55 px-6 text-2xl font-black active:scale-[0.98]"
							data-testid="voice-undo"
							onclick={() => void voice.undo()}
						>
							<Undo2 class="size-7" aria-hidden="true" />Rückgängig
						</button>
					{/if}
				{:else if voice.status === 'recording'}
					<p class="m-auto text-center text-4xl font-black">Sag einfach, was du brauchst.</p>
				{/if}
				<div class="mt-auto flex gap-4">
					<button
						type="button"
						class="flex h-20 grow items-center justify-center gap-3 rounded-[1.75rem] bg-on-tile text-2xl font-black text-white active:scale-[0.98] disabled:opacity-50"
						disabled={voice.status !== 'listening'}
						onclick={() => voice.trigger()}
					>
						<Mic class="size-8" aria-hidden="true" />Noch was fragen
					</button>
					<button
						type="button"
						class="flex h-20 grow items-center justify-center gap-3 rounded-[1.75rem] bg-white/55 text-2xl font-black active:scale-[0.98]"
						onclick={() => voice.close()}
					>
						Fertig
					</button>
				</div>
			</section>
		</div>
	</div>
{/if}
