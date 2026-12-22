<script lang="ts">
	import Sprout from '@lucide/svelte/icons/sprout';
	import Avatar from '#lib/components/Avatar.svelte';
	import PlantPot from '#lib/components/PlantPot.svelte';
	import { BLOOM_WEEKS, STAGE_LABELS } from '#lib/motivation/garden.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Plant = (typeof data.plants)[number];

	/** Ein Beet pro Person, in der Reihenfolge der Familie */
	const beds = $derived(
		data.members
			.map((m) => ({ member: m, plants: data.plants.filter((p) => p.memberId === m.id) }))
			.filter((b) => b.plants.length > 0)
	);
</script>

<div class="flex min-h-0 grow flex-col gap-4">
	<div class="flex items-center justify-between gap-4">
		<h2 class="flex items-center gap-3 text-2xl font-bold">
			<Sprout class="size-7 text-accent" aria-hidden="true" />Gewohnheits-Garten
		</h2>
		<p class="text-lg text-muted">
			Jeder geschaffte Tag lässt die Pflanze wachsen · 💧 heute noch gießen
		</p>
	</div>

	{#if beds.length === 0}
		<div class="m-auto max-w-xl space-y-3 text-center">
			<p class="text-7xl" aria-hidden="true">🌱</p>
			<p class="text-2xl font-semibold">Hier wächst noch nichts.</p>
			<p class="text-lg text-muted">
				Die Eltern können Aufgaben in der App als Gewohnheit markieren – dann wächst hier für jeden
				eine Pflanze. Nach etwa {BLOOM_WEEKS} Wochen blüht sie.
			</p>
		</div>
	{:else}
		<div class="flex min-h-0 grow gap-4 overflow-x-auto pb-1">
			{#each beds as bed (bed.member.id)}
				<section
					class="flex w-72 shrink-0 flex-col gap-3 rounded-card border border-line bg-surface p-4"
					aria-label="Garten von {bed.member.displayName}"
					data-testid="garden-bed"
				>
					<header class="flex items-center gap-3">
						<Avatar member={bed.member} size="md" />
						<p class="text-xl font-bold break-words hyphens-auto">{bed.member.displayName}</p>
					</header>
					<ul class="grid min-h-0 grid-cols-2 content-start gap-3 overflow-y-auto">
						{#each bed.plants as plant (plant.choreId)}
							{@render pot(plant)}
						{/each}
					</ul>
				</section>
			{/each}
		</div>
	{/if}
</div>

{#snippet pot(plant: Plant)}
	<li
		class="flex flex-col items-center gap-1 rounded-control border p-3 text-center {plant.stage ===
		'bloom'
			? 'border-accent/60 bg-accent-soft'
			: 'border-line bg-raised'}"
		data-testid="garden-plant"
	>
		<PlantPot
			icon={plant.icon}
			stage={plant.stage}
			growth={plant.growth}
			target={plant.target}
			thirsty={plant.thirsty}
			size="lg"
		/>
		<span class="h-2 w-16 rounded-full bg-[#6b4a2b]" aria-hidden="true"></span>
		<span class="text-base leading-tight font-semibold">
			<span aria-hidden="true">{plant.choreIcon}</span>
			{plant.title}
		</span>
		<span class="text-sm {plant.stage === 'bloom' ? 'text-accent' : 'text-muted'}">
			{plant.stage === 'bloom' ? 'blüht! 🎉' : STAGE_LABELS[plant.stage]}
		</span>
	</li>
{/snippet}
