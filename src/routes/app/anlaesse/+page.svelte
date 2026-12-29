<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const dateFmt = new Intl.DateTimeFormat('de-DE', {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC'
	});
	const day = (d: string) => dateFmt.format(new Date(`${d}T00:00:00Z`));
	const nameOf = (id: string | null) => data.people.find((p) => p.id === id)?.name ?? null;
	const RSVP = { open: 'Noch offen', yes: 'Zugesagt', no: 'Abgesagt' } as const;
</script>

<svelte:head><title>Anlässe · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">🎁 Anlässe von anderen</h1>
<p class="text-muted">
	Kindergeburtstag bei Freunden, Einschulung im Haus nebenan: Geschenk, Budget und Zusage an einem
	Ort. „Geschenk besorgen“ und „Zusagen bis“ landen im Fristenwächter.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

<section class="space-y-3 card" aria-labelledby="list-h">
	<h2 id="list-h" class="text-lg font-bold">Was steht an</h2>
	{#if data.occasions.length}
		<ul class="divide-y divide-line">
			{#each data.occasions as o (o.id)}
				<li class="space-y-2 py-3" data-testid="occasion">
					<p>
						<strong>{o.title} von {o.person}</strong>
						<span class="text-sm text-muted">
							· {day(o.date)}{nameOf(o.memberId) ? ` · ${nameOf(o.memberId)} geht hin` : ''}
						</span>
					</p>
					<p class="text-sm">
						🎁 {o.gift ?? 'Geschenk noch offen'}{o.budget !== null ? ` · bis ${o.budget} €` : ''}
						{#if o.rsvpBy}· zusagen bis {day(o.rsvpBy)}{/if}
					</p>
					<div class="flex flex-wrap items-center gap-2">
						<form
							method="POST"
							action="?/rsvp"
							class="flex items-center gap-2"
							{@attach enhanced()}
						>
							<input type="hidden" name="id" value={o.id} />
							<label class="text-sm" for="rsvp-{o.id}">Antwort</label>
							<select
								class="input"
								id="rsvp-{o.id}"
								name="rsvp"
								value={o.rsvp}
								onchange={(e) => e.currentTarget.form?.requestSubmit()}
							>
								{#each Object.entries(RSVP) as [v, l] (v)}
									<option value={v}>{l}</option>
								{/each}
							</select>
						</form>
						{#if o.rsvp !== 'no'}
							<form method="POST" action="?/gift" {@attach enhanced()}>
								<input type="hidden" name="id" value={o.id} />
								<input type="hidden" name="done" value={o.giftDone ? '0' : '1'} />
								<button class="btn-secondary" data-testid="occasion-gift">
									{o.giftDone ? '✓ Geschenk ist da' : 'Geschenk besorgt'}
								</button>
							</form>
						{/if}
						<form method="POST" action="?/remove" {@attach enhanced()}>
							<input type="hidden" name="id" value={o.id} />
							<button class="btn-secondary" aria-label="Entfernen: {o.title} von {o.person}">
								Entfernen
							</button>
						</form>
					</div>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-muted">Gerade steht nichts an.</p>
	{/if}
</section>

<section class="space-y-3 card" aria-labelledby="new-h">
	<h2 id="new-h" class="text-lg font-bold">Neuer Anlass</h2>
	<form
		method="POST"
		action="?/add"
		class="space-y-3"
		{@attach enhanced()}
		data-testid="occasion-new"
	>
		<div class="grid gap-3 sm:grid-cols-2">
			<div>
				<label class="label" for="o-person">Für wen</label>
				<input
					class="input"
					id="o-person"
					name="person"
					required
					maxlength="60"
					placeholder="Mila"
				/>
			</div>
			<div>
				<label class="label" for="o-title">Anlass</label>
				<input
					class="input"
					id="o-title"
					name="title"
					required
					maxlength="60"
					placeholder="7. Geburtstag"
				/>
			</div>
			<div>
				<label class="label" for="o-date">Wann</label>
				<input class="input" id="o-date" name="date" type="date" min={data.today} required />
			</div>
			<div>
				<label class="label" for="o-member">Wer geht hin</label>
				<select class="input" id="o-member" name="memberId">
					<option value="">Noch offen</option>
					{#each data.people as p (p.id)}
						<option value={p.id}>{p.name}</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="o-gift">Geschenkidee</label>
				<input class="input" id="o-gift" name="gift" maxlength="120" placeholder="Bastelset" />
			</div>
			<div>
				<label class="label" for="o-budget">Budget (€)</label>
				<input class="input" id="o-budget" name="budget" type="number" min="0" max="2000" />
			</div>
			<div>
				<label class="label" for="o-rsvp">Zusagen bis</label>
				<input class="input" id="o-rsvp" name="rsvpBy" type="date" min={data.today} />
			</div>
		</div>
		<button class="btn-primary" data-testid="occasion-add">Eintragen</button>
	</form>
</section>
