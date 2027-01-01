<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import {
		ANSWER_MARKS,
		GAMES,
		GAME_KINDS,
		ROUND_CHOICES,
		type GameKind
	} from '#lib/spieleabend.js';
	import { connectRoom, secondsLeft, sendMove, type RoomView } from '#lib/spieleabend-client.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let view = $state<RoomView | null>(null);
	let offset = $state(0);
	let gone = $state(false);
	let now = $state(Date.now());
	let problem = $state('');
	let busy = $state(false);
	let estimate = $state('');
	let avatar = $state('');
	let name = $state('');
	let game = $state<GameKind>('quiz');
	let rounds = $state(5);
	let kids = $state(false);

	$effect(() => {
		name ||= data.suggestedName;
		avatar ||= data.avatars.find((a) => !data.taken.includes(a)) ?? data.avatars[0];
	});

	const joined = $derived(data.joined || (form && 'joined' in form && form.joined));

	$effect(() => {
		if (!joined) return;
		const stop = connectRoom(
			data.code,
			(v, o) => {
				view = v;
				offset = o;
			},
			() => {
				gone = true;
				view = null;
			}
		);
		const tick = setInterval(() => (now = Date.now()), 250);
		return () => {
			stop();
			clearInterval(tick);
		};
	});

	const me = $derived(view?.me ?? null);
	const left = $derived(secondsLeft(view?.deadline ?? null, offset, now));
	const leaderName = $derived(view?.players.find((p) => p.leader)?.name ?? '');
	const myPlace = $derived.by(() => {
		if (!view || !me) return 0;
		return view.players.filter((p) => p.score > me.score).length + 1;
	});

	async function move(body: Record<string, unknown>) {
		if (busy) return;
		busy = true;
		problem = '';
		const res = await sendMove(data.code, body);
		busy = false;
		if (!res.ok) problem = res.error ?? '';
		if (res.ok && body.type === 'leave') gone = true;
	}

	function vibrate() {
		if ('vibrate' in navigator) navigator.vibrate(30);
	}
</script>

<svelte:head>
	<title>Spieleabend {data.code}</title>
	<meta name="robots" content="noindex" />
	<meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no" />
</svelte:head>

<main class="mx-auto flex min-h-dvh max-w-md flex-col gap-4 p-4">
	<header class="flex items-center justify-between">
		<h1 class="text-xl font-bold">🎲 Spieleabend</h1>
		<span class="rounded-lg bg-raised px-2 py-1 font-mono text-sm tracking-widest">
			{data.code}
		</span>
	</header>

	{#if gone}
		<section class="space-y-2 card text-center" data-testid="party-gone">
			<p class="text-4xl" aria-hidden="true">👋</p>
			<h2 class="text-xl font-bold">Der Spieleabend ist vorbei</h2>
			<p class="text-muted">
				Danke fürs Mitspielen! Für eine neue Runde einfach den QR-Code am Fernseher scannen.
			</p>
		</section>
	{:else if !joined}
		<form method="POST" action="?/join" class="space-y-4 card" {@attach enhanced()}>
			<h2 class="text-lg font-bold">Mitspielen</h2>
			<FormError {form} />
			<div>
				<label class="label" for="party-name">Dein Name</label>
				<input
					class="input text-lg"
					id="party-name"
					name="name"
					bind:value={name}
					maxlength="16"
					autocomplete="nickname"
					required
				/>
			</div>
			<fieldset>
				<legend class="label">Dein Tier</legend>
				<div class="grid grid-cols-6 gap-2">
					{#each data.avatars as a (a)}
						<label
							class="flex aspect-square cursor-pointer items-center justify-center rounded-xl border-2 text-3xl {avatar ===
							a
								? 'border-accent bg-raised'
								: 'border-line'}"
						>
							<input class="sr-only" type="radio" name="avatar" value={a} bind:group={avatar} />
							<span aria-label="Tier {a}">{a}</span>
						</label>
					{/each}
				</div>
			</fieldset>
			<button class="btn-primary w-full py-3 text-lg">Los geht’s!</button>
		</form>
	{:else if !view || !me}
		<p class="text-muted" role="status">Verbinde …</p>
	{:else}
		<section class="flex items-center gap-3 card" aria-label="Du">
			<span class="text-4xl" aria-hidden="true">{me.avatar}</span>
			<div class="flex-1">
				<p class="font-bold" data-testid="party-me">{me.name}</p>
				<p class="text-sm text-muted">
					{me.score} Punkte{me.leader ? ' · Spielleitung' : ''}
				</p>
			</div>
			{#if view.phase === 'question'}
				<span class="text-3xl font-bold tabular-nums" aria-label="{left} Sekunden">{left}</span>
			{/if}
		</section>

		{#if problem}<p class="alert-error" role="alert">{problem}</p>{/if}

		{#if view.phase === 'lobby'}
			{#if me.leader}
				<section class="space-y-4 card" data-testid="party-leader">
					<h2 class="text-lg font-bold">Du leitest das Spiel</h2>
					<fieldset class="space-y-2">
						<legend class="label">Spiel</legend>
						{#each GAME_KINDS as k (k)}
							<label
								class="flex cursor-pointer items-center gap-3 rounded-xl border-2 p-3 {game === k
									? 'border-accent bg-raised'
									: 'border-line'}"
							>
								<input class="sr-only" type="radio" name="game" value={k} bind:group={game} />
								<span class="text-2xl" aria-hidden="true">{GAMES[k].icon}</span>
								<span class="font-semibold">{GAMES[k].title}</span>
							</label>
						{/each}
					</fieldset>
					<fieldset>
						<legend class="label">Runden</legend>
						<div class="flex gap-2">
							{#each ROUND_CHOICES as r (r)}
								<label
									class="flex-1 cursor-pointer rounded-xl border-2 p-2 text-center font-semibold {rounds ===
									r
										? 'border-accent bg-raised'
										: 'border-line'}"
								>
									<input class="sr-only" type="radio" name="rounds" value={r} bind:group={rounds} />
									{r}
								</label>
							{/each}
						</div>
					</fieldset>
					<label class="flex items-center gap-2">
						<input type="checkbox" bind:checked={kids} />
						Nur Kinderfragen
					</label>
					<button
						class="btn-primary w-full py-3 text-lg"
						disabled={busy}
						onclick={() => move({ type: 'start', game, rounds, level: kids ? 'kinder' : 'alle' })}
					>
						Spiel starten
					</button>
				</section>
			{:else}
				<section class="space-y-2 card text-center" role="status">
					<p class="text-4xl" aria-hidden="true">⏳</p>
					<p class="font-semibold">Du bist dabei!</p>
					<p class="text-muted">
						{leaderName ? `${leaderName} sucht das Spiel aus.` : 'Gleich geht’s los.'}
					</p>
				</section>
			{/if}
		{:else if view.phase === 'question' && view.question}
			{#if me.answer !== null}
				<section class="space-y-2 card text-center" role="status" data-testid="party-answered">
					<p class="text-4xl" aria-hidden="true">✅</p>
					<p class="font-semibold">Antwort ist drin</p>
					<p class="text-muted">Schau auf den Fernseher – gleich kommt die Auflösung.</p>
				</section>
			{:else if view.question.kind === 'quiz'}
				<p class="text-lg font-semibold">{view.question.text}</p>
				<div class="grid flex-1 grid-cols-2 gap-3">
					{#each view.question.options as option, i (i)}
						<button
							class="flex min-h-28 flex-col items-center justify-center gap-1 rounded-2xl p-3 text-lg font-bold text-on-tile {ANSWER_MARKS[
								i
							].color}"
							disabled={busy}
							data-testid="party-option"
							onclick={() => {
								vibrate();
								void move({ type: 'answer', value: i });
							}}
						>
							<span class="text-3xl" aria-hidden="true">{ANSWER_MARKS[i].shape}</span>
							{option}
						</button>
					{/each}
				</div>
			{:else if view.question.kind === 'schaetzen'}
				<form
					class="space-y-3 card"
					onsubmit={(e) => {
						e.preventDefault();
						void move({ type: 'answer', value: estimate });
					}}
				>
					<label class="label" for="party-estimate">{view.question.text}</label>
					<div class="flex items-center gap-2">
						<input
							class="input flex-1 text-2xl"
							id="party-estimate"
							inputmode="decimal"
							autocomplete="off"
							bind:value={estimate}
							required
						/>
						<span class="text-muted">{view.question.unit}</span>
					</div>
					<button class="btn-primary w-full py-3 text-lg" disabled={busy}>Schätzung abgeben</button>
				</form>
			{:else}
				<p class="text-lg font-semibold">{view.question.text}</p>
				<div class="grid grid-cols-2 gap-3">
					{#each view.players as p (p.id)}
						<button
							class="btn-secondary flex min-h-20 flex-col items-center justify-center gap-1 text-lg"
							disabled={busy}
							onclick={() => {
								vibrate();
								void move({ type: 'answer', value: p.id });
							}}
						>
							<span class="text-3xl" aria-hidden="true">{p.avatar}</span>
							{p.name}
						</button>
					{/each}
				</div>
			{/if}
		{:else if view.phase === 'reveal'}
			<section class="space-y-2 card text-center" role="status" data-testid="party-result">
				{#if me.gained > 0}
					<p class="text-4xl" aria-hidden="true">🎉</p>
					<p class="text-2xl font-bold">+{me.gained} Punkte</p>
				{:else if me.answer === null}
					<p class="text-4xl" aria-hidden="true">😴</p>
					<p class="font-semibold">Diesmal nicht geantwortet</p>
				{:else}
					<p class="text-4xl" aria-hidden="true">🙈</p>
					<p class="font-semibold">Diesmal leider nichts</p>
				{/if}
				<p class="text-muted">Platz {myPlace} von {view.players.length}</p>
			</section>
		{:else if view.phase === 'podium'}
			<section class="space-y-2 card text-center" role="status" data-testid="party-podium">
				<p class="text-5xl" aria-hidden="true">
					{myPlace === 1 ? '🏆' : myPlace === 2 ? '🥈' : myPlace === 3 ? '🥉' : '🎈'}
				</p>
				<p class="text-2xl font-bold">Platz {myPlace}</p>
				<p class="text-muted">{me.score} Punkte – super gespielt!</p>
			</section>
		{/if}

		{#if me.leader && (view.phase === 'question' || view.phase === 'reveal' || view.phase === 'podium')}
			<button
				class="btn-secondary w-full py-3"
				disabled={busy}
				onclick={() => move({ type: 'next' })}
			>
				{view.phase === 'question'
					? 'Auflösen'
					: view.phase === 'reveal'
						? view.round < view.rounds
							? 'Nächste Frage'
							: 'Zur Siegerehrung'
						: 'Neues Spiel aussuchen'}
			</button>
		{/if}

		<button class="mt-auto text-sm text-muted underline" onclick={() => move({ type: 'leave' })}>
			Aussteigen
		</button>
	{/if}
</main>
