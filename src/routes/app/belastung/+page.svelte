<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const dateFmt = new Intl.DateTimeFormat('de-DE', {
		weekday: 'short',
		day: 'numeric',
		month: 'numeric',
		timeZone: 'UTC'
	});
	const day = (d: string) => dateFmt.format(new Date(`${d}T00:00:00Z`));
	const heavyName = $derived(data.summary.parents.find((p) => p.id === data.summary.heavy)?.name);
	const itemsOf = (id: string) =>
		(data.rows.find((r) => r.id === id)?.items ?? []).toSorted((a, b) =>
			a.day.localeCompare(b.day)
		);
	const KIND = { event: 'Termin', ride: 'Fahrt', due: 'Frist' } as const;
</script>

<svelte:head><title>Wer trägt was? · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">⚖️ Wer trägt was?</h1>
<p class="text-muted">
	Die nächsten {data.days} Tage je Elternteil: eigene Termine, Bringen/Abholen und Fristen. Nur für Eltern
	sichtbar.
</p>

{#if heavyName}
	<section class="space-y-2 card border-warn" aria-labelledby="hint-h" data-testid="load-hint">
		<h2 id="hint-h" class="font-bold">
			{heavyName} trägt gerade {Math.round(
				(data.summary.parents.find((p) => p.id === data.summary.heavy)?.share ?? 0) * 100
			)} % davon.
		</h2>
		{#if data.summary.handover.length}
			<p>Vorschlag zum Verteilen:</p>
			<ul class="list-disc pl-5" data-testid="load-handover">
				{#each data.summary.handover as h (h.day + h.label)}
					<li>{day(h.day)}: {h.label} – könnte {h.to} übernehmen</li>
				{/each}
			</ul>
			<a class="inline-flex min-h-11 items-center font-bold text-accent" href="/app/escort">
				Bringen und Abholen ändern
			</a>
		{:else}
			<p>Vielleicht lässt sich ein Termin verschieben oder absagen.</p>
		{/if}
	</section>
{/if}

<div class="grid gap-4 sm:grid-cols-2">
	{#each data.summary.parents as p (p.id)}
		<section class="space-y-2 card" aria-labelledby="p-{p.id}" data-testid="load-parent">
			<h2 id="p-{p.id}" class="text-lg font-bold">{p.name}</h2>
			<p class="text-sm">
				<strong>{p.total}</strong> Dinge · {p.events} Termine · {p.rides} Fahrten · {p.dues} Fristen
			</p>
			<div class="h-3 rounded-full bg-overlay" aria-hidden="true">
				<div class="h-3 rounded-full bg-accent" style="width: {Math.round(p.share * 100)}%"></div>
			</div>
			<ul class="text-sm">
				{#each itemsOf(p.id) as i, n (n)}
					<li>{day(i.day)} · {KIND[i.kind]}: {i.label}</li>
				{:else}
					<li class="text-muted">Nichts eingetragen.</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>
