<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { REWARD_ICONS } from '#lib/chores/icons.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const isParent = $derived(data.member?.role === 'parent');
	const memberById = $derived(new Map(data.members.map((m) => [m.id, m])));
	const open = $derived(data.redemptions.filter((r) => !r.fulfilledAt));
	const done = $derived(data.redemptions.filter((r) => r.fulfilledAt));
	let formKey = $state(0);

	const dateFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' });

	function name(id: string) {
		return memberById.get(id)?.displayName ?? 'Ehemaliges Mitglied';
	}

	function memberOf(id: string) {
		return memberById.get(id) ?? null;
	}

	const resetAfter: SubmitFunction =
		() =>
		async ({ result, update }) => {
			await update({ reset: result.type === 'success' });
			if (result.type === 'success') formKey++;
		};
</script>

<svelte:head><title>Belohnungen · FamHub</title></svelte:head>

<a href="/app/chores" class="text-sm text-teal-800">← Aufgaben</a>
<h1 class="text-2xl font-bold">Belohnungen & Punkte</h1>

<FormError {form} />

<section class="space-y-3 card">
	<h2 class="font-semibold">Offene Wünsche</h2>
	{#if open.length === 0}
		<p class="text-stone-500">Gerade wartet niemand auf eine Belohnung.</p>
	{:else}
		<ul class="divide-y divide-stone-100">
			{#each open as r (r.id)}
				{@render redemption(r, memberOf(r.memberId))}
			{/each}
		</ul>
	{/if}
</section>

{#snippet redemption(r: (typeof data.redemptions)[number], m: ReturnType<typeof memberOf>)}
	<li class="flex flex-wrap items-center gap-3 py-2" data-testid="wish">
		{#if m}<Avatar member={m} size="sm" />{/if}
		<div class="min-w-0 grow">
			<p class="font-medium">{r.icon} {r.title}</p>
			<p class="text-xs text-stone-500">
				{name(r.memberId)} · {r.cost} Punkte · {dateFmt.format(r.createdAt)}
			</p>
		</div>
		{#if isParent}
			<form method="POST" action="?/fulfill" {@attach enhanced()}>
				<input type="hidden" name="id" value={r.id} />
				<button class="btn-primary">✓ Erfüllt</button>
			</form>
			<form method="POST" action="?/cancel" {@attach enhanced()}>
				<input type="hidden" name="id" value={r.id} />
				<button class="btn-secondary" title="Punkte gehen zurück">Zurücknehmen</button>
			</form>
		{/if}
	</li>
{/snippet}

<section class="space-y-3 card">
	<h2 class="font-semibold">Belohnungen</h2>
	{#if data.rewards.length === 0}
		<p class="text-stone-500">Noch keine Belohnungen. Legt fest, wofür gesammelt wird!</p>
	{:else}
		<ul class="divide-y divide-stone-100">
			{#each data.rewards as reward (reward.id)}
				<li class="py-2">
					<details class="group">
						<summary class="flex cursor-pointer list-none items-center gap-3">
							<span class="text-2xl" aria-hidden="true">{reward.icon}</span>
							<span class="grow font-medium">{reward.title}</span>
							<span class="font-semibold text-amber-700">⭐ {reward.cost}</span>
							{#if isParent}<span class="text-sm text-teal-800">Bearbeiten</span>{/if}
						</summary>
						{#if isParent}
							<form
								method="POST"
								action="?/updateReward"
								class="mt-3 space-y-3 rounded-xl bg-stone-50 p-3"
								{@attach enhanced()}
							>
								<input type="hidden" name="id" value={reward.id} />
								{@render rewardFields(reward.title, reward.cost, reward.icon)}
								<div class="flex gap-2">
									<button class="btn-primary">Speichern</button>
									<button class="btn-danger" formaction="?/archiveReward" formnovalidate>
										Entfernen
									</button>
								</div>
							</form>
						{/if}
					</details>
				</li>
			{/each}
		</ul>
	{/if}

	{#if isParent}
		<form
			method="POST"
			action="?/createReward"
			class="space-y-3 rounded-xl bg-stone-50 p-3"
			{@attach enhanced(resetAfter)}
		>
			<h3 class="text-sm font-semibold">Neue Belohnung</h3>
			{#key formKey}
				{@render rewardFields('', 50, '📱')}
			{/key}
			<button class="btn-primary">Belohnung anlegen</button>
		</form>
	{/if}
</section>

{#snippet rewardFields(title: string, cost: number, icon: string)}
	<div class="grid grid-cols-3 gap-3">
		<label class="col-span-2 block">
			<span class="label">Belohnung</span>
			<input
				class="input"
				name="title"
				value={title}
				maxlength="60"
				required
				placeholder="z. B. 30 Minuten Tablet"
			/>
		</label>
		<label class="block">
			<span class="label">Kostet Punkte</span>
			<input class="input" type="number" name="cost" min="1" value={cost} required />
		</label>
	</div>
	<div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Bild">
		{#each REWARD_ICONS as i (i)}
			<label
				class="flex size-10 items-center justify-center rounded-xl text-xl ring-1 ring-stone-200 has-checked:bg-teal-50 has-checked:ring-2 has-checked:ring-teal-600"
			>
				<input type="radio" name="icon" value={i} checked={i === icon} class="sr-only" />
				{i}
			</label>
		{/each}
	</div>
{/snippet}

{#if isParent}
	<section class="space-y-3 card">
		<h2 class="font-semibold">Punkte anpassen</h2>
		<form
			method="POST"
			action="?/adjust"
			class="grid gap-3 sm:grid-cols-4"
			{@attach enhanced(resetAfter)}
		>
			<label class="block">
				<span class="label">Wer</span>
				<select class="input" name="memberId" required>
					{#each data.members as m (m.id)}
						<option value={m.id}>{m.displayName} (⭐ {data.points[m.id] ?? 0})</option>
					{/each}
				</select>
			</label>
			<label class="block">
				<span class="label">Punkte (+/−)</span>
				<input class="input" type="number" name="delta" required placeholder="z. B. 10 oder -5" />
			</label>
			<label class="block">
				<span class="label">Grund</span>
				<input class="input" name="reason" maxlength="80" placeholder="z. B. Extra geholfen" />
			</label>
			<button class="btn-primary self-end">Buchen</button>
		</form>
	</section>
{/if}

<section class="space-y-3 card">
	<h2 class="font-semibold">Verlauf</h2>
	{#if data.history.length === 0}
		<p class="text-stone-500">Noch keine Punkte gesammelt.</p>
	{:else}
		<ul class="divide-y divide-stone-100 text-sm">
			{#each data.history as entry (entry.id)}
				<li class="flex items-center gap-3 py-1.5">
					<span class="w-28 shrink-0 text-stone-500">{dateFmt.format(entry.createdAt)}</span>
					<span class="w-24 shrink-0 truncate">{name(entry.memberId)}</span>
					<span class="grow truncate">{entry.reason}</span>
					<span
						class="shrink-0 font-semibold {entry.delta > 0 ? 'text-teal-700' : 'text-rose-700'}"
					>
						{entry.delta > 0 ? '+' : ''}{entry.delta}
					</span>
				</li>
			{/each}
		</ul>
	{/if}
	{#if done.length > 0}
		<details>
			<summary class="cursor-pointer text-sm text-stone-600">
				Erfüllte Wünsche ({done.length})
			</summary>
			<ul class="mt-2 space-y-1 text-sm text-stone-600">
				{#each done as r (r.id)}
					<li>{r.icon} {r.title} – {name(r.memberId)}</li>
				{/each}
			</ul>
		</details>
	{/if}
</section>
