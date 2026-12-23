<script lang="ts">
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import { untrack } from 'svelte';
	import Avatar from './Avatar.svelte';

	type Person = { id: string; displayName: string; avatar: string; color: string; role: string };
	let { people, initial = [] }: { people: Person[]; initial?: string[] } = $props();

	// Reihenfolge: Ausgewählte in Reihenfolge, Startwert nur einmal übernehmen
	let order = $state<string[]>(
		untrack(() =>
			initial.length
				? initial.filter((id) => people.some((p) => p.id === id))
				: people.filter((p) => p.role === 'child').map((p) => p.id)
		)
	);
	const rest = $derived(people.filter((p) => !order.includes(p.id)));

	function person(id: string) {
		return people.find((p) => p.id === id);
	}
	function up(i: number) {
		if (i === 0) return;
		const next = [...order];
		[next[i - 1], next[i]] = [next[i], next[i - 1]];
		order = next;
	}
</script>

<fieldset>
	<legend class="label">Reihenfolge</legend>
	{#if !order.length}
		<p class="mb-2 text-sm text-muted">Noch niemand in der Reihe. Unten antippen, wer mitmacht.</p>
	{/if}
	<ol class="space-y-1.5">
		{#each order as id, i (id)}
			{@render row(id, i, person(id))}
		{/each}
	</ol>
	{#if rest.length}
		<div class="mt-2 flex flex-wrap gap-2">
			{#each rest as p (p.id)}
				<button
					type="button"
					class="flex min-h-11 items-center gap-2 rounded-full border border-dashed border-line-strong py-1 pr-3 pl-1 text-sm hover:border-accent"
					onclick={() => (order = [...order, p.id])}
					aria-label="{p.displayName} dazunehmen"
				>
					<Avatar member={p} size="sm" />+ {p.displayName}
				</button>
			{/each}
		</div>
	{/if}
</fieldset>

{#snippet row(id: string, i: number, p: Person | undefined)}
	{#if p}
		<li class="flex items-center gap-2 rounded-control border border-line bg-raised p-1.5">
			<input type="hidden" name="memberIds" value={id} />
			<span class="w-6 text-center font-bold text-muted tabular-nums">{i + 1}.</span>
			<Avatar member={p} size="sm" />
			<span class="min-w-0 grow">{p.displayName}</span>
			<button
				type="button"
				class="btn-ghost min-w-11 px-0"
				disabled={i === 0}
				onclick={() => up(i)}
				aria-label="{p.displayName} nach vorn"
			>
				<ArrowUp class="size-4" aria-hidden="true" />
			</button>
			<button
				type="button"
				class="btn-ghost px-3"
				onclick={() => (order = order.filter((x) => x !== id))}
				aria-label="{p.displayName} herausnehmen"
			>
				Raus
			</button>
		</li>
	{/if}
{/snippet}
