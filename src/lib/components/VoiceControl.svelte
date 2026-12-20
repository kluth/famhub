<script lang="ts">
	import { VoiceAssistant, type VoiceConfig } from '#lib/voice/assistant.svelte.js';
	import { VOICE_WAKE_WORDS, type KioskPage } from '#lib/voice/intents.js';

	let {
		config,
		onnavigate,
		onactivity,
		onchanged
	}: {
		config: VoiceConfig;
		onnavigate: (page: KioskPage) => void;
		onactivity: () => void;
		onchanged: () => void;
	} = $props();

	// Die Konfiguration ändert sich nur mit einem Neuladen; das Objekt wird einmal erzeugt
	// svelte-ignore state_referenced_locally
	const voice = new VoiceAssistant(config, {
		navigate: (p) => onnavigate(p),
		activity: () => onactivity(),
		changed: () => onchanged()
	});

	// svelte-ignore state_referenced_locally
	const wakeLabel =
		VOICE_WAKE_WORDS.find((w) => w.value === config.wakeWord)?.label ?? config.wakeWord;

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
	class="flex w-28 flex-col items-center gap-1 rounded-3xl px-2 py-2 text-sm font-semibold transition-transform active:scale-95 {voice.status ===
	'error'
		? 'bg-rose-100 text-rose-800'
		: voice.status === 'needs-tap'
			? 'bg-amber-100 text-amber-900'
			: 'bg-white/70 text-stone-700 ring-1 ring-stone-200'}"
	onclick={() => voice.trigger()}
	title={voice.message ?? `Sag „${wakeLabel}“ oder tippe hier`}
	data-testid="voice-mic"
	data-status={voice.status}
>
	<span
		class="relative flex size-12 items-center justify-center rounded-full text-3xl {voice.status ===
		'listening'
			? 'bg-teal-100'
			: busy
				? 'bg-teal-600'
				: 'bg-stone-100'}"
		aria-hidden="true"
	>
		{#if voice.status === 'listening'}
			<span
				class="absolute inset-0 rounded-full bg-teal-400/40 transition-transform duration-100"
				style="transform: scale({1 + voice.level * 0.6})"
			></span>
		{/if}
		<span class="relative">{voice.status === 'error' ? '🔇' : '🎙️'}</span>
	</span>
	<span class="w-full truncate text-center leading-tight">{STATUS_TEXT[voice.status]}</span>
</button>

{#if voice.overlay}
	<div
		class="fixed inset-0 z-[70] flex items-center justify-center bg-stone-900/40 p-10"
		role="presentation"
		onpointerdown={(e) => {
			if (e.target === e.currentTarget) voice.close();
		}}
	>
		<div
			class="relative flex w-full max-w-3xl flex-col items-center gap-6 rounded-[2.5rem] bg-white px-10 py-12 text-center shadow-2xl"
			role="dialog"
			aria-modal="true"
			aria-label="Sprachsteuerung"
			data-testid="voice-overlay"
		>
			<button
				type="button"
				class="absolute top-5 right-6 rounded-full px-3 py-1 text-3xl text-stone-400 active:bg-stone-100"
				onclick={() => voice.close()}
				aria-label="Schließen"
			>
				✕
			</button>
			<div class="relative flex size-32 items-center justify-center" aria-hidden="true">
				{#if voice.status === 'recording'}
					<span
						class="absolute inset-0 rounded-full bg-teal-300/60 transition-transform duration-100"
						style="transform: scale({1 + voice.level})"
					></span>
				{:else if voice.status === 'thinking'}
					<span class="absolute inset-0 animate-ping rounded-full bg-amber-200/70"></span>
				{/if}
				<span
					class="relative flex size-28 items-center justify-center rounded-full text-6xl {voice.status ===
					'recording'
						? 'bg-teal-600'
						: voice.status === 'thinking'
							? 'bg-amber-400'
							: 'bg-teal-100'}"
				>
					{voice.status === 'speaking' ? '💬' : voice.status === 'thinking' ? '🤔' : '🎙️'}
				</span>
			</div>

			{#if voice.status === 'recording' && !voice.reply}
				<p class="text-3xl font-bold text-teal-800">Ich höre zu …</p>
			{:else if voice.status === 'recording'}
				<p class="text-2xl font-semibold text-teal-800">Ich höre zu …</p>
			{/if}
			{#if voice.transcript}
				<p class="text-2xl text-stone-500 italic" data-testid="voice-transcript">
					„{voice.transcript}“
				</p>
			{/if}
			{#if voice.reply}
				<p class="text-3xl leading-snug font-bold text-stone-900" data-testid="voice-reply">
					{voice.reply}
				</p>
			{/if}
		</div>
	</div>
{/if}
