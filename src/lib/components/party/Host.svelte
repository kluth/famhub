<script lang="ts">
	import Figure from './Figure.svelte';
	import { HOST, type Mood } from '#lib/party-figures.js';

	/**
	 * Der Moderator Rico Rampenlicht: hält das Mikro, bewegt den Mund, solange er spricht,
	 * und zeigt den Satz in einer Sprechblase.
	 */
	let {
		talking = false,
		text = null,
		mood = 'idle',
		size = 200,
		side = 'right'
	}: {
		talking?: boolean;
		text?: string | null;
		mood?: Mood;
		size?: number;
		side?: 'right' | 'left';
	} = $props();
</script>

<div
	class="flex items-end gap-2 {side === 'left' ? 'flex-row-reverse' : ''}"
	data-testid="party-host-figure"
>
	<div class="relative shrink-0">
		<Figure figure={HOST} mood={talking ? 'talk' : mood} mic {size} />
		<span
			class="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-[#ffd54a] px-2 text-xs font-black whitespace-nowrap text-[#1d1a2b] shadow"
		>
			{HOST.name}
		</span>
	</div>
	{#if text}
		{#key text}
			<p
				class="bubble relative mb-10 max-w-md rounded-3xl bg-white px-4 py-3 text-lg leading-snug font-bold text-[#1d1a2b] shadow-xl {side ===
				'left'
					? 'tail-right'
					: 'tail-left'}"
			>
				{text}
			</p>
		{/key}
	{/if}
</div>

<style>
	.bubble {
		animation: pop 0.45s cubic-bezier(0.2, 1.7, 0.4, 1) both;
		transform-origin: bottom left;
	}
	.bubble::after {
		content: '';
		position: absolute;
		bottom: 14px;
		border: 10px solid transparent;
	}
	.tail-left::after {
		left: -18px;
		border-right-color: #ffffff;
	}
	.tail-right::after {
		right: -18px;
		border-left-color: #ffffff;
	}
	@keyframes pop {
		from {
			transform: scale(0.3);
			opacity: 0;
		}
		to {
			transform: scale(1);
			opacity: 1;
		}
	}
</style>
