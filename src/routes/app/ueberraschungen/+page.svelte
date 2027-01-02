<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let forWhom = $state('');
</script>

<svelte:head><title>Überraschungen · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Überraschungen</h1>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

{#if data.myWichtel}
	<section class="card" data-testid="my-wichtel" aria-labelledby="my-wichtel-heading">
		<h2 id="my-wichtel-heading" class="text-lg font-bold">🎁 {data.myWichtel.title}</h2>
		<p class="text-lg">
			Du beschenkst <strong>{data.myWichtel.receiver}</strong>{#if data.myWichtel.budget}
				– bis {data.myWichtel.budget}{/if}. Psst!
		</p>
	</section>
{/if}

{#if !data.isParent}
	{#if !data.myWichtel}
		<p class="card text-muted">
			Hier ist gerade nichts für dich – Überraschungen planen die Eltern.
		</p>
	{/if}
{:else}
	<p class="text-sm text-muted">
		Nur Eltern sehen diese Seite. Kinder erfahren hier nichts – am Tablet zeigt FamHub höchstens,
		dass es ein Geheimnis gibt.
	</p>

	<section class="space-y-3 card" aria-labelledby="gifts-heading" data-testid="gift-planner">
		<h2 id="gifts-heading" class="text-lg font-bold">Geschenk-Planer</h2>
		<form method="POST" action="?/addGift" {@attach enhanced()} class="grid gap-3 sm:grid-cols-2">
			<label class="flex flex-col gap-1 text-sm">
				Für
				<select name="for" class="input" bind:value={forWhom}>
					<option value="">Jemand anderes …</option>
					{#each data.people as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
				</select>
			</label>
			{#if !forWhom}
				<label class="flex flex-col gap-1 text-sm">
					Name
					<input name="forName" class="input" placeholder="z. B. Oma Hilde" maxlength="60" />
				</label>
			{/if}
			<label class="flex flex-col gap-1 text-sm">
				Geschenk
				<input name="title" class="input" required maxlength="120" />
			</label>
			<label class="flex flex-col gap-1 text-sm">
				Anlass
				<input name="occasion" class="input" placeholder="Weihnachten" maxlength="60" />
			</label>
			<label class="flex flex-col gap-1 text-sm">
				Budget (€)
				<input name="budget" class="input" inputmode="decimal" />
			</label>
			<div class="flex items-end"><button class="btn-primary">Notieren</button></div>
		</form>

		{#if data.gifts.length}
			<ul class="space-y-2">
				{#each data.gifts as g (g.id)}
					<li class="rounded-control border border-line p-3" data-testid="gift">
						<p class="font-semibold">
							{g.title} <span class="font-normal text-muted">für {g.for}</span>
							{#if g.occasion}<span class="text-sm text-muted">· {g.occasion}</span>{/if}
							{#if g.budget}<span class="text-sm text-muted">· Budget {g.budget}</span>{/if}
						</p>
						<form
							method="POST"
							action="?/updateGift"
							{@attach enhanced()}
							class="mt-2 flex flex-wrap items-end gap-2"
						>
							<input type="hidden" name="id" value={g.id} />
							<label class="flex flex-col gap-1 text-sm">
								Stand
								<select name="status" class="input" value={g.status}>
									{#each data.statuses as s (s.key)}<option value={s.key}>{s.label}</option>{/each}
								</select>
							</label>
							<label class="flex flex-col gap-1 text-sm">
								Versteck
								<input name="hiddenAt" class="input" value={g.hiddenAt} maxlength="120" />
							</label>
							<label class="flex flex-col gap-1 text-sm">
								Preis (€)
								<input name="price" class="input w-24" inputmode="decimal" value={g.price} />
							</label>
							<button class="btn-secondary">Speichern</button>
						</form>
						<form method="POST" action="?/removeGift" {@attach enhanced()} class="mt-2">
							<input type="hidden" name="id" value={g.id} />
							<button class="text-sm text-muted underline">Entfernen</button>
						</form>
					</li>
				{/each}
			</ul>
			<p class="hint text-sm text-muted">
				Am Tablet beantwortet „Was fehlt noch an Geschenken?“ die offenen Ideen – nur wenn ein
				Elternteil angemeldet ist.
			</p>
		{/if}
	</section>

	<section class="space-y-3 card" aria-labelledby="wish-heading">
		<h2 id="wish-heading" class="text-lg font-bold">Wunschzettel für Verwandte</h2>
		<p class="hint text-sm text-muted">
			Ein Link für Oma, Opa oder Paten – ohne Konto. Sie sehen die Wünsche und können etwas
			reservieren. Das Kind sieht nicht, was reserviert ist.
		</p>
		<ul class="space-y-2">
			{#each data.wishLinks as w (w.id)}
				<li class="flex flex-wrap items-center gap-2" data-testid="wish-link">
					<span class="font-semibold">{w.name}</span>
					{#if w.token}
						<input
							readonly
							class="input min-w-0 grow"
							value="{data.origin}/wunsch/{w.token}"
							aria-label="Link für {w.name}"
						/>
					{/if}
					<form method="POST" action="?/wishLink" {@attach enhanced()}>
						<input type="hidden" name="memberId" value={w.id} />
						<button class="btn-secondary">{w.token ? 'Neuer Link' : 'Link erstellen'}</button>
					</form>
					{#if w.token}
						<form method="POST" action="?/wishLink" {@attach enhanced()}>
							<input type="hidden" name="memberId" value={w.id} />
							<input type="hidden" name="stop" value="true" />
							<button class="text-sm text-muted underline">Link löschen</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	</section>

	<section class="space-y-3 card" aria-labelledby="advent-heading">
		<h2 id="advent-heading" class="text-lg font-bold">Adventskalender {data.year}</h2>
		<p class="hint text-sm text-muted">
			Vom 1. bis 24. Dezember öffnet jedes Kind am Tablet sein Türchen („Türchen öffnen“), sobald es
			angemeldet ist.
		</p>
		{#each data.advent as kid (kid.id)}
			<div class="space-y-2" data-testid="advent-{kid.name}">
				<h3 class="font-semibold">{kid.name}</h3>
				<form
					method="POST"
					action="?/door"
					{@attach enhanced()}
					class="flex flex-wrap items-end gap-2"
				>
					<input type="hidden" name="memberId" value={kid.id} />
					<label class="flex flex-col gap-1 text-sm">
						Tag
						<select name="day" class="input">
							{#each kid.doors as d (d.day)}<option value={d.day}>
									{d.day}{d.text ? ' ✓' : ''}
								</option>{/each}
						</select>
					</label>
					<label class="flex grow flex-col gap-1 text-sm">
						Inhalt
						<input
							name="text"
							class="input"
							maxlength="300"
							placeholder="Schau mal unter dein Kopfkissen!"
						/>
					</label>
					<button class="btn-secondary">Türchen füllen</button>
				</form>
				<p class="text-sm text-muted">
					{kid.doors.filter((d) => d.text).length} von 24 gefüllt, {kid.doors.filter(
						(d) => d.opened
					).length} geöffnet.
				</p>
			</div>
		{/each}
	</section>

	<section class="space-y-3 card" aria-labelledby="eggs-heading">
		<h2 id="eggs-heading" class="text-lg font-bold">Ostereier-Verstecke</h2>
		<form method="POST" action="?/addEgg" {@attach enhanced()} class="flex gap-2">
			<label class="sr-only" for="egg-spot">Versteck</label>
			<input
				id="egg-spot"
				name="spot"
				class="input grow"
				placeholder="Hinter dem Sofakissen"
				required
			/>
			<button class="btn-secondary">Notieren</button>
		</form>
		{#if data.eggs.length}
			<p class="text-sm" data-testid="eggs-left">
				Noch {data.eggs.filter((e) => !e.found).length} von {data.eggs.length} versteckt.
			</p>
			<ul class="space-y-1">
				{#each data.eggs as e (e.id)}
					<li class="flex items-center gap-2">
						<form method="POST" action="?/egg" {@attach enhanced()}>
							<input type="hidden" name="id" value={e.id} />
							<input type="hidden" name="found" value={e.found ? 'false' : 'true'} />
							<button class="btn-secondary min-h-11 px-3" aria-pressed={e.found}>
								{e.found ? '✓ Gefunden' : 'Gefunden?'}
							</button>
						</form>
						<span class={e.found ? 'text-muted line-through' : ''}>{e.spot}</span>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<section class="space-y-3 card" aria-labelledby="wichtel-heading">
		<h2 id="wichtel-heading" class="text-lg font-bold">Wichteln</h2>
		{#if data.wichtel}
			<p class="text-sm">
				Zuletzt gelost am {data.wichtel.at}: {data.wichtel.title} mit {data.wichtel.count} Personen{#if data.wichtel.budget},
					Budget
					{data.wichtel.budget}{/if}. Jede Person sieht nur ihr eigenes Los.
			</p>
		{/if}
		<form method="POST" action="?/wichtel" {@attach enhanced()} class="space-y-2">
			<fieldset class="flex flex-wrap gap-x-4 gap-y-2">
				<legend class="mb-1 text-sm">Wer macht mit?</legend>
				{#each data.people as p (p.id)}
					<label class="flex items-center gap-2">
						<input type="checkbox" name="members" value={p.id} checked class="size-5 rounded" />
						{p.name}
					</label>
				{/each}
			</fieldset>
			<div class="flex flex-wrap items-end gap-2">
				<label class="flex flex-col gap-1 text-sm">
					Name
					<input name="title" class="input" placeholder="Wichteln" maxlength="60" />
				</label>
				<label class="flex flex-col gap-1 text-sm">
					Budget (€)
					<input name="budget" class="input w-24" inputmode="decimal" />
				</label>
				<button class="btn-primary">{data.wichtel ? 'Neu losen' : 'Losen'}</button>
			</div>
		</form>
	</section>

	<section class="space-y-3 card" aria-labelledby="hunt-heading">
		<h2 id="hunt-heading" class="text-lg font-bold">Schatzsuche</h2>
		<p class="hint text-sm text-muted">
			Am Tablet sagen die Kinder „Schatzsuche“ für den Hinweis und dann das Lösungswort, das sie am
			Versteck finden – das öffnet den nächsten Hinweis.
		</p>
		{#each data.hunts as h (h.id)}
			<div class="flex flex-wrap items-center gap-2" data-testid="hunt">
				<span class="font-semibold">{h.title}</span>
				<span class="text-sm text-muted">
					{h.active ? `läuft – ${h.solved} von ${h.steps} gelöst` : `${h.steps} Hinweise`}
				</span>
				<form method="POST" action="?/hunt" {@attach enhanced()}>
					<input type="hidden" name="id" value={h.id} />
					<input type="hidden" name="active" value={h.active ? 'false' : 'true'} />
					<button class="btn-secondary">{h.active ? 'Beenden' : 'Starten'}</button>
				</form>
			</div>
		{/each}
		<form method="POST" action="?/addHunt" {@attach enhanced()} class="space-y-2">
			<label class="flex flex-col gap-1 text-sm">
				Name
				<input name="title" class="input" placeholder="Schatzsuche zum Geburtstag" maxlength="60" />
			</label>
			{#each [1, 2, 3, 4, 5] as n (n)}
				<div class="grid gap-2 sm:grid-cols-[1fr_12rem]">
					<label class="flex flex-col gap-1 text-sm">
						Hinweis {n}
						<input name="clue" class="input" maxlength="300" />
					</label>
					<label class="flex flex-col gap-1 text-sm">
						Lösungswort {n}
						<input name="answer" class="input" maxlength="40" />
					</label>
				</div>
			{/each}
			<button class="btn-secondary">Schatzsuche anlegen</button>
		</form>
	</section>
{/if}
