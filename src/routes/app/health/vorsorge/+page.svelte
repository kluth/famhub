<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const me = $derived(data.member?.id ?? null);
	const mayEdit = (id: string) => isParent || id === me;
	const children = $derived(data.people.filter((p) => p.role === 'child'));
	/** Rückmeldung erscheint am Abschnitt, in dem abgeschickt wurde */
	let at = $state<string | null>(null);
	const from =
		(key: string, reset = true): SubmitFunction =>
		() => {
			at = key;
			return async ({ update }) => update({ reset });
		};
	const de = (day: string | null) =>
		day ? `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}` : '';
	const stateText = {
		never: 'noch nicht eingetragen',
		due: 'wieder dran',
		soon: 'bald dran',
		ok: ''
	};
	const stateClass = {
		never: 'text-muted',
		due: 'text-warn font-semibold',
		soon: 'text-warn',
		ok: 'text-success'
	};
	const nameOf = (id: string) => data.people.find((p) => p.id === id)?.displayName ?? '';
</script>

<svelte:head><title>Vorsorge & Jahreslauf · FamHub</title></svelte:head>

<BackLink href="/app/health" label="Gesundheit" />
<h1 class="text-2xl font-bold">Vorsorge & Jahreslauf</h1>
<p class="hint text-sm text-muted">
	Zahnarzt, Check-up, Grippe im Herbst, Zecken im Sommer: FamHub erinnert, wenn es wieder dran ist.
	Die U-Untersuchungen der Kinder stehen weiter auf der Gesundheitsseite.
</p>

{#snippet feedback(key: string)}
	{#if at === key && form}
		<FormError {form} />
		{#if 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}
	{/if}
{/snippet}

<section class="card p-0" aria-labelledby="routine-heading" data-testid="routines">
	<h2 id="routine-heading" class="px-4 pt-4 text-lg font-bold">🩺 Vorsorge für alle</h2>
	<ul class="divide-y divide-line">
		{#each data.people as p (p.id)}
			<li class="space-y-2 px-4 py-3" data-testid="routine-{p.displayName}">
				<p class="font-semibold">{p.displayName}</p>
				{@render feedback(`routine-${p.id}`)}
				<ul class="space-y-2">
					{#each p.routines as r (r.code)}
						<li class="flex flex-wrap items-center gap-2" data-testid="routine-{r.code}">
							<span class="grow">
								<span aria-hidden="true">{r.icon}</span>
								{r.label}
								<span class="block text-sm {stateClass[r.state]}">
									{#if r.lastOn}zuletzt {de(r.lastOn)} · nächstes Mal ab {de(r.dueOn)}{/if}
									{stateText[r.state]
										? r.lastOn
											? ` – ${stateText[r.state]}`
											: stateText[r.state]
										: ''}
								</span>
							</span>
							{#if mayEdit(p.id)}
								<form
									method="POST"
									action="?/routine"
									class="flex items-center gap-2"
									{@attach enhanced(from(`routine-${p.id}`, false))}
								>
									<input type="hidden" name="memberId" value={p.id} />
									<input type="hidden" name="code" value={r.code} />
									<label class="sr-only" for="done-{p.id}-{r.code}">
										{r.label} bei {p.displayName} war am
									</label>
									<input
										class="input w-40"
										id="done-{p.id}-{r.code}"
										name="doneOn"
										type="date"
										max={data.today}
										defaultValue={data.today}
									/>
									<button class="btn-secondary min-h-10 px-3 text-sm">Erledigt</button>
								</form>
							{/if}
						</li>
					{/each}
					<li class="flex flex-wrap items-center gap-2" data-testid="flu">
						<span class="grow">
							<span aria-hidden="true">💉</span> Grippe-Impfung
							<span class="block text-sm {p.fluDue ? 'font-semibold text-warn' : 'text-muted'}">
								{#if p.fluDue}Jetzt im Herbst dran{:else if p.lastFlu}zuletzt {de(
										p.lastFlu
									)}{:else}im Herbst ab {data.fluAge} Jahren oder wenn ihr es einschaltet{/if}
							</span>
						</span>
						{#if mayEdit(p.id)}
							<form
								method="POST"
								action="?/fluOptIn"
								class="flex items-center gap-2"
								{@attach enhanced(from(`routine-${p.id}`, false))}
							>
								<input type="hidden" name="memberId" value={p.id} />
								<label class="flex items-center gap-2 text-sm">
									<input
										type="checkbox"
										name="on"
										class="size-5"
										checked={p.fluOptIn}
										onchange={(e) => e.currentTarget.form?.requestSubmit()}
									/>
									Jeden Herbst erinnern
								</label>
							</form>
							<form method="POST" action="?/fluGiven" {@attach enhanced(from(`routine-${p.id}`))}>
								<input type="hidden" name="memberId" value={p.id} />
								<button class="btn-ghost min-h-10 px-3 text-sm">Heute geimpft</button>
							</form>
						{/if}
					</li>
				</ul>
			</li>
		{/each}
	</ul>
</section>

<section class="space-y-3 card" aria-labelledby="tick-heading" data-testid="ticks">
	<h2 id="tick-heading" class="text-lg font-bold">🕷️ Zeckenstich</h2>
	<p class="hint text-sm text-muted">
		Zecke entfernt? Tragt es ein – FamHub erinnert nach 7, 14 und 28 Tagen daran, die Stelle
		anzusehen. Wird eine Rötung größer (Wanderröte) oder kommt Fieber dazu: zur Ärztin.
	</p>
	{@render feedback('tick')}
	{#if data.bites.length}
		<ul class="divide-y divide-line">
			{#each data.bites as b (b.id)}
				<li class="flex flex-wrap items-center gap-2 py-2" data-testid="tick-bite">
					<span class="grow">
						<strong>{nameOf(b.memberId)}</strong>{b.spot ? ` · ${b.spot}` : ''} · {de(b.bittenOn)}
						<span class="block text-sm {b.checkToday ? 'font-semibold text-warn' : 'text-muted'}">
							{#if b.checkToday}Heute nachsehen!{:else}Nachsehen am {b.checks
									.map((c) => de(c).slice(0, 6))
									.join(', ')}{/if}
						</span>
					</span>
					<form method="POST" action="?/closeTick" {@attach enhanced(from('tick'))}>
						<input type="hidden" name="id" value={b.id} />
						<button class="btn-ghost min-h-10 px-3 text-sm">Alles gut – abschließen</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
	<form
		method="POST"
		action="?/tick"
		class="grid gap-3 sm:grid-cols-4"
		{@attach enhanced(from('tick'))}
	>
		<div>
			<label class="label" for="tick-member">Wer?</label>
			<select class="input" id="tick-member" name="memberId" required>
				{#each data.people as p (p.id)}
					<option value={p.id}>{p.displayName}</option>
				{/each}
			</select>
		</div>
		<div>
			<label class="label" for="tick-on">Wann?</label>
			<input
				class="input"
				id="tick-on"
				name="bittenOn"
				type="date"
				max={data.today}
				defaultValue={data.today}
			/>
		</div>
		<div>
			<label class="label" for="tick-spot">Stelle (optional)</label>
			<input
				class="input"
				id="tick-spot"
				name="spot"
				maxlength="60"
				placeholder="z. B. Kniekehle"
			/>
		</div>
		<div class="flex items-end">
			<button class="btn-primary w-full">Eintragen</button>
		</div>
	</form>
</section>

<section class="space-y-3 card" aria-labelledby="steps-heading" data-testid="steps">
	<h2 id="steps-heading" class="text-lg font-bold">🤧 Pollentage und 🥵 Hitzetage</h2>
	<p class="hint text-sm text-muted">
		An starken Pollentagen (für alle, die auf der Gesundheitsseite Allergien eingetragen haben) und
		bei einer amtlichen Hitzewarnung zeigt das Tablet diese Schritte.
	</p>
	{@render feedback('steps')}
	{#if isParent}
		<form
			method="POST"
			action="?/steps"
			class="grid gap-3 sm:grid-cols-2"
			{@attach enhanced(from('steps', false))}
		>
			<div>
				<label class="label" for="steps-pollen">Pollentag (eine Zeile je Schritt)</label>
				<textarea
					class="input min-h-32"
					id="steps-pollen"
					name="pollen"
					placeholder={data.defaultPollen.join('\n')}
					value={data.pollenSteps.join('\n')}></textarea>
			</div>
			<div>
				<label class="label" for="steps-heat">Hitzetag (eine Zeile je Schritt)</label>
				<textarea
					class="input min-h-32"
					id="steps-heat"
					name="heat"
					placeholder={data.defaultHeat.join('\n')}
					value={data.heatSteps.join('\n')}></textarea>
			</div>
			<p class="hint text-sm text-muted sm:col-span-2">
				Leer lassen: die grau angezeigten Vorschläge gelten.
			</p>
			<div class="sm:col-span-2">
				<button class="btn-primary">Schritte speichern</button>
			</div>
		</form>
	{:else}
		<p class="text-sm">
			Pollentag: {(data.pollenSteps.length ? data.pollenSteps : data.defaultPollen).join(' · ')}
		</p>
		<p class="text-sm">
			Hitzetag: {(data.heatSteps.length ? data.heatSteps : data.defaultHeat).join(' · ')}
		</p>
	{/if}
</section>

{#if children.length}
	<section class="space-y-2 card" aria-labelledby="sheet-heading">
		<h2 id="sheet-heading" class="text-lg font-bold">📋 Gesundheitsbogen</h2>
		<p class="hint text-sm text-muted">
			Für Klassenfahrt, Ferienlager oder Schulanmeldung: alles Wichtige auf einer Seite, aus dem,
			was in FamHub steht – zum Ausdrucken oder Kopieren.
		</p>
		<div class="flex flex-wrap gap-2">
			{#each children as c (c.id)}
				<a class="btn-secondary" href="/app/health/bogen/{c.id}">Bogen für {c.displayName}</a>
			{/each}
		</div>
	</section>
{/if}
