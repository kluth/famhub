<script lang="ts">
	import Camera from '@lucide/svelte/icons/camera';
	import Circle from '@lucide/svelte/icons/circle';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Gift from '@lucide/svelte/icons/gift';
	import Hand from '@lucide/svelte/icons/hand';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import { dropParam } from '#lib/drop-param.js';
	import { page } from '$app/state';
	import { enhanced } from '#lib/forms.js';
	import Sheet from '#lib/components/Sheet.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import ChoreForm from '#lib/components/ChoreForm.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import PlantPot from '#lib/components/PlantPot.svelte';
	import { STAGE_LABELS } from '#lib/motivation/garden.js';
	import { describeAssignment, describeRounds, describeTiming } from '#lib/chores/schedule.js';
	import { roundProgress, shownSlots } from '#lib/chores/rounds.js';
	import { dayProgress, isFinished, timesDone } from '#lib/chores/repeat.js';
	import { goalProgress } from '#lib/motivation/fairness.js';
	import {
		PROPOSAL_DETAIL_MAX,
		PROPOSAL_KINDS,
		PROPOSAL_TITLE_MAX
	} from '#lib/motivation/progress.js';
	import type { PageProps } from './$types';
	import { byUrgency } from '#lib/chores/urgency.js';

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
	/** Aufgabe, die gerade im Fenster bearbeitet wird */
	let editId: string | null = $state(null);
	const editChore = $derived(data.chores.find((c) => c.id === editId));

	function startCreating() {
		creating = true;
	}
	// „＋“ unten rechts → „Neue Aufgabe“: kommt als ?neu=aufgabe und öffnet das Formular
	$effect(() => {
		if (page.url.searchParams.get('neu') !== 'aufgabe') return;
		if (isParent) creating = true;
		dropParam('neu');
	});
	let formKey = $state(0);

	const isParent = $derived(data.member?.role === 'parent');
	const memberById = $derived(new Map(data.members.map((m) => [m.id, m])));

	function memberOf(id: string | null) {
		return id ? (memberById.get(id) ?? null) : null;
	}

	function membersOf(ids: string[]) {
		return ids.map(memberOf).filter((m) => m !== null);
	}

	const kindOf = (key: string) => PROPOSAL_KINDS.find((k) => k.key === key);
	let proposalKind = $state('chore');
	const STATUS: Record<string, string> = {
		open: 'wartet auf Mama oder Papa',
		accepted: '👍 angenommen',
		declined: 'diesmal nicht'
	};

	/** Offen steht oben, Fertiges wandert in „Erledigt heute“ – so sieht man den Fortschritt */
	const today = $derived(byUrgency(data.board.filter((c) => !c.pool && !isFinished(c.slots))));
	const pool = $derived(byUrgency(data.board.filter((c) => c.pool && !isFinished(c.slots))));
	const finished = $derived(data.board.filter((c) => isFinished(c.slots)));
	const progress = $derived(dayProgress(data.board));

	/** „Noch einmal“: wer die Aufgabe heute (wieder) machen darf */
	function againFor(chore: (typeof finished)[number]) {
		if (chore.pool || chore.slots.some((s) => !s.extra && !s.memberId)) return eligible(chore.id);
		const ids = [
			...new Set(chore.slots.filter((s) => !s.extra && s.memberId).map((s) => s.memberId))
		].filter((id) => id !== null);
		return membersOf(ids);
	}
	/** Pool: hat sich das angemeldete Mitglied schon eine Runde genommen? */
	const mineClaimed = (chore: (typeof pool)[number]) =>
		chore.slots.some((s) => s.claimed && s.memberId === data.member?.id);

	function proofOf(choreId: string) {
		return data.board.find((c) => c.id === choreId)?.proof ?? 'none';
	}

	/** „Wer zuerst kommt“: die Ausgewählten zuerst – abhaken darf aber jeder, also auch ich */
	function eligible(choreId: string) {
		const chore = data.chores.find((c) => c.id === choreId);
		const ids = chore?.assigneeIds.length ? chore.assigneeIds : data.members.map((m) => m.id);
		const me = data.member?.id;
		return membersOf(me && !ids.includes(me) ? [...ids, me] : ids);
	}
</script>

<svelte:head><title>Aufgaben · FamHub</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-2">
	<h1 class="text-2xl font-bold">Aufgaben</h1>
	<a href="/app/chores/rewards" class="btn-secondary px-3">
		<Gift class="size-4 text-star" aria-hidden="true" />Belohnungen & Punkte
	</a>
</div>

<!-- Mit offenem Fenster steht die Meldung dort, nicht doppelt hier oben -->
{#if !creating && !editId}<FormError {form} />{/if}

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
				{#if goalProgress(data.week[m.id] ?? 0, data.goals[m.id] ?? null)}
					{@render goalBar(m.id)}
				{/if}
			</li>
		{/each}
	</ul>
</section>

<section class="space-y-3 card">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h2 class="eyebrow">Heute</h2>
		{#if progress.total}
			<span class="flex items-center gap-2 text-sm font-semibold" data-testid="day-progress">
				<span
					class="block h-2 w-28 overflow-hidden rounded-full bg-raised"
					role="progressbar"
					aria-label="Heute erledigt"
					aria-valuemin={0}
					aria-valuemax={100}
					aria-valuenow={progress.percent}
				>
					<span class="block h-full bg-accent" style="width: {progress.percent}%"></span>
				</span>
				{progress.finished} von {progress.total} erledigt
			</span>
		{/if}
	</div>
	{#if today.length === 0}
		<p class="font-semibold">
			{finished.length && !pool.length
				? 'Alles geschafft für heute – stark! 🎉'
				: pool.length
					? 'Heute ist niemand fest eingeteilt – schau in den Pool.'
					: 'Heute steht nichts an.'}
		</p>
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
			{#each today as chore (chore.id)}
				<li
					class="flex flex-wrap items-center gap-3 py-3 {chore.urgent
						? '-mx-2 rounded-control border-l-4 border-warn bg-warn-soft px-2'
						: ''}"
					data-testid="today-{chore.title}"
				>
					<span class="text-3xl" aria-hidden="true">{chore.icon}</span>
					<div class="min-w-0 grow">
						{#if chore.urgent}
							<p class="text-xs font-bold text-warn" data-testid="chore-urgent">❗ Dringend</p>
						{/if}
						<p class="font-semibold">{chore.title}</p>
						<p class="text-xs font-semibold text-star">
							⭐ {chore.points}{chore.rounds > 1
								? ` je Runde · ${chore.rounds}×`
								: ''}{chore.repeatable ? ' · auch öfter' : ''}
						</p>
						{@render windowLine(chore.window)}
					</div>
					<div class="flex flex-wrap gap-2">
						{#each shownSlots(chore.slots) as slot, i (i)}
							{#if slot.open > 1}
								<span class="self-center text-sm text-muted" data-testid="rounds-left">
									noch {slot.open}×
								</span>
							{/if}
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

{#if pool.length}
	<section class="space-y-3 card" id="pool" aria-labelledby="pool-heading" data-testid="chore-pool">
		<div>
			<h2 id="pool-heading" class="eyebrow">Aufgaben-Pool</h2>
			<p class="hint text-sm text-muted">
				Niemand ist eingeteilt: Such dir was aus und tippe „Nehm ich“ – dann sehen alle, wer es
				macht.
			</p>
		</div>
		<ul class="divide-y divide-line">
			{#each pool as chore (chore.id)}
				<li class="space-y-2 py-3" data-testid="pool-{chore.title}">
					<div class="flex flex-wrap items-center gap-3">
						<span class="text-3xl" aria-hidden="true">{chore.icon}</span>
						<div class="min-w-0 grow">
							<p class="font-semibold">{chore.title}</p>
							<p class="text-xs font-semibold text-star">
								⭐ {chore.points}{chore.rounds > 1
									? ` je Runde · ${roundProgress(chore.slots).done} von ${chore.rounds} erledigt`
									: ''}
							</p>
							{@render windowLine(chore.window)}
						</div>
						{#if data.member && !mineClaimed(chore) && chore.slots.some((s) => !s.done && !s.claimed)}
							<form method="POST" action="?/claim" {@attach enhanced()}>
								<input type="hidden" name="choreId" value={chore.id} />
								<button class="btn-secondary px-3" aria-label="Nehm ich: {chore.title}">
									<Hand class="size-4" aria-hidden="true" />Nehm ich
								</button>
							</form>
						{/if}
					</div>
					<div class="flex flex-wrap gap-2">
						{#each shownSlots(chore.slots) as slot, i (i)}
							{#if slot.done}
								{@render doneBadge(slot.done)}
							{:else if slot.claimed && slot.memberId}
								<span
									class="flex items-center gap-1.5 self-center text-sm"
									data-testid="pool-claimed"
								>
									{@render claimer(memberOf(slot.memberId))}
								</span>
								{#if slot.memberId === data.member?.id || isParent}
									{@render doButton(chore.id, memberOf(slot.memberId))}
									<form method="POST" action="?/release" {@attach enhanced()}>
										<input type="hidden" name="choreId" value={chore.id} />
										<input type="hidden" name="forMemberId" value={slot.memberId} />
										<button class="btn-ghost px-3 text-sm">Doch nicht</button>
									</form>
								{/if}
							{:else}
								<span class="self-center text-sm text-muted" data-testid="pool-free">
									{slot.open === 1 ? 'noch frei' : `noch ${slot.open}× frei`}
								</span>
							{/if}
						{/each}
					</div>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if finished.length}
	<section
		class="space-y-3 card"
		id="erledigt"
		aria-labelledby="finished-heading"
		data-testid="chores-finished"
	>
		<h2 id="finished-heading" class="eyebrow">Erledigt heute · {finished.length}</h2>
		<ul class="divide-y divide-line">
			{#each finished as chore (chore.id)}
				<li class="flex flex-wrap items-center gap-3 py-3" data-testid="finished-{chore.title}">
					<span class="text-3xl opacity-60" aria-hidden="true">{chore.icon}</span>
					<div class="min-w-0 grow">
						<p class="font-semibold text-muted line-through decoration-2">{chore.title}</p>
						{#if timesDone(chore.slots) > 1}
							<p class="text-xs font-semibold text-accent" data-testid="times-done">
								heute {timesDone(chore.slots)}× erledigt
							</p>
						{/if}
					</div>
					<div class="flex flex-wrap gap-2">
						{#each chore.slots as slot, i (i)}
							{#if slot.done}{@render doneBadge(slot.done)}{/if}
						{/each}
						{#if chore.repeatable}
							{#each againFor(chore) as m (m.id)}
								{@render doButton(chore.id, m, `Noch einmal erledigt von ${m.displayName}`)}
							{/each}
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if isParent && data.review.length}
	<section class="space-y-3 card" id="review" aria-labelledby="review-heading">
		<h2 id="review-heading" class="eyebrow">Zum Nachsehen</h2>
		<ul class="divide-y divide-line">
			{#each data.review as r (r.id)}
				<li class="space-y-2 py-3" data-testid="review-item">
					<div class="flex flex-wrap items-center gap-3">
						<span class="text-2xl" aria-hidden="true">{r.icon}</span>
						<div class="min-w-0 grow">
							<p class="font-semibold">
								{r.title} · {memberOf(r.memberId)?.displayName ?? '?'}
							</p>
							<p class="text-sm text-muted">
								{shortDate(r.doneOn)} ·
								{#if r.status === 'pending'}
									wartet, ⭐ {r.points}
								{:else if r.fullPoints !== null && r.points < r.fullPoints}
									⭐ {r.points} von {r.fullPoints}{r.reviewNote ? ` – ${r.reviewNote}` : ''}
								{:else}
									⭐ {r.points} gutgeschrieben
								{/if}
							</p>
						</div>
						{#if r.hasBefore}
							<a href="/app/chores/foto/{r.id}?vorher" target="_blank" rel="noopener">
								<img
									src="/app/chores/foto/{r.id}?vorher"
									alt="Vorher: {r.title}"
									class="size-16 rounded-control object-cover"
									loading="lazy"
								/>
							</a>
						{/if}
						{#if r.hasPhoto}
							<a href="/app/chores/foto/{r.id}" target="_blank" rel="noopener">
								<img
									src="/app/chores/foto/{r.id}"
									alt="Nachweis: {r.title}"
									class="size-16 rounded-control object-cover"
									loading="lazy"
								/>
							</a>
						{/if}
					</div>
					{#if r.status === 'pending' || !r.reviewedBy}
						<div class="flex flex-wrap items-start gap-2">
							{#if r.status === 'pending'}
								<form method="POST" action="?/review" {@attach enhanced()}>
									<input type="hidden" name="id" value={r.id} />
									<input type="hidden" name="verdict" value="ok" />
									<button class="btn-primary">👍 Passt</button>
								</form>
							{/if}
							<details class="rounded-control border border-line px-3 py-2">
								<summary class="cursor-pointer text-sm font-semibold">Teilpunkte</summary>
								<form
									method="POST"
									action="?/review"
									class="mt-2 flex flex-wrap items-end gap-2"
									{@attach enhanced()}
								>
									<input type="hidden" name="id" value={r.id} />
									<input type="hidden" name="verdict" value="partial" />
									<label class="block w-24">
										<span class="label">Punkte</span>
										<input
											class="input"
											type="number"
											name="points"
											min="0"
											max={r.fullPoints ?? r.points}
											value={Math.floor((r.fullPoints ?? r.points) / 2)}
										/>
									</label>
									<label class="block grow">
										<span class="label">Warum?</span>
										<input
											class="input"
											name="note"
											maxlength="120"
											required
											placeholder="z. B. Wäsche liegt noch auf dem Boden"
										/>
									</label>
									<button class="btn-secondary">Geben</button>
								</form>
							</details>
							<details class="rounded-control border border-line px-3 py-2">
								<summary class="cursor-pointer text-sm font-semibold">Noch einmal</summary>
								<form
									method="POST"
									action="?/review"
									class="mt-2 flex flex-wrap items-end gap-2"
									{@attach enhanced()}
								>
									<input type="hidden" name="id" value={r.id} />
									<input type="hidden" name="verdict" value="redo" />
									<label class="block grow">
										<span class="label">Was fehlt noch?</span>
										<input class="input" name="note" maxlength="120" required />
									</label>
									<button class="btn-secondary">Zurückgeben</button>
								</form>
							</details>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#snippet goalBar(id: string)}
	{@render goalInner(goalProgress(data.week[id] ?? 0, data.goals[id] ?? null))}
{/snippet}

{#snippet goalInner(g: ReturnType<typeof goalProgress>)}
	{#if g}
		<span
			class="flex items-center gap-1.5 text-xs text-muted"
			data-testid="week-goal"
			title="Wochenziel"
		>
			<span
				class="block h-1.5 w-16 overflow-hidden rounded-full bg-raised"
				role="progressbar"
				aria-label="Wochenziel"
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={g.percent}
			>
				<span class="block h-full bg-star" style="width: {g.percent}%"></span>
			</span>
			{g.reached ? 'Ziel erreicht 🎉' : `noch ${g.left}`}
		</span>
	{/if}
{/snippet}

{#snippet doButton(choreId: string, m: ReturnType<typeof memberOf>, label?: string)}
	{#if m && proofOf(choreId) === 'photo' && !isParent}
		<form
			method="POST"
			action="?/complete"
			enctype="multipart/form-data"
			{@attach enhanced()}
			data-testid="photo-complete"
		>
			<input type="hidden" name="choreId" value={choreId} />
			<input type="hidden" name="forMemberId" value={m.id} />
			<label
				class="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong py-1 pr-2.5 pl-1 text-sm focus-within-ring hover:border-accent hover:bg-accent-soft"
			>
				<Avatar member={m} size="sm" />
				<Camera class="size-5 text-subtle" aria-hidden="true" />
				<span class="sr-only">
					{label ?? `Foto vom Ergebnis machen und abhaken (${m.displayName})`}
				</span>
				<input
					type="file"
					name="photo"
					accept="image/*"
					capture="environment"
					class="sr-only"
					onchange={(e) => e.currentTarget.form?.requestSubmit()}
				/>
			</label>
		</form>
		<details class="self-center text-sm">
			<summary class="cursor-pointer text-muted">Vorher/Nachher</summary>
			<form
				method="POST"
				action="?/complete"
				enctype="multipart/form-data"
				class="mt-2 space-y-2"
				{@attach enhanced()}
			>
				<input type="hidden" name="choreId" value={choreId} />
				<input type="hidden" name="forMemberId" value={m.id} />
				<label class="block">
					<span class="label">Vorher</span>
					<input type="file" name="photoBefore" accept="image/*" capture="environment" />
				</label>
				<label class="block">
					<span class="label">Nachher</span>
					<input type="file" name="photo" accept="image/*" capture="environment" required />
				</label>
				<button class="btn-secondary">Abhaken</button>
			</form>
		</details>
	{:else if m}
		<form method="POST" action="?/complete" {@attach enhanced()}>
			<input type="hidden" name="choreId" value={choreId} />
			<input type="hidden" name="forMemberId" value={m.id} />
			<button
				class="flex min-h-11 items-center gap-1.5 rounded-full border border-line-strong py-1 pr-2.5 pl-1 text-sm transition-colors hover:border-accent hover:bg-accent-soft"
				aria-label={label ?? `Erledigt von ${m.displayName}`}
			>
				<Avatar member={m} size="sm" />
				{#if label}
					<Plus class="size-5 text-accent" aria-hidden="true" />
				{:else}
					<Circle class="size-5 text-subtle" aria-hidden="true" />
				{/if}
			</button>
		</form>
	{/if}
{/snippet}

{#snippet claimer(m: ReturnType<typeof memberOf>)}
	{#if m}<Avatar member={m} size="sm" />{/if}
	{m?.displayName ?? 'Jemand'} macht das
{/snippet}

{#snippet windowLine(w: PageProps['data']['board'][number]['window'])}
	{#if w}
		<p
			class="text-xs font-semibold {w.overdue ? 'text-warn' : 'text-muted'}"
			data-testid="chore-window"
		>
			{w.label}
		</p>
		{#if w.tip}
			<p class="text-xs {w.later ? 'text-warn' : 'text-muted'}" data-testid="chore-weather">
				<span aria-hidden="true">{w.later ? '🌧️' : '🌤️'}</span>
				{w.tip}
			</p>
		{/if}
	{/if}
{/snippet}

{#snippet doneBadge(done: { id: string; memberId: string; pending: boolean })}
	{@render undoButton(done.id, memberOf(done.memberId))}
	{#if done.pending}
		<span class="self-center text-sm font-semibold text-warn" data-testid="chore-pending">
			👀 wartet aufs Nachsehen
		</span>
	{/if}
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

{#if data.progress.length}
	<section class="space-y-3 card" id="fortschritt" aria-labelledby="progress-heading">
		<h2 id="progress-heading" class="eyebrow">Fortschritt</h2>
		<ul class="divide-y divide-line">
			{#each data.progress as p (p.memberId)}
				<li class="space-y-1 py-2" data-testid="progress-{memberOf(p.memberId)?.displayName}">
					<div class="flex flex-wrap items-center gap-3">
						{#if memberOf(p.memberId)}<Avatar member={memberOf(p.memberId)!} size="sm" />{/if}
						<span class="font-semibold">{memberOf(p.memberId)?.displayName}</span>
						<span class="text-sm" title="Tage am Stück alles geschafft" data-testid="streak">
							🔥 {p.streak}
							{p.streak === 1 ? 'Tag' : 'Tage'}
						</span>
						{#if p.jokers}
							<span class="text-sm" title="Joker retten einen verpassten Tag" data-testid="jokers">
								🃏 {p.jokers}
								{p.jokers === 1 ? 'Joker' : 'Joker'}
							</span>
						{/if}
						<span class="flex flex-wrap gap-1">
							{#each p.badges as b (b.key)}
								<span
									role="img"
									aria-label="Abzeichen: {b.label}"
									title={b.label}
									class="text-lg"
									data-testid="badge"
								>
									{b.icon}
								</span>
							{/each}
						</span>
					</div>
					{#if p.next}
						<p class="text-sm text-muted">
							Nächstes Abzeichen: {p.next.icon}
							{p.next.label} – noch {p.next.left} Sterne
						</p>
					{/if}
					{#if isParent}
						{@render trendLine(p.memberId)}
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#snippet trendLine(id: string)}
	{@render trendInner(data.trends.find((t) => t.memberId === id))}
{/snippet}

{#snippet trendInner(t: (typeof data.trends)[number] | undefined)}
	{#if t?.trend}
		<p
			class="text-sm {t.trend.direction === 'down'
				? 'text-warn'
				: t.trend.direction === 'up'
					? 'text-success'
					: 'text-muted'}"
			data-testid="trend"
		>
			{t.trend.direction === 'down' ? '📉' : t.trend.direction === 'up' ? '📈' : '➡️'}
			Diese Woche {t.thisWeek} erledigt, sonst etwa {Math.round(t.trend.average)}
		</p>
	{/if}
{/snippet}

<section class="space-y-3 card" id="vorschlaege" aria-labelledby="proposals-heading">
	<h2 id="proposals-heading" class="eyebrow">Vorschläge</h2>
	{#if !isParent}
		<form method="POST" action="?/propose" class="space-y-3" {@attach enhanced()}>
			<fieldset>
				<legend class="label">Ich schlage vor:</legend>
				<div class="flex flex-wrap gap-2">
					{#each PROPOSAL_KINDS as k (k.key)}
						<label class="chip min-h-10 px-3" title={k.hint}>
							<input
								type="radio"
								name="kind"
								value={k.key}
								bind:group={proposalKind}
								class="sr-only"
							/>
							{k.icon}
							{k.label}
						</label>
					{/each}
				</div>
				<p class="mt-1 text-sm text-muted">{kindOf(proposalKind)?.hint}</p>
			</fieldset>
			<label class="block">
				<span class="label">Was genau?</span>
				<input
					class="input"
					name="title"
					maxlength={PROPOSAL_TITLE_MAX}
					required
					placeholder={proposalKind === 'poll'
						? 'z. B. Ausflug am Sonntag: Zoo oder Schwimmbad?'
						: 'z. B. Ich gieße jeden Abend die Blumen'}
				/>
			</label>
			<label class="block">
				<span class="label">Mehr dazu (optional)</span>
				<textarea class="input" name="detail" rows="2" maxlength={PROPOSAL_DETAIL_MAX}></textarea>
			</label>
			{#if ['chore', 'habit', 'reward', 'points'].includes(proposalKind)}
				<label class="block w-40">
					<span class="label">{proposalKind === 'reward' ? 'Kostet Sterne' : 'Sterne'}</span>
					<input class="input" type="number" name="points" min="1" max="1000" />
				</label>
			{/if}
			<button class="btn-primary">Vorschlagen</button>
			{#if form && 'proposed' in form}
				<p class="alert-success" role="status">
					Abgeschickt! Das entscheiden Mama oder Papa – sie bekommen Bescheid.
				</p>
			{/if}
		</form>
	{/if}
	{#if data.proposals.length === 0}
		<p class="text-sm text-muted">
			{isParent
				? 'Noch keine Vorschläge. Kinder können hier Aufgaben, Belohnungen, Gewohnheiten und Abstimmungen vorschlagen.'
				: 'Noch keine Vorschläge von dir.'}
		</p>
	{:else}
		<ul class="divide-y divide-line">
			{#each data.proposals as p (p.id)}
				<li class="space-y-2 py-2" data-testid="proposal">
					<p>
						<span aria-hidden="true">{kindOf(p.kind)?.icon}</span>
						<span class="font-semibold">{p.title}</span>
						{#if p.points}<span class="text-star"> · ⭐ {p.points}</span>{/if}
						{#if isParent}<span class="text-sm text-muted">
								· {memberOf(p.memberId)?.displayName}
							</span>{/if}
					</p>
					{#if p.detail}<p class="text-sm text-muted">{p.detail}</p>{/if}
					<p class="text-sm" data-testid="proposal-status">
						{STATUS[p.status]}{p.note ? ` – ${p.note}` : ''}
					</p>
					{#if isParent && p.status === 'open'}
						<div class="flex flex-wrap items-end gap-2">
							<form
								method="POST"
								action="?/decide"
								class="flex items-end gap-2"
								{@attach enhanced()}
							>
								<input type="hidden" name="id" value={p.id} />
								<input type="hidden" name="verdict" value="accept" />
								{#if ['chore', 'habit', 'reward', 'points'].includes(p.kind)}
									<label class="block w-28">
										<span class="label">Sterne</span>
										<input
											class="input"
											type="number"
											name="points"
											min="0"
											max="1000"
											value={p.points ?? ''}
										/>
									</label>
								{/if}
								<button class="btn-primary">👍 Ja</button>
							</form>
							<details class="rounded-control border border-line px-3 py-2">
								<summary class="cursor-pointer text-sm font-semibold">Nein</summary>
								<form
									method="POST"
									action="?/decide"
									class="mt-2 flex flex-wrap items-end gap-2"
									{@attach enhanced()}
								>
									<input type="hidden" name="id" value={p.id} />
									<input type="hidden" name="verdict" value="decline" />
									<label class="block grow">
										<span class="label">Warum nicht? (optional)</span>
										<input class="input" name="note" maxlength="120" />
									</label>
									<button class="btn-secondary">Ablehnen</button>
								</form>
							</details>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>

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

<section class="space-y-3 card">
	<div class="flex items-center justify-between">
		<h2 class="eyebrow">Alle Aufgaben</h2>
		{#if isParent}
			<div class="flex flex-wrap gap-2">
				<a href="/app/chores/vorlagen" class="btn-secondary px-3">Vorlagen & Listen</a>
				{#if !creating}
					<button type="button" class="btn-primary" onclick={startCreating}>
						<Plus class="size-4" aria-hidden="true" />Neue Aufgabe
					</button>
				{/if}
			</div>
		{/if}
	</div>
	{#if form && 'created' in form && !creating}
		<p class="alert-success" role="status">
			{form.created === 1 ? 'Aufgabe angelegt.' : `${form.created} Aufgaben angelegt.`}
		</p>
	{/if}

	<Sheet bind:open={creating} title="Neue Aufgabe" testid="chore-create-sheet">
		<FormError {form} />
		<form
			method="POST"
			action="?/create"
			class="space-y-4"
			{@attach enhanced(() => async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'success') {
					creating = false;
					formKey++;
				}
			})}
		>
			{#key formKey}
				<ChoreForm
					members={data.members}
					today={data.today}
					templates={data.templates}
					lists={data.lists}
					manageHref="/app/chores/vorlagen"
				/>
			{/key}
			<div class="flex flex-wrap gap-2">
				<button class="btn-primary grow sm:grow-0">Aufgabe anlegen</button>
				<button type="button" class="btn-secondary" onclick={() => (creating = false)}>
					Abbrechen
				</button>
			</div>
		</form>
	</Sheet>

	{#if editChore}
		<Sheet
			open
			title="{editChore.icon} {editChore.title}"
			testid="chore-edit-sheet"
			onclose={() => (editId = null)}
		>
			<FormError {form} />
			<form
				method="POST"
				action="/app/chores/{editChore.id}?/update"
				class="space-y-4"
				{@attach enhanced(() => async ({ result, update }) => {
					if (result.type === 'redirect') editId = null;
					await update({ reset: false });
				})}
			>
				<ChoreForm members={data.members} initial={editChore} today={data.today} />
				<div class="flex flex-wrap gap-2">
					<button class="btn-primary grow sm:grow-0">Speichern</button>
					<button type="button" class="btn-secondary" onclick={() => (editId = null)}>
						Abbrechen
					</button>
				</div>
			</form>
			<form
				method="POST"
				action="/app/chores/{editChore.id}?/archive"
				class="flex items-center justify-between gap-4 border-t border-line pt-4"
				{@attach enhanced(({ cancel }) => {
					if (!confirm(`„${editChore?.title}“ entfernen? Gesammelte Punkte bleiben erhalten.`)) {
						cancel();
						return;
					}
					return async ({ result, update }) => {
						if (result.type === 'redirect') editId = null;
						await update();
					};
				})}
			>
				<p class="hint text-sm text-muted">Entfernen – gesammelte Punkte bleiben erhalten.</p>
				<button class="btn-danger">Entfernen</button>
			</form>
		</Sheet>
	{/if}

	{#if data.chores.length === 0}
		<p class="text-sm text-muted">Noch keine Aufgaben angelegt.</p>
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
							{[
								describeTiming(chore),
								describeRounds(chore),
								chore.repeatable ? 'auch öfter' : '',
								chore.urgent ? '❗ dringend' : '',
								describeAssignment(chore.assignment)
							]
								.filter(Boolean)
								.join(' · ')} · ⭐ {chore.points}{chore.habit ? ' · 🌱 Gewohnheit' : ''}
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
							onclick={(e) => {
								e.preventDefault();
								editId = chore.id;
							}}
						>
							<Pencil class="size-4" aria-hidden="true" />
						</a>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>
