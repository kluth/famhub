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
		ontoggle,
		onclose
	}: {
		children: EveningChild[];
		members: Member[];
		now: Date;
		timezone: string;
		/** true: damit ist alles abgehakt */
		ontoggle: (memberId: string, stepId: string) => Promise<boolean>;
		onclose: () => void;
	} = $props();

	let pending = $state<Record<string, boolean>>({});
	let cheer = $state<string | null>(null);

	const kids = $derived(
		children.flatMap((c) => {
			const member = members.find((m) => m.id === c.memberId);
			return member ? [{ ...c, member }] : [];
		})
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
			if (await ontoggle(k.memberId, step.id)) cheer = k.member.displayName;
		} finally {
			delete pending[id];
		}
	}
</script>

<section class="flex min-h-0 grow flex-col gap-4" aria-labelledby="evening-heading">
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
				class="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-card border border-line bg-surface p-4"
				data-testid="evening-{k.member.displayName}"
				aria-label="Abend von {k.member.displayName}"
			>
				<header class="flex items-center gap-3">
					<Avatar member={k.member} size="lg" />
					<div class="min-w-0 grow">
						<p class="text-2xl font-bold">{k.member.displayName}</p>
						<p class="text-lg text-muted">
							Ins Bett um <span class="font-bold text-fg tabular-nums">{k.bedtime}</span>
						</p>
					</div>
					<span
						class="shrink-0 text-xl font-bold {left(k.bedtime) <= 0
							? 'text-danger'
							: left(k.bedtime) <= 10
								? 'text-warn'
								: 'text-accent'}"
						data-testid="evening-remaining"
					>
						{left(k.bedtime) <= 0 ? 'Schlafenszeit!' : remainingLabel(left(k.bedtime))}
					</span>
				</header>
				<p class="eyebrow">
					{k.steps.filter((s) => done(k, s)).length} von {k.steps.length}
				</p>
				<ol class="space-y-2">
					{#each k.steps as step (step.id)}
						<li>
							<button
								type="button"
								class="flex min-h-14 w-full items-center gap-3 rounded-control border px-3 py-1.5 text-left transition-colors active:scale-[0.98] {done(
									k,
									step
								)
									? 'border-success/40 bg-success/10 text-muted'
									: 'border-line bg-raised'}"
								aria-pressed={done(k, step)}
								onclick={() => void toggle(k, step)}
								data-testid="evening-step"
							>
								<span class="text-4xl" aria-hidden="true">{step.icon}</span>
								<span class="grow text-xl font-semibold {done(k, step) ? 'line-through' : ''}">
									{step.label}
								</span>
								{#if done(k, step)}<Check
										class="size-8 shrink-0 text-success"
										aria-hidden="true"
									/>{/if}
							</button>
						</li>
					{/each}
				</ol>
			</article>
		{/each}
	</div>
</section>

{#if cheer}
	<Celebration icon="🌙" text="{cheer} ist bettfertig! Gute Nacht" ondone={() => (cheer = null)} />
{/if}
