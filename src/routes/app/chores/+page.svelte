<script lang="ts">
	import Circle from '@lucide/svelte/icons/circle';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Gift from '@lucide/svelte/icons/gift';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import { tick } from 'svelte';
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import ChoreForm from '#lib/components/ChoreForm.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import PlantPot from '#lib/components/PlantPot.svelte';
	import { STAGE_LABELS } from '#lib/motivation/garden.js';
	import { describeAssignment, describeTiming } from '#lib/chores/schedule.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** Projekte: einmalige Teilaufgaben, erledigt oder nicht */
	const projects = $derived.by(() => {
		const list: { name: string; total: number; done: number }[] = [];
		for (const c of data.chores) {
			if (!c.project) continue;
			let p = list.find((x) => x.name === c.project);
			if (!p) list.push((p = { name: c.project, total: 0, done: 0 }));
			p.total++;
			if (c.recurrence === 'once' && data.lastDone[c.id]) p.done++;
		}
		return list;
	});
	const shortDate = (d: string) =>
		`${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}`;
	let creating = $state(false);
	let newSection: HTMLElement | undefined = $state();

	/** Formular öffnen und hinscrollen – aus dem Leerzustand oben heraus */
	async function startCreating() {
		creating = true;
		await tick();
		newSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
		newSection
			?.querySelector<HTMLInputElement>('input[name="title"]')
			?.focus({ preventScroll: true });
	}
	let formKey = $state(0);

	const isParent = $derived(data.member?.role === 'parent');
	const memberById = $derived(new Map(data.members.map((m) => [m.id, m])));

	function memberOf(id: string | null) {
		return id ? (memberById.get(id) ?? null) : null;
	}

	function membersOf(ids: string[]) {
		return ids.map(memberOf).filter((m) => m !== null);
	}

	/** Wer darf bei „wer zuerst kommt“ abhaken? */
	function eligible(choreId: string) {
		const chore = data.chores.find((c) => c.id === choreId);
		const ids = chore?.assigneeIds.length ? chore.assigneeIds : data.members.map((m) => m.id);
		return membersOf(ids);
	}
</script>

<svelte:head><title>Aufgaben · FamHub</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-2">
	<h1 class="text-2xl font-bold">Aufgaben</h1>
	<a href="/app/chores/rewards" class="btn-secondary px-3">
		<Gift class="size-4 text-star" aria-hidden="true" />Belohnungen & Punkte
	</a>
</div>

<FormError {form} />

<section class="space-y-3 card">
	<h2 class="eyebrow">Punktestand</h2>
	<ul class="flex flex-wrap gap-3">
		{#each data.members as m (m.id)}
			<li class="flex items-center gap-2 rounded-full border border-line bg-raised py-1 pr-3 pl-1">
				<Avatar member={m} size="sm" />
				<span class="text-sm">{m.displayName}</span>
				<span class="font-bold text-star tabular-nums" data-testid="points-{m.displayName}">
					⭐ {data.points[m.id] ?? 0}
				</span>
			</li>
		{/each}
	</ul>
</section>

<section class="space-y-3 card">
	<h2 class="eyebrow">Heute</h2>
	{#if data.board.length === 0}
		<p class="font-semibold">Heute steht nichts an.</p>
		{#if data.chores.length === 0}
			<p class="text-sm text-muted">
				Zähne putzen, Tisch decken, Zimmer aufräumen: Aufgaben erscheinen am Tablet mit Bild, die
				Kinder haken sie selbst ab und sammeln Sterne.
			</p>
			{#if isParent}
				<button type="button" class="btn-primary w-full sm:w-auto" onclick={startCreating}>
					<Plus class="size-4" aria-hidden="true" />Erste Aufgabe anlegen
				</button>
			{/if}
		{/if}
	{:else}
		<ul class="divide-y divide-line">
			{#each data.board as chore (chore.id)}
				<li class="flex flex-wrap items-center gap-3 py-3" data-testid="today-{chore.title}">
					<span class="text-3xl" aria-hidden="true">{chore.icon}</span>
					<div class="min-w-0 grow">
						<p class="font-semibold">{chore.title}</p>
						<p class="text-xs font-semibold text-star">⭐ {chore.points}</p>
					</div>
					<div class="flex flex-wrap gap-2">
						{#each chore.slots as slot, i (i)}
							{#if slot.done}
								{@render doneBadge(slot.done)}
							{:else if slot.memberId}
								{#if slot.standInFor}
									<span class="self-center text-sm text-muted" data-testid="stand-in">
										für {memberOf(slot.standInFor)?.displayName} eingesprungen{slot.standInBonus
											? ` ⭐+${slot.standInBonus}`
											: ''}
									</span>
								{/if}
								{@render doButton(chore.id, memberOf(slot.memberId))}
							{:else}
								{#each eligible(chore.id) as m (m.id)}
									{@render doButton(chore.id, m)}
								{/each}
							{/if}
						{/each}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</section>

{#snippet doButton(choreId: string, m: ReturnType<typeof memberOf>)}
	{#if m}
		<form method="POST" action="?/complete" {@attach enhanced()}>
			<input type="hidden" name="choreId" value={choreId} />
			<input type="hidden" name="forMemberId" value={m.id} />
			<button
				class="flex min-h-11 items-center gap-1.5 rounded-full border border-line-strong py-1 pr-2.5 pl-1 text-sm transition-colors hover:border-accent hover:bg-accent-soft"
				aria-label="Erledigt von {m.displayName}"
			>
				<Avatar member={m} size="sm" />
				<Circle class="size-5 text-subtle" aria-hidden="true" />
			</button>
		</form>
	{/if}
{/snippet}

{#snippet doneBadge(done: { id: string; memberId: string })}
	{@render undoButton(done.id, memberOf(done.memberId))}
{/snippet}

{#snippet undoButton(completionId: string, m: ReturnType<typeof memberOf>)}
	<form method="POST" action="?/undo" {@attach enhanced()}>
		<input type="hidden" name="completionId" value={completionId} />
		<button
			class="flex min-h-11 items-center gap-1.5 rounded-full border border-accent/60 bg-accent-soft py-1 pr-2.5 pl-1 text-sm text-accent"
			aria-label="{m?.displayName ?? 'Jemand'} hat es erledigt – rückgängig machen"
			title="Rückgängig machen"
		>
			{#if m}<Avatar member={m} size="sm" />{/if}
			<CircleCheck class="size-5" aria-hidden="true" />
		</button>
	</form>
{/snippet}

{#if data.plants.length}
	<section class="space-y-3 card" aria-labelledby="garden-heading">
		<h2 id="garden-heading" class="eyebrow">Gewohnheits-Garten</h2>
		<ul class="divide-y divide-line">
			{#each data.plants as plant (plant.choreId + plant.memberId)}
				{@render plantRow(plant, memberOf(plant.memberId))}
			{/each}
		</ul>
	</section>
{/if}

{#snippet plantRow(plant: (typeof data.plants)[number], m: ReturnType<typeof memberOf>)}
	<li class="flex items-center gap-3 py-2" data-testid="plant">
		<PlantPot
			icon={plant.icon}
			stage={plant.stage}
			growth={plant.growth}
			target={plant.target}
			thirsty={plant.thirsty}
			size="sm"
		/>
		<div class="min-w-0 grow">
			<p class="font-semibold break-words">
				{plant.choreIcon}
				{plant.title} · {m?.displayName ?? '?'}
			</p>
			{#if plant.stage === 'bloom'}
				<p class="text-sm text-accent" data-testid="plant-status">
					blüht – Gewohnheit geschafft, ab jetzt ohne Punkte
				</p>
			{:else}
				<p class="text-sm text-muted" data-testid="plant-status">
					{STAGE_LABELS[plant.stage]} · {plant.growth} von {plant.target}{plant.streak > 1
						? ` · ${plant.streak}× in Folge`
						: ''}
				</p>
				<div
					class="mt-1 h-1.5 overflow-hidden rounded-full bg-raised"
					role="progressbar"
					aria-label="Wachstum {plant.title}, {m?.displayName}"
					aria-valuemin="0"
					aria-valuemax={plant.target}
					aria-valuenow={plant.growth}
				>
					<div
						class="h-full rounded-full bg-accent"
						style="width: {Math.round((plant.growth / plant.target) * 100)}%"
					></div>
				</div>
			{/if}
		</div>
		{#if isParent && plant.stage === 'bloom'}
			<form method="POST" action="?/replant" {@attach enhanced()}>
				<input type="hidden" name="choreId" value={plant.choreId} />
				<input type="hidden" name="memberId" value={plant.memberId} />
				<button class="btn-ghost text-sm" title="Gibt wieder Punkte und wächst von vorn">
					Neu pflanzen
				</button>
			</form>
		{/if}
	</li>
{/snippet}

<section class="scroll-mt-4 space-y-3 card" bind:this={newSection}>
	<div class="flex items-center justify-between">
		<h2 class="eyebrow">Alle Aufgaben</h2>
		{#if isParent && !creating}
			<button type="button" class="btn-primary" onclick={() => (creating = true)}>
				<Plus class="size-4" aria-hidden="true" />Neue Aufgabe
			</button>
		{/if}
	</div>

	{#if creating}
		<form
			method="POST"
			action="?/create"
			class="space-y-4 rounded-control border border-line bg-raised p-4"
			{@attach enhanced(() => async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'success') {
					creating = false;
					formKey++;
				}
			})}
		>
			{#key formKey}
				<ChoreForm members={data.members} today={data.today} />
			{/key}
			<div class="flex flex-wrap gap-2">
				<button class="btn-primary grow sm:grow-0">Aufgabe anlegen</button>
				<button type="button" class="btn-secondary" onclick={() => (creating = false)}>
					Abbrechen
				</button>
			</div>
		</form>
	{/if}

	{#if data.chores.length === 0}
		{#if !creating}<p class="text-sm text-muted">Noch keine Aufgaben angelegt.</p>{/if}
	{:else}
		{#if projects.length}
			<ul class="mb-3 space-y-1" aria-label="Projekte" data-testid="chore-projects">
				{#each projects as p (p.name)}
					<li class="flex items-center gap-3 text-sm">
						<span class="font-semibold">📁 {p.name}</span>
						<span
							class="h-2 grow overflow-hidden rounded-full bg-raised"
							role="progressbar"
							aria-label="{p.name}: {p.done} von {p.total} erledigt"
							aria-valuemin={0}
							aria-valuemax={p.total}
							aria-valuenow={p.done}
						>
							<span class="block h-full bg-accent" style="width: {(p.done / p.total) * 100}%"
							></span>
						</span>
						<span class="text-muted">{p.done} von {p.total}</span>
					</li>
				{/each}
			</ul>
		{/if}
		<ul class="divide-y divide-line">
			{#each data.chores as chore (chore.id)}
				<li class="flex items-center gap-3 py-2">
					<span class="text-2xl" aria-hidden="true">{chore.icon}</span>
					<div class="min-w-0 grow">
						<p class="font-semibold">{chore.title}</p>
						<p class="text-xs text-muted">
							{describeTiming(chore)} · {describeAssignment(chore.assignment)} · ⭐ {chore.points}{chore.habit
								? ' · 🌱 Gewohnheit'
								: ''}
						</p>
						{#if chore.project || data.lastDone[chore.id]}
							<p class="text-xs text-muted" data-testid="chore-meta">
								{[
									chore.project ? `📁 ${chore.project}` : '',
									data.lastDone[chore.id]
										? `Zuletzt erledigt: ${shortDate(data.lastDone[chore.id])}`
										: ''
								]
									.filter(Boolean)
									.join(' · ')}
							</p>
						{/if}
					</div>
					<div class="flex -space-x-2">
						{#each membersOf(chore.assigneeIds) as m (m.id)}
							<Avatar member={m} size="sm" />
						{/each}
					</div>
					{#if isParent}
						<a
							href="/app/chores/{chore.id}"
							class="btn-ghost px-3"
							aria-label="{chore.title} bearbeiten"
						>
							<Pencil class="size-4" aria-hidden="true" />
						</a>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>
