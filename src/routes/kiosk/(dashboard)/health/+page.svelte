<script lang="ts">
	import Avatar from '#lib/components/Avatar.svelte';
	import DoseList from '#lib/components/DoseList.svelte';
	import { levelWord, pollenFor, pollenLabel, uvWord } from '#lib/health.js';
	import { kiosk } from '#lib/kiosk.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();
	/** Medizin zeigt das Tablet nur Angemeldeten (oder im Babysitter-Modus) – Gäste sehen nichts */
	const hidden = $derived(!ctx.activeMember && !data.babysitterUntil);
	const due = $derived(data.slots.filter((s) => !s.given).length);

	const memberOf = (id: string) => data.members.find((m) => m.id === id);
	const levelClass = (n: number) =>
		n >= 2.5 ? 'text-danger' : n >= 2 ? 'text-warn' : n >= 1 ? 'text-fg' : 'text-muted';
</script>

<svelte:head><title>Gesundheit · FamHub</title></svelte:head>

<div
	class="grid min-h-0 grow grid-cols-[minmax(0,3fr)_minmax(0,2fr)] grid-rows-[minmax(0,1fr)] gap-5"
>
	<section
		class="flex min-h-0 flex-col rounded-card border border-line bg-surface p-5"
		aria-labelledby="meds-heading"
	>
		<h2 id="meds-heading" class="mb-3 text-2xl font-bold">💊 Medizin heute</h2>
		{#if hidden}
			<div class="flex flex-col items-center gap-3 py-8 text-center" data-testid="dose-hidden">
				<span class="text-6xl" aria-hidden="true">🔒</span>
				<p class="text-2xl font-semibold">
					{due
						? `Heute ist noch ${due === 1 ? 'eine Medizin' : `${due}× Medizin`} dran.`
						: 'Medizin'}
				</p>
				<button
					type="button"
					class="btn-primary min-h-14 px-6 text-xl"
					onclick={() => ctx.withMember(() => {}, 'Wer schaut? Tippe unten auf dein Bild 👇')}
				>
					Anzeigen
				</button>
			</div>
		{:else}
			<div class="min-h-0 overflow-y-auto">
				<DoseList
					slots={data.slots}
					doses={data.doses}
					asNeeded={data.asNeeded}
					members={data.members}
				/>
			</div>
		{/if}
	</section>

	<section
		class="flex min-h-0 flex-col gap-4 rounded-card border border-line bg-surface p-5"
		aria-labelledby="air-heading"
	>
		<h2 id="air-heading" class="text-2xl font-bold">🤧 Pollen & ☀️ UV</h2>
		{#if data.uv !== null}
			<p class="text-xl">
				UV-Index heute <strong>{data.uv}</strong> – {uvWord(data.uv)}{data.uv >= 3
					? '. Sonnencreme!'
					: ''}
			</p>
		{/if}
		{#if !data.pollen.configured}
			<p class="text-lg text-muted">
				<span aria-hidden="true">📱</span> Pollenflug lässt sich in der App unter „Gesundheit“ einstellen.
			</p>
		{:else if !data.pollen.days}
			<p class="text-lg text-muted">Gerade keine Pollenvorhersage.</p>
		{:else}
			<ul class="space-y-3">
				{#each data.pollen.people as p (p.id)}
					<li class="flex items-start gap-3" data-testid="pollen-person">
						{#if memberOf(p.id)}<Avatar member={memberOf(p.id)!} size="md" />{/if}
						<div class="min-w-0">
							<p class="text-xl font-bold">{memberOf(p.id)?.displayName}</p>
							{#each [{ label: 'Heute', day: data.pollen.days.today }, { label: 'Morgen', day: data.pollen.days.tomorrow }] as d (d.label)}
								<p class="text-xl">
									<span class="text-muted">{d.label}:</span>
									{#if pollenFor(d.day, p.allergies).hits.length}
										{#each pollenFor(d.day, p.allergies).hits as h, i (h.key)}
											<span class={levelClass(h.level)}>
												{pollenLabel(h.key)}
												{levelWord(h.level)}{i < pollenFor(d.day, p.allergies).hits.length - 1
													? ', '
													: ''}
											</span>
										{/each}
									{:else}
										<span class="text-success">nichts</span>
									{/if}
								</p>
							{/each}
						</div>
					</li>
				{/each}
			</ul>
			<p class="mt-auto text-sm text-muted">Pollenflug-Gefahrenindex: Deutscher Wetterdienst</p>
		{/if}
	</section>
</div>
