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
		ontoggle,
		onclose
	}: {
		morning: MorningView;
		members: Member[];
		now: Date;
		ontoggle: (memberId: string, kind: 'steps' | 'packed', key: string) => Promise<void>;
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
	const going = $derived(children.filter((c) => c.leaveAt));
	const free = $derived(children.filter((c) => !c.leaveAt));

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

<section class="flex min-h-0 grow flex-col gap-4" aria-labelledby="morning-heading">
	<div class="flex items-center justify-between">
		<h2 id="morning-heading" class="text-3xl font-bold">
			Bis zum Losgehen <span aria-hidden="true">🎒</span>
		</h2>
		<button type="button" class="btn-secondary min-h-14 px-5 text-lg" onclick={onclose}>
			<LayoutGrid class="size-5" aria-hidden="true" />Übersicht
		</button>
	</div>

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
				<p class="text-2xl font-bold break-words hyphens-auto">{child.member.displayName}</p>
				<p class="text-lg text-muted" data-testid="morning-leave">
					Los um <span class="font-bold text-fg tabular-nums">{child.leaveAt}</span>
					{#if child.eventTitle}<span class="block text-base">wegen {child.eventTitle}</span>{/if}
				</p>
				{#if child.bring && child.bring.status !== 'off'}
					<p
						class="text-base {child.bring.status === 'open'
							? 'font-semibold text-danger'
							: 'text-muted'}"
						data-testid="morning-bring"
					>
						🚸 {child.bring.status === 'open'
							? 'Wer bringt dich? Noch offen!'
							: `${members.find((m) => m.id === child.bring?.escortId)?.displayName ?? 'Jemand'} bringt dich`}
					</p>
				{/if}
			</div>
			<div
				class="flex shrink-0 flex-col items-center {disc.tone === 'now'
					? 'text-danger'
					: disc.tone === 'soon'
						? 'text-warn'
						: 'text-accent'}"
			>
				<svg
					viewBox="0 0 100 100"
					class="size-20"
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
				<span class="text-base font-bold whitespace-nowrap" data-testid="morning-remaining">
					{remainingLabel(disc.minutes)}
				</span>
			</div>
		</header>

		<!-- Breit (ein Kind): Fahrplan links, Mitnehmen rechts -->
		<div class="grid gap-4 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] @2xl:items-start">
			{#if child.steps.length}
				<div>
					<p class="mb-1.5 eyebrow">
						Fahrplan · {doneCount} von {child.steps.length}
					</p>
					<ol class="space-y-2">
						{#each child.steps as step (step.id)}
							{@render stepRow(child, step, isDone(child.memberId, 'steps', step.id, step.done))}
						{/each}
					</ol>
				</div>
			{/if}

			{#if child.pack.length}
				<div>
					<p class="mb-1.5 eyebrow">Mitnehmen</p>
					<ul class="space-y-2">
						{#each child.pack as item (item.key)}
							{@render packRow(child, item, isDone(child.memberId, 'packed', item.key, item.done))}
						{/each}
					</ul>
				</div>
			{/if}
		</div>
	</article>
{/snippet}

{#snippet stepRow(child: Child, step: Child['steps'][number], done: boolean)}
	<li>
		<button
			type="button"
			class="flex min-h-14 w-full items-center gap-3 rounded-control border px-3 py-1.5 text-left transition-colors active:scale-[0.98] {done
				? 'border-success/40 bg-success/10 text-muted'
				: 'border-line bg-raised'}"
			aria-pressed={done}
			onclick={() => void toggle(child, 'steps', step.id, step.done)}
			data-testid="morning-step"
		>
			<span class="text-4xl" aria-hidden="true">{step.icon}</span>
			<span
				class="grow text-xl font-semibold break-words hyphens-auto {done ? 'line-through' : ''}"
			>
				{step.label}
			</span>
			{#if done}<Check class="size-8 shrink-0 text-success" aria-hidden="true" />{/if}
		</button>
	</li>
{/snippet}

{#snippet packRow(child: Child, item: Child['pack'][number], packed: boolean)}
	<li>
		<button
			type="button"
			class="flex min-h-14 w-full items-center gap-3 rounded-control border-2 px-3 py-1.5 text-left active:scale-[0.98] {packed
				? 'border-success/40 bg-success/10 text-muted'
				: 'border-warn/60 bg-warn-soft'}"
			aria-pressed={packed}
			onclick={() => void toggle(child, 'packed', item.key, item.done)}
			data-testid="morning-pack"
		>
			<span class="text-3xl" aria-hidden="true">{item.icon}</span>
			<span class="min-w-0 grow">
				<span
					class="block text-lg font-bold break-words hyphens-auto {packed ? 'line-through' : ''}"
				>
					{item.item}
				</span>
				<span class="block text-sm text-muted">{item.why}</span>
			</span>
			{#if packed}<Check class="size-7 shrink-0 text-success" aria-hidden="true" />{/if}
		</button>
	</li>
{/snippet}

{#if cheer}
	<Celebration icon="🚀" text="{cheer} ist fertig!" ondone={() => (cheer = null)} />
{/if}
