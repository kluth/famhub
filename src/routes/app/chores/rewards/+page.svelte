<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Pencil from '@lucide/svelte/icons/pencil';
	import BackLink from '#lib/components/BackLink.svelte';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import FamilyJar from '#lib/components/FamilyJar.svelte';
	import { JAR_GOAL_MAX, JAR_GOAL_MIN, JAR_ICONS, JAR_TITLE_MAX } from '#lib/motivation/jar.js';
	import { REWARD_ICONS } from '#lib/chores/icons.js';
	import { isPrivilege, rewardScope } from '#lib/reward-rules.js';
	import {
		MAX_FACTOR,
		MIN_FACTOR,
		limitText,
		type RewardLimits
	} from '#lib/motivation/fairness.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const isParent = $derived(data.member?.role === 'parent');
	const kids = $derived(data.members.filter((m) => m.role === 'child'));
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

	const NO_LIMITS: RewardLimits = {
		perDay: null,
		perWeek: null,
		fromTime: null,
		toTime: null,
		bedLock: null
	};
	const FACTORS = [50, 75, 100, 125, 150, 200, 300].filter(
		(f) => f >= MIN_FACTOR && f <= MAX_FACTOR
	);

	const resetAfter: SubmitFunction =
		() =>
		async ({ result, update }) => {
			await update({ reset: result.type === 'success' });
			if (result.type === 'success') formKey++;
		};
</script>

<svelte:head><title>Belohnungen · FamHub</title></svelte:head>

<BackLink href="/app/chores" label="Aufgaben" />
<h1 class="text-2xl font-bold">Belohnungen & Punkte</h1>

<FormError {form} />

<section class="space-y-3 card" aria-labelledby="jar-heading">
	<h2 id="jar-heading" class="text-lg font-bold">Familien-Glas</h2>
	<p class="text-sm text-muted">
		Ein gemeinsames Ziel für alle: Jede erledigte Aufgabe wirft ihre Punkte zusätzlich ins Glas –
		den Kindern wird nichts abgezogen. Ist es voll, gibt es die Belohnung für die ganze Familie.
	</p>
	{#if data.jar}
		<FamilyJar jar={data.jar} />
		{#if isParent}
			<div class="flex flex-wrap items-center gap-2">
				<span class="text-sm text-muted">Bonus für Teamarbeit:</span>
				{#each [5, 10, 25] as delta (delta)}
					<form method="POST" action="?/jarBonus" {@attach enhanced()}>
						<input type="hidden" name="delta" value={delta} />
						<button class="btn-secondary px-3">+{delta}</button>
					</form>
				{/each}
			</div>
			<details>
				<summary class="inline-flex min-h-11 cursor-pointer items-center font-semibold text-accent">
					Ziel ändern
				</summary>
				{@render jarForm('?/updateJar', 'Speichern')}
			</details>
			<form method="POST" action="?/closeJar" {@attach enhanced()}>
				<button class={data.jar.full ? 'btn-primary' : 'btn-ghost text-danger'}>
					{data.jar.full ? 'Eingelöst – neues Glas beginnen' : 'Glas beenden'}
				</button>
			</form>
		{/if}
	{:else if isParent}
		{@render jarForm('?/startJar', 'Glas aufstellen')}
	{:else}
		<p class="text-muted">Gerade steht kein Glas.</p>
	{/if}
	{#if data.jars.length}
		<details>
			<summary class="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold">
				Frühere Gläser ({data.jars.length})
			</summary>
			<ul class="divide-y divide-line">
				{#each data.jars as j (j.id)}
					<li class="flex items-center gap-3 py-2" data-testid="past-jar">
						<span class="text-2xl" aria-hidden="true">{j.icon}</span>
						<span class="min-w-0 grow break-words">{j.title}</span>
						<span class="text-sm text-muted tabular-nums">
							{j.finalPoints ?? 0} / {j.goal}{j.filledAt ? ' ✓' : ''}
						</span>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
</section>

{#snippet jarForm(action: string, label: string)}
	<form method="POST" {action} class="mt-3 space-y-3" {@attach enhanced()}>
		<div>
			<label class="label" for="{action}-title">Wofür sammelt ihr?</label>
			<input
				class="input"
				id="{action}-title"
				name="title"
				maxlength={JAR_TITLE_MAX}
				placeholder="Pizzaabend, Freizeitpark, Kino …"
				value={data.jar?.title ?? ''}
				required
			/>
		</div>
		<fieldset>
			<legend class="label">Bild</legend>
			<div class="flex flex-wrap gap-1.5">
				{#each JAR_ICONS as icon (icon)}
					<label
						class="flex size-11 cursor-pointer items-center justify-center rounded-control border border-line text-2xl focus-within-ring has-checked:border-accent has-checked:bg-accent-soft"
					>
						<input
							type="radio"
							name="icon"
							value={icon}
							class="sr-only"
							checked={icon === (data.jar?.icon ?? JAR_ICONS[0])}
						/>
						{icon}
					</label>
				{/each}
			</div>
		</fieldset>
		<div>
			<label class="label" for="{action}-goal">Ziel (Punkte)</label>
			<input
				class="input w-32"
				id="{action}-goal"
				name="goal"
				type="number"
				min={JAR_GOAL_MIN}
				max={JAR_GOAL_MAX}
				value={data.jar?.goal ?? 300}
				required
			/>
			<p class="mt-1 text-xs text-muted">
				Tipp: etwa die Punkte, die alle zusammen in zwei bis drei Wochen sammeln.
			</p>
		</div>
		<button class="btn-primary">{label}</button>
	</form>
{/snippet}

<section class="space-y-3 card">
	<h2 class="text-lg font-bold">Offene Wünsche</h2>
	{#if open.length === 0}
		<p class="text-muted">Gerade wartet niemand auf eine Belohnung.</p>
	{:else}
		<ul class="divide-y divide-line">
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
			<p class="font-semibold">{r.icon} {r.title}</p>
			<p class="text-xs text-muted">
				{name(r.memberId)} · {r.cost} Punkte · {dateFmt.format(r.createdAt)}
			</p>
		</div>
		{#if isParent}
			<form method="POST" action="?/fulfill" {@attach enhanced()}>
				<input type="hidden" name="id" value={r.id} />
				<button class="btn-primary"><Check class="size-4" aria-hidden="true" />Erfüllt</button>
			</form>
			<form method="POST" action="?/cancel" {@attach enhanced()}>
				<input type="hidden" name="id" value={r.id} />
				<button class="btn-secondary" title="Punkte gehen zurück">Zurücknehmen</button>
			</form>
		{/if}
	</li>
{/snippet}

<section class="space-y-3 card">
	<h2 class="text-lg font-bold">Belohnungen</h2>
	{#if data.rewards.length === 0}
		<p class="text-muted">Noch keine Belohnungen. Legt fest, wofür gesammelt wird!</p>
	{:else}
		<ul class="divide-y divide-line">
			{#each data.rewards as reward (reward.id)}
				<li class="py-2">
					<details class="group">
						<summary class="flex cursor-pointer list-none items-center gap-3">
							<span class="text-2xl" aria-hidden="true">{reward.icon}</span>
							<span class="grow">
								<span class="font-semibold">{reward.title}</span>
								{#if isParent && rewardScope(reward, name)}
									<span class="block text-sm text-muted">{rewardScope(reward, name)}</span>
								{/if}
								{#if limitText(reward)}
									<span class="block text-sm text-muted" data-testid="reward-limits">
										{limitText(reward)}
									</span>
								{/if}
							</span>
							{#if isPrivilege(reward)}
								<span
									class="rounded-full bg-accent-soft px-2 py-0.5 text-sm font-semibold text-accent"
									data-testid="privilege"
								>
									Privileg
								</span>
							{:else}
								<span class="font-bold text-star tabular-nums">⭐ {reward.cost}</span>
							{/if}
							{#if isParent}<Pencil
									class="size-4 text-subtle group-open:text-accent"
									aria-label="Bearbeiten"
								/>{/if}
						</summary>
						{#if isParent}
							<form
								method="POST"
								action="?/updateReward"
								class="mt-3 space-y-3 rounded-control border border-line bg-raised p-3"
								{@attach enhanced()}
							>
								<input type="hidden" name="id" value={reward.id} />
								{@render rewardFields(
									reward.title,
									reward.cost,
									reward.icon,
									reward.memberIds,
									reward.minAge,
									reward
								)}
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
			class="space-y-3 rounded-control border border-line bg-raised p-3"
			{@attach enhanced(resetAfter)}
		>
			<h3 class="font-bold">Neue Belohnung</h3>
			{#key formKey}
				{@render rewardFields('', 50, '📱', [], null, NO_LIMITS)}
			{/key}
			<button class="btn-primary">Belohnung anlegen</button>
		</form>
	{/if}
</section>

{#snippet rewardFields(
	title: string,
	cost: number,
	icon: string,
	only: string[],
	minAge: number | null,
	limits: RewardLimits
)}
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
			<input class="input" type="number" name="cost" min="0" value={cost} required />
		</label>
	</div>
	<p class="text-sm text-muted">0 Punkte = Privileg: Das darf man einfach, ohne einzulösen.</p>
	{#if kids.length}
		<fieldset class="flex flex-wrap items-center gap-3">
			<legend class="label">Nur für (leer: alle)</legend>
			{#each kids as k (k.id)}
				<label class="flex items-center gap-1.5">
					<input type="checkbox" name="memberIds" value={k.id} checked={only.includes(k.id)} />
					{k.displayName}
				</label>
			{/each}
		</fieldset>
	{/if}
	<label class="block w-40">
		<span class="label">Erst ab Alter</span>
		<input class="input" type="number" name="minAge" min="1" max="21" value={minAge ?? ''} />
	</label>
	<details class="rounded-control border border-line p-3" open={!!limitText(limits)}>
		<summary class="cursor-pointer font-semibold">Grenzen (wie oft, wann)</summary>
		<div class="mt-3 grid gap-3 sm:grid-cols-3">
			<label class="block">
				<span class="label">Höchstens je Tag</span>
				<input
					class="input"
					type="number"
					name="perDay"
					min="1"
					max="20"
					value={limits.perDay ?? ''}
				/>
			</label>
			<label class="block">
				<span class="label">Höchstens je Woche</span>
				<input
					class="input"
					type="number"
					name="perWeek"
					min="1"
					max="50"
					value={limits.perWeek ?? ''}
				/>
			</label>
			<label class="block">
				<span class="label">Sperre vor dem Schlafen (Min.)</span>
				<input
					class="input"
					type="number"
					name="bedLock"
					min="1"
					max="240"
					value={limits.bedLock ?? ''}
					placeholder="z. B. 60"
				/>
			</label>
			<label class="block">
				<span class="label">Nur von</span>
				<input class="input" type="time" name="fromTime" value={limits.fromTime ?? ''} />
			</label>
			<label class="block">
				<span class="label">bis</span>
				<input class="input" type="time" name="toTime" value={limits.toTime ?? ''} />
			</label>
		</div>
		<p class="mt-2 text-sm text-muted">
			Die Sperre richtet sich nach der Schlafenszeit des Kindes. Eingelöste Gutscheine sieht auch
			der Babysitter in der Übergabe.
		</p>
	</details>
	<div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Bild">
		{#each REWARD_ICONS as i (i)}
			<label
				class="flex size-11 cursor-pointer items-center justify-center rounded-control border border-line text-xl focus-within-ring has-checked:border-accent has-checked:bg-accent-soft"
			>
				<input type="radio" name="icon" value={i} checked={i === icon} class="sr-only" />
				{i}
			</label>
		{/each}
	</div>
{/snippet}

{#if isParent && data.fairness}
	<section class="space-y-3 card" aria-labelledby="fair-heading">
		<h2 id="fair-heading" class="text-lg font-bold">Fair für alle</h2>
		<p class="text-sm text-muted">
			Jüngere bekommen für dieselbe Aufgabe mehr Sterne, oder jede Person hat ein eigenes Wochenziel
			– so kann niemand dauerhaft abgehängt werden.
		</p>
		<form method="POST" action="?/fairness" class="space-y-3" {@attach enhanced()}>
			<ul class="divide-y divide-line">
				{#each data.members as m (m.id)}
					<li class="flex flex-wrap items-end gap-3 py-2" data-testid="fair-{m.displayName}">
						<span class="flex w-40 items-center gap-2 self-center">
							<Avatar member={m} size="sm" />{m.displayName}
						</span>
						<label class="block">
							<span class="label">Punkte</span>
							<select class="input" name="factor:{m.id}">
								{#each FACTORS as f (f)}
									<option value={f} selected={(data.fairness[m.id]?.factor ?? 100) === f}>
										{f === 100 ? 'normal' : `${f} %`}
									</option>
								{/each}
							</select>
						</label>
						<label class="block w-36">
							<span class="label">Wochenziel</span>
							<input
								class="input"
								type="number"
								name="goal:{m.id}"
								min="1"
								max="5000"
								value={data.fairness[m.id]?.goal ?? ''}
								placeholder="keins"
							/>
						</label>
					</li>
				{/each}
			</ul>
			<label class="flex items-start gap-3">
				<input
					type="checkbox"
					name="pointsPrivate"
					class="mt-1 size-5 accent-accent"
					checked={data.pointsPrivate}
				/>
				<span>
					<span class="block font-semibold">Punkte am Tablet privat</span>
					<span class="block text-sm text-muted">
						Am Tablet sieht jedes Kind nur die eigenen Sterne, wenn es erkannt ist. Keine
						Ranglisten, kein Vergleichen.
					</span>
				</span>
			</label>
			<button class="btn-primary">Speichern</button>
		</form>
	</section>
{/if}

{#if isParent}
	<section class="space-y-3 card">
		<h2 class="text-lg font-bold">Punkte anpassen</h2>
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
	<h2 class="text-lg font-bold">Verlauf</h2>
	{#if data.history.length === 0}
		<p class="text-muted">Noch keine Punkte gesammelt.</p>
	{:else}
		<ul class="divide-y divide-line text-sm">
			{#each data.history as entry (entry.id)}
				<li class="flex items-center gap-3 py-1.5">
					<span class="w-28 shrink-0 text-muted">{dateFmt.format(entry.createdAt)}</span>
					<span class="w-24 shrink-0 truncate">{name(entry.memberId)}</span>
					<span class="grow truncate">{entry.reason}</span>
					<span class="shrink-0 font-semibold {entry.delta > 0 ? 'text-accent' : 'text-danger'}">
						{entry.delta > 0 ? '+' : ''}{entry.delta}
					</span>
				</li>
			{/each}
		</ul>
	{/if}
	{#if done.length > 0}
		<details>
			<summary class="cursor-pointer text-sm text-muted">
				Erfüllte Wünsche ({done.length})
			</summary>
			<ul class="mt-2 space-y-1 text-sm text-muted">
				{#each done as r (r.id)}
					<li>{r.icon} {r.title} – {name(r.memberId)}</li>
				{/each}
			</ul>
		</details>
	{/if}
</section>
