<script lang="ts">
	import Sprout from '@lucide/svelte/icons/sprout';
	import Avatar from '#lib/components/Avatar.svelte';
	import KioskEmpty from '#lib/components/KioskEmpty.svelte';
	import PlantPot from '#lib/components/PlantPot.svelte';
	import { kiosk } from '#lib/kiosk.js';
	import { BLOOM_WEEKS, STAGE_LABELS } from '#lib/motivation/garden.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();
	const me = $derived(ctx.activeMember?.id ?? null);

	type Plant = (typeof data.plants)[number];

	/** Ein Beet pro Person, in der Reihenfolge der Familie */
	const beds = $derived(
		data.members
			.map((m) => ({ member: m, plants: data.plants.filter((p) => p.memberId === m.id) }))
			.filter((b) => b.plants.length > 0)
			// Wer angemeldet ist, sieht das eigene Beet zuerst
			.sort((a, b) => Number(b.member.id === me) - Number(a.member.id === me))
	);
</script>

<div class="flex min-h-0 grow flex-col gap-4">
	<div class="flex items-center justify-between gap-4">
		<h2 class="flex items-center gap-3 text-2xl font-bold">
			<Sprout class="size-7 text-accent" aria-hidden="true" />Gewohnheits-Garten
		</h2>
		{#if beds.length}
			<p class="flex items-center gap-2 text-lg text-muted">
				<span aria-hidden="true">💧</span>= heute noch gießen
			</p>
		{/if}
	</div>

	{#if beds.length === 0}
		<KioskEmpty
			icon="🌱"
			title="Hier wächst noch nichts."
			text="Wird eine Aufgabe zur Gewohnheit, wächst hier eine Pflanze. Nach {BLOOM_WEEKS} Wochen blüht sie."
			app="Aufgaben › Gewohnheit"
		/>
	{:else}
		<div class="flex min-h-0 grow gap-4 overflow-x-auto pb-1">
			{#each beds as bed (bed.member.id)}
				<section
					class="flex max-w-xl min-w-72 flex-1 flex-col gap-3 rounded-card border p-4 {bed.member
						.id === me
						? 'border-accent/60 bg-accent-soft/40'
						: 'border-line bg-surface'}"
					aria-label="Garten von {bed.member.displayName}"
					data-testid="garden-bed"
				>
					<header class="flex items-center gap-3">
						<Avatar member={bed.member} size="lg" />
						<p class="text-2xl font-bold break-words hyphens-auto">{bed.member.displayName}</p>
					</header>
					<ul
						class="grid min-h-0 grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] content-start gap-3 overflow-y-auto"
					>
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
		class="flex flex-col items-center gap-1.5 rounded-control border-2 p-3 text-center {plant.stage ===
		'bloom'
			? 'border-accent/60 bg-accent-soft'
			: plant.thirsty
				? 'border-info/50 bg-raised'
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
		<span class="h-2 w-20 rounded-full bg-[#6b4a2b]" aria-hidden="true"></span>
		<span class="text-lg leading-tight font-semibold break-words hyphens-auto">
			<span aria-hidden="true">{plant.choreIcon}</span>
			{plant.title}
		</span>
		{#if plant.stage === 'bloom'}
			<span class="text-lg font-semibold text-accent">blüht! 🎉</span>
		{:else}
			<span class="text-base text-muted">{STAGE_LABELS[plant.stage]}</span>
			<span
				class="h-2.5 w-full overflow-hidden rounded-full bg-overlay"
				role="progressbar"
				aria-label="Bis zur Blüte"
				aria-valuemin={0}
				aria-valuemax={plant.target}
				aria-valuenow={plant.growth}
			>
				<span
					class="block h-full rounded-full bg-accent"
					style="width: {Math.round((plant.growth / plant.target) * 100)}%"
				></span>
			</span>
		{/if}
	</li>
{/snippet}
