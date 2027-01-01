<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import LayoutGrid from '@lucide/svelte/icons/layout-grid';
	import Avatar from './Avatar.svelte';
	import Celebration from './Celebration.svelte';
	import { remainingLabel, timeDisc, type MorningView } from '#lib/morning.js';

	type Member = { id: string; displayName: string; avatar: string; color: string };

	let {
		morning,
		members,
		now,
		only = null,
		ontoggle,
		ontogglenote,
		onclose
	}: {
		morning: MorningView;
		members: Member[];
		now: Date;
		/** Angemeldetes Kind: nur die eigene Karte (groß), die anderen nur als Zeile */
		only?: string | null;
		ontoggle: (memberId: string, kind: 'steps' | 'packed', key: string) => Promise<void>;
		ontogglenote?: (id: string, done: boolean) => Promise<void>;
		onclose: () => void;
	} = $props();

	/**
	 * Sofort umschalten: gewünschter Zustand je Eintrag, bis die Antwort des Servers da ist.
	 * Nicht beim nächsten Live-Update verwerfen – bei schnellem Tippen kommt das oft vor den
	 * späteren Klicks an.
	 */
	let pending = $state<Record<string, { done: boolean; seq: number }>>({});
	let seq = 0;
	let cheer = $state<string | null>(null);

	const children = $derived(
		morning.children.flatMap((c) => {
			const member = members.find((m) => m.id === c.memberId);
			return member ? [{ ...c, member }] : [];
		})
	);
	type Child = (typeof children)[number];
	const goingAll = $derived(children.filter((c) => c.leaveAt));
	/** Wer angemeldet ist und heute losmuss, sieht nur sich – sonst alle */
	const going = $derived(
		goingAll.some((c) => c.memberId === only)
			? goingAll.filter((c) => c.memberId === only)
			: goingAll
	);
	/** Erinnerungen: angemeldetes Kind sieht seine und die für alle */
	const notes = $derived(
		(morning.notes ?? []).filter((n) => !only || !n.memberId || n.memberId === only)
	);
	let notePending = $state<Record<string, boolean>>({});
	function noteDone(id: string, done: boolean) {
		return notePending[id] ?? done;
	}
	async function toggleNote(id: string, done: boolean) {
		const next = !noteDone(id, done);
		notePending[id] = next;
		try {
			await ontogglenote?.(id, next);
		} finally {
			delete notePending[id];
		}
	}

	const free = $derived(children.filter((c) => !c.leaveAt && (!only || c.memberId === only)));

	/** „noch“ klein, die Zeit groß – aus 2 m lesbar */
	function split(label: string) {
		return label.startsWith('noch ')
			? { pre: 'noch', main: label.slice(5) }
			: { pre: null, main: label };
	}

	function isDone(memberId: string, kind: string, key: string, done: boolean) {
		return pending[`${memberId}|${kind}|${key}`]?.done ?? done;
	}

	async function toggle(
		child: (typeof children)[number],
		kind: 'steps' | 'packed',
		key: string,
		done: boolean
	) {
		const id = `${child.memberId}|${kind}|${key}`;
		const next = !isDone(child.memberId, kind, key, done);
		const mine = ++seq;
		if (kind === 'steps' && next) armed[child.memberId] = true;
		pending[id] = { done: next, seq: mine };
		try {
			// wartet auch auf das Neuladen – danach kennt der Server diesen Klick
			await ontoggle(child.memberId, kind, key);
		} finally {
			if (pending[id]?.seq === mine) delete pending[id];
		}
	}

	/**
	 * Feiern, sobald nach einem Tipp am Tablet alle Schritte erledigt sind – auch wenn der
	 * letzte Stand erst mit einer späteren Antwort des Servers ankommt.
	 */
	const armed: Record<string, boolean> = {};
	$effect(() => {
		for (const c of children) {
			const all =
				c.steps.length > 0 && c.steps.every((s) => isDone(c.memberId, 'steps', s.id, s.done));
			if (all && armed[c.memberId]) {
				armed[c.memberId] = false;
				cheer = c.member.displayName;
			}
		}
	});

	const C = 2 * Math.PI * 25;
</script>

<section class="flex min-h-0 grow flex-col gap-3" aria-labelledby="morning-heading">
	<div class="flex items-center justify-between gap-4">
		<h2 id="morning-heading" class="text-3xl font-bold">
			Bis zum Losgehen <span aria-hidden="true">🎒</span>
		</h2>
		<button type="button" class="btn-secondary min-h-14 px-5 text-lg" onclick={onclose}>
			<LayoutGrid class="size-5" aria-hidden="true" />Übersicht
		</button>
	</div>

	{#if notes.length}
		<section
			class="shrink-0 rounded-card border-2 border-warn/70 bg-warn-soft px-3 py-2"
			aria-labelledby="notes-heading"
			data-testid="morning-notes"
		>
			<h3 id="notes-heading" class="mb-1.5 text-xl font-black">
				<span aria-hidden="true">📌</span> Nicht vergessen
			</h3>
			<ul class="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2">
				{#each notes as note (note.id)}
					<li>
						<button
							type="button"
							class="flex h-full min-h-14 w-full items-center gap-2.5 rounded-control border-2 bg-surface px-2.5 py-1.5 text-left active:scale-[0.98] {noteDone(
								note.id,
								note.done
							)
								? 'border-success/40 text-muted'
								: 'border-warn/60'}"
							aria-pressed={noteDone(note.id, note.done)}
							onclick={() => void toggleNote(note.id, note.done)}
							data-testid="morning-note"
						>
							<span class="text-3xl" aria-hidden="true">{note.icon}</span>
							<span class="min-w-0 grow">
								<span
									class="block text-xl leading-tight font-bold break-words hyphens-auto {noteDone(
										note.id,
										note.done
									)
										? 'line-through'
										: ''}"
								>
									{note.text}
								</span>
								<span class="block text-sm text-muted">
									{note.memberId
										? (members.find((m) => m.id === note.memberId)?.displayName ?? '')
										: 'Für alle'}
								</span>
							</span>
							{#if noteDone(note.id, note.done)}<Check
									class="size-7 shrink-0 text-success"
									aria-hidden="true"
								/>{/if}
						</button>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<div
		class="grid min-h-0 grow gap-5"
		style="grid-template-columns: repeat({Math.max(1, going.length)}, minmax(0, 1fr));"
	>
		{#each going as child (child.memberId)}
			{@render card(
				child,
				timeDisc(new Date(child.leaveAtIso ?? 0).getTime() - now.getTime()),
				child.steps.filter((s) => isDone(child.memberId, 'steps', s.id, s.done)).length
			)}
		{/each}
	</div>

	{#if free.length}
		<ul class="flex flex-wrap gap-3" aria-label="Heute frei">
			{#each free as child (child.memberId)}
				<li
					class="flex items-center gap-2 rounded-control border border-line bg-surface px-3 py-2"
					data-testid="morning-free"
				>
					<Avatar member={child.member} size="sm" />
					<span class="font-semibold">{child.member.displayName} hat heute frei</span>
					<span class="text-muted">({child.free})</span>
					<span aria-hidden="true">🎉</span>
				</li>
			{/each}
		</ul>
	{/if}
</section>

{#snippet card(child: Child, disc: ReturnType<typeof timeDisc>, doneCount: number)}
	<article
		class="@container flex min-h-0 flex-col gap-3 overflow-y-auto rounded-card border border-line bg-surface p-4"
		data-testid="morning-{child.member.displayName}"
		aria-label="Morgen von {child.member.displayName}"
	>
		<header class="flex items-center gap-3">
			<Avatar member={child.member} size="lg" />
			<div class="min-w-0 grow">
				<p class="text-2xl font-bold break-words hyphens-auto @2xl:text-3xl">
					{child.member.displayName}
				</p>
				<p class="text-lg text-muted" data-testid="morning-leave">
					Los um <span class="font-bold text-fg tabular-nums">{child.leaveAt}</span>
					{#if child.eventTitle}<span class="block text-base">wegen {child.eventTitle}</span>{/if}
					{#if child.buffer}<span class="block text-base" data-testid="morning-buffer">
							🌧️ {child.buffer} Min. früher wegen des Wetters
						</span>{/if}
					{#if child.mode}<span class="block text-base" data-testid="morning-mode">
							<span aria-hidden="true">{child.mode.icon}</span>
							{child.mode.label}
						</span>{/if}
					{#if child.modeHint}<span
							class="block text-base font-semibold text-warn"
							data-testid="morning-mode-hint"
						>
							{child.modeHint}
						</span>{/if}
				</p>
				{#if child.bring && child.bring.status !== 'off'}
					<p
						class="text-base {child.bring.status === 'open'
							? 'font-semibold text-danger'
							: 'text-muted'}"
						data-testid="morning-bring"
					>
						<span aria-hidden="true">🚸</span>
						{child.bring.status === 'open'
							? 'Wer bringt dich? Noch offen!'
							: `${members.find((m) => m.id === child.bring?.escortId)?.displayName ?? child.bring?.driver ?? 'Jemand'} bringt dich`}
					</p>
				{/if}
			</div>
			<!-- Das Wichtigste am Morgen: wie lange noch – Scheibe für Kinder, Zahl für alle -->
			<div
				class="flex shrink-0 items-center gap-3 {disc.tone === 'now'
					? 'text-danger'
					: disc.tone === 'soon'
						? 'text-warn'
						: 'text-accent'}"
			>
				<svg
					viewBox="0 0 100 100"
					class="size-16 shrink-0 @2xl:size-24"
					role="img"
					aria-label="{remainingLabel(disc.minutes)} bis zum Losgehen"
				>
					<circle cx="50" cy="50" r="48" class="fill-raised" />
					<circle
						cx="50"
						cy="50"
						r="25"
						fill="none"
						stroke="currentColor"
						stroke-width="50"
						stroke-dasharray="{disc.fraction * C} {C}"
						transform="rotate(-90 50 50)"
					/>
				</svg>
				<p class="leading-none whitespace-nowrap" data-testid="morning-remaining">
					{#if split(remainingLabel(disc.minutes)).pre}
						<span class="block text-lg font-semibold">noch</span>
					{/if}
					<span
						class="block font-bold tabular-nums {disc.minutes >= 60
							? 'text-3xl @2xl:text-5xl'
							: 'text-4xl @2xl:text-6xl'}"
					>
						{split(remainingLabel(disc.minutes)).main}
					</span>
				</p>
			</div>
		</header>

		{#if child.steps.length}
			<div>
				<p class="mb-1.5 eyebrow">
					Fahrplan · {doneCount} von {child.steps.length}
				</p>
				<!-- Kacheln: großes Bild, Wort darunter – auch für Kinder, die noch nicht lesen -->
				<ol class="grid grid-cols-[repeat(auto-fit,minmax(7.25rem,1fr))] gap-2.5 @2xl:gap-4">
					{#each child.steps as step (step.id)}
						{@render stepTile(child, step, isDone(child.memberId, 'steps', step.id, step.done))}
					{/each}
				</ol>
			</div>
		{/if}

		{#if child.pack.length}
			<div>
				<p class="mb-1.5 eyebrow">Mitnehmen</p>
				<ul class="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2.5">
					{#each child.pack as item (item.key)}
						{@render packRow(child, item, isDone(child.memberId, 'packed', item.key, item.done))}
					{/each}
				</ul>
			</div>
		{/if}
	</article>
{/snippet}

{#snippet stepTile(child: Child, step: Child['steps'][number], done: boolean)}
	<li>
		<button
			type="button"
			class="relative flex h-full min-h-28 w-full flex-col items-center justify-center gap-1 rounded-control border-2 px-2 py-2 text-center transition-colors active:scale-[0.97] @2xl:min-h-44 {done
				? 'border-success/60 bg-success-soft text-muted'
				: 'border-line bg-raised'}"
			aria-pressed={done}
			onclick={() => void toggle(child, 'steps', step.id, step.done)}
			data-testid="morning-step"
		>
			<span
				class="text-5xl leading-none @2xl:text-7xl {done ? 'opacity-50' : ''}"
				aria-hidden="true"
			>
				{step.icon}
			</span>
			<span
				class="text-lg leading-tight font-semibold break-words hyphens-auto @2xl:text-2xl {done
					? 'line-through'
					: ''}"
			>
				{step.label}
			</span>
			{#if done}
				<span
					class="absolute top-1.5 right-1.5 flex size-8 items-center justify-center rounded-full bg-success text-on-accent"
					aria-hidden="true"
				>
					<Check class="size-5" strokeWidth={3} />
				</span>
			{/if}
		</button>
	</li>
{/snippet}

{#snippet packRow(child: Child, item: Child['pack'][number], packed: boolean)}
	<li>
		<button
			type="button"
			class="flex min-h-16 w-full items-center gap-3 rounded-control border-2 px-3 py-1.5 text-left active:scale-[0.98] {packed
				? 'border-success/40 bg-success-soft text-muted'
				: 'border-warn/60 bg-warn-soft'}"
			aria-pressed={packed}
			onclick={() => void toggle(child, 'packed', item.key, item.done)}
			data-testid="morning-pack"
		>
			<span class="text-4xl" aria-hidden="true">{item.icon}</span>
			<span class="min-w-0 grow">
				<span
					class="block text-xl font-bold break-words hyphens-auto {packed ? 'line-through' : ''}"
				>
					{item.item}
				</span>
				<span class="block text-base text-muted">{item.why}</span>
			</span>
			{#if packed}<Check class="size-7 shrink-0 text-success" aria-hidden="true" />{/if}
		</button>
	</li>
{/snippet}

{#if cheer}
	<Celebration icon="🚀" text="{cheer} ist fertig!" ondone={() => (cheer = null)} />
{/if}
