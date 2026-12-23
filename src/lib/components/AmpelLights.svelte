<script lang="ts">
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';
	import SunMoon from '@lucide/svelte/icons/sun-moon';
	import { AMPEL_TEXT, type Ampel } from '#lib/together.js';

	type Entry = {
		member: { id: string; displayName: string; avatar: string; color: string };
		state: Ampel;
		wake: string;
	};
	/** Aufsteh-Ampel je Kind; `full` für das Vollbild im Kinderzimmer */
	let { entries, full = false }: { entries: Entry[]; full?: boolean } = $props();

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
			</figcaption>
		</figure>
	{/each}
</div>
