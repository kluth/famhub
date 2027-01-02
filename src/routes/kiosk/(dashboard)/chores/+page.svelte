<script lang="ts">
	import Camera from '@lucide/svelte/icons/camera';
	import Check from '@lucide/svelte/icons/check';
	import Gift from '@lucide/svelte/icons/gift';
	import Hand from '@lucide/svelte/icons/hand';
	import ListChecks from '@lucide/svelte/icons/list-checks';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import Users from '@lucide/svelte/icons/users';
	import { tick } from 'svelte';
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import Celebration from '#lib/components/Celebration.svelte';
	import KioskEmpty from '#lib/components/KioskEmpty.svelte';
	import ScrollMore from '#lib/components/ScrollMore.svelte';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import type { SubmitFunction } from '$app/forms';
	import type { PageProps } from './$types';
	import { urgency } from '#lib/chores/urgency.js';

	let { data }: PageProps = $props();
	const ctx = kiosk();

	type Done = { id: string; memberId: string; points: number; pending: boolean };
	type Tile = {
		chore: PageProps['data']['board'][number];
		memberId: string | null;
		/** Erledigt: alle Runden fertig (die zuletzt erledigte, zum Rückgängigmachen) */
		done: Done | null;
		bloom?: string;
		standInFor?: string | null;
		standInBonus?: number;
		/** Runden dieser Person: erledigt / insgesamt */
		doneCount: number;
		total: number;
		/** Pool: von `memberId` genommen */
		claimed: boolean;
		/** Pool: noch frei – antippen heißt „Nehm ich“ */
		free: boolean;
		/** Über das Ziel hinaus erledigt („auch öfter abhaken“) */
		extraCount: number;
	};

	let completeForm: HTMLFormElement | undefined = $state();
	let pending = $state({ choreId: '', forMemberId: '' });
	let undoTarget = $state<{ tile: Tile; done: Done } | null>(null);
	/** Fertig, darf aber öfter: noch einmal oder die letzte zurücknehmen? */
	let againTarget = $state<Tile | null>(null);
	/** Pool: genommene Aufgabe – erledigt oder doch nicht? */
	let claimTarget = $state<Tile | null>(null);
	let claimForm: HTMLFormElement | undefined = $state();
	let claimChoreId = $state('');
	/** Aufgabe mit Foto-Nachweis: erst das Foto, dann abhaken */
	let photoFor = $state<Tile | null>(null);
	let celebration = $state<{ icon: string; text: string } | null>(null);
	/** Gerade angetippte Kachel: sofort sichtbar, bis der Server antwortet */
	let busy = $state<string | null>(null);

	const memberById = $derived(new Map(data.members.map((m) => [m.id, m])));

	/** Eine Kachel je Aufgabe und Person – mehrere Runden zählen auf derselben Kachel hoch */
	function tilesOf(chore: PageProps['data']['board'][number]): Tile[] {
		const groups: Record<string, Tile> = {};
		const order: Tile[] = [];
		for (const slot of chore.slots) {
			if (slot.extra) continue;
			const claimed = !!slot.claimed;
			const key = `${slot.memberId ?? ''}|${claimed ? 'c' : ''}`;
			let tile = groups[key];
			if (!tile) {
				tile = groups[key] = {
					chore,
					memberId: slot.memberId,
					done: null,
					bloom: slot.bloom,
					standInFor: slot.standInFor,
					standInBonus: slot.standInBonus,
					doneCount: 0,
					total: 0,
					claimed,
					free: chore.pool && !slot.memberId && !claimed,
					extraCount: 0
				};
				order.push(tile);
			}
			tile.total++;
			if (slot.done) {
				tile.doneCount++;
				tile.done = slot.done;
			}
		}
		// Extras (Waschmaschine Nr. 3, 4 …) gehören zur Kachel der Person, sonst zur ersten
		for (const slot of chore.slots) {
			if (!slot.extra || !slot.done) continue;
			const tile = order.find((t) => t.memberId === slot.memberId) ?? order[0];
			if (!tile) continue;
			tile.extraCount++;
			tile.done = slot.done;
		}
		// Erledigt heißt: alle Runden der Kachel
		for (const t of order) if (t.doneCount < t.total) t.done = null;
		return order;
	}

	/** Spalten: eine pro Person mit Aufgaben heute, dazu „Wer mag?“ und der Aufgaben-Pool. */
	const columns = $derived.by(() => {
		const perMember: Record<string, Tile[]> = {};
		const shared: Tile[] = [];
		const pool: Tile[] = [];
		for (const chore of data.board) {
			for (const tile of tilesOf(chore)) {
				if (tile.memberId) {
					(perMember[tile.memberId] ??= []).push(tile);
				} else if (tile.free) pool.push(tile);
				else shared.push(tile);
			}
		}
		const me = ctx.activeMember?.id;
		const cols = data.members
			.filter((m) => perMember[m.id])
			.map((m) => ({
				key: m.id,
				member: m,
				tiles: perMember[m.id],
				allDone: perMember[m.id].every((t) => t.done),
				finished: perMember[m.id].filter((t) => t.done).length
			}))
			// Wer angemeldet ist, sieht die eigene Spalte zuerst
			.sort((a, b) => Number(b.key === me) - Number(a.key === me));
		return { cols, shared, pool };
	});

	/** Offenes oben, Erledigtes in der eigenen Liste darunter */
	// Dringendes ganz oben, dann Überfälliges, wegen Wetter Verschobenes zuletzt
	const rank = (c: Tile['chore']) => (c.urgent ? -1 : urgency(c.window));
	const openOf = (tiles: Tile[]) =>
		tiles
			.filter((t) => !t.done)
			.map((t, i) => ({ t, i }))
			.sort((a, b) => rank(a.t.chore) - rank(b.t.chore) || a.i - b.i)
			.map((x) => x.t);
	const doneOf = (tiles: Tile[]) => tiles.filter((t) => t.done);

	/** Vorgelesener Name der Kachel – in der Reihenfolge des sichtbaren Texts */
	function labelOf(tile: Tile): string {
		const times = tile.doneCount + tile.extraCount;
		return [
			tile.chore.urgent && !tile.done ? 'Dringend' : '',
			tile.chore.title,
			tile.chore.window && !tile.done ? tile.chore.window.label : '',
			tile.chore.window && !tile.done ? (tile.chore.window.tip ?? '') : '',
			tile.total > 1 ? `${tile.doneCount} von ${tile.total} Runden` : '',
			tile.chore.repeatable && times > 1 ? `heute ${times}×` : '',
			tile.done && tile.chore.repeatable ? 'Antippen: noch einmal' : '',
			tile.free
				? 'Nehm ich'
				: tile.claimed && !tile.done
					? `genommen von ${nameOf(tile.memberId)}`
					: '',
			tile.bloom ? 'Gewohnheit' : tile.chore.points ? `${tile.chore.points} Punkte` : '',
			tile.done ? `erledigt von ${nameOf(tile.done.memberId)}` : ''
		]
			.filter(Boolean)
			.join(', ');
	}

	function keyOf(tile: Tile) {
		return `${tile.chore.id}:${tile.memberId ?? ''}:${tile.claimed ? 'c' : ''}`;
	}

	/** Wie `kioskSubmit`, hebt danach aber die Markierung der angetippten Kachel auf */
	function completeSubmit(): SubmitFunction {
		const inner = kioskSubmit(ctx, celebrate);
		return (input) => {
			const after = inner(input);
			return async (opts) => {
				try {
					if (typeof after === 'function') await after(opts);
				} finally {
					busy = null;
				}
			};
		};
	}

	/** Punkte privat (P12): nur die eigenen, Eltern sehen alle */
	function showPoints(id: string, hidden: boolean) {
		if (hidden) return false;
		if (!data.pointsPrivate) return true;
		const me = ctx.activeMember;
		return !!me && (me.id === id || me.role === 'parent');
	}

	function nameOf(id: string | null) {
		return (id && memberById.get(id)?.displayName) || 'jemand';
	}

	function tap(tile: Tile) {
		if (tile.free) {
			ctx.withMember(
				() => {
					claimChoreId = tile.chore.id;
					busy = keyOf(tile);
					void tick().then(() => claimForm?.requestSubmit());
				},
				'Wer nimmt sich das? Tippe unten auf dein Bild 👇',
				{ once: true }
			);
			return;
		}
		if (tile.claimed && !tile.done) {
			ctx.withMember(
				() => {
					const me = ctx.activeMember;
					if (me && tile.memberId !== me.id && me.role !== 'parent') {
						ctx.notify(`Das hat sich ${nameOf(tile.memberId)} genommen.`);
						return;
					}
					claimTarget = tile;
				},
				`${nameOf(tile.memberId)}, tippe unten auf dein Bild 👇`,
				{ once: true }
			);
			return;
		}
		if (tile.done && tile.chore.repeatable) {
			ctx.withMember(() => (againTarget = tile), 'Wer war es? Tippe unten auf dein Bild 👇', {
				once: true
			});
			return;
		}
		if (tile.done) {
			const done = tile.done;
			ctx.withMember(
				() => (undoTarget = { tile, done }),
				'Wer macht das rückgängig? Tippe unten auf dein Bild 👇',
				{ once: true }
			);
			return;
		}
		const prompt = tile.memberId
			? `${nameOf(tile.memberId)}, tippe unten auf dein Bild 👇`
			: 'Wer hat es gemacht? Tippe unten auf dein Bild 👇';
		ctx.withMember(
			() => {
				const me = ctx.activeMember;
				if (!me) return;
				if (tile.memberId && tile.memberId !== me.id && me.role !== 'parent') {
					ctx.notify(`Das ist die Aufgabe von ${nameOf(tile.memberId)}.`);
					return;
				}
				pending = { choreId: tile.chore.id, forMemberId: tile.memberId ?? '' };
				if (tile.chore.proof === 'photo' && me.role !== 'parent') {
					photoFor = tile;
					return;
				}
				busy = keyOf(tile);
				void tick().then(() => completeForm?.requestSubmit());
			},
			prompt,
			{ once: true }
		);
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
		} else if (typeof result?.badge === 'string') {
			celebration = {
				icon: result.badge.split(' ')[0],
				text: `Neues Abzeichen, ${who}: ${result.badge.split(' ').slice(1).join(' ')}!`
			};
		} else if (result?.pending === true) {
			celebration = {
				icon: '👀',
				text: `Super, ${who}! Mama oder Papa schauen kurz drauf, dann gibt es ${points} ⭐.`
			};
		} else if (result?.jarFull === true) {
			celebration = { icon: '🫙', text: 'Das Familien-Glas ist voll! Ihr habt es geschafft!' };
		} else {
			// Mehrfach abgehakt: mitzählen („heute schon 4×“)
			const times =
				chore?.repeatable && typeof result?.times === 'number' && result.times > 1
					? ` Heute schon ${result.times}×.`
					: '';
			celebration = {
				icon: chore?.icon ?? '⭐',
				text: `${points ? `+${points} ⭐ ` : ''}Super, ${who}!${times}`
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
		<KioskEmpty
			icon="✅"
			title="Heute stehen keine Aufgaben an."
			text="Aufgaben für die Kinder legen Mama oder Papa an."
			app="Aufgaben"
		/>
	{:else}
		<div class="flex min-h-0 grow gap-4 overflow-x-auto pb-1">
			{#each columns.cols as col (col.key)}
				<section
					class="flex max-w-md min-w-64 flex-1 flex-col gap-3 rounded-card border p-4 {col.key ===
					ctx.activeMember?.id
						? 'border-accent/60 bg-accent-soft/40'
						: 'border-line bg-surface'}"
					aria-label="Aufgaben von {col.member.displayName}"
				>
					<header class="flex items-center gap-3">
						<Avatar member={col.member} size="lg" />
						<div class="min-w-0 grow">
							<p class="text-2xl leading-tight font-bold break-words hyphens-auto">
								{col.member.displayName}
							</p>
							<p
								class="text-base font-semibold text-muted tabular-nums"
								data-testid="column-progress"
							>
								{col.finished} von {col.tiles.length} erledigt
							</p>
							{#if showPoints(col.member.id, col.member.hidePoints)}
								<p class="text-xl font-bold text-star tabular-nums">
									⭐ {data.points[col.member.id] ?? 0}
								</p>
							{/if}
						</div>
						{#if col.allDone}
							<span
								class="flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-lg font-bold text-on-accent"
								data-testid="chores-all-done"
							>
								<span aria-hidden="true">🎉</span>Fertig
							</span>
						{/if}
					</header>
					<ScrollMore class="flex flex-col gap-3">
						{@render tileList(col.tiles)}
					</ScrollMore>
				</section>
			{/each}
			{#if columns.shared.length > 0}
				<section
					class="flex max-w-md min-w-64 flex-1 flex-col gap-3 rounded-card border border-dashed border-line-strong/60 bg-surface p-4"
					aria-label="Aufgaben für alle"
				>
					<header class="flex h-16 items-center gap-3">
						<span
							class="flex size-16 items-center justify-center rounded-full bg-raised text-muted"
							aria-hidden="true"
						>
							<Users class="size-8" />
						</span>
						<p class="text-2xl font-bold">Wer mag?</p>
					</header>
					<ScrollMore class="flex flex-col gap-3">
						{@render tileList(columns.shared)}
					</ScrollMore>
				</section>
			{/if}
			{#if columns.pool.length > 0}
				<section
					class="flex max-w-md min-w-64 flex-1 flex-col gap-3 rounded-card border border-dashed border-star/50 bg-surface p-4"
					aria-label="Aufgaben-Pool"
					data-testid="kiosk-pool"
				>
					<header class="flex h-16 items-center gap-3">
						<span
							class="flex size-16 items-center justify-center rounded-full bg-warn-soft text-star"
							aria-hidden="true"
						>
							<Hand class="size-8" />
						</span>
						<div>
							<p class="text-2xl leading-tight font-bold">Aufgaben-Pool</p>
							<p class="text-base text-muted">Antippen: „Nehm ich“</p>
						</div>
					</header>
					<ScrollMore class="flex flex-col gap-3">
						{#each columns.pool as tile (keyOf(tile))}
							{@render tileButton(tile)}
						{/each}
					</ScrollMore>
				</section>
			{/if}
		</div>
	{/if}
</div>

{#snippet tileList(tiles: Tile[])}
	{#each openOf(tiles) as tile (keyOf(tile))}
		{@render tileButton(tile)}
	{/each}
	{#if doneOf(tiles).length}
		<p
			class="mt-1 flex items-center gap-2 border-t border-line pt-3 text-lg font-bold text-accent"
			data-testid="done-heading"
		>
			<Check class="size-5" strokeWidth={3} aria-hidden="true" />Erledigt · {doneOf(tiles).length}
		</p>
		{#each doneOf(tiles) as tile (keyOf(tile))}
			{@render tileButton(tile)}
		{/each}
	{/if}
{/snippet}

{#snippet tileButton(tile: Tile)}
	<button
		type="button"
		class="relative flex shrink-0 items-center gap-4 rounded-control border-2 px-4 text-left transition active:scale-95 {tile.done
			? 'min-h-20 border-accent/60 bg-accent-soft py-2'
			: tile.chore.urgent
				? 'min-h-28 border-warn bg-raised py-3'
				: 'min-h-28 border-line bg-raised py-3'} {busy === keyOf(tile)
			? 'animate-pulse border-accent'
			: ''}"
		onclick={() => tap(tile)}
		aria-busy={busy === keyOf(tile) || undefined}
		aria-label={labelOf(tile)}
		data-testid="chore-tile"
	>
		<span class="leading-none {tile.done ? 'text-4xl opacity-50' : 'text-5xl'}" aria-hidden="true">
			{tile.chore.icon}
		</span>
		<span class="min-w-0 grow">
			{#if tile.chore.urgent && !tile.done}
				<span class="block text-base font-bold text-warn" data-testid="tile-urgent">
					<span aria-hidden="true">❗</span> Dringend
				</span>
			{/if}
			<span
				class="block text-xl leading-tight font-semibold break-words hyphens-auto {tile.done
					? 'text-muted line-through decoration-2'
					: ''}"
			>
				{tile.chore.title}
			</span>
			{#if tile.chore.window && !tile.done}
				<span
					class="block text-base font-semibold {tile.chore.window.overdue
						? 'text-warn'
						: 'text-muted'}"
					data-testid="tile-window"
				>
					{tile.chore.window.label}
				</span>
				{#if tile.chore.window.tip}
					<span
						class="block text-base {tile.chore.window.later ? 'text-warn' : 'text-muted'}"
						data-testid="tile-weather"
					>
						{tile.chore.window.tip}
					</span>
				{/if}
			{/if}
			{#if tile.total > 1}
				<span
					class="block text-base font-semibold text-muted tabular-nums"
					data-testid="tile-rounds"
				>
					{tile.doneCount} von {tile.total} Runden
				</span>
			{/if}
			{#if tile.chore.repeatable && tile.doneCount + tile.extraCount > 1}
				<span class="block text-base font-bold text-accent tabular-nums" data-testid="tile-times">
					heute {tile.doneCount + tile.extraCount}×
				</span>
			{/if}
			{#if tile.done && tile.chore.repeatable}
				<span class="block text-base font-semibold text-accent">
					<span aria-hidden="true">＋ </span>Antippen: noch einmal
				</span>
			{/if}
			{#if tile.free}
				<span class="block text-base font-semibold text-star">🙋 Nehm ich</span>
			{:else if tile.claimed && !tile.done}
				<span class="block text-base font-semibold text-accent">
					🙋 genommen von {nameOf(tile.memberId)}
				</span>
			{/if}
			{#if tile.bloom}
				<span class="text-lg font-semibold text-accent">{tile.bloom} Gewohnheit</span>
			{:else if tile.chore.points}
				<span class="text-lg font-bold text-star tabular-nums">⭐ {tile.chore.points}</span>
			{/if}
			{#if tile.done?.pending}
				<span class="block text-base font-semibold text-warn" data-testid="chore-pending">
					👀 wartet auf Mama oder Papa
				</span>
			{:else if !tile.done && tile.chore.proof === 'photo'}
				<span class="block text-base text-muted">📷 mit Foto</span>
			{:else if !tile.done && tile.chore.proof === 'parent'}
				<span class="block text-base text-muted">👍 Eltern schauen drauf</span>
			{/if}
			{#if tile.standInFor}
				<span class="block text-base font-semibold text-accent" data-testid="stand-in">
					für {nameOf(tile.standInFor)}{tile.standInBonus ? ` · Bonus ⭐+${tile.standInBonus}` : ''}
				</span>
			{/if}
		</span>
		<span
			class="flex size-12 shrink-0 items-center justify-center rounded-full border-2 {tile.done
				? 'border-accent bg-accent text-on-accent'
				: 'border-line-strong text-transparent'}"
			aria-hidden="true"
		>
			<Check class="size-7" strokeWidth={3} />
		</span>
	</button>
{/snippet}

<form
	bind:this={claimForm}
	method="POST"
	action="?/claim"
	class="hidden"
	{@attach enhanced(
		(() => {
			const inner = kioskSubmit(ctx, (result) => {
				if (typeof result?.claimed === 'string') ctx.notify(result.claimed);
			});
			return (input) => {
				const after = inner(input);
				return async (opts) => {
					try {
						if (typeof after === 'function') await after(opts);
					} finally {
						busy = null;
					}
				};
			};
		})()
	)}
>
	<input type="hidden" name="choreId" value={claimChoreId} />
</form>

{#if claimTarget}
	<div class="scrim" role="dialog" aria-modal="true" aria-label="Genommene Aufgabe">
		<div class="w-[34rem] space-y-6 panel p-8 text-center" data-testid="claim-dialog">
			<p class="text-6xl" aria-hidden="true">{claimTarget.chore.icon}</p>
			<p class="text-2xl font-semibold">
				„{claimTarget.chore.title}“ – {nameOf(claimTarget.memberId)} hat es sich genommen.
			</p>
			<div class="flex flex-wrap justify-center gap-3">
				<button
					type="button"
					class="btn-ghost min-h-14 px-6 text-xl"
					onclick={() => (claimTarget = null)}
				>
					Abbrechen
				</button>
				<form
					method="POST"
					action="?/release"
					{@attach enhanced(kioskSubmit(ctx, () => (claimTarget = null)))}
				>
					<input type="hidden" name="choreId" value={claimTarget.chore.id} />
					<input type="hidden" name="forMemberId" value={claimTarget.memberId ?? ''} />
					<button class="btn-secondary min-h-14 px-6 text-xl">Doch nicht</button>
				</form>
				<button
					type="button"
					class="btn-primary min-h-14 px-7 text-xl"
					onclick={() => {
						const tile = claimTarget;
						claimTarget = null;
						if (!tile) return;
						pending = { choreId: tile.chore.id, forMemberId: tile.memberId ?? '' };
						if (tile.chore.proof === 'photo' && ctx.activeMember?.role !== 'parent') {
							photoFor = tile;
							return;
						}
						busy = keyOf(tile);
						void tick().then(() => completeForm?.requestSubmit());
					}}
				>
					<Check class="size-6" aria-hidden="true" />Erledigt
				</button>
			</div>
		</div>
	</div>
{/if}

<form
	bind:this={completeForm}
	method="POST"
	action="?/complete"
	class="hidden"
	{@attach enhanced(completeSubmit())}
>
	<input type="hidden" name="choreId" value={pending.choreId} />
	<input type="hidden" name="forMemberId" value={pending.forMemberId} />
</form>

{#if photoFor}
	<div class="scrim" role="dialog" aria-modal="true" aria-label="Foto vom Ergebnis">
		<form
			method="POST"
			action="?/complete"
			enctype="multipart/form-data"
			class="w-[34rem] space-y-6 panel p-8 text-center"
			data-testid="chore-photo-form"
			{@attach enhanced(
				kioskSubmit(ctx, (result) => {
					photoFor = null;
					celebrate(result);
				})
			)}
		>
			<input type="hidden" name="choreId" value={pending.choreId} />
			<input type="hidden" name="forMemberId" value={pending.forMemberId} />
			<p class="text-6xl" aria-hidden="true">{photoFor.chore.icon}</p>
			<p class="text-2xl font-semibold">
				Mach ein Foto von „{photoFor.chore.title}“ – dann gibt es die Sterne.
			</p>
			<div class="flex justify-center gap-3">
				<button
					type="button"
					class="btn-ghost min-h-14 px-6 text-xl"
					onclick={() => (photoFor = null)}
				>
					Abbrechen
				</button>
				<label class="btn-primary min-h-14 cursor-pointer px-7 text-xl focus-within-ring">
					<Camera class="size-6" aria-hidden="true" />Foto machen
					<input
						type="file"
						name="photo"
						accept="image/*"
						capture="environment"
						class="sr-only"
						data-testid="chore-photo-input"
						onchange={(e) => e.currentTarget.form?.requestSubmit()}
					/>
				</label>
			</div>
		</form>
	</div>
{/if}

{#if againTarget}
	<div class="scrim" role="dialog" aria-modal="true" aria-label="Noch einmal erledigt?">
		<div class="w-[36rem] space-y-6 panel p-8 text-center" data-testid="again-dialog">
			<p class="text-6xl" aria-hidden="true">{againTarget.chore.icon}</p>
			<p class="text-2xl font-semibold">
				„{againTarget.chore.title}“ – heute schon {againTarget.doneCount + againTarget.extraCount}×.
			</p>
			<div class="flex flex-wrap justify-center gap-3">
				<button
					type="button"
					class="btn-ghost min-h-14 px-6 text-xl"
					onclick={() => (againTarget = null)}
				>
					Abbrechen
				</button>
				{#if againTarget.done}
					<form
						method="POST"
						action="?/undo"
						{@attach enhanced(kioskSubmit(ctx, () => (againTarget = null)))}
					>
						<input type="hidden" name="completionId" value={againTarget.done.id} />
						<button class="btn-secondary min-h-14 px-6 text-xl">
							<Undo2 class="size-6" aria-hidden="true" />Letzte zurücknehmen
						</button>
					</form>
				{/if}
				<button
					type="button"
					class="btn-primary min-h-14 px-7 text-xl"
					onclick={() => {
						const tile = againTarget;
						againTarget = null;
						if (!tile) return;
						pending = {
							choreId: tile.chore.id,
							forMemberId: tile.chore.pool || !tile.memberId ? '' : tile.memberId
						};
						if (tile.chore.proof === 'photo' && ctx.activeMember?.role !== 'parent') {
							photoFor = tile;
							return;
						}
						busy = keyOf(tile);
						void tick().then(() => completeForm?.requestSubmit());
					}}
				>
					<Check class="size-6" aria-hidden="true" />Noch einmal erledigt
				</button>
			</div>
		</div>
	</div>
{/if}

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
