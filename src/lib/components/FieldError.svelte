<script lang="ts">
	import CircleAlert from '@lucide/svelte/icons/circle-alert';

	/** Fehler direkt unter dem Feld; das Feld verweist per aria-describedby auf `{name}-fehler`. */
	let {
		form,
		name
	}: { form: { error?: string; field?: string } | null | undefined; name: string } = $props();
</script>

{#if form?.error && form.field === name}
	<p id="{name}-fehler" class="mt-1.5 flex items-start gap-1.5 text-sm text-danger" role="alert">
		<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{form.error}
	</p>
{/if}
