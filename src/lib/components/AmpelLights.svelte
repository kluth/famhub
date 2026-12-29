<script lang="ts">
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';
	import SunMoon from '@lucide/svelte/icons/sun-moon';
	import { AMPEL_TEXT, type Ampel } from '#lib/together.js';

	type Entry = {
		member: { id: string; displayName: string; avatar: string; color: string };
		state: Ampel;
		wake: string;
		/** Sterne fürs Warten bis Grün (P12), 0: aus */
		waitPoints?: number;
	};
	/** Aufsteh-Ampel je Kind; `full` für das Vollbild im Kinderzimmer */
	let { entries, full = false }: { entries: Entry[]; full?: boolean } = $props();

	/** Schon gelobt (je Kind), und was das Tablet dazu sagt */
	let praised = $state<Record<string, string>>({});

	/** Leise vorlesen – im Kinderzimmer schläft vielleicht noch jemand */
	function whisper(text: string) {
		const fully = (
			window as unknown as { fully?: { textToSpeech?: (t: string, l: string) => void } }
		).fully;
		if (fully?.textToSpeech) return fully.textToSpeech(text, 'de_DE');
		if (!('speechSynthesis' in window)) return;
		const u = new SpeechSynthesisUtterance(text);
		u.lang = 'de-DE';
		u.volume = 0.4;
		u.rate = 0.9;
		speechSynthesis.cancel();
		speechSynthesis.speak(u);
	}

	async function waited(id: string) {
		const res = await fetch('/kiosk/ampel/gewartet', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ memberId: id })
		});
		const body = (await res.json().catch(() => ({ say: '' }))) as { say?: string };
		praised = { ...praised, [id]: body.say ?? '' };
		if (body.say) whisper(body.say);
	}

	/**
	 * Nachtfarben auf Schwarz (Richtlinien N7–N11): Rot und gedimmtes Amber, Grün erst zur
	 * Aufstehzeit. Nicht nur Farbe: Position wie bei einer echten Ampel (Rot oben) und ein
	 * Symbol je Lampe – Mond = liegen bleiben, Mond mit Sonne = gleich, Sonne = aufstehen.
	 * Aus: nur dunkel umrandet, nicht gefüllt. Kein Leuchtschein außer bei Grün.
	 */
	const LIGHTS: { light: Ampel; icon: typeof Moon; on: string }[] = [
		{ light: 'red', icon: Moon, on: '#c0392b' },
		{ light: 'yellow', icon: SunMoon, on: '#b07a1e' },
		{ light: 'green', icon: Sun, on: '#2fb463' }
	];
	/** Umriss der ausgeschalteten Lampen und des Gehäuses: dunkles Amber */
	const OFF = '#5c4318';
	/** Beschriftung: gedimmtes Amber (5,6:1 auf Schwarz), morgens grün */
	const TEXT: Record<Ampel, string> = { red: '#b07a1e', yellow: '#b07a1e', green: '#4cc47c' };

	const lamp = (on: string, lit: boolean, light: Ampel) =>
		lit
			? `background-color: ${on}; border-color: ${on}; color: rgb(0 0 0 / 0.6);${light === 'green' ? ` box-shadow: 0 0 48px 6px ${on}66;` : ''}`
			: `background-color: transparent; border-color: ${OFF}; color: ${OFF};`;
</script>

<div class="flex flex-wrap items-end justify-center {full ? 'gap-20' : 'gap-12'}">
	{#each entries as e (e.member.id)}
		<figure
			class="flex flex-col items-center {full ? 'gap-6' : 'gap-3'}"
			data-testid="ampel"
			data-state={e.state}
			aria-label="{e.member.displayName}: {AMPEL_TEXT[e.state]}"
		>
			<div
				class="flex flex-col rounded-[2.5rem] border-2 bg-black {full ? 'gap-6 p-6' : 'gap-3 p-3'}"
				style="border-color: {OFF};"
				aria-hidden="true"
			>
				{#each LIGHTS as l (l.light)}
					<span
						class="flex items-center justify-center rounded-full border-4 {full
							? 'size-36'
							: 'size-20'}"
						style={lamp(l.on, e.state === l.light, l.light)}
						data-light={l.light}
						data-on={e.state === l.light}
					>
						<l.icon class={full ? 'size-16' : 'size-9'} strokeWidth={2.25} />
					</span>
				{/each}
			</div>
			<figcaption class="text-center" style="color: {TEXT[e.state]};">
				<span class="block font-bold {full ? 'text-4xl' : 'text-3xl'}">
					<span aria-hidden="true">{e.member.avatar}</span>
					{e.member.displayName}
				</span>
				<span class="mt-1 block {full ? 'text-2xl' : 'text-xl'}">
					{AMPEL_TEXT[e.state]}{e.state === 'green' ? '' : ` · ab ${e.wake} Uhr`}
				</span>
				{#if e.state === 'green' && e.waitPoints}
					{#if praised[e.member.id]}
						<span class="mt-3 block text-xl" role="status" data-testid="ampel-praised">
							{praised[e.member.id]}
						</span>
					{:else}
						<button
							type="button"
							class="mt-3 min-h-14 rounded-full border-2 px-6 text-2xl font-bold"
							style="border-color: #2fb463; color: #4cc47c;"
							onclick={() => waited(e.member.id)}
							data-testid="ampel-waited"
						>
							⭐ Ich hab gewartet!
						</button>
					{/if}
				{/if}
			</figcaption>
		</figure>
	{/each}
</div>
