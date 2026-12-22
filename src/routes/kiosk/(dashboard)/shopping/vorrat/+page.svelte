<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Pantry from '#lib/components/Pantry.svelte';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();
	const submit = (onSuccess?: (data: Record<string, unknown> | undefined) => void) =>
		kioskSubmit(ctx, onSuccess);
</script>

<section
	class="flex min-h-0 grow flex-col rounded-card border border-line bg-surface p-6"
	aria-labelledby="pantry-title"
>
	<div class="mb-4 flex items-center gap-3">
		<a href="/kiosk/shopping" class="btn-ghost size-14 p-0" aria-label="Zurück zur Einkaufsliste">
			<ArrowLeft class="size-7" aria-hidden="true" />
		</a>
		<h2 id="pantry-title" class="text-2xl font-bold">🥫 Vorrat &amp; Haltbarkeit</h2>
	</div>
	<Pantry
		items={data.items}
		recipes={data.recipes}
		today={data.today}
		large
		recipeHref={(id) => `/kiosk/meals/rezept/${id}`}
		{submit}
	/>
</section>
