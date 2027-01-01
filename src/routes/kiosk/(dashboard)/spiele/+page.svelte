<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import {
		ANSWER_MARKS,
		GAMES,
		GAME_KINDS,
		ROUND_CHOICES,
		ranking,
		type GameKind
	} from '#lib/spieleabend.js';
	import {
		connectRoom,
		secondsLeft,
		sendMove,
		timeLeftShare,
		type RoomView
	} from '#lib/spieleabend-client.js';
	import { PartySound } from '#lib/party-sound.js';
	import { announce, stopAnnouncer } from '#lib/party-voice.js';
	import Backdrop from '#lib/components/party/Backdrop.svelte';
	import TimerRing from '#lib/components/party/TimerRing.svelte';
	import Confetti from '#lib/components/party/Confetti.svelte';
	import Reactions from '#lib/components/party/Reactions.svelte';
	import Buzzers from '#lib/components/party/Buzzers.svelte';
	import Host from '#lib/components/party/Host.svelte';
	import Figure from '#lib/components/party/Figure.svelte';
	import Podium from '#lib/components/party/Podium.svelte';
	import EstimateLine from '#lib/components/party/EstimateLine.svelte';
	import Sketch from '#lib/components/party/Sketch.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let view = $state<RoomView | null>(null);
	let offset = $state(0);
	let now = $state(Date.now());
	let problem = $state('');
	let game = $state<GameKind>('quiz');
	let rounds = $state(5);
	let kids = $state(false);
	let soundOn = $state(true);
	let voiceOn = $state(true);
	let confetti = $state(0);
	let confettiPower = $state(1);
	let talking = $state(false);
	const sound = new PartySound();
	const burst = (power: number) =>
		untrack(() => {
			confettiPower = power;
			confetti++;
		});

	$effect(() => {
		soundOn = localStorage.getItem('famhub-party-sound') !== 'aus';
		voiceOn = localStorage.getItem('famhub-party-voice') !== 'aus';
		sound.setMuted(!soundOn);
		const unlock = () => sound.ensure();
		window.addEventListener('pointerdown', unlock);
		window.addEventListener('keydown', unlock);
		const stop = connectRoom(
			data.code,
			(v, o) => {
				view = v;
				offset = o;
				if (v.phase !== 'lobby') problem = '';
			},
			() => void goto('/kiosk')
		);
		const tick = setInterval(() => (now = Date.now()), 200);
		return () => {
			stop();
			clearInterval(tick);
			window.removeEventListener('pointerdown', unlock);
			window.removeEventListener('keydown', unlock);
			stopAnnouncer();
			sound.dispose();
		};
	});

	const phase = $derived(view?.phase ?? 'lobby');
	const left = $derived(secondsLeft(view?.deadline ?? null, offset, now));
	const share = $derived(timeLeftShare(view?.deadline ?? null, view?.duration ?? 0, offset, now));
	const board = $derived(ranking(view?.players ?? []));
	// Pulte bleiben in Beitrittsreihenfolge stehen, der Platz steht dabei
	const pulte = $derived(
		(view?.players ?? []).map((p) => ({ ...p, place: board.find((b) => b.id === p.id)?.place }))
	);
	const welcome = $derived.by(() => {
		const list = view?.players ?? [];
		if (!list.length)
			return 'Hallo, ich bin Rico! Scannt den QR-Code mit dem Handy – dann seid ihr dabei.';
		const last = list[list.length - 1];
		return list.length === 1
			? `Hallo ${last.name}! Wer spielt noch mit?`
			: `Willkommen, ${last.name}! ${list.length} Leute sind dabei.`;
	});
	const quizReveal = $derived(view?.reveal?.kind === 'quiz' ? view.reveal : null);
	const waiting = $derived(view?.players.filter((p) => !p.drawer) ?? []);
	const answered = $derived(waiting.filter((p) => p.answered).length);
	const mood = $derived(
		phase === 'podium'
			? 'podium'
			: phase === 'reveal'
				? 'reveal'
				: phase === 'lobby'
					? 'lobby'
					: 'play'
	);

	// --- Sound & Moderator: reagieren auf Änderungen des Spielstands ---
	let lastPhase = '';
	let lastPlayers = -1;
	let lastAnswered = 0;
	let lastLeft = 0;
	let lastSay = 0;
	$effect(() => {
		if (!view) return;
		const p = view.phase;
		const kind = view.question?.kind;
		if (p !== lastPhase) {
			if (p === 'intro') sound.play('whoosh');
			if (p === 'question') sound.play('start');
			if (p === 'reveal') {
				sound.play('reveal');
				const rev = view.reveal;
				if (rev?.kind === 'quiz' && view.players.length > 1) {
					const right = rev.counts[rev.answer];
					if (right === view.players.length) {
						burst(0.6);
					}
				}
				if (rev?.kind === 'schaetzen' && rev.guesses.some((g) => g.value === rev.answer)) {
					burst(0.8);
				}
			}
			sound.setMusic(
				p === 'lobby'
					? 'lobby'
					: p === 'question'
						? kind === 'kritzeln'
							? 'sketch'
							: 'tension'
						: p === 'podium'
							? null
							: 'lobby'
			);
			lastPhase = p;
			lastAnswered = 0;
		}
		if (p === 'lobby' && lastPlayers >= 0 && view.players.length > lastPlayers) sound.play('join');
		lastPlayers = view.players.length;
		if (p === 'question' && answered > lastAnswered)
			sound.play(kind === 'kritzeln' ? 'correct' : 'lock');
		lastAnswered = answered;
		const say = view.say;
		if (say && say.id !== lastSay) {
			lastSay = say.id;
			if (voiceOn) {
				void announce(say.text, {
					start: () => {
						talking = true;
						sound.duck(true);
					},
					end: () => {
						talking = false;
						sound.duck(false);
					}
				});
			}
		}
	});
	$effect(() => {
		if (phase === 'question' && left !== lastLeft && left > 0 && left <= 5) sound.play('tick');
		if (phase === 'question' && left === 0 && lastLeft === 1) sound.play('tock');
		lastLeft = left;
	});

	function podiumStage(step: number) {
		if (step < 2) sound.play('pop');
		if (step === 2) sound.play('drumroll');
		if (step === 3) {
			sound.play('fanfare');
			burst(1.4);
		}
	}

	function toggleSound() {
		soundOn = !soundOn;
		sound.setMuted(!soundOn);
		localStorage.setItem('famhub-party-sound', soundOn ? 'an' : 'aus');
	}
	function toggleVoice() {
		voiceOn = !voiceOn;
		if (!voiceOn) stopAnnouncer();
		localStorage.setItem('famhub-party-voice', voiceOn ? 'an' : 'aus');
	}

	async function move(body: Record<string, unknown>) {
		sound.ensure();
		problem = '';
		const res = await sendMove(data.code, body);
		if (!res.ok) problem = res.error ?? '';
	}
	const start = () => move({ type: 'start', game, rounds, level: kids ? 'kinder' : 'alle' });
	const next = () => move({ type: 'next' });
	const end = () => move({ type: 'end' });
	const TILE: Record<GameKind, string> = {
		quiz: 'bg-tile-blue',
		schaetzen: 'bg-tile-orange',
		wer: 'bg-tile-purple',
		kritzeln: 'bg-tile-green'
	};
	const nextLabel = $derived(
		phase === 'intro'
			? 'Los!'
			: phase === 'question'
				? 'Auflösen'
				: (view?.round ?? 0) < (view?.rounds ?? 0)
					? 'Nächste Frage'
					: 'Zur Siegerehrung'
	);
</script>

<svelte:head><title>Spieleabend · FamHub</title></svelte:head>

<div class="fixed inset-0 z-40 flex flex-col overflow-hidden text-white" data-testid="party-host">
	<Backdrop {mood} />
	<Confetti fire={confetti} power={confettiPower} />
	<Reactions reactions={view?.reactions ?? []} onnew={() => sound.play('pop')} />

	<header class="relative z-10 flex items-center gap-4 px-6 pt-4">
		<h1 class="logo text-4xl font-black tracking-tight">
			<span aria-hidden="true">🎲</span>
			<span
				class="bg-linear-to-r from-[#ffe17a] via-[#ff9db5] to-[#8fc2ff] bg-clip-text text-transparent"
			>
				Spieleabend
			</span>
		</h1>
		{#if view && phase !== 'lobby' && phase !== 'podium' && view.game}
			<p class="rounded-full bg-[#07050f]/70 px-4 py-1 text-xl">
				{GAMES[view.game].icon}
				{GAMES[view.game].title} · {view.game === 'kritzeln' ? 'Runde' : 'Frage'}
				{Math.min(view.round, view.rounds)} von {view.rounds}
			</p>
		{/if}
		<span class="grow"></span>
		<button
			class="min-h-12 rounded-full bg-[#07050f]/70 px-4 text-lg"
			aria-pressed={soundOn}
			onclick={toggleSound}
		>
			{soundOn ? '🔊' : '🔇'} Musik
		</button>
		<button
			class="min-h-12 rounded-full bg-[#07050f]/70 px-4 text-lg"
			aria-pressed={voiceOn}
			onclick={toggleVoice}
		>
			{voiceOn ? '🎙️' : '🤐'} Moderator
		</button>
		<button class="min-h-12 rounded-full bg-[#07050f]/70 px-5 text-lg" onclick={end}>
			Spieleabend beenden
		</button>
	</header>

	{#if problem}
		<p
			class="relative z-10 mx-6 mt-2 rounded-2xl bg-[#3a0d16] px-4 py-2 text-lg text-white"
			role="alert"
		>
			{problem}
		</p>
	{/if}

	<div class="relative z-10 flex min-h-0 grow flex-col gap-4 p-6 pt-4">
		{#if !view || phase === 'lobby'}
			<div class="grid min-h-0 grow grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-5">
				<section
					class="glass flex flex-col items-center justify-center gap-3 rounded-[2rem] p-5"
					aria-labelledby="join-heading"
				>
					<Host text={welcome} mood="wave" {talking} size={150} />
					<h2 id="join-heading" class="text-xl font-bold">📱 Mit dem Handy mitspielen</h2>
					<div class="qr w-52 rounded-3xl bg-white p-3" aria-hidden="true">
						<!-- eslint-disable-next-line svelte/no-at-html-tags -- QR-Code als SVG vom eigenen Server -->
						{@html data.qr}
					</div>
					<p class="text-lg text-white/85">
						oder <strong class="text-white">{data.host}/spiel</strong> öffnen
					</p>
					<p class="sr-only">Code <span data-testid="party-code">{data.code}</span></p>
					<p class="flex gap-2" aria-hidden="true">
						{#each data.code.split('') as letter, i (i)}
							<span
								class="letter flex h-16 w-14 items-center justify-center rounded-2xl bg-white font-mono text-4xl font-black text-[#1d1a2b] shadow-xl"
								style="animation-delay: {i * 120}ms"
							>
								{letter}
							</span>
						{/each}
					</p>
				</section>
				<section
					class="glass flex min-h-0 flex-col gap-3 rounded-[2rem] p-5"
					aria-labelledby="players-heading"
				>
					<h2 id="players-heading" class="text-2xl font-bold">
						Dabei ({view?.players.length ?? 0})
					</h2>
					{#if view?.players.length}
						<div class="pt-4">
							<Buzzers
								players={pulte}
								phase="lobby"
								testid="party-players"
								size={96}
								onkick={(id) => move({ type: 'kick', playerId: id })}
							/>
						</div>
					{:else}
						<p class="wait text-xl text-white/85">
							Noch niemand – QR-Code mit der Handykamera scannen.
						</p>
					{/if}
					<div class="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Spiel">
						{#each GAME_KINDS as k (k)}
							<button
								role="radio"
								aria-checked={game === k}
								class="tile flex items-center gap-3 rounded-3xl p-3 text-left transition-transform {TILE[
									k
								]} {game === k ? 'scale-[1.03] ring-4 ring-white' : 'opacity-75'}"
								onclick={() => (game = k)}
							>
								<span class="text-4xl" aria-hidden="true">{GAMES[k].icon}</span>
								<span class="flex flex-col">
									<span class="text-xl font-black">{GAMES[k].title}</span>
									<span class="text-sm leading-snug">{GAMES[k].hint}</span>
								</span>
							</button>
						{/each}
					</div>
					<div class="flex flex-wrap items-center gap-3 text-lg">
						<span>Runden:</span>
						{#each ROUND_CHOICES as r (r)}
							<button
								class="min-h-12 min-w-12 rounded-full px-4 font-bold {rounds === r
									? 'bg-white text-[#1d1a2b]'
									: 'bg-[#07050f]/70'}"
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
						class="go mt-auto min-h-16 rounded-full bg-linear-to-r from-[#ffe17a] to-[#ff9db5] text-2xl font-black text-[#1d1a2b] shadow-[0_0_40px_rgb(255_157_181/0.5)] disabled:opacity-50 disabled:shadow-none"
						disabled={!view?.players.length}
						onclick={start}
					>
						Spiel starten
					</button>
				</section>
			</div>
		{:else if phase === 'podium'}
			<section class="flex grow flex-col items-center gap-4" aria-labelledby="podium-heading">
				<Podium {board} awards={view.awards} onstage={podiumStage} />
				<button
					class="go min-h-14 rounded-full bg-linear-to-r from-[#ffe17a] to-[#ff9db5] px-10 text-xl font-black text-[#1d1a2b]"
					onclick={next}
				>
					Nochmal spielen
				</button>
			</section>
		{:else if phase === 'intro' && view.question}
			<section
				class="intro flex min-h-0 grow flex-col items-center justify-center gap-4 text-center"
				aria-labelledby="question-heading"
			>
				<p class="badge rounded-full bg-white px-6 py-2 text-2xl font-black text-[#1d1a2b]">
					{view.round === view.rounds ? 'Letzte Runde!' : `Runde ${view.round} von ${view.rounds}`}
				</p>
				{#if view.drawer}
					<span class="spin" aria-hidden="true">
						<Figure figure={view.drawer.avatar} mood="cheer" size={200} />
					</span>
					<h2
						id="question-heading"
						class="zoom text-6xl font-black drop-shadow-xl"
						data-testid="party-question"
					>
						{view.drawer.name} malt!
					</h2>
					<p class="text-3xl text-white/90">Alle anderen raten am Handy ✏️</p>
				{:else}
					<span class="spin text-8xl" aria-hidden="true">
						{view.game ? GAMES[view.game].icon : '❓'}
					</span>
					<h2
						id="question-heading"
						class="zoom max-w-5xl text-5xl leading-tight font-black drop-shadow-xl"
						data-testid="party-question"
					>
						{view.question.text}
					</h2>
				{/if}
				<div class="h-3 w-96 overflow-hidden rounded-full bg-white/20" aria-hidden="true">
					<div
						class="h-full rounded-full bg-[#ffe17a] transition-[width] duration-200"
						style="width: {share * 100}%"
					></div>
				</div>
				<button class="min-h-12 rounded-full bg-[#07050f]/70 px-6 text-lg" onclick={next}>
					Los!
				</button>
			</section>
			<div class="flex items-end gap-4">
				<div class="max-w-[36rem] shrink-0">
					<Host {talking} size={170} text={view.say?.text ?? null} />
				</div>
				<div class="min-w-0 grow">
					<Buzzers players={pulte} phase="intro" />
				</div>
			</div>
		{:else if view.question}
			<div class="flex min-h-0 grow flex-col gap-3">
				<section class="flex min-h-0 grow flex-col gap-3" aria-labelledby="question-heading">
					<div class="glass flex min-h-24 items-center gap-4 rounded-[2rem] px-5 py-3">
						<h2
							id="question-heading"
							class="grow text-3xl leading-tight font-black"
							data-testid="party-question"
						>
							{view.question.text}
						</h2>
						{#if phase === 'question'}
							<TimerRing {left} fraction={share} size={84} />
						{/if}
					</div>

					{#if view.question.kind === 'quiz'}
						<ul class="grid grow grid-cols-2 gap-4">
							{#each view.question.options as option, i (i)}
								<li
									class="answer flex flex-col items-center justify-center gap-2 rounded-[2rem] p-4 text-center text-3xl font-bold shadow-xl {quizReveal &&
									quizReveal.answer !== i
										? 'wrong bg-[#2a2540] text-white/85'
										: `tile ${ANSWER_MARKS[i].color}`} {quizReveal?.answer === i
										? 'right ring-8 ring-white'
										: ''}"
									style="animation-delay: {i * 110}ms"
									data-correct={quizReveal?.answer === i ? 'ja' : undefined}
								>
									<span class="shape text-5xl" aria-label={ANSWER_MARKS[i].label}>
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
						{#if quizReveal?.fastest}
							<p
								class="pop self-center rounded-full bg-[#ffe17a] px-5 py-1 text-xl font-black text-[#1d1a2b]"
							>
								⚡ Am schnellsten: {quizReveal.fastest.name} ({(quizReveal.fastest.ms / 1000)
									.toFixed(1)
									.replace('.', ',')} s)
							</p>
						{/if}
					{:else if view.question.kind === 'schaetzen'}
						{#if phase === 'reveal' && view.reveal?.kind === 'schaetzen'}
							<EstimateLine
								answer={view.reveal.answer}
								unit={view.question.unit}
								guesses={view.reveal.guesses}
							/>
						{:else}
							<div
								class="glass flex grow flex-col items-center justify-center gap-4 rounded-[2rem]"
							>
								<span class="pulse text-9xl" aria-hidden="true">🎯</span>
								<p class="text-4xl font-black">Schätzt am Handy!</p>
								<p class="text-2xl text-white/85">Antwort in {view.question.unit}</p>
							</div>
						{/if}
					{:else if view.question.kind === 'wer'}
						{#if phase === 'reveal' && view.reveal?.kind === 'wer'}
							<div
								class="glass flex grow flex-col gap-3 rounded-[2rem] p-5"
								data-testid="party-reveal"
							>
								<p class="text-3xl">
									Die meisten sagen: <strong class="font-black text-[#ffe17a]">
										{view.reveal.top.join(' & ') || '–'}
									</strong>
								</p>
								<ul class="flex grow items-end justify-center gap-6">
									{#each view.reveal.votes as v, i (v.id)}
										<li class="flex flex-col items-center gap-2">
											{#if view.reveal.top.includes(v.name)}
												<span class="crown text-5xl" aria-hidden="true">👑</span>
											{/if}
											<Figure
												figure={v.avatar}
												mood={view.reveal.top.includes(v.name) ? 'cheer' : 'idle'}
												size={110}
												seed={i}
											/>
											<span
												class="bar w-20 rounded-t-2xl bg-linear-to-t from-[#8e5be8] to-[#ff9db5]"
												style="height: {Math.max(0.5, v.votes * 2)}rem; animation-delay: {i *
													120}ms"
												aria-hidden="true"
											></span>
											<span class="text-xl font-bold">{v.name}</span>
											<span class="text-2xl font-black tabular-nums">{v.votes}</span>
										</li>
									{/each}
								</ul>
							</div>
						{:else}
							<div
								class="glass flex grow flex-col items-center justify-center gap-6 rounded-[2rem]"
							>
								<span class="pulse text-8xl" aria-hidden="true">👉</span>
								<p class="text-4xl font-black">Stimmt am Handy ab!</p>
							</div>
						{/if}
					{:else}
						<div class="flex min-h-0 grow gap-4">
							<div class="flex min-h-0 items-center justify-center">
								<Sketch strokes={view.drawing ?? []} />
							</div>
							<div class="glass flex min-w-0 grow flex-col gap-3 rounded-[2rem] p-4">
								{#if phase === 'reveal' && view.reveal?.kind === 'kritzeln'}
									<p class="text-xl text-white/85">Gesucht war</p>
									<p class="word text-5xl font-black text-[#ffe17a]" data-testid="party-reveal">
										{view.reveal.word}
									</p>
									<p class="text-lg">
										{view.reveal.drawer} bekommt +{view.reveal.drawerPoints}
									</p>
									<ol class="space-y-1 text-xl">
										{#each view.reveal.guessed as g, i (i)}
											<li>
												<span class="inline-flex items-center gap-2">
													{i + 1}.
													<Figure figure={g.avatar} crop="head" size={30} />
													{g.name} +{g.points}
												</span>
											</li>
										{:else}
											<li class="text-white/85">Niemand hat es erraten 🙈</li>
										{/each}
									</ol>
								{:else}
									<p class="text-lg text-white/85">Gesucht:</p>
									<p class="font-mono text-4xl font-black tracking-widest" data-testid="party-hint">
										{view.hint}
									</p>
									<p class="text-lg text-white/85">Falsche Tipps:</p>
									<ul
										class="flex min-h-0 grow flex-col-reverse gap-2 overflow-hidden"
										aria-live="polite"
									>
										{#each [...view.feed].reverse() as f (f.id)}
											<li
												class="bubble self-start rounded-2xl bg-white px-3 py-1 text-xl font-bold text-[#1d1a2b]"
											>
												<span class="inline-flex items-center gap-2">
													<Figure figure={f.avatar} crop="head" size={28} />
													{f.text === null ? `${f.name} ist ganz nah dran! 🔥` : `„${f.text}“`}
												</span>
											</li>
										{/each}
									</ul>
								{/if}
							</div>
						</div>
					{/if}
				</section>
				<div class="flex items-end gap-4">
					<div class="flex min-w-0 shrink-0 items-end">
						<Host
							{talking}
							size={150}
							mood={phase === 'reveal' ? 'happy' : 'idle'}
							text={phase === 'reveal' && pulte.length <= 6 ? (view.say?.text ?? null) : null}
						/>
					</div>
					<div class="min-w-0 grow">
						<Buzzers players={pulte} {phase} />
					</div>
					<div class="flex shrink-0 flex-col items-end gap-2 pb-2 text-lg">
						{#if phase === 'question'}
							<span class="rounded-full bg-[#07050f]/70 px-4 py-1">
								{answered} von {waiting.length}
								{view.question.kind === 'kritzeln' ? 'haben es erraten' : 'haben geantwortet'}
							</span>
						{/if}
						<button
							class="go min-h-14 rounded-full bg-linear-to-r from-[#ffe17a] to-[#ff9db5] px-8 text-xl font-black whitespace-nowrap text-[#1d1a2b]"
							onclick={next}
						>
							{nextLabel}
						</button>
					</div>
				</div>
				<p class="sr-only" aria-live="polite">{phase === 'reveal' ? (view.say?.text ?? '') : ''}</p>
			</div>
		{/if}
	</div>
</div>

<style>
	.glass {
		background: rgb(14 10 32 / 0.78);
		box-shadow:
			0 20px 60px rgb(0 0 0 / 0.45),
			inset 0 1px 0 rgb(255 255 255 / 0.12);
	}
	.logo {
		animation: wobble 4s ease-in-out infinite;
	}
	.letter {
		animation: drop 0.7s cubic-bezier(0.3, 1.6, 0.5, 1) both;
	}
	.qr {
		animation: glow 2.4s ease-in-out infinite alternate;
	}
	.joined {
		animation: pop 0.55s cubic-bezier(0.2, 1.7, 0.4, 1) both;
	}
	.bob {
		display: inline-block;
		animation: bob 1.6s ease-in-out infinite;
	}
	.wait {
		animation: breathe 2s ease-in-out infinite;
	}
	.go:not(:disabled) {
		animation: shine 1.6s ease-in-out infinite alternate;
	}
	.intro .badge {
		animation: pop 0.5s cubic-bezier(0.2, 1.7, 0.4, 1) both;
	}
	.zoom {
		animation: zoom 0.8s cubic-bezier(0.2, 1.4, 0.4, 1) 0.15s both;
	}
	.spin {
		animation: spin-in 0.9s cubic-bezier(0.2, 1.4, 0.4, 1) both;
	}
	.answer {
		animation: slide 0.5s cubic-bezier(0.2, 1.5, 0.4, 1) both;
		transition:
			transform 0.5s,
			filter 0.5s;
	}
	.answer .shape {
		display: inline-block;
		animation: spin-in 0.8s ease-out both;
	}
	.right {
		animation: winner 0.8s cubic-bezier(0.2, 1.6, 0.4, 1) both;
		transform: scale(1.04);
	}
	.wrong {
		transform: scale(0.94);
	}
	.pop {
		animation: pop 0.6s cubic-bezier(0.2, 1.7, 0.4, 1) both;
	}
	.pulse {
		animation: breathe 1.2s ease-in-out infinite;
	}
	.crown {
		animation: spin-in 0.8s cubic-bezier(0.3, 1.6, 0.5, 1) 0.8s both;
	}
	.bar {
		animation: grow 0.9s cubic-bezier(0.2, 1.3, 0.4, 1) both;
		transform-origin: bottom;
	}
	.word {
		animation: zoom 0.7s cubic-bezier(0.2, 1.6, 0.4, 1) both;
	}
	.bubble {
		animation: pop 0.4s cubic-bezier(0.2, 1.7, 0.4, 1) both;
	}
	.locked {
		display: inline-block;
		animation: pop 0.45s cubic-bezier(0.2, 1.8, 0.4, 1) both;
	}
	.ticker {
		animation: slide 0.5s ease-out both;
	}
	@keyframes shine {
		from {
			box-shadow: 0 0 16px rgb(255 157 181 / 0.35);
		}
		to {
			box-shadow: 0 0 48px rgb(255 225 122 / 0.85);
		}
	}
	@keyframes wobble {
		0%,
		100% {
			transform: rotate(-1.5deg);
		}
		50% {
			transform: rotate(1.5deg) scale(1.03);
		}
	}
	@keyframes drop {
		from {
			transform: translateY(-120px) rotate(-20deg);
			opacity: 0;
		}
		to {
			transform: none;
			opacity: 1;
		}
	}
	@keyframes glow {
		from {
			box-shadow: 0 0 20px rgb(143 194 255 / 0.5);
		}
		to {
			box-shadow: 0 0 60px rgb(255 157 181 / 0.8);
		}
	}
	@keyframes pop {
		from {
			transform: scale(0.2);
			opacity: 0;
		}
		to {
			transform: scale(1);
			opacity: 1;
		}
	}
	@keyframes bob {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(-8px) rotate(6deg);
		}
	}
	@keyframes breathe {
		0%,
		100% {
			transform: scale(1);
		}
		50% {
			transform: scale(1.04);
		}
	}
	@keyframes zoom {
		from {
			transform: scale(2.2);
			opacity: 0;
			filter: blur(8px);
		}
		to {
			transform: scale(1);
			opacity: 1;
			filter: none;
		}
	}
	@keyframes spin-in {
		from {
			transform: rotate(-200deg) scale(0);
		}
		to {
			transform: rotate(0) scale(1);
		}
	}
	@keyframes slide {
		from {
			transform: translateY(60px) scale(0.9);
			opacity: 0;
		}
		to {
			transform: none;
			opacity: 1;
		}
	}
	@keyframes winner {
		0% {
			transform: scale(1);
		}
		40% {
			transform: scale(1.12) rotate(-2deg);
		}
		70% {
			transform: scale(1.02) rotate(1deg);
		}
		100% {
			transform: scale(1.04);
		}
	}
	@keyframes grow {
		from {
			transform: scaleY(0);
		}
		to {
			transform: scaleY(1);
		}
	}
</style>
