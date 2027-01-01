<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import Backdrop from '#lib/components/party/Backdrop.svelte';
	import TimerRing from '#lib/components/party/TimerRing.svelte';
	import CountUp from '#lib/components/party/CountUp.svelte';
	import DrawPad from '#lib/components/party/DrawPad.svelte';
	import Figure from '#lib/components/party/Figure.svelte';
	import { figureById } from '#lib/party-figures.js';
	import {
		ANSWER_MARKS,
		GAMES,
		GAME_KINDS,
		REACTIONS,
		ROUND_CHOICES,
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
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let view = $state<RoomView | null>(null);
	let offset = $state(0);
	let gone = $state(false);
	let now = $state(Date.now());
	let problem = $state('');
	let busy = $state(false);
	let estimate = $state('');
	let guess = $state('');
	let guessNote = $state<{ text: string; kind: 'knapp' | 'falsch' } | null>(null);
	let avatar = $state('');
	let name = $state('');
	let game = $state<GameKind>('quiz');
	let rounds = $state(5);
	let kids = $state(false);
	let beep = $state(true);
	let lastPlace = 0;
	let placeDelta = $state(0);
	let sent = $state('');
	const sound = new PartySound();

	$effect(() => {
		name ||= data.suggestedName;
		avatar ||= data.avatars.find((a) => !data.taken.includes(a)) ?? data.avatars[0];
		beep = localStorage.getItem('famhub-party-beep') !== 'aus';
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
			sound.dispose();
		};
	});

	const me = $derived(view?.me ?? null);
	const phase = $derived(view?.phase ?? 'lobby');
	const left = $derived(secondsLeft(view?.deadline ?? null, offset, now));
	const share = $derived(timeLeftShare(view?.deadline ?? null, view?.duration ?? 0, offset, now));
	const leaderName = $derived(view?.players.find((p) => p.leader)?.name ?? '');
	const myPlace = $derived.by(() => {
		if (!view || !me) return 0;
		return view.players.filter((p) => p.score > me.score).length + 1;
	});
	const myAwards = $derived(view?.awards.filter((a) => a.name === me?.name) ?? []);

	// Rückmeldung bei der Auflösung: Ton, Vibration, Platzwechsel
	let seenPhase = '';
	$effect(() => {
		if (!view || !me) return;
		if (view.phase === seenPhase) return;
		seenPhase = view.phase;
		if (view.phase === 'question' || view.phase === 'intro') {
			guessNote = null;
			sent = '';
		}
		if (view.phase === 'reveal') {
			const good = me.gained > 0;
			buzz(good ? [60, 50, 60, 50, 120] : me.answer === null ? [0] : [250]);
			if (beep) sound.play(good ? 'correct' : me.answer === null ? 'pop' : 'wrong');
			placeDelta = lastPlace ? lastPlace - myPlace : 0;
			lastPlace = myPlace;
		}
		if (view.phase === 'podium' && beep && myPlace === 1) sound.play('fanfare');
	});

	function buzz(pattern: number[]) {
		if ('vibrate' in navigator) navigator.vibrate(pattern);
	}

	async function move(body: Record<string, unknown>) {
		if (busy) return null;
		busy = true;
		problem = '';
		const res = await sendMove(data.code, body);
		busy = false;
		if (!res.ok) problem = res.error ?? '';
		if (res.ok && body.type === 'leave') gone = true;
		return res;
	}

	function answer(value: number | string, label: string) {
		buzz([30]);
		if (beep) sound.play('lock');
		sent = label;
		void move({ type: 'answer', value });
	}

	async function submitGuess(e: SubmitEvent) {
		e.preventDefault();
		const text = guess.trim();
		if (!text) return;
		const res = await move({ type: 'guess', text });
		if (!res?.ok) return;
		guess = '';
		if (res.result === 'richtig') {
			buzz([60, 40, 60]);
			if (beep) sound.play('correct');
			guessNote = null;
		} else if (res.result === 'knapp') {
			buzz([40]);
			if (beep) sound.play('near');
			guessNote = { text: `„${text}“ ist ganz knapp daneben!`, kind: 'knapp' };
		} else {
			buzz([120]);
			guessNote = { text: `„${text}“ ist es nicht.`, kind: 'falsch' };
		}
	}

	// Malen: nicht auf die Antwort warten, einfach schicken
	function ink(body: Record<string, unknown>) {
		void sendMove(data.code, body);
	}

	let lastReact = 0;
	function react(emoji: string) {
		if (Date.now() - lastReact < 500) return;
		lastReact = Date.now();
		buzz([15]);
		void sendMove(data.code, { type: 'react', emoji });
	}

	function toggleBeep() {
		beep = !beep;
		localStorage.setItem('famhub-party-beep', beep ? 'an' : 'aus');
		if (beep) sound.play('pop');
	}
</script>

<svelte:head>
	<title>Spieleabend {data.code}</title>
	<meta name="robots" content="noindex" />
	<meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no" />
</svelte:head>

<div class="fixed inset-0 z-0" aria-hidden="true">
	<Backdrop mood={phase === 'reveal' ? 'reveal' : phase === 'podium' ? 'podium' : 'lobby'} />
</div>

<main class="relative z-10 mx-auto flex min-h-dvh max-w-md flex-col gap-4 p-4 text-white">
	<header class="flex items-center justify-between gap-2">
		<h1 class="text-2xl font-black">
			<span aria-hidden="true">🎲</span>
			<span
				class="bg-linear-to-r from-[#ffe17a] via-[#ff9db5] to-[#8fc2ff] bg-clip-text text-transparent"
			>
				Spieleabend
			</span>
		</h1>
		<span class="flex items-center gap-2">
			{#if joined}
				<button
					class="rounded-full bg-[#07050f]/70 px-3 py-1 text-sm"
					aria-pressed={beep}
					onclick={toggleBeep}
				>
					{beep ? '🔔 Töne' : '🔕 Töne'}
				</button>
			{/if}
			<span
				class="rounded-lg bg-white px-2 py-1 font-mono text-sm font-bold tracking-widest text-[#1d1a2b]"
			>
				{data.code}
			</span>
		</span>
	</header>

	{#if gone}
		<section class="glass space-y-2 rounded-3xl p-6 text-center" data-testid="party-gone">
			<p class="text-5xl" aria-hidden="true">👋</p>
			<h2 class="text-xl font-bold">Der Spieleabend ist vorbei</h2>
			<p class="text-white/85">
				Danke fürs Mitspielen! Für eine neue Runde einfach den QR-Code am Fernseher scannen.
			</p>
		</section>
	{:else if !joined}
		<form
			method="POST"
			action="?/join"
			class="glass space-y-4 rounded-3xl p-5"
			{@attach enhanced()}
		>
			<h2 class="text-xl font-black">Mitspielen</h2>
			<FormError {form} />
			<div>
				<label class="mb-1 block font-semibold" for="party-name">Dein Name</label>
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
				<legend class="mb-1 font-semibold">Deine Figur</legend>
				<div class="mb-2 flex items-end justify-center gap-3">
					{#key avatar}
						<span class="zoom"><Figure figure={avatar} mood="wave" size={150} /></span>
					{/key}
					<p class="mb-6 text-xl font-black">{figureById(avatar).name}</p>
				</div>
				<div class="grid grid-cols-4 gap-2">
					{#each data.avatars as a (a)}
						<label
							class="flex cursor-pointer flex-col items-center rounded-2xl p-1 transition-transform {avatar ===
							a
								? 'scale-105 bg-white text-[#1d1a2b] ring-4 ring-[#ffe17a]'
								: data.taken.includes(a)
									? 'bg-white/5 opacity-40'
									: 'bg-white/15'}"
						>
							<input
								class="sr-only"
								type="radio"
								name="avatar"
								value={a}
								disabled={data.taken.includes(a)}
								bind:group={avatar}
							/>
							<Figure figure={a} crop="head" size={56} />
							<span class="w-full truncate text-center text-[0.7rem] leading-tight font-bold">
								{figureById(a).name.split(' ')[0]}
							</span>
							<span class="sr-only">
								{figureById(a).name}{data.taken.includes(a) ? ' (schon vergeben)' : ''}
							</span>
						</label>
					{/each}
				</div>
			</fieldset>
			<button
				class="w-full rounded-full bg-linear-to-r from-[#ffe17a] to-[#ff9db5] py-3 text-xl font-black text-[#1d1a2b]"
			>
				Los geht’s!
			</button>
		</form>
	{:else if !view || !me}
		<p class="text-white/85" role="status">Verbinde …</p>
	{:else}
		<section class="glass flex items-center gap-3 rounded-3xl p-3" aria-label="Du">
			<Figure figure={me.avatar} crop="head" size={60} />
			<div class="flex-1">
				<p class="text-lg font-black" data-testid="party-me">{me.name}</p>
				<p class="text-sm text-white/85">
					<CountUp value={me.score} /> Punkte{me.leader ? ' · Spielleitung' : ''}{me.streak >= 2
						? ` · 🔥 ${me.streak} in Folge`
						: ''}
				</p>
			</div>
			{#if phase === 'question'}
				<TimerRing {left} fraction={share} size={64} />
			{/if}
		</section>

		{#if problem}<p class="rounded-2xl bg-[#3a0d16] px-4 py-2 text-white" role="alert">
				{problem}
			</p>{/if}

		{#if phase === 'lobby'}
			{#if me.leader}
				<section class="glass space-y-4 rounded-3xl p-4" data-testid="party-leader">
					<h2 class="text-lg font-black">Du leitest das Spiel 🎬</h2>
					<fieldset class="space-y-2">
						<legend class="mb-1 font-semibold">Spiel</legend>
						{#each GAME_KINDS as k (k)}
							<label
								class="flex cursor-pointer items-center gap-3 rounded-2xl p-3 transition-transform {game ===
								k
									? 'scale-[1.02] bg-white text-[#1d1a2b]'
									: 'bg-white/10'}"
							>
								<input class="sr-only" type="radio" name="game" value={k} bind:group={game} />
								<span class="text-2xl" aria-hidden="true">{GAMES[k].icon}</span>
								<span class="font-bold">{GAMES[k].title}</span>
							</label>
						{/each}
					</fieldset>
					<fieldset>
						<legend class="mb-1 font-semibold">Runden</legend>
						<div class="flex gap-2">
							{#each ROUND_CHOICES as r (r)}
								<label
									class="flex-1 cursor-pointer rounded-2xl p-2 text-center font-bold {rounds === r
										? 'bg-white text-[#1d1a2b]'
										: 'bg-white/10'}"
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
						class="w-full rounded-full bg-linear-to-r from-[#ffe17a] to-[#ff9db5] py-3 text-xl font-black text-[#1d1a2b]"
						disabled={busy}
						onclick={() => move({ type: 'start', game, rounds, level: kids ? 'kinder' : 'alle' })}
					>
						Spiel starten
					</button>
				</section>
			{:else}
				<section class="glass space-y-2 rounded-3xl p-6 text-center" role="status">
					<div class="flex justify-center">
						<Figure figure={me.avatar} mood="wave" size={160} />
					</div>
					<p class="text-xl font-black">Du bist dabei!</p>
					<p class="text-white/85">
						{leaderName ? `${leaderName} sucht das Spiel aus.` : 'Gleich geht’s los.'}
					</p>
					<p class="text-sm text-white/85">Schick schon mal Reaktionen auf den Fernseher 👇</p>
				</section>
			{/if}
		{:else if phase === 'intro' && view.question}
			<section class="glass zoom space-y-3 rounded-3xl p-6 text-center" role="status">
				<p class="text-lg font-bold text-[#ffe17a]">
					{view.round === view.rounds ? 'Letzte Runde!' : `Runde ${view.round} von ${view.rounds}`}
				</p>
				{#if me.drawer && me.word}
					<p class="text-white/85">Du malst! Dein Begriff:</p>
					<p class="text-4xl font-black" data-testid="party-word">{me.word}</p>
					<p class="text-sm text-white/85">Psst – nicht verraten, nicht schreiben. Nur malen!</p>
				{:else if view.drawer}
					<div class="flex justify-center">
						<Figure figure={view.drawer.avatar} mood="happy" size={130} />
					</div>
					<p class="text-xl font-black">{view.drawer.name} malt gleich.</p>
					<p class="text-white/85">Schau auf den Fernseher und tippe deine Tipps ein!</p>
				{:else}
					<p class="text-xl leading-snug font-black">{view.question.text}</p>
					<p class="pulse text-white/85">Finger bereit …</p>
				{/if}
			</section>
		{:else if phase === 'question' && view.question}
			{#if view.question.kind === 'kritzeln'}
				{#if me.drawer}
					<p class="rounded-2xl bg-white px-4 py-2 text-center text-xl font-black text-[#1d1a2b]">
						Male: {me.word}
					</p>
					<DrawPad strokes={view.drawing ?? []} send={ink} />
				{:else if me.answer !== null}
					<section
						class="win space-y-2 rounded-3xl p-6 text-center"
						role="status"
						data-testid="party-answered"
					>
						<p class="text-6xl" aria-hidden="true">🎉</p>
						<p class="text-2xl font-black">Richtig erraten!</p>
						<p>Jetzt schau zu, wie die anderen rätseln.</p>
					</section>
				{:else}
					<section class="glass space-y-3 rounded-3xl p-4">
						<p class="text-center text-white/85">{view.drawer?.name ?? 'Jemand'} malt …</p>
						<p
							class="text-center font-mono text-3xl font-black tracking-widest"
							data-testid="party-hint"
						>
							{view.hint}
						</p>
						<form class="flex gap-2" onsubmit={submitGuess}>
							<label class="sr-only" for="party-guess">Dein Tipp</label>
							<input
								class="input flex-1 text-xl"
								id="party-guess"
								bind:value={guess}
								maxlength="30"
								autocomplete="off"
								autocapitalize="off"
								enterkeyhint="send"
								placeholder="Was ist das?"
							/>
							<button
								class="rounded-2xl bg-[#ffe17a] px-4 text-lg font-black text-[#1d1a2b]"
								disabled={busy}
							>
								Raten
							</button>
						</form>
						{#if guessNote}
							<p
								class="shake rounded-2xl px-3 py-2 text-center font-bold {guessNote.kind === 'knapp'
									? 'bg-[#ffe17a] text-[#1d1a2b]'
									: 'bg-white/15'}"
								role="status"
							>
								{guessNote.kind === 'knapp' ? '🔥' : '🙅'}
								{guessNote.text}
							</p>
						{/if}
					</section>
				{/if}
			{:else if me.answer !== null}
				<section
					class="glass space-y-2 rounded-3xl p-6 text-center"
					role="status"
					data-testid="party-answered"
				>
					<div class="flex items-end justify-center gap-2">
						<Figure figure={me.avatar} mood="locked" size={120} />
						<span class="locked mb-4 text-5xl" aria-hidden="true">🔒</span>
					</div>
					<p class="text-xl font-black">Eingeloggt{sent ? `: ${sent}` : ''}</p>
					<p class="text-white/85">Schau auf den Fernseher – gleich kommt die Auflösung.</p>
				</section>
			{:else if view.question.kind === 'quiz'}
				<p class="text-lg leading-snug font-bold">{view.question.text}</p>
				<div class="grid flex-1 grid-cols-2 gap-3">
					{#each view.question.options as option, i (i)}
						<button
							class="press flex min-h-32 flex-col items-center justify-center gap-1 rounded-3xl p-3 text-lg font-black text-[#1d1a2b] shadow-xl {ANSWER_MARKS[
								i
							].color}"
							style="animation-delay: {i * 80}ms"
							disabled={busy}
							data-testid="party-option"
							onclick={() => answer(i, `${ANSWER_MARKS[i].shape} ${option}`)}
						>
							<span class="text-4xl" aria-hidden="true">{ANSWER_MARKS[i].shape}</span>
							{option}
						</button>
					{/each}
				</div>
			{:else if view.question.kind === 'schaetzen'}
				<form
					class="glass space-y-3 rounded-3xl p-4"
					onsubmit={(e) => {
						e.preventDefault();
						sent = estimate;
						void move({ type: 'answer', value: estimate });
					}}
				>
					<label class="block text-lg leading-snug font-bold" for="party-estimate">
						{view.question.text}
					</label>
					<div class="flex items-center gap-2">
						<input
							class="input flex-1 text-3xl font-black"
							id="party-estimate"
							inputmode="decimal"
							autocomplete="off"
							bind:value={estimate}
							required
						/>
						<span class="text-white/85">{view.question.unit}</span>
					</div>
					<button
						class="w-full rounded-full bg-linear-to-r from-[#ffe17a] to-[#ff9db5] py-3 text-xl font-black text-[#1d1a2b]"
						disabled={busy}
					>
						Schätzung abgeben
					</button>
				</form>
			{:else}
				<p class="text-lg leading-snug font-bold">{view.question.text}</p>
				<div class="grid grid-cols-2 gap-3">
					{#each view.players as p, i (p.id)}
						<button
							class="press flex min-h-24 flex-col items-center justify-center gap-1 rounded-3xl bg-white p-2 text-lg font-bold text-[#1d1a2b]"
							style="animation-delay: {i * 60}ms"
							disabled={busy}
							onclick={() => answer(p.id, p.name)}
						>
							<Figure figure={p.avatar} crop="head" size={54} />
							{p.name}
						</button>
					{/each}
				</div>
			{/if}
		{:else if phase === 'reveal'}
			<section
				class="space-y-2 rounded-3xl p-6 text-center {me.gained > 0
					? 'win'
					: me.answer === null && !me.drawer
						? 'glass'
						: 'lose shake'}"
				role="status"
				data-testid="party-result"
			>
				{#if me.gained > 0}
					<div class="flex justify-center">
						<Figure figure={me.avatar} mood="cheer" size={150} />
					</div>
					<p class="text-3xl font-black">{me.drawer ? 'Erkannt!' : 'Richtig!'}</p>
					<p class="text-4xl font-black">+<CountUp value={me.gained} /></p>
					{#if me.streak >= 2}<p class="text-lg font-bold">🔥 {me.streak} in Folge!</p>{/if}
				{:else if me.answer === null && !me.drawer}
					<div class="flex justify-center">
						<Figure figure={me.avatar} mood="think" size={130} />
					</div>
					<p class="text-xl font-black">Diesmal nicht geantwortet</p>
				{:else}
					<div class="flex justify-center"><Figure figure={me.avatar} mood="sad" size={130} /></div>
					<p class="text-xl font-black">Diesmal leider nichts</p>
				{/if}
				<p class="text-lg">
					Platz {myPlace} von {view.players.length}{placeDelta > 0
						? ` · ⬆️ ${placeDelta}`
						: placeDelta < 0
							? ` · ⬇️ ${-placeDelta}`
							: ''}
				</p>
			</section>
		{:else if phase === 'podium'}
			<section
				class="glass space-y-2 rounded-3xl p-6 text-center"
				role="status"
				data-testid="party-podium"
			>
				<div class="flex items-end justify-center gap-1">
					<Figure figure={me.avatar} mood={myPlace === 1 ? 'cheer' : 'happy'} size={150} />
					<p class="medal mb-6 text-6xl" aria-hidden="true">
						{myPlace === 1 ? '🏆' : myPlace === 2 ? '🥈' : myPlace === 3 ? '🥉' : '🎈'}
					</p>
				</div>
				<p class="text-3xl font-black">Platz {myPlace}</p>
				<p class="text-white/85"><CountUp value={me.score} /> Punkte – super gespielt!</p>
				{#each myAwards as a (a.title)}
					<p class="rounded-2xl bg-white/15 px-3 py-2">
						<span aria-hidden="true">{a.icon}</span> <strong>{a.title}</strong> – {a.detail}
					</p>
				{/each}
			</section>
		{/if}

		{#if me.leader && (phase === 'intro' || phase === 'question' || phase === 'reveal' || phase === 'podium')}
			<button
				class="w-full rounded-full bg-[#07050f]/75 py-3 font-bold"
				disabled={busy}
				onclick={() => move({ type: 'next' })}
			>
				{phase === 'intro'
					? 'Los!'
					: phase === 'question'
						? 'Auflösen'
						: phase === 'reveal'
							? view.round < view.rounds
								? 'Nächste Frage'
								: 'Zur Siegerehrung'
							: 'Neues Spiel aussuchen'}
			</button>
		{/if}

		{#if !(phase === 'question' && me.drawer)}
			<div
				class="mt-auto grid grid-cols-8 gap-1"
				role="group"
				aria-label="Reaktionen an den Fernseher"
			>
				{#each REACTIONS as emoji (emoji)}
					<button
						class="react aspect-square rounded-2xl bg-[#07050f]/60 text-2xl"
						aria-label="Reaktion {emoji}"
						onclick={() => react(emoji)}
					>
						{emoji}
					</button>
				{/each}
			</div>
		{/if}

		<button class="text-sm text-white/85 underline" onclick={() => move({ type: 'leave' })}>
			Aussteigen
		</button>
	{/if}
</main>

<style>
	.glass {
		background: rgb(14 10 32 / 0.8);
		box-shadow: 0 14px 40px rgb(0 0 0 / 0.4);
	}
	.win {
		background: linear-gradient(135deg, #1d7a4d, #0f5a3a);
		box-shadow: 0 0 60px rgb(126 224 168 / 0.5);
		animation: pop 0.6s cubic-bezier(0.2, 1.7, 0.4, 1) both;
	}
	.lose {
		background: linear-gradient(135deg, #7a1d33, #4a0f22);
	}
	.shake {
		animation: shake 0.5s ease-in-out both;
	}
	.zoom {
		animation: pop 0.6s cubic-bezier(0.2, 1.5, 0.4, 1) both;
	}
	.press {
		animation: pop 0.45s cubic-bezier(0.2, 1.6, 0.4, 1) both;
		transition: transform 0.1s;
	}
	.press:active,
	.react:active {
		transform: scale(0.9);
	}
	.bob {
		animation: bob 1.6s ease-in-out infinite;
	}
	.pulse {
		animation: pulse 1s ease-in-out infinite alternate;
	}
	.locked {
		animation: pop 0.5s cubic-bezier(0.2, 1.8, 0.4, 1) both;
	}
	.medal {
		animation: spin 1s cubic-bezier(0.2, 1.4, 0.4, 1) both;
	}
	@keyframes pop {
		from {
			transform: scale(0.3);
			opacity: 0;
		}
		to {
			transform: scale(1);
			opacity: 1;
		}
	}
	@keyframes shake {
		0%,
		100% {
			transform: translateX(0);
		}
		20%,
		60% {
			transform: translateX(-10px);
		}
		40%,
		80% {
			transform: translateX(10px);
		}
	}
	@keyframes bob {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(-10px) rotate(6deg);
		}
	}
	@keyframes pulse {
		from {
			opacity: 0.7;
		}
		to {
			opacity: 1;
		}
	}
	@keyframes spin {
		from {
			transform: rotateY(720deg) scale(0.2);
		}
		to {
			transform: none;
		}
	}
</style>
