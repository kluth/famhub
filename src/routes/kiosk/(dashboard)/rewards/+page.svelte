<script lang="ts">
	import { limitText } from '#lib/motivation/fairness.js';
	import Check from '@lucide/svelte/icons/check';
	import Gift from '@lucide/svelte/icons/gift';
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import Celebration from '#lib/components/Celebration.svelte';
	import FamilyJar from '#lib/components/FamilyJar.svelte';
	import KioskEmpty from '#lib/components/KioskEmpty.svelte';
	import ScrollMore from '#lib/components/ScrollMore.svelte';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();

	type Reward = (typeof data.rewards)[number];

	let confirmId = $state<string | null>(null);
	let celebration = $state<{ icon: string; text: string } | null>(null);

	const me = $derived(ctx.activeMember);
	const myPoints = $derived(me ? (data.points[me.id] ?? 0) : 0);
	const confirmReward = $derived(data.rewards.find((r) => r.id === confirmId) ?? null);
	const shown = $derived(data.rewards.filter((r) => (me ? r.forIds.includes(me.id) : r.open)));
	const memberById = $derived(new Map(data.members.map((m) => [m.id, m])));

	$effect(() => {
		if (!me) confirmId = null;
	});

	function choose(reward: Reward) {
		ctx.withMember(
			() => {
				const points = ctx.activeMember ? (data.points[ctx.activeMember.id] ?? 0) : 0;
				if (reward.privilege) {
					ctx.notify(`„${reward.title}“ ist ein Privileg – das darfst du einfach. 🎉`);
				} else if (points < reward.cost) {
					ctx.notify(`Noch ${reward.cost - points} Punkte bis „${reward.title}“ – weiter so! 💪`);
				} else confirmId = reward.id;
			},
			'Wer möchte etwas einlösen? Tippe unten auf dein Bild 👇',
			{ once: true }
		);
	}

	function progress(cost: number) {
		return Math.min(100, Math.round((myPoints / cost) * 100));
	}

	function memberOf(id: string) {
		return memberById.get(id) ?? null;
	}
</script>

<div class="grid min-h-0 grow grid-cols-[1fr_18rem] gap-5">
	<section class="flex min-h-0 flex-col gap-4 rounded-card border border-line bg-surface p-6">
		<div class="flex items-center justify-between gap-4">
			<h2 class="flex items-center gap-3 text-2xl font-bold">
				<Gift class="size-7 text-accent" aria-hidden="true" />Belohnungen
			</h2>
			{#if me}
				<p
					class="rounded-full border border-star/40 bg-warn-soft px-5 py-2 text-2xl font-bold text-star tabular-nums"
				>
					{me.displayName}: ⭐ <span data-testid="my-points">{myPoints}</span>
				</p>
			{:else}
				<p class="text-lg text-muted">
					Tippe unten auf dein Bild, dann siehst du deine Punkte <span aria-hidden="true">👇</span>
				</p>
			{/if}
		</div>

		{#if shown.length === 0}
			<KioskEmpty
				icon="🎁"
				title="Noch keine Belohnungen."
				text="Was es für die gesammelten Sterne gibt, legen Mama oder Papa fest."
				app="Aufgaben › Belohnungen"
			/>
		{:else}
			<ScrollMore class="grid grid-cols-3 content-start gap-4 p-1">
				{#each shown as reward (reward.id)}
					<button
						type="button"
						class="relative flex flex-col items-center gap-2 rounded-card border-2 bg-surface p-5 transition-transform active:scale-95 {me &&
						!reward.privilege &&
						myPoints >= reward.cost
							? 'border-star/80 bg-warn-soft'
							: 'border-line'}"
						onclick={() => choose(reward)}
						aria-label="{reward.title}, {reward.privilege
							? 'Privileg'
							: `${reward.cost} Punkte`}{me && !reward.privilege && myPoints >= reward.cost
							? ', kannst du einlösen'
							: ''}"
						data-testid="kiosk-reward"
					>
						{#if me && !reward.privilege && myPoints >= reward.cost}
							<span
								class="absolute top-3 right-3 flex size-10 items-center justify-center rounded-full bg-star text-on-accent"
								aria-hidden="true"
							>
								<Check class="size-6" strokeWidth={3} />
							</span>
						{/if}
						<span class="text-6xl leading-none" aria-hidden="true">{reward.icon}</span>
						<span class="text-center text-xl leading-tight font-semibold break-words hyphens-auto">
							{reward.title}
						</span>
						{#if limitText(reward)}
							<span class="text-center text-base text-muted" data-testid="reward-limits">
								{limitText(reward)}
							</span>
						{/if}
						{#if reward.privilege}
							<span class="text-xl font-bold text-accent">Privileg</span>
						{:else}
							<span class="text-xl font-bold text-star tabular-nums">⭐ {reward.cost}</span>
						{/if}
						{#if me && !reward.privilege}
							<span
								class="mt-auto h-3 w-full overflow-hidden rounded-full bg-overlay"
								role="progressbar"
								aria-label="Fortschritt"
								aria-valuemin={0}
								aria-valuemax={100}
								aria-valuenow={Math.round(progress(reward.cost))}
							>
								<span
									class="block h-full rounded-full bg-star"
									style="width: {progress(reward.cost)}%"
								></span>
							</span>
							{#if myPoints < reward.cost}
								<span class="text-lg text-muted tabular-nums">
									noch {reward.cost - myPoints} ⭐
								</span>
							{/if}
						{/if}
					</button>
				{/each}
			</ScrollMore>
		{/if}
	</section>

	<aside class="flex min-h-0 flex-col gap-4">
		{#if data.jar}
			<section
				class="rounded-card border p-4 {data.jar.full
					? 'border-accent bg-accent-soft'
					: 'border-line bg-surface'}"
				aria-label="Familien-Glas"
			>
				<FamilyJar jar={data.jar} size="md" />
			</section>
		{/if}
		<section class="rounded-card border border-line bg-surface p-5">
			<h3 class="mb-3 eyebrow">Punkte</h3>
			<ul class="space-y-2">
				{#each data.members.filter((x) => !data.pointsPrivate || me?.role === 'parent' || x.id === me?.id) as m (m.id)}
					<li
						class="-mx-2 flex items-center gap-3 rounded-control px-2 py-1 {m.id === me?.id
							? 'bg-accent-soft'
							: ''}"
					>
						<Avatar member={m} size="sm" />
						<span class="min-w-0 grow text-xl break-words hyphens-auto">{m.displayName}</span>
						<span class="text-xl font-bold text-star tabular-nums">
							⭐ {data.points[m.id] ?? 0}
						</span>
					</li>
				{/each}
			</ul>
		</section>
		<section
			class="min-h-0 grow overflow-y-auto rounded-card border border-line bg-surface p-5"
			aria-label="Eingelöst"
		>
			<h3 class="mb-3 eyebrow">Eingelöst, noch offen</h3>
			{#if data.wishes.length === 0}
				<p class="text-lg text-muted">Nichts offen.</p>
			{:else}
				<ul class="space-y-2">
					{#each data.wishes as wish (wish.id)}
						{@render wishRow(wish, memberOf(wish.memberId))}
					{/each}
				</ul>
			{/if}
		</section>
	</aside>
</div>

{#snippet wishRow(wish: (typeof data.wishes)[number], m: ReturnType<typeof memberOf>)}
	<li class="flex items-center gap-2">
		{#if m}<Avatar member={m} size="sm" />{/if}
		<span class="text-2xl" aria-hidden="true">{wish.icon}</span>
		<span class="min-w-0 text-lg break-words hyphens-auto">{wish.title}</span>
	</li>
{/snippet}

{#if confirmReward && me}
	<div class="scrim" role="dialog" aria-modal="true" aria-label="Belohnung einlösen">
		<form
			method="POST"
			action="?/redeem"
			class="w-[34rem] space-y-6 panel p-8 text-center"
			{@attach enhanced(
				kioskSubmit(ctx, (result) => {
					confirmId = null;
					celebration = {
						icon: typeof result?.icon === 'string' ? result.icon : '🎁',
						text: 'Eingelöst! Mama oder Papa wissen Bescheid.'
					};
				})
			)}
		>
			<input type="hidden" name="rewardId" value={confirmReward.id} />
			<p class="text-7xl" aria-hidden="true">{confirmReward.icon}</p>
			<p class="text-2xl font-semibold">
				„{confirmReward.title}“ für ⭐ {confirmReward.cost} einlösen?
			</p>
			<p class="text-lg text-muted">
				Danach hast du noch {myPoints - confirmReward.cost} Punkte.
			</p>
			<div class="flex justify-center gap-3">
				<button
					type="button"
					class="btn-ghost min-h-14 px-6 text-xl"
					onclick={() => (confirmId = null)}
				>
					Abbrechen
				</button>
				<button class="btn-primary min-h-14 px-7 text-xl">Einlösen</button>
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
