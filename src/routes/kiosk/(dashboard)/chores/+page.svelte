<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Gift from '@lucide/svelte/icons/gift';
	import ListChecks from '@lucide/svelte/icons/list-checks';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import Users from '@lucide/svelte/icons/users';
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
		bloom?: string;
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
				const tile = { chore, memberId: slot.memberId, done: slot.done, bloom: slot.bloom };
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
		const points = typeof result?.completed === 'number' ? result.completed : 0;
		if (typeof result?.bloomed === 'string') {
			celebration = {
				icon: result.bloomed,
				text: `${who}, deine Pflanze blüht! „${chore?.title ?? ''}“ ist jetzt Gewohnheit.`
			};
		} else if (result?.jarFull === true) {
			celebration = { icon: '🫙', text: 'Das Familien-Glas ist voll! Ihr habt es geschafft!' };
		} else {
			celebration = {
				icon: chore?.icon ?? '⭐',
				text: points ? `+${points} ⭐ Super, ${who}!` : `Super, ${who}!`
			};
		}
	}
</script>

<div class="flex min-h-0 grow flex-col gap-4">
	<div class="flex items-center justify-between">
		<h2 class="flex items-center gap-3 text-2xl font-bold">
			<ListChecks class="size-7 text-accent" aria-hidden="true" />Aufgaben heute
		</h2>
		<a href="/kiosk/rewards" class="btn-secondary min-h-14 px-6 text-xl">
			<Gift class="size-6 text-star" aria-hidden="true" />Belohnungen
		</a>
	</div>

	{#if data.board.length === 0}
		<p class="m-auto text-2xl text-muted">Heute stehen keine Aufgaben an.</p>
	{:else}
		<div class="flex min-h-0 grow gap-4 overflow-x-auto pb-1">
			{#each columns.cols as col (col.key)}
				<section
					class="flex w-64 shrink-0 flex-col gap-3 rounded-card border border-line bg-surface p-4"
					aria-label="Aufgaben von {col.member.displayName}"
				>
					<header class="flex items-center gap-3">
						<Avatar member={col.member} size="md" />
						<div class="min-w-0">
							<p class="text-xl font-bold break-words hyphens-auto">{col.member.displayName}</p>
							<p class="font-bold text-star tabular-nums">⭐ {data.points[col.member.id] ?? 0}</p>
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
					class="flex w-64 shrink-0 flex-col gap-3 rounded-card border border-dashed border-line-strong/60 bg-surface p-4"
					aria-label="Aufgaben für alle"
				>
					<header class="flex h-12 items-center gap-3">
						<span
							class="flex size-12 items-center justify-center rounded-full bg-raised text-muted"
							aria-hidden="true"
						>
							<Users class="size-6" />
						</span>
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
		class="relative flex items-center gap-3 rounded-control border p-3 text-left transition-transform active:scale-95 {tile.done
			? 'border-accent/60 bg-accent-soft'
			: 'border-line bg-raised'}"
		onclick={() => tap(tile)}
		aria-label="{tile.chore.title}{tile.bloom
			? ', Gewohnheit'
			: tile.chore.points
				? `, ${tile.chore.points} Punkte`
				: ''}{tile.done ? `, erledigt von ${nameOf(tile.done.memberId)}` : ''}"
		data-testid="chore-tile"
	>
		<span class="text-4xl {tile.done ? 'opacity-60' : ''}" aria-hidden="true">
			{tile.chore.icon}
		</span>
		<span class="min-w-0 grow">
			<span class="block text-lg leading-tight font-semibold {tile.done ? 'text-muted' : ''}">
				{tile.chore.title}
			</span>
			{#if tile.bloom}
				<span class="text-sm font-semibold text-accent">{tile.bloom} Gewohnheit</span>
			{:else if tile.chore.points}
				<span class="text-sm font-bold text-star tabular-nums">⭐ {tile.chore.points}</span>
			{/if}
		</span>
		{#if tile.done}
			<span
				class="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent"
				aria-hidden="true"
			>
				<Check class="size-5" strokeWidth={3} />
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
	<div class="scrim" role="dialog" aria-modal="true" aria-label="Rückgängig machen">
		<form
			method="POST"
			action="?/undo"
			class="w-[32rem] space-y-6 panel p-8 text-center"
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
					class="btn-ghost min-h-14 px-6 text-xl"
					onclick={() => (undoTarget = null)}
				>
					Abbrechen
				</button>
				<button class="btn-danger min-h-14 px-7 text-xl">
					<Undo2 class="size-6" aria-hidden="true" />Rückgängig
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
