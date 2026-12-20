<script lang="ts">
	import { AVATARS, COLORS } from '#lib/profile.js';

	let {
		avatar = $bindable(AVATARS[0]),
		color = $bindable(COLORS[0])
	}: { avatar?: string; color?: string } = $props();
</script>

<fieldset>
	<legend class="label">Avatar</legend>
	<div class="grid grid-cols-8 gap-2">
		{#each AVATARS as a (a)}
			<label
				class="flex aspect-square cursor-pointer items-center justify-center rounded-xl text-2xl ring-2 transition {avatar ===
				a
					? 'bg-teal-50 ring-teal-600'
					: 'ring-transparent hover:bg-stone-100'}"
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
				class="size-9 cursor-pointer rounded-full ring-offset-2 transition {color === c
					? 'ring-2'
					: ''}"
				style="background-color: {c}; --tw-ring-color: {c};"
			>
				<input type="radio" name="color" value={c} bind:group={color} class="sr-only" />
				<span class="sr-only">{c}</span>
			</label>
		{/each}
	</div>
</fieldset>
