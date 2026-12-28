<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import LayoutGrid from '@lucide/svelte/icons/layout-grid';
	import Avatar from './Avatar.svelte';
	import Celebration from './Celebration.svelte';
	import { remainingLabel } from '#lib/morning.js';
	import type { EveningChild } from '#lib/together.js';
	import { localTime } from '#lib/time.js';

	type Member = { id: string; displayName: string; avatar: string; color: string };

	let {
		children,
		members,
		now,
		timezone,
		only = null,
		tomorrow = null,
		ontoggle,
		onclose
	}: {
		children: EveningChild[];
		members: Member[];
		now: Date;
		timezone: string;
		/** Angemeldetes Kind: nur die eigene Karte */
		only?: string | null;
		/** Vorschau auf morgen: erster Termin */
		tomorrow?: { time: string | null; title: string; icon: string } | null;
		/** Damit ist alles abgehakt: gutgeschriebene Punkte (0: schon heute bekommen); sonst null */
		ontoggle: (memberId: string, stepId: string) => Promise<number | null>;
		onclose: () => void;
	} = $props();

	let pending = $state<Record<string, boolean>>({});
	let cheer = $state<string | null>(null);
	let cheerPoints = $state(0);

	const kidsAll = $derived(
		children.flatMap((c) => {
			const member = members.find((m) => m.id === c.memberId);
			return member ? [{ ...c, member }] : [];
		})
	);
	const kids = $derived(
		kidsAll.some((k) => k.memberId === only) ? kidsAll.filter((k) => k.memberId === only) : kidsAll
	);
	type Kid = (typeof kids)[number];

	/** Minuten bis zur Schlafenszeit nach der Uhr des Tablets */
	function left(bedtime: string) {
		const [bh, bm] = bedtime.split(':').map(Number);
		const [nh, nm] = localTime(now, timezone).split(':').map(Number);
		return bh * 60 + bm - (nh * 60 + nm);
	}

	const done = (k: Kid, step: Kid['steps'][number]) =>
		pending[`${k.memberId}|${step.id}`] ?? step.done;

	async function toggle(k: Kid, step: Kid['steps'][number]) {
		const id = `${k.memberId}|${step.id}`;
		const next = !done(k, step);
		pending[id] = next;
		try {
			const points = await ontoggle(k.memberId, step.id);
			if (points !== null) {
				cheerPoints = points;
				cheer = k.member.displayName;
			}
		} finally {
			delete pending[id];
		}
	}
</script>

<section class="flex min-h-0 grow flex-col gap-3" aria-labelledby="evening-heading">
	<div class="flex items-center justify-between">
		<h2 id="evening-heading" class="text-3xl font-bold">
			Bis zum Schlafengehen <span aria-hidden="true">🌙</span>
		</h2>
		<button type="button" class="btn-secondary min-h-14 px-5 text-lg" onclick={onclose}>
			<LayoutGrid class="size-5" aria-hidden="true" />Übersicht
		</button>
	</div>

	<div
		class="grid min-h-0 grow gap-5"
		style="grid-template-columns: repeat({Math.max(1, kids.length)}, minmax(0, 1fr));"
	>
		{#each kids as k (k.memberId)}
			<article
				class="@container flex min-h-0 flex-col gap-3 overflow-y-auto rounded-card border border-line bg-surface p-4"
				data-testid="evening-{k.member.displayName}"
				aria-label="Abend von {k.member.displayName}"
			>
				<header class="flex items-center gap-3">
					<Avatar member={k.member} size="lg" />
					<div class="min-w-0 grow">
						<p class="text-2xl font-bold @2xl:text-3xl">{k.member.displayName}</p>
						<p class="text-lg text-muted">
							Ins Bett um <span class="font-bold text-fg tabular-nums">{k.bedtime}</span>
						</p>
					</div>
					<p
						class="shrink-0 text-right leading-none font-bold whitespace-nowrap {left(k.bedtime) <=
						0
							? 'text-danger'
							: left(k.bedtime) <= 10
								? 'text-warn'
								: 'text-accent'}"
						data-testid="evening-remaining"
					>
						{#if left(k.bedtime) <= 0}
							<span class="text-3xl"><span aria-hidden="true">🛏️</span> Schlafenszeit!</span>
						{:else}
							<span class="block text-lg font-semibold">noch</span>
							<span
								class="block tabular-nums {left(k.bedtime) >= 60
									? 'text-3xl @2xl:text-5xl'
									: 'text-4xl @2xl:text-6xl'}"
							>
								{remainingLabel(left(k.bedtime)).replace(/^noch /, '')}
							</span>
						{/if}
					</p>
				</header>
				{#if k.tomorrow}
					<p
						class="rounded-control border border-line bg-raised px-3 py-2 text-lg"
						data-testid="evening-pack"
					>
						<span class="font-semibold text-muted">Morgen los um</span>
						<span class="font-bold tabular-nums">{k.tomorrow.leaveAt}</span>
						{#if k.tomorrow.pack.length}
							<span class="block">
								<span aria-hidden="true">🎒</span>
								{k.tomorrow.pack.map((p) => `${p.icon} ${p.item}`).join(' · ')}
							</span>
						{/if}
					</p>
				{/if}
				<p class="eyebrow">
					{k.steps.filter((s) => done(k, s)).length} von {k.steps.length}
				</p>
				<!-- Kacheln: großes Bild, Wort darunter – auch für Kinder, die noch nicht lesen -->
				<ol class="grid grid-cols-[repeat(auto-fit,minmax(7.25rem,1fr))] gap-2.5 @2xl:gap-4">
					{#each k.steps as step (step.id)}
						<li>
							<button
								type="button"
								class="relative flex h-full min-h-28 w-full flex-col items-center justify-center gap-1 rounded-control border-2 px-2 py-2 text-center transition-colors active:scale-[0.97] @2xl:min-h-44 {done(
									k,
									step
								)
									? 'border-success/60 bg-success-soft text-muted'
									: 'border-line bg-raised'}"
								aria-pressed={done(k, step)}
								onclick={() => void toggle(k, step)}
								data-testid="evening-step"
							>
								<span
									class="text-5xl leading-none @2xl:text-7xl {done(k, step) ? 'opacity-50' : ''}"
									aria-hidden="true"
								>
									{step.icon}
								</span>
								<span
									class="text-lg leading-tight font-semibold break-words hyphens-auto @2xl:text-2xl {done(
										k,
										step
									)
										? 'line-through'
										: ''}"
								>
									{step.label}
								</span>
								{#if done(k, step)}
									<span
										class="absolute top-1.5 right-1.5 flex size-8 items-center justify-center rounded-full bg-success text-on-accent"
										aria-hidden="true"
									>
										<Check class="size-5" strokeWidth={3} />
									</span>
								{/if}
							</button>
						</li>
					{/each}
				</ol>
			</article>
		{/each}
	</div>

	{#if tomorrow}
		<p
			class="flex shrink-0 items-center gap-3 rounded-control border border-line bg-surface px-4 py-2.5 text-xl"
			data-testid="evening-tomorrow"
		>
			<span class="text-3xl" aria-hidden="true">{tomorrow.icon}</span>
			<span class="font-semibold text-muted">Morgen:</span>
			{#if tomorrow.time}<span class="font-bold tabular-nums">{tomorrow.time}</span>{/if}
			<span class="min-w-0 truncate font-semibold">{tomorrow.title}</span>
		</p>
	{/if}
</section>

{#if cheer}
	<Celebration
		icon="🌙"
		text="{cheer} ist bettfertig!{cheerPoints ? ` +${cheerPoints} Punkte.` : ''} Gute Nacht"
		ondone={() => (cheer = null)}
	/>
{/if}
