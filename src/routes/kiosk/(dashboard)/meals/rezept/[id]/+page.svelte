<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import { dishIngredients } from '#lib/recipes/dish.js';
	import { formatQuantity } from '#lib/recipes/quantity.js';
	import { enhanced } from '#lib/forms.js';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();
	const dish = $derived(data.dish);
	const cook = $derived(data.cook);
	// svelte-ignore state_referenced_locally
	let local = $state(data.eaters ?? data.dish.servings ?? 4);
	/** Beim Kochen gelten die Portionen des Tablets (auch für „Wie viel Mehl?“) */
	const portions = $derived(cook?.portions ?? local);
	let kids = $state(false);
	/** Was das Tablet zum Schritt sagt, steht auch hier (und wird vorgelesen) */
	const say = (result: Record<string, unknown> | undefined) => {
		const text = typeof result?.say === 'string' ? result.say : null;
		if (text) ctx.notify(text);
	};
	const voice = () =>
		(window as unknown as { famhubVoice?: { sendText(t: string): Promise<void> } }).famhubVoice;
	function startTimer(minutes: number) {
		void voice()?.sendText(`Timer ${minutes} Minuten ${dish.name}`);
	}
	const scaled = $derived(dishIngredients(dish.ingredients, dish.servings, portions));
	/** Abgehakte Schritte – nur auf diesem Gerät, zum Mitlesen beim Kochen */
	let done = $state<number[]>([]);

	let portionsForm = $state<HTMLFormElement | null>(null);
	let portionsValue = $state(0);
	function setPortions(n: number) {
		const next = Math.max(1, Math.min(30, n));
		if (!cook) {
			local = next;
			return;
		}
		portionsValue = next;
		queueMicrotask(() => portionsForm?.requestSubmit());
	}

	function toggle(i: number) {
		done = done.includes(i) ? done.filter((d) => d !== i) : [...done, i];
	}
</script>

<section
	class="flex min-h-0 grow flex-col gap-5 rounded-card border border-line bg-surface p-6"
	aria-label="Rezept {dish.name}"
>
	<div class="flex items-center gap-4">
		<a
			href="/kiosk/meals"
			class="flex size-14 shrink-0 items-center justify-center rounded-full border border-line bg-raised"
			aria-label="Zurück zum Essensplan"
		>
			<ChevronLeft class="size-7" aria-hidden="true" />
		</a>
		{#if dish.image}
			<img
				src={dish.image}
				alt=""
				class="size-16 shrink-0 rounded-card object-cover"
				referrerpolicy="no-referrer"
			/>
		{:else}
			<span class="text-5xl" aria-hidden="true">{dish.icon}</span>
		{/if}
		<h2 class="grow text-3xl font-bold break-words hyphens-auto">{dish.name}</h2>
		{#if dish.minutes}<span class="shrink-0 text-xl text-muted">⏱️ {dish.minutes} Min.</span>{/if}
	</div>

	<div
		class="grid min-h-0 grow grid-cols-[minmax(0,2fr)_minmax(0,3fr)] grid-rows-[minmax(0,1fr)] gap-6"
	>
		<div class="flex min-h-0 flex-col gap-3">
			<div class="flex items-center justify-between gap-3">
				<h3 class="text-2xl font-bold">Zutaten</h3>
				{#if dish.servings}
					<div class="flex items-center gap-2" role="group" aria-label="Portionen">
						<button
							type="button"
							class="flex size-14 items-center justify-center rounded-full border border-line bg-raised active:scale-95"
							onclick={() => setPortions(portions - 1)}
							aria-label="Eine Portion weniger"
						>
							<Minus class="size-6" aria-hidden="true" />
						</button>
						<span class="min-w-24 text-center text-xl font-semibold" data-testid="kiosk-portions">
							{portions} Port.
						</span>
						<button
							type="button"
							class="flex size-14 items-center justify-center rounded-full border border-line bg-raised active:scale-95"
							onclick={() => setPortions(portions + 1)}
							aria-label="Eine Portion mehr"
						>
							<Plus class="size-6" aria-hidden="true" />
						</button>
					</div>
				{/if}
			</div>
			<ul class="min-h-0 divide-y divide-line overflow-y-auto text-2xl">
				{#each scaled as ing, i (i)}
					<li class="py-2" data-testid="kiosk-ingredient">
						<span class="font-semibold">{formatQuantity(ing.amount, ing.unit) ?? ''}</span>
						{ing.name}
						{#if ing.note}<span class="text-muted">({ing.note})</span>{/if}
					</li>
				{:else}
					<li class="py-2 text-muted">Keine Zutaten hinterlegt.</li>
				{/each}
			</ul>
		</div>

		<div class="flex min-h-0 flex-col gap-3">
			<div class="flex items-center justify-between gap-3">
				<h3 class="text-2xl font-bold">Zubereitung</h3>
				{#if cook}
					<form method="POST" action="?/end" {@attach enhanced(kioskSubmit(ctx))}>
						<button class="rounded-full border border-line bg-raised px-5 py-3 text-lg">
							Kochen beenden
						</button>
					</form>
				{:else if dish.steps.length}
					<form
						method="POST"
						action="?/start"
						class="flex items-center gap-3"
						{@attach enhanced(kioskSubmit(ctx, say))}
					>
						<input type="hidden" name="portions" value={portions} />
						<label class="flex items-center gap-2 text-lg">
							<input type="checkbox" name="kids" class="size-6" bind:checked={kids} />
							Kinder-Kochmodus
						</label>
						<button
							class="rounded-full bg-accent px-6 py-3 text-lg font-bold text-on-accent active:scale-95"
							data-testid="cook-start"
						>
							👩‍🍳 Kochen
						</button>
					</form>
				{/if}
			</div>
			{#if dish.stepsLang === 'en'}<p class="text-muted">Anleitung im Original (englisch).</p>{/if}
			{#if cook}
				<div class="flex min-h-0 grow flex-col gap-4" data-testid="cook">
					<p class="text-xl text-muted" data-testid="cook-progress">
						Schritt {cook.step + 1} von {cook.total}{cook.kids ? ' · Kinder-Kochmodus' : ''}
					</p>
					{#if cook.locked}
						<div
							class="flex grow flex-col items-start gap-4 rounded-card border-2 border-dashed border-warn bg-warn-soft p-6"
							data-testid="cook-locked"
						>
							<p class="text-3xl font-bold">🔒 Hier hilft ein Erwachsener</p>
							<p class="text-xl">
								{cook.dangerLabel ? `Achtung: ${cook.dangerLabel}. ` : ''}Hol bitte Mama oder Papa –
								sie sagen „Ich helfe“ oder tippen hier.
							</p>
							<form method="POST" action="?/approve" {@attach enhanced(kioskSubmit(ctx, say))}>
								<button class="rounded-full bg-accent px-6 py-3 text-lg font-bold text-on-accent">
									Erwachsener ist dabei
								</button>
							</form>
						</div>
					{:else}
						<p
							class="grow overflow-y-auto rounded-card border border-line bg-raised p-6 text-3xl leading-snug"
							data-testid="cook-step"
						>
							{#if cook.dangerLabel}<span class="mb-2 block text-xl text-warn">
									⚠️ {cook.dangerLabel}
								</span>{/if}
							{cook.text}
						</p>
					{/if}
					<div class="flex items-center gap-3">
						<form method="POST" action="?/step" {@attach enhanced(kioskSubmit(ctx, say))}>
							<input type="hidden" name="delta" value="-1" />
							<button
								class="flex h-16 items-center gap-2 rounded-full border border-line bg-raised px-6 text-xl disabled:border-dashed"
								disabled={cook.step === 0}
							>
								<ChevronLeft class="size-6" aria-hidden="true" />Zurück
							</button>
						</form>
						{#if cook.minutes && !cook.locked}
							<button
								type="button"
								class="h-16 rounded-full border border-line bg-raised px-6 text-xl"
								onclick={() => startTimer(cook.minutes ?? 0)}
								data-testid="cook-timer"
							>
								⏱️ Timer {cook.minutes} Min.
							</button>
						{/if}
						<form
							method="POST"
							action="?/step"
							class="ml-auto"
							{@attach enhanced(kioskSubmit(ctx, say))}
						>
							<input type="hidden" name="delta" value="1" />
							<button
								class="flex h-16 items-center gap-2 rounded-full bg-accent px-8 text-xl font-bold text-on-accent"
								data-testid="cook-next"
							>
								Weiter<ChevronRight class="size-6" aria-hidden="true" />
							</button>
						</form>
					</div>
					<p class="text-base text-muted">
						Sag „weiter“, „zurück“, „Wie viel Mehl?“ oder „Kochen beenden“.
					</p>
				</div>
			{:else}
				<ol class="min-h-0 space-y-3 overflow-y-auto">
					{#each dish.steps as s, i (i)}
						<li>
							<button
								type="button"
								class="flex w-full gap-4 rounded-card border p-4 text-left text-xl leading-snug {done.includes(
									i
								)
									? 'border-line bg-canvas text-subtle line-through'
									: 'border-line bg-raised'}"
								aria-pressed={done.includes(i)}
								onclick={() => toggle(i)}
							>
								<span
									class="flex size-10 shrink-0 items-center justify-center rounded-full font-bold {done.includes(
										i
									)
										? 'bg-accent text-on-accent'
										: 'bg-accent-soft text-accent'}"
									aria-hidden="true"
								>
									{#if done.includes(i)}<Check class="size-6" strokeWidth={3} />{:else}{i + 1}{/if}
								</span>
								<span>{s}</span>
							</button>
						</li>
					{:else}
						<li class="text-xl text-muted">Keine Zubereitung hinterlegt.</li>
					{/each}
				</ol>
			{/if}
		</div>
	</div>
	<form
		method="POST"
		action="?/portions"
		class="hidden"
		bind:this={portionsForm}
		{@attach enhanced(kioskSubmit(ctx))}
	>
		<input type="hidden" name="portions" value={portionsValue} />
	</form>
</section>
