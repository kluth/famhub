<script lang="ts">
	import HouseIcon from '@lucide/svelte/icons/house-plus';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Noch keine Familie · FamHub</title></svelte:head>

<div class="card text-center">
	<span
		class="mx-auto flex size-14 items-center justify-center rounded-full bg-raised text-muted"
		aria-hidden="true"
	>
		<HouseIcon class="size-7" />
	</span>
	<h1 class="mt-4 text-xl font-bold">Noch keine Familie</h1>
	{#if data.user.isServerAdmin}
		<p class="mt-2 text-muted">
			Erstelle im Admin-Bereich einen Einladungslink und öffne ihn, um deine Familie anzulegen.
		</p>
		<a href="/admin" class="mt-6 btn-primary">Zum Admin-Bereich</a>
	{:else}
		<p class="mt-2 text-muted">
			Dein Konto gehört (noch) zu keiner Familie, oder die Familie wurde gesperrt. Bitte um einen
			neuen Einladungslink.
		</p>
	{/if}
</div>
