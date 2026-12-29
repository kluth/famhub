<script lang="ts">
	import { page } from '$app/state';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { requestText, waLink } from '#lib/emergency.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Req = (typeof data.requests)[number];
	const url = (token: string) => `${page.url.origin}/notfall/${token}`;
	const text = (r: Req, token: string) =>
		requestText({
			family: data.familyName,
			children: r.children,
			when: r.when,
			from: r.fromTime,
			to: r.toTime,
			message: r.message,
			url: url(token)
		});
	const ANSWER = { yes: '✅ kann', no: '❌ kann nicht' } as const;
	let copied = $state<string | null>(null);
	async function copy(r: Req, token: string) {
		await navigator.clipboard?.writeText(text(r, token)).catch(() => {});
		copied = token;
	}
</script>

<svelte:head><title>Notfall-Betreuung · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Notfall-Betreuung</h1>
<p class="text-sm text-muted">
	Kita zu, Kind krank, Termin geplatzt? Fragt mehrere auf einmal – jede Person bekommt einen eigenen
	Link ohne Konto. Die erste Zusage gewinnt, alle anderen sehen „schon geregelt“.
</p>

<FormError {form} />
{#if form && 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}

{#each data.requests as r (r.id)}
	<section class="space-y-2 card" data-testid="emergency-request">
		<h2 class="text-lg font-bold">
			{r.takenBy ? `✅ ${r.takenBy} übernimmt` : '⏳ Wartet auf Zusage'} · {r.when}
			{r.fromTime}–{r.toTime}
		</h2>
		<p class="text-sm text-muted">
			Für {r.children.join(', ')}{r.message ? ` · ${r.message}` : ''}
		</p>
		<ul class="divide-y divide-line">
			{#each r.recipients as x (x.id)}
				<li class="flex flex-wrap items-center gap-2 py-2" data-testid="emergency-recipient">
					<span class="grow font-semibold">{x.name}</span>
					<span class="text-sm">
						{x.answer ? ANSWER[x.answer as 'yes' | 'no'] : 'noch keine Antwort'}
					</span>
					{#if !r.takenBy && !x.answer}
						<a
							class="btn-secondary"
							href={waLink(x.phone, text(r, x.token))}
							target="_blank"
							rel="noopener"
						>
							Per WhatsApp<span class="sr-only"> an {x.name}</span>
						</a>
						<button type="button" class="btn-ghost" onclick={() => copy(r, x.token)}>
							{copied === x.token ? 'Kopiert ✓' : 'Text kopieren'}<span class="sr-only">
								für {x.name}
							</span>
						</button>
						<a class="btn-ghost" href="/notfall/{x.token}" data-testid="emergency-link">
							Link<span class="sr-only"> von {x.name}</span>
						</a>
					{/if}
				</li>
			{/each}
		</ul>
		<form method="POST" action="?/cancel" {@attach enhanced()}>
			<input type="hidden" name="id" value={r.id} />
			<button class="btn-ghost">
				{r.takenBy ? 'Erledigt – entfernen' : 'Anfrage zurückziehen'}
			</button>
		</form>
	</section>
{/each}

<form method="POST" action="?/ask" class="grid gap-3 card sm:grid-cols-3" {@attach enhanced()}>
	<h2 class="text-lg font-bold sm:col-span-3">🆘 Neue Anfrage</h2>
	<fieldset class="sm:col-span-3">
		<legend class="label">Für wen?</legend>
		<div class="flex flex-wrap gap-4">
			{#each data.children as c (c.id)}
				<label class="flex items-center gap-2">
					<input type="checkbox" name="childId" value={c.id} checked />
					{c.displayName}
				</label>
			{/each}
		</div>
	</fieldset>
	<div>
		<label class="label" for="e-day">Tag</label>
		<input class="input" id="e-day" name="day" type="date" min={data.today} value={data.today} />
	</div>
	<div>
		<label class="label" for="e-from">Von</label>
		<input class="input" id="e-from" name="from" type="time" required />
	</div>
	<div>
		<label class="label" for="e-to">Bis</label>
		<input class="input" id="e-to" name="to" type="time" required />
	</div>
	<div class="sm:col-span-3">
		<label class="label" for="e-msg">Worum geht's? (optional)</label>
		<input class="input" id="e-msg" name="message" maxlength="200" />
	</div>
	<fieldset class="sm:col-span-3">
		<legend class="label">Wen fragen?</legend>
		{#if data.contacts.length}
			<div class="flex flex-wrap gap-4">
				{#each data.contacts as c (c.id)}
					<label class="flex items-center gap-2">
						<input type="checkbox" name="contactId" value={c.id} />
						{c.name}
					</label>
				{/each}
			</div>
		{:else}
			<p class="text-sm text-muted">
				Noch keine Kontakte – unter <a class="underline" href="/app/health/babysitter">
					Babysitter
				</a>
				anlegen oder unten eintragen.
			</p>
		{/if}
	</fieldset>
	<div class="sm:col-span-3">
		<label class="label" for="e-others">Weitere (Name, Telefon – eine je Zeile)</label>
		<textarea class="input" id="e-others" name="others" rows="2"></textarea>
	</div>
	<div class="sm:col-span-3">
		<button class="btn-primary">Anfrage erstellen</button>
	</div>
</form>
