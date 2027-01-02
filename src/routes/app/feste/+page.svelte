<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const upcoming = $derived(data.parties.filter((p) => !p.past).reverse());
	const past = $derived(data.parties.filter((p) => p.past));
</script>

<svelte:head><title>Feste · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Feste</h1>
<p class="hint text-sm text-muted">
	Geburtstagsfeier & Co.: Gäste mit Zusage-Link, Allergien, Abholer, Mitgebsel, Ablauf und eigene
	Einkaufsliste. Eine Woche nach dem Fest löscht FamHub die Gastdaten.
</p>

<FormError {form} />

{#if upcoming.length}
	<section class="space-y-2" aria-label="Geplante Feste">
		{#each upcoming as p (p.id)}
			<a class="flex items-center gap-3 card" href="/app/feste/{p.id}" data-testid="party">
				<span class="text-2xl" aria-hidden="true">🎉</span>
				<span class="grow">
					<span class="block font-semibold">{p.title}</span>
					<span class="text-sm text-muted">{p.label}{p.forName ? ` · für ${p.forName}` : ''}</span>
				</span>
			</a>
		{/each}
	</section>
{/if}

<details class="card" open={!upcoming.length}>
	<summary class="cursor-pointer font-semibold">Neues Fest planen</summary>
	<form method="POST" action="?/create" class="mt-3 space-y-3" {@attach enhanced()}>
		<div>
			<label class="label" for="party-title">Titel</label>
			<input
				class="input"
				id="party-title"
				name="title"
				required
				maxlength="80"
				placeholder="Bens 9. Geburtstag"
			/>
		</div>
		<div class="grid gap-3 sm:grid-cols-3">
			<div>
				<label class="label" for="party-day">Datum</label>
				<input class="input" id="party-day" name="day" type="date" required min={data.today} />
			</div>
			<div>
				<label class="label" for="party-start">Von</label>
				<input class="input" id="party-start" name="startTime" type="time" />
			</div>
			<div>
				<label class="label" for="party-end">Bis</label>
				<input class="input" id="party-end" name="endTime" type="time" />
			</div>
		</div>
		{#if data.children.length}
			<div>
				<label class="label" for="party-for">Für</label>
				<select class="input" id="party-for" name="forMemberId">
					<option value="">–</option>
					{#each data.children as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
				</select>
			</div>
		{/if}
		<div>
			<label class="label" for="party-place">Ort</label>
			<input class="input" id="party-place" name="place" maxlength="120" placeholder="Zu Hause" />
		</div>
		<button class="btn-primary">Fest anlegen</button>
	</form>
</details>

{#if past.length}
	<section class="space-y-2" aria-label="Vergangene Feste">
		<h2 class="eyebrow text-subtle">Vorbei</h2>
		{#each past as p (p.id)}
			<a class="flex items-center gap-3 card bg-canvas" href="/app/feste/{p.id}">
				<span class="grow">{p.title} <span class="text-sm text-muted">· {p.label}</span></span>
			</a>
		{/each}
	</section>
{/if}
