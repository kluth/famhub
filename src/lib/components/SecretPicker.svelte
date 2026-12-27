<script lang="ts">
	/**
	 * „Geheim vor …“ und „Nur für mich“ für Termine, Countdowns, Einkauf, Pakete und Pinnwand.
	 * Formularfelder: `hiddenFrom` (je Person) und `private`.
	 */
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import Avatar from './Avatar.svelte';

	let {
		members,
		me,
		hiddenFrom = [],
		privateTo = null,
		allowPrivate = false
	}: {
		members: { id: string; displayName: string; avatar: string; color: string }[];
		me: string;
		hiddenFrom?: readonly string[];
		privateTo?: string | null;
		/** „Nur für mich“ anbieten (Eltern, Kinder ab 10) */
		allowPrivate?: boolean;
	} = $props();

	const uid = $props.id();
	const others = $derived(members.filter((m) => m.id !== me));
</script>

<details
	class="rounded-lg border border-line px-3 py-2"
	open={hiddenFrom.length > 0 || !!privateTo}
>
	<summary class="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
		<EyeOff class="size-4" aria-hidden="true" /> Geheim vor …
	</summary>
	<fieldset class="mt-2 space-y-2" aria-describedby="{uid}-hint">
		<legend class="sr-only">Geheim vor</legend>
		<div class="flex flex-wrap gap-2">
			{#each others as m (m.id)}
				<label
					class="flex cursor-pointer items-center gap-2 rounded-full border border-line py-1 pr-3 pl-1 focus-within-ring has-checked:border-warn has-checked:bg-warn/10"
				>
					<input
						type="checkbox"
						name="hiddenFrom"
						value={m.id}
						checked={hiddenFrom.includes(m.id)}
						class="sr-only"
					/>
					<Avatar member={m} size="sm" />
					<span class="text-sm">{m.displayName}</span>
				</label>
			{/each}
		</div>
		{#if allowPrivate}
			<label class="flex min-h-11 items-center gap-2">
				<input type="checkbox" name="private" class="size-5 rounded" checked={privateTo === me} />
				<span>Nur für mich</span>
			</label>
		{/if}
		<p id="{uid}-hint" class="text-sm text-muted">
			Wer angehakt ist, sieht es nicht – weder in der App noch am Tablet, und FamHub erwähnt es ihm
			gegenüber nie. Am Tablet erscheint es nur, wenn ausschließlich Eingeweihte davorstehen.
		</p>
	</fieldset>
</details>
