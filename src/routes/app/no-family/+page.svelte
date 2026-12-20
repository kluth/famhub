<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<div class="card text-center">
	<p class="text-5xl">🏚️</p>
	<h1 class="mt-4 text-xl font-bold">Noch keine Familie</h1>
	{#if data.user.isServerAdmin}
		<p class="mt-2 text-stone-600">
			Erstelle im Admin-Bereich einen Einladungslink und öffne ihn, um deine Familie anzulegen.
		</p>
		<a href="/admin" class="mt-6 btn-primary">Zum Admin-Bereich</a>
	{:else}
		<p class="mt-2 text-stone-600">
			Dein Konto gehört (noch) zu keiner Familie, oder die Familie wurde gesperrt. Bitte um einen
			neuen Einladungslink.
		</p>
	{/if}
</div>
