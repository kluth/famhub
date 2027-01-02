<script lang="ts">
	import { hoursText } from '#lib/sitter-hours.js';
	import { monthName } from '#lib/milestones.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const money = (c: number) =>
		(c / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
	const dm = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}`;
</script>

<svelte:head><title>Quittung {data.name} · {monthName(data.month)}</title></svelte:head>

<div class="mb-4 flex gap-2 print:hidden">
	<button class="btn-primary" type="button" onclick={() => window.print()}>Drucken / PDF</button>
	<a class="btn-secondary" href="/app/babysitter-stunden?monat={data.month}">Zurück</a>
</div>

<article class="space-y-4 card" data-testid="sitter-receipt">
	<h1 class="text-2xl font-bold">Quittung Kinderbetreuung</h1>
	<p>
		{data.name} hat im {monthName(data.month)}
		{data.month.slice(0, 4)} bei {data.family} die Kinder betreut: insgesamt
		<strong>{hoursText(data.total.minutes)}</strong> für <strong>{money(data.total.cents)}</strong>.
	</p>
	<table class="w-full text-left">
		<thead>
			<tr>
				<th scope="col">Tag</th><th scope="col">Zeit</th><th scope="col">Dauer</th><th scope="col">
					Betrag
				</th>
			</tr>
		</thead>
		<tbody>
			{#each data.rows as r, i (i)}
				<tr>
					<td>{dm(r.day)}</td><td>{r.from}–{r.to}</td><td>{hoursText(r.minutes)}</td><td>
						{money(r.cents)}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
	<p class="hint text-sm text-muted">
		Für die Steuer zählen Kinderbetreuungskosten nur mit Rechnung oder Quittung und Zahlung aufs
		Konto (nicht bar).
	</p>
	<div class="grid grid-cols-2 gap-8 pt-10">
		<p class="border-t border-line pt-1 text-sm">Ort, Datum, Unterschrift {data.name}</p>
		<p class="border-t border-line pt-1 text-sm">Unterschrift {data.parent}</p>
	</div>
</article>
