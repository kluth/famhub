<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import Celebration from '#lib/components/Celebration.svelte';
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
	const memberById = $derived(new Map(data.members.map((m) => [m.id, m])));

	$effect(() => {
		if (!me) confirmId = null;
	});

	function choose(reward: Reward) {
		ctx.withMember(() => {
			const points = ctx.activeMember ? (data.points[ctx.activeMember.id] ?? 0) : 0;
			if (points < reward.cost) {
				ctx.notify(`Noch ${reward.cost - points} Punkte bis „${reward.title}“ – weiter so! 💪`);
			} else confirmId = reward.id;
		}, 'Wer möchte etwas einlösen? Tippe unten auf dein Bild 👇');
	}

	function progress(cost: number) {
		return Math.min(100, Math.round((myPoints / cost) * 100));
	}

	function memberOf(id: string) {
		return memberById.get(id) ?? null;
	}
</script>

<div class="grid min-h-0 grow grid-cols-[1fr_18rem] gap-5">
	<section class="flex min-h-0 flex-col gap-4 rounded-3xl bg-white/70 p-6 ring-1 ring-stone-200">
		<div class="flex items-center justify-between gap-4">
			<h2 class="text-3xl font-bold">🎁 Belohnungen</h2>
			{#if me}
				<p class="rounded-full bg-amber-100 px-5 py-2 text-2xl font-bold text-amber-800">
					{me.displayName}: ⭐ <span data-testid="my-points">{myPoints}</span>
				</p>
			{:else}
				<p class="text-lg text-stone-500">Tippe unten auf dein Bild, um deine Punkte zu sehen.</p>
			{/if}
		</div>

		{#if data.rewards.length === 0}
			<p class="m-auto text-xl text-stone-500">
				Noch keine Belohnungen – die Eltern legen sie in der App fest.
			</p>
		{:else}
			<div class="grid min-h-0 grid-cols-3 content-start gap-4 overflow-y-auto p-1">
				{#each data.rewards as reward (reward.id)}
					<button
						type="button"
						class="flex flex-col items-center gap-2 rounded-3xl bg-white p-5 shadow-sm ring-1 transition-transform active:scale-95 {me &&
						myPoints >= reward.cost
							? 'ring-2 ring-amber-400'
							: 'ring-stone-200'}"
						onclick={() => choose(reward)}
						aria-label="{reward.title} für {reward.cost} Punkte"
					>
						<span class="text-6xl" aria-hidden="true">{reward.icon}</span>
						<span class="text-center text-xl leading-tight font-semibold">{reward.title}</span>
						<span class="text-lg font-bold text-amber-700">⭐ {reward.cost}</span>
						{#if me}
							<span class="h-3 w-full overflow-hidden rounded-full bg-stone-100">
								<span
									class="block h-full rounded-full bg-amber-400"
									style="width: {progress(reward.cost)}%"
								></span>
							</span>
						{/if}
					</button>
				{/each}
			</div>
		{/if}
	</section>

	<aside class="flex min-h-0 flex-col gap-4">
		<section class="rounded-3xl bg-white/70 p-5 ring-1 ring-stone-200">
			<h3 class="mb-3 text-xl font-bold">⭐ Punkte</h3>
			<ul class="space-y-2">
				{#each data.members as m (m.id)}
					<li class="flex items-center gap-3">
						<Avatar member={m} size="sm" />
						<span class="grow truncate text-lg">{m.displayName}</span>
						<span class="text-lg font-bold text-amber-700">{data.points[m.id] ?? 0}</span>
					</li>
				{/each}
			</ul>
		</section>
		<section
			class="min-h-0 grow overflow-y-auto rounded-3xl bg-white/70 p-5 ring-1 ring-stone-200"
			aria-label="Eingelöst"
		>
			<h3 class="mb-3 text-xl font-bold">⏳ Eingelöst</h3>
			{#if data.wishes.length === 0}
				<p class="text-stone-500">Nichts offen.</p>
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
		<span class="truncate">{wish.title}</span>
	</li>
{/snippet}

{#if confirmReward && me}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-6"
		role="dialog"
		aria-modal="true"
		aria-label="Belohnung einlösen"
	>
		<form
			method="POST"
			action="?/redeem"
			class="w-[34rem] space-y-6 rounded-3xl bg-white p-8 text-center shadow-2xl"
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
			<p class="text-lg text-stone-500">
				Danach hast du noch {myPoints - confirmReward.cost} Punkte.
			</p>
			<div class="flex justify-center gap-3">
				<button
					type="button"
					class="rounded-full px-6 py-3 text-xl text-stone-600"
					onclick={() => (confirmId = null)}
				>
					Abbrechen
				</button>
				<button class="rounded-full bg-amber-500 px-8 py-3 text-xl font-bold text-white">
					Einlösen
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
