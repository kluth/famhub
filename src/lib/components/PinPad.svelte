<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Delete from '@lucide/svelte/icons/delete';
	import Smartphone from '@lucide/svelte/icons/smartphone';
	import X from '@lucide/svelte/icons/x';
	import { kioskSession, type SessionResult } from '#lib/kiosk.js';
	import Avatar from './Avatar.svelte';

	let {
		member,
		error,
		shake = false,
		onclose,
		onresult,
		onphone
	}: {
		member: { id: string; displayName: string; avatar: string; color: string };
		error?: string | null;
		shake?: boolean;
		onclose: () => void;
		onresult: (result: SessionResult) => void;
		/** Statt PIN auf dem eigenen Handy bestätigen (nur mit Konto) */
		onphone?: () => void;
	} = $props();

	let pin = $state('');
	let submitting = $state(false);

	function press(digit: string) {
		if (pin.length < 6) pin += digit;
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (pin.length < 4 || submitting) return;
		submitting = true;
		const result = await kioskSession('POST', { memberId: member.id, pin });
		submitting = false;
		pin = '';
		onresult(result);
	}
</script>

<div class="scrim" role="dialog" aria-modal="true" aria-label="PIN eingeben">
	<!-- Große Tasten (≈ 2 cm) auch für Kinderfinger; Fehler zusätzlich als rote Punkte und Wackeln -->
	<div class="w-[30rem] panel p-6 {shake ? 'motion-safe:animate-[shake_0.4s]' : ''}">
		<div class="flex flex-col items-center gap-3">
			<Avatar {member} size="lg" />
			<p class="text-2xl font-bold">{member.displayName}</p>
			<p class="sr-only" role="status">
				{pin.length === 1 ? '1 Ziffer eingegeben' : `${pin.length} Ziffern eingegeben`}
			</p>
			<div class="flex h-6 gap-4" aria-hidden="true">
				{#each Array.from({ length: Math.max(4, pin.length) }, (_, i) => i) as i (i)}
					<span
						class="size-6 rounded-full border-2 transition-colors {i < pin.length
							? 'border-fg bg-fg'
							: error
								? 'border-danger'
								: 'border-line-strong'}"
					></span>
				{/each}
			</div>
			<p class="h-7 text-center text-lg font-semibold text-danger" role="alert">{error ?? ''}</p>
		</div>

		<form onsubmit={submit}>
			<div class="mt-3 grid grid-cols-3 gap-3">
				{#each ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as d (d)}
					<button
						type="button"
						class="h-24 rounded-card border border-line bg-raised text-4xl font-semibold tabular-nums active:bg-overlay"
						onclick={() => press(d)}
					>
						{d}
					</button>
				{/each}
				<button
					type="button"
					class="flex h-24 items-center justify-center rounded-card text-muted active:bg-raised"
					onclick={() => (pin = pin.slice(0, -1))}
					aria-label="Löschen"
				>
					<Delete class="size-8" aria-hidden="true" />
				</button>
				<button
					type="button"
					class="h-24 rounded-card border border-line bg-raised text-4xl font-semibold active:bg-overlay"
					onclick={() => press('0')}
				>
					0
				</button>
				<button
					class="flex h-24 items-center justify-center gap-1.5 rounded-card bg-accent text-2xl font-bold text-on-accent active:bg-accent-strong disabled:opacity-40"
					disabled={pin.length < 4 || submitting}
				>
					<Check class="size-7" strokeWidth={3} aria-hidden="true" />OK
				</button>
			</div>
		</form>
		<div class="mt-3 grid gap-3 {onphone ? 'grid-cols-2' : ''}">
			{#if onphone}
				<button
					type="button"
					class="flex min-h-14 items-center justify-center gap-2 rounded-card border border-line text-lg font-semibold active:bg-raised"
					onclick={onphone}
				>
					<Smartphone class="size-6" aria-hidden="true" />Am Handy
				</button>
			{/if}
			<button
				type="button"
				class="flex min-h-14 items-center justify-center gap-2 rounded-card text-lg font-semibold text-muted active:bg-raised"
				onclick={onclose}
			>
				<X class="size-6" aria-hidden="true" />Abbrechen
			</button>
		</div>
	</div>
</div>

<style>
	@keyframes -global-shake {
		0%,
		100% {
			transform: translateX(0);
		}
		20%,
		60% {
			transform: translateX(-12px);
		}
		40%,
		80% {
			transform: translateX(12px);
		}
	}
</style>
