<script lang="ts">
	import BackLink from '#lib/components/BackLink.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Jahresrückblick · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Jahresrückblick</h1>
<p class="hint text-sm text-muted">
	Was euer Jahr ausgemacht hat. Die Zahlen eines Jahres bleiben hier, auch wenn alte Fotos oder
	Einträge längst aufgeräumt sind.
</p>

{#each data.years as y (y.year)}
	<section class="space-y-3 card" aria-labelledby="year-{y.year}" data-testid="year-review">
		<h2 id="year-{y.year}" class="text-xl font-bold">
			{y.year}
			{#if y.live}<span class="text-sm font-normal text-muted">bis heute</span>{/if}
		</h2>
		<ul class="space-y-1" data-testid="year-lines">
			{#each y.lines as line (line)}
				<li>{line}</li>
			{/each}
		</ul>
		{#if y.stats.points.length > 1}
			<p class="text-sm text-muted">
				Punkte: {y.stats.points.map((p) => `${p.name} ${p.points}`).join(' · ')}
			</p>
		{/if}
		{#if y.stats.topDishes.length > 1}
			<p class="text-sm text-muted">
				Lieblingsessen: {y.stats.topDishes.map((d) => `${d.title} (${d.times}×)`).join(', ')}
			</p>
		{/if}
		{#if y.stats.moments.length}
			<h3 class="font-semibold">Gemerkte Momente</h3>
			<ul class="grid grid-cols-3 gap-2 sm:grid-cols-4" data-testid="year-moments">
				{#each y.stats.moments as id (id)}
					<li class="aspect-square overflow-hidden rounded-control bg-raised">
						<img
							src="/media/photo/{id}?thumb"
							alt="Gemerkter Moment"
							loading="lazy"
							class="size-full object-cover"
							onerror={(e) => ((e.currentTarget as HTMLImageElement).hidden = true)}
						/>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/each}
