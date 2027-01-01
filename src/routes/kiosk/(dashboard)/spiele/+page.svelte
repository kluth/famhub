<script lang="ts">
	import { goto } from '$app/navigation';
	import {
		ANSWER_MARKS,
		GAMES,
		GAME_KINDS,
		ROUND_CHOICES,
		ranking,
		type GameKind
	} from '#lib/spieleabend.js';
	import { connectRoom, secondsLeft, sendMove, type RoomView } from '#lib/spieleabend-client.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let view = $state<RoomView | null>(null);
	let offset = $state(0);
	let now = $state(Date.now());
	let problem = $state('');
	let game = $state<GameKind>('quiz');
	let rounds = $state(5);
	let kids = $state(false);

	$effect(() => {
		const stop = connectRoom(
			data.code,
			(v, o) => {
				view = v;
				offset = o;
				if (v.phase !== 'lobby') problem = '';
			},
			() => void goto('/kiosk')
		);
		const tick = setInterval(() => (now = Date.now()), 250);
		return () => {
			stop();
			clearInterval(tick);
		};
	});

	const left = $derived(secondsLeft(view?.deadline ?? null, offset, now));
	const board = $derived(ranking(view?.players ?? []));
	const quizReveal = $derived(view?.reveal?.kind === 'quiz' ? view.reveal : null);
	const answered = $derived(view?.players.filter((p) => p.answered).length ?? 0);

	async function move(body: Record<string, unknown>) {
		problem = '';
		const res = await sendMove(data.code, body);
		if (!res.ok) problem = res.error ?? '';
	}
	const start = () => move({ type: 'start', game, rounds, level: kids ? 'kinder' : 'alle' });
	const next = () => move({ type: 'next' });
	const end = () => move({ type: 'end' });
	const fmt = new Intl.NumberFormat('de-DE');
</script>

<svelte:head><title>Spieleabend · FamHub</title></svelte:head>

<div class="flex min-h-0 grow flex-col gap-4" data-testid="party-host">
	<header class="flex items-center gap-4">
		<h1 class="text-3xl font-black">🎲 Spieleabend</h1>
		{#if view && view.phase !== 'lobby' && view.phase !== 'podium' && view.game}
			<p class="text-xl text-muted">
				{GAMES[view.game].icon}
				{GAMES[view.game].title} · Frage {Math.min(view.round, view.rounds)} von {view.rounds}
			</p>
		{/if}
		<span class="grow"></span>
		<button class="min-h-12 rounded-full border border-line bg-raised px-5 text-lg" onclick={end}>
			Spieleabend beenden
		</button>
	</header>

	{#if problem}<p class="alert-error text-lg" role="alert">{problem}</p>{/if}

	{#if !view || view.phase === 'lobby'}
		<div class="grid min-h-0 grow grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-4">
			<section
				class="flex flex-col items-center justify-center gap-3 card"
				aria-labelledby="join-heading"
			>
				<h2 id="join-heading" class="text-2xl font-bold">Mit dem Handy mitspielen</h2>
				<div class="w-56 rounded-xl bg-white p-2" aria-hidden="true">
					<!-- eslint-disable-next-line svelte/no-at-html-tags -- QR-Code als SVG vom eigenen Server -->
					{@html data.qr}
				</div>
				<p class="text-lg text-muted">
					oder <strong class="text-fg">{data.host}/spiel</strong> öffnen
				</p>
				<p class="text-lg">Code</p>
				<p class="font-mono text-6xl font-black tracking-[0.3em]" data-testid="party-code">
					{data.code}
				</p>
			</section>
			<section class="flex min-h-0 flex-col gap-4 card" aria-labelledby="players-heading">
				<h2 id="players-heading" class="text-2xl font-bold">
					Dabei ({view?.players.length ?? 0})
				</h2>
				{#if view?.players.length}
					<ul class="flex flex-wrap gap-2" data-testid="party-players">
						{#each view.players as p (p.id)}
							<li class="flex items-center gap-2 rounded-full bg-raised py-1 pr-2 pl-3 text-xl">
								<span aria-hidden="true">{p.avatar}</span>
								{p.name}
								{#if p.leader}<span class="text-sm text-muted">(Spielleitung)</span>{/if}
								<button
									class="ml-1 rounded-full px-2 text-muted"
									aria-label="{p.name} entfernen"
									onclick={() => move({ type: 'kick', playerId: p.id })}
								>
									✕
								</button>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="text-xl text-muted">Noch niemand – QR-Code mit der Handykamera scannen.</p>
				{/if}
				<div class="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Spiel">
					{#each GAME_KINDS as k (k)}
						<button
							role="radio"
							aria-checked={game === k}
							class="tile flex flex-col items-start gap-1 rounded-card p-3 text-left {k === 'quiz'
								? 'bg-tile-blue'
								: k === 'schaetzen'
									? 'bg-tile-orange'
									: 'bg-tile-purple'} {game === k ? 'ring-4 ring-fg' : 'opacity-70'}"
							onclick={() => (game = k)}
						>
							<span class="text-3xl" aria-hidden="true">{GAMES[k].icon}</span>
							<span class="text-xl font-black">{GAMES[k].title}</span>
							<span class="text-sm leading-snug">{GAMES[k].hint}</span>
						</button>
					{/each}
				</div>
				<div class="flex flex-wrap items-center gap-3 text-lg">
					<span>Runden:</span>
					{#each ROUND_CHOICES as r (r)}
						<button
							class="min-h-12 min-w-12 rounded-full border px-4 {rounds === r
								? 'border-accent bg-accent text-on-accent'
								: 'border-line bg-raised'}"
							aria-pressed={rounds === r}
							aria-label="{r} Runden"
							onclick={() => (rounds = r)}
						>
							{r}
						</button>
					{/each}
					<label class="ml-2 flex items-center gap-2">
						<input type="checkbox" class="size-6" bind:checked={kids} />
						Nur Kinderfragen
					</label>
				</div>
				<button
					class="mt-auto min-h-16 rounded-full bg-accent text-2xl font-black text-on-accent disabled:opacity-50"
					disabled={!view?.players.length}
					onclick={start}
				>
					Spiel starten
				</button>
			</section>
		</div>
	{:else if view.phase === 'podium'}
		<section class="flex grow flex-col items-center gap-4 card" aria-labelledby="podium-heading">
			<h2 id="podium-heading" class="text-4xl font-black">🏆 Siegerehrung</h2>
			<ol class="flex items-end justify-center gap-4" data-testid="party-podium">
				{#each [1, 0, 2] as i (i)}
					{#if board[i]}
						<li class="flex w-48 flex-col items-center gap-1">
							<span class="text-6xl" aria-hidden="true">{board[i].avatar}</span>
							<span class="text-2xl font-bold">{board[i].name}</span>
							<span class="text-lg text-muted">{fmt.format(board[i].score)} Punkte</span>
							<span
								class="tile flex w-full items-start justify-center rounded-t-card pt-2 text-4xl font-black {board[
									i
								].place === 1
									? 'h-40 bg-tile-yellow'
									: board[i].place === 2
										? 'h-28 bg-tile-blue'
										: 'h-20 bg-tile-orange'}"
							>
								{board[i].place}.
							</span>
						</li>
					{/if}
				{/each}
			</ol>
			{#if board.length > 3}
				<p class="text-xl text-muted">
					{board
						.slice(3)
						.map((p) => `${p.place}. ${p.name} (${fmt.format(p.score)})`)
						.join(' · ')}
				</p>
			{/if}
			<div class="mt-auto flex gap-3">
				<button
					class="min-h-14 rounded-full bg-accent px-8 text-xl font-bold text-on-accent"
					onclick={next}
				>
					Nochmal spielen
				</button>
			</div>
		</section>
	{:else if view.question}
		<div class="grid min-h-0 grow grid-cols-[minmax(0,1fr)_16rem] gap-4">
			<section class="flex min-h-0 flex-col gap-4" aria-labelledby="question-heading">
				<div class="flex items-start gap-4 card">
					<h2
						id="question-heading"
						class="grow text-3xl leading-tight font-black"
						data-testid="party-question"
					>
						{view.question.text}
					</h2>
					{#if view.phase === 'question'}
						<span
							class="flex size-20 shrink-0 items-center justify-center rounded-full border-4 text-4xl font-black tabular-nums {left <=
							5
								? 'border-danger text-danger'
								: 'border-accent'}"
							role="timer"
							aria-label="{left} Sekunden"
						>
							{left}
						</span>
					{/if}
				</div>

				{#if view.question.kind === 'quiz'}
					<ul class="grid grow grid-cols-2 gap-3">
						{#each view.question.options as option, i (i)}
							<li
								class="flex flex-col items-center justify-center gap-2 rounded-card p-4 text-center text-3xl font-bold {quizReveal &&
								quizReveal.answer !== i
									? 'border border-line bg-raised text-muted'
									: `tile ${ANSWER_MARKS[i].color}`} {quizReveal?.answer === i
									? 'ring-4 ring-fg'
									: ''}"
								data-correct={quizReveal?.answer === i ? 'ja' : undefined}
							>
								<span class="text-4xl" aria-label={ANSWER_MARKS[i].label}>
									{ANSWER_MARKS[i].shape}
								</span>
								<span>{option}</span>
								{#if quizReveal}
									<span class="text-2xl tabular-nums" aria-label="{quizReveal.counts[i]} Stimmen">
										{quizReveal.counts[i]} ×
									</span>
								{/if}
							</li>
						{/each}
					</ul>
				{:else if view.question.kind === 'schaetzen'}
					{#if view.phase === 'reveal' && view.reveal?.kind === 'schaetzen'}
						<div class="flex grow flex-col gap-3 card" data-testid="party-reveal">
							<p class="text-2xl">
								Richtig: <strong class="text-5xl font-black">
									{fmt.format(view.reveal.answer)}
								</strong>
								{view.question.unit}
							</p>
							<ol class="space-y-1 text-xl">
								{#each view.reveal.guesses as g, i (i)}
									<li class="flex gap-3">
										<span class="w-40 truncate font-semibold">{g.name}</span>
										<span class="tabular-nums">{fmt.format(g.value)}</span>
										{#if g.points}<span class="text-star">+{g.points}</span>{/if}
									</li>
								{:else}
									<li class="text-muted">Niemand hat geschätzt.</li>
								{/each}
							</ol>
						</div>
					{:else}
						<p class="flex grow items-center justify-center card text-3xl text-muted">
							🎯 Schätzt am Handy! ({view.question.unit})
						</p>
					{/if}
				{:else if view.phase === 'reveal' && view.reveal?.kind === 'wer'}
					<div class="flex grow flex-col gap-2 card" data-testid="party-reveal">
						<p class="text-2xl">
							Die meisten sagen: <strong class="font-black">
								{view.reveal.top.join(' & ') || '–'}
							</strong>
						</p>
						<ul class="space-y-2">
							{#each view.reveal.votes as v (v.id)}
								<li class="flex items-center gap-3 text-xl">
									<span class="w-44 truncate">
										<span aria-hidden="true">{v.avatar}</span>
										{v.name}
									</span>
									<span
										class="h-6 rounded-full bg-tile-purple"
										style="width: {Math.max(0.5, v.votes * 3)}rem"
										aria-hidden="true"
									></span>
									<span class="tabular-nums">{v.votes}</span>
								</li>
							{/each}
						</ul>
					</div>
				{:else}
					<p class="flex grow items-center justify-center card text-3xl text-muted">
						👉 Stimmt am Handy ab!
					</p>
				{/if}

				<div class="flex items-center gap-3 text-xl">
					{#if view.phase === 'question'}
						<span class="text-muted">{answered} von {view.players.length} haben geantwortet</span>
					{/if}
					<span class="grow"></span>
					<button
						class="min-h-14 rounded-full bg-accent px-8 text-xl font-bold text-on-accent"
						onclick={next}
					>
						{view.phase === 'question'
							? 'Auflösen'
							: view.round < view.rounds
								? 'Nächste Frage'
								: 'Zur Siegerehrung'}
					</button>
				</div>
			</section>
			<aside class="flex min-h-0 flex-col gap-2 card" aria-labelledby="score-heading">
				<h2 id="score-heading" class="text-xl font-bold">Punkte</h2>
				<ol class="space-y-2 overflow-y-auto" data-testid="party-scores">
					{#each board as p (p.id)}
						<li class="flex items-center gap-2 text-lg">
							<span aria-hidden="true">{p.avatar}</span>
							<span class="grow truncate">{p.name}</span>
							{#if view.phase === 'question'}
								<span aria-label={p.answered ? 'hat geantwortet' : 'denkt noch'}>
									{p.answered ? '✅' : '💭'}
								</span>
							{:else if p.gained}
								<span class="text-star">+{p.gained}</span>
							{/if}
							<span class="font-bold tabular-nums">{fmt.format(p.score)}</span>
						</li>
					{/each}
				</ol>
			</aside>
		</div>
	{/if}
</div>
