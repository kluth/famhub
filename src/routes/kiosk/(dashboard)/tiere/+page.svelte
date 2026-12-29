<script lang="ts">
	import KioskEmpty from '#lib/components/KioskEmpty.svelte';
	import { enhanced } from '#lib/forms.js';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import { PET_SPECIES } from '#lib/pets.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();
</script>

<svelte:head><title>Tiere · FamHub</title></svelte:head>

<div class="flex min-h-0 grow flex-col gap-4">
	<h2 class="text-2xl font-bold"><span aria-hidden="true">🐾</span> Tiere heute</h2>
	{#if !data.pets.length}
		<KioskEmpty
			icon="🐾"
			title="Noch kein Tier eingetragen."
			text="Mit Tagesablauf zum Abhaken, Impfungen und Tiersitter-Zettel."
			app="Mehr › Haustiere"
		/>
	{:else}
		<div class="flex min-h-0 grow gap-4 overflow-x-auto pb-1">
			{#each data.pets as p (p.id)}
				<section
					class="flex max-w-xl min-w-72 flex-1 flex-col gap-3 rounded-card border border-line bg-surface p-4"
					aria-label={p.name}
					data-testid="kiosk-pet"
				>
					<p class="text-2xl font-bold">
						<span aria-hidden="true">{PET_SPECIES[p.species].icon}</span>
						{p.name}
					</p>
					<ul class="flex flex-col gap-2">
						{#each p.routine as s (s.key)}
							<li>
								<form method="POST" action="?/slot" {@attach enhanced(kioskSubmit(ctx))}>
									<input type="hidden" name="petId" value={p.id} />
									<input type="hidden" name="slot" value={s.key} />
									{#if s.done}<input type="hidden" name="undo" value="1" />{/if}
									<button
										class="flex min-h-14 w-full items-center gap-3 rounded-control border px-4 text-left text-xl {s.done
											? 'border-success bg-success-soft text-success'
											: 'border-line bg-raised'}"
										aria-pressed={s.done}
									>
										<span aria-hidden="true">{s.done ? '✅' : '⬜'}</span>
										<span class="grow">{s.time} {s.task}</span>
										{#if s.by}<span class="text-base text-muted">{s.by}</span>{/if}
									</button>
								</form>
							</li>
						{/each}
					</ul>
					{#if p.care.some((c) => c.state === 'due')}
						<p class="text-lg text-warn">
							Fällig: {p.care
								.filter((c) => c.state === 'due')
								.map((c) => c.title)
								.join(', ')}
						</p>
					{/if}
				</section>
			{/each}
		</div>
	{/if}
</div>
