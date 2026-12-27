<script lang="ts">
	import Phone from '@lucide/svelte/icons/phone';
	import Avatar from './Avatar.svelte';
	import DoseList from './DoseList.svelte';
	import { CONTACT_KINDS, type ContactKind, type DoseSlot } from '#lib/health.js';
	import type { PublicMember } from '#lib/server/public.js';

	type Props = {
		info: {
			until: string;
			emergency: { label: string; phone: string }[];
			poison: { name: string; phone: string } | null;
			contacts: { id: string; kind: string; name: string; phone: string; note: string | null }[];
			children: { id: string; notes: string | null; bedtime: string | null; beliefs: string[] }[];
			note: string | null;
		};
		members: PublicMember[];
		slots: DoseSlot[];
		doses: { id: string; medicationId: string; time: string }[];
		asNeeded: {
			id: string;
			memberId: string;
			name: string;
			dose: string | null;
			given: string[];
		}[];
	};
	let { info, members, slots, doses, asNeeded }: Props = $props();
	const memberOf = (id: string) => members.find((m) => m.id === id);
	const childIds = $derived(info.children.map((c) => c.id));
</script>

<div
	class="grid min-h-0 grow grid-cols-[22rem_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-5"
	data-testid="babysitter"
>
	<section
		class="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-card border border-danger/40 bg-surface p-5"
		aria-labelledby="sos-heading"
	>
		<h2 id="sos-heading" class="text-xl font-bold">Im Notfall</h2>
		<ul class="space-y-2">
			{#each info.emergency as n (n.phone)}
				<li class="flex items-baseline justify-between gap-3">
					<span class="text-muted">{n.label}</span>
					<strong class="text-2xl tabular-nums {n.phone === '112' ? 'text-danger' : ''}">
						{n.phone}
					</strong>
				</li>
			{/each}
			{#if info.poison}
				<li class="flex items-baseline justify-between gap-3" data-testid="poison">
					<span class="text-muted">{info.poison.name}</span>
					<strong class="text-2xl tabular-nums">{info.poison.phone}</strong>
				</li>
			{/if}
		</ul>
		{#if info.contacts.length}
			<h3 class="mt-2 text-lg font-bold">Unsere Nummern</h3>
			<ul class="space-y-2" data-testid="sitter-contacts">
				{#each info.contacts as c (c.id)}
					<li class="flex items-center gap-2">
						<Phone class="size-4 shrink-0 text-accent" aria-hidden="true" />
						<span class="min-w-0 grow">
							<span class="block font-semibold">{c.name}</span>
							<span class="text-sm text-muted">
								{CONTACT_KINDS[c.kind as ContactKind] ?? ''}{c.note ? ` · ${c.note}` : ''}
							</span>
						</span>
						<strong class="text-lg tabular-nums">{c.phone}</strong>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<div class="flex min-h-0 flex-col gap-5 overflow-y-auto">
		<section class="rounded-card border border-line bg-surface p-5" aria-labelledby="kids-heading">
			<h2 id="kids-heading" class="mb-3 flex items-baseline justify-between text-xl font-bold">
				<span>🧸 Die Kinder</span>
				<span class="text-base font-normal text-muted">Babysitter-Modus bis {info.until}</span>
			</h2>
			<ul class="grid grid-cols-2 gap-3">
				{#each info.children as c (c.id)}
					<li
						class="flex gap-3 rounded-control border border-line bg-raised p-3"
						data-testid="sitter-child"
					>
						{#if memberOf(c.id)}<Avatar member={memberOf(c.id)!} size="md" />{/if}
						<div class="min-w-0">
							<p class="text-lg font-bold">{memberOf(c.id)?.displayName}</p>
							{#if c.bedtime}<p>😴 Schlafen um <strong>{c.bedtime}</strong></p>{/if}
							{#if c.notes}<p class="text-warn">⚠️ {c.notes}</p>{/if}
							{#if c.beliefs.length}
								<p data-testid="sitter-belief">
									✨ Glaubt an {c.beliefs.join(', ')} – bitte nicht verraten
								</p>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
			{#if info.note}
				<p class="mt-3 rounded-control bg-raised p-3 whitespace-pre-line">{info.note}</p>
			{/if}
		</section>
		<section class="rounded-card border border-line bg-surface p-5" aria-labelledby="sitter-meds">
			<h2 id="sitter-meds" class="mb-3 text-xl font-bold">💊 Medizin heute</h2>
			<DoseList {slots} {doses} {asNeeded} {members} only={childIds} open />
		</section>
	</div>
</div>
