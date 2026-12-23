<script lang="ts">
	import { AVATARS, COLORS, colorName } from '#lib/profile.js';

	let {
		avatar = $bindable(AVATARS[0]),
		color = $bindable(COLORS[0])
	}: { avatar?: string; color?: string } = $props();
</script>

<fieldset>
	<legend class="label">Avatar</legend>
	<div class="grid grid-cols-6 gap-2 sm:grid-cols-8">
		{#each AVATARS as a (a)}
			<label
				class="flex aspect-square cursor-pointer items-center justify-center rounded-control text-2xl ring-2 focus-within-ring transition {avatar ===
				a
					? 'bg-accent-soft ring-accent'
					: 'ring-transparent hover:bg-raised'}"
			>
				<input type="radio" name="avatar" value={a} bind:group={avatar} class="sr-only" />{a}
			</label>
		{/each}
	</div>
</fieldset>

<fieldset>
	<legend class="label">Farbe</legend>
	<div class="flex flex-wrap gap-2">
		{#each COLORS as c (c)}
			<label
				class="size-11 cursor-pointer rounded-full ring-offset-4 ring-offset-surface focus-within-ring transition {color ===
				c
					? 'ring-2 ring-fg'
					: ''}"
				style="background-color: {c};"
			>
				<input type="radio" name="color" value={c} bind:group={color} class="sr-only" />
				<span class="sr-only">{colorName(c)}</span>
			</label>
		{/each}
	</div>
</fieldset>
