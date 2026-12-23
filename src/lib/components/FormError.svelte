<script lang="ts">
	/**
	 * Fehlermeldung eines Formulars als Hinweis oben.
	 * fields: Felder, die ihren Fehler selbst anzeigen (FieldError) – dann bleibt der Hinweis oben weg.
	 */
	let {
		form,
		fields = []
	}: { form: { error?: string; field?: string } | null | undefined; fields?: string[] } = $props();
	const atField = $derived(!!form?.field && fields.includes(form.field));
</script>

{#if form?.error && !atField}
	<p class="mb-4 alert-error" role="alert">{form.error}</p>
{/if}
