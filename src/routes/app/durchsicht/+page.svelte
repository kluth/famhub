<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const KIND_LABELS = { chore: 'Aufgabe', reward: 'Belohnung', rule: 'Regel' } as const;
	const dm = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;
</script>

<svelte:head><title>Durchsicht · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Durchsicht</h1>
<p class="hint text-sm text-muted">
	Was mit den Kindern mitwachsen sollte und was seit Wochen nicht mehr greift. Nur Vorschläge –
	nichts ändert sich von selbst.
</p>

<FormError {form} />
{#if form && 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}

<section class="card" aria-labelledby="alter-h" data-testid="age-checks">
	<h2 id="alter-h" class="text-lg font-bold">🎂 Alters-Check</h2>
	{#if !data.ages.length}
		<p class="text-sm text-muted">
			Gerade nichts. Eine Woche vor jedem Geburtstag schaut FamHub, was mitwachsen könnte.
		</p>
	{/if}
	{#each data.ages as check (check.memberId)}
		<h3 class="mt-2 font-semibold">
			{check.displayName} wird {check.age} ({dm(check.day)})
		</h3>
		<ul class="mt-1 space-y-2">
			{#each check.suggestions as s (s.key)}
				<li class="flex flex-wrap items-center gap-2 text-sm">
					<span class="grow">{s.text}</span>
					{#if s.key === 'bedtime' || s.key === 'voice'}
						<form method="POST" action="?/apply" {@attach enhanced()}>
							<input type="hidden" name="memberId" value={check.memberId} />
							<input type="hidden" name="key" value={s.key} />
							<button class="btn-secondary">
								{s.key === 'bedtime' ? `${s.value} übernehmen` : 'Erlauben'}
							</button>
						</form>
					{:else if s.key === 'beliefs' || s.key === 'own-phone'}
						<a class="btn-ghost" href="/app/members">Ändern</a>
					{:else}
						<a class="btn-ghost" href="/app/chores">Ansehen</a>
					{/if}
				</li>
			{/each}
		</ul>
		<form method="POST" action="?/done" class="mt-2" {@attach enhanced()}>
			<input type="hidden" name="memberId" value={check.memberId} />
			<button class="btn-ghost">Passt so – für {check.displayName} erledigt</button>
		</form>
	{/each}
</section>

<section class="card" aria-labelledby="aufraeumen-h" data-testid="stale-items">
	<h2 id="aufraeumen-h" class="text-lg font-bold">🧹 Aufräumen</h2>
	{#if !data.stale.length}
		<p class="text-sm text-muted">Alles greift. FamHub schaut jeden Monat wieder nach.</p>
	{:else}
		<ul class="divide-y divide-line">
			{#each data.stale as item (`${item.kind}:${item.id}`)}
				<li class="flex flex-wrap items-center gap-2 py-2 text-sm">
					<span class="grow">
						<span class="block font-semibold">{item.title}</span>
						<span class="block text-muted">{KIND_LABELS[item.kind]} · {item.reason}</span>
					</span>
					<form method="POST" action="?/keep" {@attach enhanced()}>
						<input type="hidden" name="kind" value={item.kind} />
						<input type="hidden" name="id" value={item.id} />
						<button class="btn-ghost" aria-label="{item.title} behalten">Behalten</button>
					</form>
					<form method="POST" action="?/archive" {@attach enhanced()}>
						<input type="hidden" name="kind" value={item.kind} />
						<input type="hidden" name="id" value={item.id} />
						<button class="btn-secondary" aria-label="{item.title} archivieren">Archivieren</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</section>
