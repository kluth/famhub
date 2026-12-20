<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import Avatar from './Avatar.svelte';
	import type { SubmitFunction } from '$app/forms';

	let {
		member,
		error,
		shake = false,
		onclose,
		onresult
	}: {
		member: { id: string; displayName: string; avatar: string; color: string };
		error?: string | null;
		shake?: boolean;
		onclose: () => void;
		onresult: (result: { type: string }) => void;
	} = $props();

	let pin = $state('');
	let submitting = $state(false);

	function press(digit: string) {
		if (pin.length < 6) pin += digit;
	}

	const handleSubmit: SubmitFunction = () => {
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			pin = '';
			await update({ reset: false });
			onresult(result);
		};
	};
</script>

<div
	class="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-6"
	role="dialog"
	aria-modal="true"
	aria-label="PIN eingeben"
>
	<div class="w-[26rem] rounded-3xl bg-white p-8 shadow-2xl {shake ? 'animate-[shake_0.4s]' : ''}">
		<div class="flex flex-col items-center gap-3">
			<Avatar {member} size="lg" />
			<p class="text-2xl font-bold">{member.displayName}</p>
			<div class="flex h-6 gap-3" aria-label="{pin.length} Ziffern eingegeben">
				{#each Array.from({ length: Math.max(4, pin.length) }, (_, i) => i) as i (i)}
					<span class="size-5 rounded-full {i < pin.length ? 'bg-stone-800' : 'bg-stone-200'}"
					></span>
				{/each}
			</div>
			<p class="h-6 text-center text-rose-700" role="alert">{error ?? ''}</p>
		</div>

		<form method="POST" action="?/signIn" {@attach enhanced(handleSubmit)}>
			<input type="hidden" name="memberId" value={member.id} />
			<input type="hidden" name="pin" value={pin} />
			<div class="mt-4 grid grid-cols-3 gap-3">
				{#each ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as d (d)}
					<button
						type="button"
						class="h-20 rounded-2xl bg-stone-100 text-3xl font-semibold active:bg-stone-300"
						onclick={() => press(d)}
					>
						{d}
					</button>
				{/each}
				<button
					type="button"
					class="h-20 rounded-2xl bg-stone-100 text-2xl active:bg-stone-300"
					onclick={() => (pin = pin.slice(0, -1))}
					aria-label="Löschen"
				>
					⌫
				</button>
				<button
					type="button"
					class="h-20 rounded-2xl bg-stone-100 text-3xl font-semibold active:bg-stone-300"
					onclick={() => press('0')}
				>
					0
				</button>
				<button
					class="h-20 rounded-2xl bg-teal-700 text-2xl font-bold text-white active:bg-teal-900 disabled:opacity-40"
					disabled={pin.length < 4 || submitting}
				>
					OK
				</button>
			</div>
		</form>
		<button type="button" class="mt-4 w-full py-3 text-lg text-stone-500" onclick={onclose}>
			Abbrechen
		</button>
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
