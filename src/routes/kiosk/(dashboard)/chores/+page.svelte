<script lang="ts">
	import { tick } from 'svelte';
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import Celebration from '#lib/components/Celebration.svelte';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();

	type Done = { id: string; memberId: string; points: number };
	type Tile = {
		chore: PageProps['data']['board'][number];
		memberId: string | null;
		done: Done | null;
	};

	let completeForm: HTMLFormElement | undefined = $state();
	let pending = $state({ choreId: '', forMemberId: '' });
	let undoTarget = $state<{ tile: Tile; done: Done } | null>(null);
	let celebration = $state<{ icon: string; text: string } | null>(null);

	const memberById = $derived(new Map(data.members.map((m) => [m.id, m])));

	/** Spalten: eine pro Person mit Aufgaben heute, dazu „Für alle“. */
	const columns = $derived.by(() => {
		const perMember: Record<string, Tile[]> = {};
		const shared: Tile[] = [];
		for (const chore of data.board) {
			for (const slot of chore.slots) {
				const tile = { chore, memberId: slot.memberId, done: slot.done };
				if (slot.memberId) {
					(perMember[slot.memberId] ??= []).push(tile);
				} else shared.push(tile);
			}
		}
		const cols = data.members
			.filter((m) => perMember[m.id])
			.map((m) => ({ key: m.id, member: m, tiles: perMember[m.id] }));
		return { cols, shared };
	});

	function nameOf(id: string | null) {
		return (id && memberById.get(id)?.displayName) || 'jemand';
	}

	function tap(tile: Tile) {
		if (tile.done) {
			const done = tile.done;
			ctx.withMember(
				() => (undoTarget = { tile, done }),
				'Wer macht das rückgängig? Tippe unten auf dein Bild 👇'
			);
			return;
		}
		const prompt = tile.memberId
			? `${nameOf(tile.memberId)}, tippe unten auf dein Bild 👇`
			: 'Wer hat es gemacht? Tippe unten auf dein Bild 👇';
		ctx.withMember(() => {
			const me = ctx.activeMember;
			if (!me) return;
			if (tile.memberId && tile.memberId !== me.id && me.role !== 'parent') {
				ctx.notify(`Das ist die Aufgabe von ${nameOf(tile.memberId)}.`);
				return;
			}
			pending = { choreId: tile.chore.id, forMemberId: tile.memberId ?? '' };
			void tick().then(() => completeForm?.requestSubmit());
		}, prompt);
	}

	function celebrate(result: Record<string, unknown> | undefined) {
		const chore = data.board.find((c) => c.id === pending.choreId);
		const who = nameOf(typeof result?.memberId === 'string' ? result.memberId : null);
		celebration = {
			icon: chore?.icon ?? '⭐',
			text: chore?.points ? `+${chore.points} ⭐ Super, ${who}!` : `Super, ${who}!`
		};
	}
</script>

<div class="flex min-h-0 grow flex-col gap-4">
	<div class="flex items-center justify-between">
		<h2 class="text-3xl font-bold">✅ Aufgaben heute</h2>
		<a
			href="/kiosk/rewards"
			class="rounded-full bg-amber-400 px-6 py-3 text-xl font-semibold shadow active:bg-amber-500"
		>
			🎁 Belohnungen
		</a>
	</div>

	{#if data.board.length === 0}
		<p class="m-auto text-2xl text-stone-500">Heute stehen keine Aufgaben an. 🎉</p>
	{:else}
		<div class="flex min-h-0 grow gap-4 overflow-x-auto pb-1">
			{#each columns.cols as col (col.key)}
				<section
					class="flex w-64 shrink-0 flex-col gap-3 rounded-3xl bg-white/70 p-4 ring-1 ring-stone-200"
					aria-label="Aufgaben von {col.member.displayName}"
				>
					<header class="flex items-center gap-3">
						<Avatar member={col.member} size="md" />
						<div class="min-w-0">
							<p class="truncate text-xl font-bold">{col.member.displayName}</p>
							<p class="font-semibold text-amber-700">⭐ {data.points[col.member.id] ?? 0}</p>
						</div>
					</header>
					<div class="flex min-h-0 flex-col gap-3 overflow-y-auto">
						{#each col.tiles as tile (tile.chore.id)}
							{@render tileButton(tile)}
						{/each}
					</div>
				</section>
			{/each}
			{#if columns.shared.length > 0}
				<section
					class="flex w-64 shrink-0 flex-col gap-3 rounded-3xl bg-white/70 p-4 ring-1 ring-stone-200"
					aria-label="Aufgaben für alle"
				>
					<header class="flex h-14 items-center gap-3">
						<span class="text-4xl" aria-hidden="true">🙌</span>
						<p class="text-xl font-bold">Wer mag?</p>
					</header>
					<div class="flex min-h-0 flex-col gap-3 overflow-y-auto">
						{#each columns.shared as tile (tile.chore.id)}
							{@render tileButton(tile)}
						{/each}
					</div>
				</section>
			{/if}
		</div>
	{/if}
</div>

{#snippet tileButton(tile: Tile)}
	<button
		type="button"
		class="relative flex items-center gap-3 rounded-2xl p-3 text-left transition-transform active:scale-95 {tile.done
			? 'bg-teal-100 ring-2 ring-teal-500'
			: 'bg-white shadow-sm ring-1 ring-stone-200'}"
		onclick={() => tap(tile)}
		aria-label="{tile.chore.title}{tile.done ? `: erledigt von ${nameOf(tile.done.memberId)}` : ''}"
		data-testid="chore-tile"
	>
		<span class="text-5xl {tile.done ? 'opacity-50' : ''}" aria-hidden="true">
			{tile.chore.icon}
		</span>
		<span class="min-w-0 grow">
			<span class="block text-lg leading-tight font-semibold">{tile.chore.title}</span>
			{#if tile.chore.points}
				<span class="text-amber-700">+{tile.chore.points} ⭐</span>
			{/if}
		</span>
		{#if tile.done}
			<span
				class="flex size-10 shrink-0 items-center justify-center rounded-full bg-teal-600 text-2xl text-white"
				aria-hidden="true"
			>
				✓
			</span>
		{/if}
	</button>
{/snippet}

<form
	bind:this={completeForm}
	method="POST"
	action="?/complete"
	class="hidden"
	{@attach enhanced(kioskSubmit(ctx, celebrate))}
>
	<input type="hidden" name="choreId" value={pending.choreId} />
	<input type="hidden" name="forMemberId" value={pending.forMemberId} />
</form>

{#if undoTarget}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-6"
		role="dialog"
		aria-modal="true"
		aria-label="Rückgängig machen"
	>
		<form
			method="POST"
			action="?/undo"
			class="w-[32rem] space-y-6 rounded-3xl bg-white p-8 text-center shadow-2xl"
			{@attach enhanced(kioskSubmit(ctx, () => (undoTarget = null)))}
		>
			<input type="hidden" name="completionId" value={undoTarget.done.id} />
			<p class="text-6xl" aria-hidden="true">{undoTarget.tile.chore.icon}</p>
			<p class="text-2xl font-semibold">
				„{undoTarget.tile.chore.title}“ doch noch nicht erledigt?
			</p>
			<div class="flex justify-center gap-3">
				<button
					type="button"
					class="rounded-full px-6 py-3 text-xl text-stone-600"
					onclick={() => (undoTarget = null)}
				>
					Abbrechen
				</button>
				<button class="rounded-full bg-rose-600 px-8 py-3 text-xl font-semibold text-white">
					↩️ Rückgängig
				</button>
			</div>
		</form>
	</div>
{/if}

{#if celebration}
	<Celebration
		icon={celebration.icon}
		text={celebration.text}
		ondone={() => (celebration = null)}
	/>
{/if}
