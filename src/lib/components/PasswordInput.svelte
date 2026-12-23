<script lang="ts">
	import Eye from '@lucide/svelte/icons/eye';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import type { HTMLInputAttributes } from 'svelte/elements';

	/**
	 * Passwortfeld mit sichtbarem Label und Knopf zum Anzeigen.
	 * Der Knopf heißt bewusst nicht „Passwort …“, damit das Label eindeutig bleibt.
	 */
	let {
		id,
		label,
		hint,
		invalid = false,
		errorId,
		...rest
	}: {
		id: string;
		label: string;
		hint?: string;
		invalid?: boolean;
		errorId?: string;
	} & Omit<HTMLInputAttributes, 'id' | 'type'> = $props();

	let visible = $state(false);
	const describedBy = $derived(
		[hint ? `${id}-hinweis` : null, invalid && errorId ? errorId : null]
			.filter(Boolean)
			.join(' ') || undefined
	);
</script>

<label class="label" for={id}>{label}</label>
<div class="relative">
	<input
		class="input pr-14"
		{id}
		type={visible ? 'text' : 'password'}
		autocapitalize="none"
		spellcheck="false"
		aria-invalid={invalid ? true : undefined}
		aria-describedby={describedBy}
		{...rest}
	/>
	<button
		type="button"
		class="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-control text-muted hover:text-fg"
		aria-label="Klartext zeigen"
		aria-pressed={visible}
		aria-controls={id}
		onclick={() => (visible = !visible)}
	>
		{#if visible}<EyeOff class="size-5" aria-hidden="true" />{:else}<Eye
				class="size-5"
				aria-hidden="true"
			/>{/if}
	</button>
</div>
{#if hint}<p id="{id}-hinweis" class="mt-1.5 text-sm text-muted">{hint}</p>{/if}
