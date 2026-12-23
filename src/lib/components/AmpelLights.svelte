<script lang="ts">
	import { AMPEL_TEXT, type Ampel } from '#lib/together.js';

	type Entry = {
		member: { id: string; displayName: string; avatar: string; color: string };
		state: Ampel;
		wake: string;
	};
	/** Aufsteh-Ampel je Kind; `full` für das Vollbild im Kinderzimmer */
	let { entries, full = false }: { entries: Entry[]; full?: boolean } = $props();

	const LIGHTS: Ampel[] = ['red', 'yellow', 'green'];
	/** Feste Ampelfarben (das Theme hat keine Standardfarben); aus: sehr dunkel, nachts nicht grell */
	const COLOR: Record<Ampel, { on: string; off: string }> = {
		red: { on: '#dc2626', off: '#2a0a0a' },
		yellow: { on: '#f59e0b', off: '#2a1d05' },
		green: { on: '#22c55e', off: '#062312' }
	};
	const lamp = (light: Ampel, state: Ampel) =>
		state === light
			? `background-color: ${COLOR[light].on}; box-shadow: 0 0 60px 10px ${COLOR[light].on}80;`
			: `background-color: ${COLOR[light].off};`;
</script>

<div class="flex flex-wrap items-end justify-center {full ? 'gap-16' : 'gap-10'}">
	{#each entries as e (e.member.id)}
		<figure
			class="flex flex-col items-center gap-4"
			data-testid="ampel"
			data-state={e.state}
			aria-label="{e.member.displayName}: {AMPEL_TEXT[e.state]}"
		>
			<div
				class="flex flex-col rounded-[2.5rem] border-4 {full ? 'gap-6 p-6' : 'gap-3 p-3'}"
				style="border-color: #404040; background-color: #171717;"
				aria-hidden="true"
			>
				{#each LIGHTS as light (light)}
					<span
						class="block rounded-full {full ? 'size-36' : 'size-16'}"
						style={lamp(light, e.state)}
					></span>
				{/each}
			</div>
			<figcaption class="text-center">
				<span class="block font-bold text-white {full ? 'text-4xl' : 'text-2xl'}">
					{e.member.avatar}
					{e.member.displayName}
				</span>
				<span class="block text-white/80 {full ? 'text-2xl' : 'text-lg'}">
					{AMPEL_TEXT[e.state]}{e.state === 'green' ? '' : ` · ab ${e.wake} Uhr`}
				</span>
			</figcaption>
		</figure>
	{/each}
</div>
