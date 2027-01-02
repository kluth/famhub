<script lang="ts">
	import { monthName } from '#lib/milestones.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
	const mm = (m: number) => `${data.year}-${String(m).padStart(2, '0')}`;
</script>

<svelte:head><title>Fotokalender {data.year} · {data.family}</title></svelte:head>

<div class="space-y-3 print:hidden">
	<h1 class="text-2xl font-bold">Fotokalender {data.year} – Druckansicht</h1>
	<p class="hint text-muted">
		Jedes Blatt passt auf eine A4-Seite quer. Im Druckdialog „Als PDF speichern“ wählen, um den
		Kalender zur Druckerei zu geben.
	</p>
	<div class="flex gap-2">
		<button class="btn-primary" type="button" onclick={() => window.print()}>Drucken / PDF</button>
		<a class="btn-secondary" href="/app/fotokalender?jahr={data.year}">Zurück zur Auswahl</a>
	</div>
</div>

{#each data.months as m (m.month)}
	<section class="calendar-sheet my-4 grid gap-4 card md:grid-cols-2" data-testid="calendar-sheet">
		<div class="flex items-center justify-center">
			{#if m.photo}
				<img
					src="/media/photo/{m.photo}"
					alt="Foto für {monthName(mm(m.month))}"
					class="max-h-[60vh] w-full rounded-xl object-cover"
				/>
			{:else}
				<p class="text-muted">Noch kein Foto für {monthName(mm(m.month))}.</p>
			{/if}
		</div>
		<div>
			<h2 class="text-3xl font-bold">{monthName(mm(m.month))} {data.year}</h2>
			<table class="mt-3 w-full table-fixed text-center">
				<thead>
					<tr>
						{#each DAYS as d (d)}<th scope="col" class="py-1 text-sm">{d}</th>{/each}
					</tr>
				</thead>
				<tbody>
					{#each m.weeks as week, wi (wi)}
						<tr>
							{#each week as day, di (di)}
								<td class="h-14 border border-line align-top text-sm">
									{#if day}
										<span class="font-semibold">{day}</span>
										{#if m.birthdays[day]}
											<span class="block text-xs">🎂 {m.birthdays[day].join(', ')}</span>
										{/if}
									{/if}
								</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
{/each}

<style>
	@media print {
		.calendar-sheet {
			break-after: page;
			margin: 0;
			border: none;
		}
	}
</style>
