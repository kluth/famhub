<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { monthName } from '#lib/milestones.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const months = Array.from({ length: 12 }, (_, i) => i + 1);
	const mm = (m: number) => `${data.year}-${String(m).padStart(2, '0')}`;
</script>

<svelte:head><title>Fotokalender {data.year} · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">🗓️ Fotokalender {data.year}</h1>
<p class="text-muted">
	Je Monat ein Foto aus eurer Sammlung, das in diesem Monat entstanden ist. Alle geben Daumen, die
	Eltern legen fest – ohne Festlegung gewinnt das Foto mit den meisten Daumen.
	<a class="underline" href="/app/fotokalender/druck?jahr={data.year}">Zur Druckansicht</a>
	(als PDF speichern oder drucken).
</p>

<nav class="flex flex-wrap gap-2" aria-label="Monat">
	<a class="btn-secondary" href="?jahr={data.year - 1}&monat={data.month}">← {data.year - 1}</a>
	{#each months as m (m)}
		<a
			class={m === data.month ? 'btn-primary' : 'btn-secondary'}
			href="?jahr={data.year}&monat={m}"
			aria-current={m === data.month ? 'page' : undefined}
		>
			{monthName(mm(m)).slice(0, 3)}{data.done.includes(m) ? ' ✓' : ''}
		</a>
	{/each}
	<a class="btn-secondary" href="?jahr={data.year + 1}&monat={data.month}">{data.year + 1} →</a>
</nav>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

<section class="space-y-3 card" aria-labelledby="m-h">
	<h2 id="m-h" class="text-lg font-bold">{monthName(mm(data.month))}</h2>
	{#if data.candidates.length}
		<ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
			{#each data.candidates as c (c.id)}
				<li
					class="space-y-2 rounded-xl border p-2 {c.id === data.pick
						? 'border-accent'
						: 'border-line'}"
					data-testid="calendar-candidate"
				>
					<img
						src="/media/photo/{c.id}?thumb"
						alt="Foto vom {c.takenAt ?? 'unbekannten Tag'}"
						class="aspect-[4/3] w-full rounded-lg object-cover"
						loading="lazy"
					/>
					{#if c.id === data.pick}
						<p class="text-sm font-semibold">
							{data.chosen === c.id ? '📌 Im Kalender' : '🏆 Vorne'}
						</p>
					{/if}
					<div class="flex flex-wrap gap-2">
						<form
							method="POST"
							action="?jahr={data.year}&monat={data.month}&/vote"
							{@attach enhanced()}
						>
							<input type="hidden" name="id" value={c.id} />
							<button
								class={c.mine ? 'btn-primary' : 'btn-secondary'}
								aria-pressed={c.mine}
								aria-label="Daumen für das Foto vom {c.takenAt ?? 'unbekannten Tag'}: {c.votes}"
							>
								👍 {c.votes}
							</button>
						</form>
						{#if data.parent && data.chosen !== c.id}
							<form
								method="POST"
								action="?jahr={data.year}&monat={data.month}&/choose"
								{@attach enhanced()}
							>
								<input type="hidden" name="id" value={c.id} />
								<input type="hidden" name="year" value={data.year} />
								<input type="hidden" name="month" value={data.month} />
								<button class="btn-secondary">Festlegen</button>
							</form>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-muted">
			Aus diesem Monat gibt es noch keine Fotos. Fotos kommen über „Fotos“ (Hochladen oder Google
			Fotos) dazu.
		</p>
	{/if}
</section>
