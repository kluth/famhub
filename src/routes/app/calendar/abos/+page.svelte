<script lang="ts">
	import BackLink from '#lib/components/BackLink.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { enhanced } from '#lib/forms.js';
	import { FEED_MODES, FEED_MODE_LABELS } from '#lib/ics-events.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const values = $derived(form && 'values' in form ? form.values : undefined);
	const dateFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' });
	const personName = (id: string | null) =>
		data.people.find((p) => p.id === id)?.displayName ?? 'Familie';
	const saved = $derived(form && 'saved' in form ? form.saved : null);
</script>

<svelte:head><title>Kalender abonnieren · FamHub</title></svelte:head>

<BackLink href="/app/calendar/settings" label="Kalender & Google" />
<h1 class="text-2xl font-bold">Kalender abonnieren</h1>
<p class="hint text-sm text-muted">
	Outlook im Büro, die Dienstplan-App oder der Schulkalender: Viele Kalender lassen sich per Link
	(iCal/ICS, oft „Kalender veröffentlichen“ oder „Abonnieren“) teilen. FamHub liest sie alle zwei
	Stunden neu – nur lesen, nichts geht zurück. Mit „Nur belegt“ sieht die Familie, dass jemand keine
	Zeit hat, aber nicht, was er vorhat.
</p>

{#if saved}<p class="alert-success" role="status">{saved}</p>{/if}

{#if data.feeds.length}
	<ul class="space-y-3" aria-label="Abos">
		{#each data.feeds as feed (feed.id)}
			<li class="space-y-2 card" data-testid="feed">
				<p class="flex items-center gap-2 font-semibold">
					<span class="size-3 shrink-0 rounded-full" style="background:{feed.color}"></span>
					<span class="grow">{feed.name}</span>
					<span class="text-sm font-normal text-muted">{personName(feed.memberId)}</span>
				</p>
				<p class="text-sm text-muted" data-testid="feed-status">
					{feed.host} · {FEED_MODE_LABELS[feed.mode]}
					{#if feed.error}
						<span class="block font-semibold text-danger">{feed.error}</span>
					{:else if feed.syncedAt}
						· zuletzt geladen {dateFmt.format(feed.syncedAt)}
					{/if}
				</p>
				{#if isParent}
					<div class="flex flex-wrap gap-2">
						<form method="POST" action="?/refresh" {@attach enhanced()}>
							<input type="hidden" name="id" value={feed.id} />
							<button class="btn-secondary">Jetzt laden</button>
						</form>
						<form method="POST" action="?/mode" {@attach enhanced()}>
							<input type="hidden" name="id" value={feed.id} />
							<input type="hidden" name="mode" value={feed.mode === 'busy' ? 'full' : 'busy'} />
							<button class="btn-secondary">
								{feed.mode === 'busy' ? 'Alle Details zeigen' : 'Nur „belegt“ zeigen'}
							</button>
						</form>
						<form method="POST" action="?/remove" {@attach enhanced()}>
							<input type="hidden" name="id" value={feed.id} />
							<button class="btn-ghost" aria-label="{feed.name}: Abo entfernen">Entfernen</button>
						</form>
					</div>
				{/if}
			</li>
		{/each}
	</ul>
{:else}
	<p class="card text-sm text-muted">Noch keine Abos.</p>
{/if}

{#if isParent}
	<section class="space-y-3 card" aria-labelledby="feed-add">
		<h2 id="feed-add" class="text-lg font-bold">Neues Abo</h2>
		<form method="POST" action="?/add" class="grid gap-3 sm:grid-cols-2" {@attach enhanced()}>
			<div>
				<label class="label" for="feed-name">Name</label>
				<input
					class="input"
					id="feed-name"
					name="name"
					maxlength="60"
					placeholder="Papas Dienstplan"
					required
					value={values?.name ?? ''}
				/>
				<FieldError {form} name="name" />
			</div>
			<div>
				<label class="label" for="feed-member">Wessen Kalender?</label>
				<select class="input" id="feed-member" name="memberId">
					<option value="">Ganze Familie</option>
					{#each data.people as p (p.id)}
						<option value={p.id} selected={values?.memberId === p.id}>{p.displayName}</option>
					{/each}
				</select>
				<FieldError {form} name="memberId" />
			</div>
			<div class="sm:col-span-2">
				<label class="label" for="feed-url">Adresse (https:// oder webcal://)</label>
				<input
					class="input"
					id="feed-url"
					name="url"
					inputmode="url"
					autocomplete="off"
					placeholder="https://outlook.office365.com/owa/calendar/…/calendar.ics"
					required
					value={values?.url ?? ''}
				/>
				<FieldError {form} name="url" />
			</div>
			<fieldset class="sm:col-span-2">
				<legend class="label">Anzeigen</legend>
				<div class="flex flex-wrap gap-4">
					{#each FEED_MODES as mode (mode)}
						<label class="flex min-h-11 items-center gap-2">
							<input
								type="radio"
								name="mode"
								value={mode}
								checked={(values?.mode || 'full') === mode}
							/>
							{FEED_MODE_LABELS[mode]}
						</label>
					{/each}
				</div>
			</fieldset>
			<div class="sm:col-span-2">
				<button class="btn-primary w-full sm:w-auto">Abonnieren</button>
			</div>
		</form>
		<FormError {form} fields={['name', 'url', 'memberId']} />
	</section>
{/if}
