<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { BED_EXAMPLES, nights } from '#lib/sleepover.js';
	import { addDays } from '#lib/chores/schedule.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const dateFmt = new Intl.DateTimeFormat('de-DE', {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC'
	});
	const day = (d: string) => dateFmt.format(new Date(`${d}T00:00:00Z`));
	const bedName = (id: string | null) => data.beds.find((b) => b.id === id)?.name ?? 'kein Platz';
</script>

<svelte:head><title>Übernachtungen · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">🛏️ Übernachtungen</h1>
<p class="hint text-muted">
	Wer schläft wann wo? Am Tablet fragt ihr „Wo schläft Oma?“. Vor jeder Anreise steht „Bett
	beziehen“ im Fristenwächter.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

<section class="space-y-3 card" aria-labelledby="plan-h" data-testid="sleep-plan">
	<h2 id="plan-h" class="text-lg font-bold">Nacht für Nacht</h2>
	{#if data.plan.length}
		<ul class="divide-y divide-line">
			{#each data.plan as n (n.date)}
				<li class="py-2" data-testid="sleep-night">
					<p class="font-semibold">Nacht auf {day(addDays(n.date, 1))}</p>
					<ul class="text-sm">
						{#each n.beds.filter((b) => b.guests.length) as b (b.bedId)}
							<li class={b.over ? 'font-semibold text-danger' : ''}>
								{b.name}: {b.guests.join(', ')}{b.over
									? ` – nur ${b.places} ${b.places === 1 ? 'Platz' : 'Plätze'}!`
									: ''}
							</li>
						{/each}
						{#if n.unplaced.length}
							<li class="font-semibold text-warn" data-testid="sleep-unplaced">
								Noch ohne Schlafplatz: {n.unplaced.join(', ')}
							</li>
						{/if}
					</ul>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-muted">Gerade ist kein Besuch eingetragen.</p>
	{/if}
</section>

<section class="space-y-3 card" aria-labelledby="stays-h">
	<h2 id="stays-h" class="text-lg font-bold">Besuch</h2>
	{#if data.stays.length}
		<ul class="divide-y divide-line">
			{#each data.stays as s (s.id)}
				<li class="flex flex-wrap items-center gap-3 py-2" data-testid="sleep-stay">
					<span class="grow">
						<strong>{s.guest}</strong>
						<span class="text-sm text-muted">
							{day(s.arrive)} – {day(s.depart)} · {nights(s).length}
							{nights(s).length === 1 ? 'Nacht' : 'Nächte'} · {bedName(s.bedId)}
						</span>
					</span>
					{#if data.isParent}
						<form
							method="POST"
							action="?/move"
							class="flex items-center gap-2"
							{@attach enhanced()}
						>
							<input type="hidden" name="id" value={s.id} />
							<label class="sr-only" for="move-{s.id}">Schlafplatz für {s.guest}</label>
							<select
								class="input"
								id="move-{s.id}"
								name="bedId"
								value={s.bedId ?? ''}
								onchange={(e) => e.currentTarget.form?.requestSubmit()}
							>
								<option value="">Noch offen</option>
								{#each data.beds as b (b.id)}
									<option value={b.id}>{b.name}</option>
								{/each}
							</select>
						</form>
						<form method="POST" action="?/removeStay" {@attach enhanced()}>
							<input type="hidden" name="id" value={s.id} />
							<button class="btn-secondary" aria-label="Entfernen: {s.guest}">Entfernen</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if data.isParent}
		<form
			method="POST"
			action="?/stay"
			class="space-y-3 border-t border-line pt-3"
			{@attach enhanced()}
			data-testid="sleep-stay-new"
		>
			<div class="grid gap-3 sm:grid-cols-2">
				<div>
					<label class="label" for="st-guest">Wer kommt?</label>
					<input
						class="input"
						id="st-guest"
						name="guest"
						required
						maxlength="60"
						placeholder="Oma"
					/>
				</div>
				<div>
					<label class="label" for="st-bed">Schlafplatz</label>
					<select class="input" id="st-bed" name="bedId">
						<option value="">Noch offen</option>
						{#each data.beds as b (b.id)}
							<option value={b.id}>{b.name}</option>
						{/each}
					</select>
				</div>
				<div>
					<label class="label" for="st-arrive">Anreise</label>
					<input class="input" id="st-arrive" name="arrive" type="date" min={data.today} required />
				</div>
				<div>
					<label class="label" for="st-depart">Abreise</label>
					<input class="input" id="st-depart" name="depart" type="date" min={data.today} required />
				</div>
			</div>
			<button class="btn-primary" data-testid="sleep-stay-add">Besuch eintragen</button>
		</form>
	{/if}
</section>

<section class="space-y-3 card" aria-labelledby="beds-h">
	<h2 id="beds-h" class="text-lg font-bold">Schlafplätze</h2>
	{#if data.beds.length}
		<ul class="divide-y divide-line">
			{#each data.beds as b (b.id)}
				<li class="flex items-center justify-between gap-3 py-2" data-testid="sleep-bed">
					<span>
						{b.name}
						<span class="text-sm text-muted">
							· {b.places}
							{b.places === 1 ? 'Platz' : 'Plätze'}
						</span>
					</span>
					{#if data.isParent}
						<form method="POST" action="?/removeBed" {@attach enhanced()}>
							<input type="hidden" name="id" value={b.id} />
							<button class="btn-secondary" aria-label="Entfernen: {b.name}">Entfernen</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-muted">Noch keine Schlafplätze – z. B. {BED_EXAMPLES.join(', ')}.</p>
	{/if}
	{#if data.isParent}
		<form
			method="POST"
			action="?/bed"
			class="flex flex-wrap items-end gap-3 border-t border-line pt-3"
			{@attach enhanced()}
		>
			<div class="grow">
				<label class="label" for="b-name">Schlafplatz</label>
				<input
					class="input"
					id="b-name"
					name="name"
					required
					maxlength="60"
					placeholder="Gästezimmer"
				/>
			</div>
			<div class="w-28">
				<label class="label" for="b-places">Plätze</label>
				<input class="input" id="b-places" name="places" type="number" min="1" max="6" value="1" />
			</div>
			<button class="btn-primary" data-testid="sleep-bed-add">Hinzufügen</button>
		</form>
	{/if}
</section>
