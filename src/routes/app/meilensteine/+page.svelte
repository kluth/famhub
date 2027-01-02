<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { MILESTONE_ICONS, monthName } from '#lib/milestones.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const dateFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'UTC' });
	const day = (d: string) => dateFmt.format(new Date(`${d}T00:00:00Z`));
	let title = $state('');
	let icon = $state('⭐');
</script>

<svelte:head><title>Meilensteine · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">🏆 Meilensteine</h1>
<p class="hint text-muted">
	Die Erfolge-Wand: was geschafft ist – vom Seepferdchen bis zum ersten Buch. Dazu jeden Monat ein
	kurzer Rückblick mit Abzeichen, Aufgaben und Punkten.
</p>

{#if data.people.length > 1}
	<nav class="flex flex-wrap gap-2" aria-label="Wessen Wand">
		{#each data.people as p (p.id)}
			<a
				class={p.id === data.who?.id ? 'btn-primary' : 'btn-secondary'}
				href="?wer={p.id}"
				aria-current={p.id === data.who?.id ? 'page' : undefined}
			>
				{p.avatar}
				{p.name}
			</a>
		{/each}
	</nav>
{/if}

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

{#if data.who}
	<section class="space-y-2 card" aria-labelledby="review-h" data-testid="milestone-review">
		<h2 id="review-h" class="text-lg font-bold">Monatsrückblick</h2>
		{#each data.review as r (r.month)}
			<p><strong>{monthName(r.month)}:</strong> {r.text}</p>
		{/each}
	</section>

	<section class="space-y-3 card" aria-labelledby="wall-h">
		<h2 id="wall-h" class="text-lg font-bold">Erfolge-Wand von {data.who.name}</h2>
		{#if data.wall.length}
			<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
				{#each data.wall as m (m.id)}
					<li
						class="flex items-start gap-3 rounded-xl border border-line p-3"
						data-testid="milestone"
					>
						<span class="text-3xl" aria-hidden="true">{m.icon}</span>
						<div class="min-w-0 flex-1">
							<p class="font-semibold">{m.title}</p>
							<p class="text-sm text-muted">{day(m.day)}</p>
						</div>
						<form method="POST" action="?/remove" {@attach enhanced()}>
							<input type="hidden" name="id" value={m.id} />
							<button class="btn-secondary" aria-label="Entfernen: {m.title}">✕</button>
						</form>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="text-muted">Noch leer – der erste Meilenstein wartet.</p>
		{/if}
	</section>

	<section class="space-y-3 card" aria-labelledby="new-h">
		<h2 id="new-h" class="text-lg font-bold">Neuer Meilenstein</h2>
		{#if data.ideas.length}
			<div class="flex flex-wrap gap-2" data-testid="milestone-ideas">
				{#each data.ideas as i (i.title)}
					<button
						type="button"
						class="btn-secondary"
						onclick={() => {
							title = i.title;
							icon = i.icon;
						}}
					>
						{i.icon}
						{i.title}
					</button>
				{/each}
			</div>
		{/if}
		<form method="POST" action="?/add" class="space-y-3" {@attach enhanced()}>
			<input type="hidden" name="memberId" value={data.who.id} />
			<div class="grid gap-3 sm:grid-cols-3">
				<div class="sm:col-span-2">
					<label class="label" for="m-title">Was ist geschafft?</label>
					<input
						class="input"
						id="m-title"
						name="title"
						required
						maxlength="80"
						bind:value={title}
					/>
				</div>
				<div>
					<label class="label" for="m-day">Wann</label>
					<input
						class="input"
						id="m-day"
						name="day"
						type="date"
						max={data.today}
						value={data.today}
					/>
				</div>
			</div>
			<fieldset class="flex flex-wrap gap-2">
				<legend class="label">Bild</legend>
				{#each MILESTONE_ICONS as ic (ic)}
					<label
						class="cursor-pointer rounded-lg border px-2 py-1 text-2xl {icon === ic
							? 'border-accent'
							: 'border-line'}"
					>
						<input type="radio" name="icon" value={ic} bind:group={icon} class="sr-only" />
						<span aria-hidden="true">{ic}</span><span class="sr-only">Bild {ic}</span>
					</label>
				{/each}
			</fieldset>
			<button class="btn-primary" data-testid="milestone-add">Auf die Wand</button>
		</form>
	</section>
{/if}
