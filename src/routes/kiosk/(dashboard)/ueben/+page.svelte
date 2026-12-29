<script lang="ts">
	import KioskEmpty from '#lib/components/KioskEmpty.svelte';
	import { enhanced } from '#lib/forms.js';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import { speakLocal } from '#lib/read-aloud.js';
	import { PRACTICE_MODES, type PracticeMode } from '#lib/drill.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();
	const cur = $derived(data.current);
	let entry = $state('');
	let items = $state<{ word: string; written: string; ok: boolean; hint: string }[]>([]);
	/** Ansage vorlesen – beim Diktat darf das Wort nicht auf dem Bildschirm stehen */
	const say = (result: Record<string, unknown> | undefined) => {
		entry = '';
		if (typeof result?.say === 'string') speakLocal(result.say);
		if (Array.isArray(result?.items)) items = result.items as typeof items;
	};
	const submit = () => enhanced(kioskSubmit(ctx, say));
	const modesFor = (kind: string): PracticeMode[] =>
		kind === 'times' ? ['times'] : ['diktat', 'words'];
	const ICON: Record<PracticeMode, string> = { times: '🧮', diktat: '✏️', words: '📖' };
	const press = (d: string) => {
		if (entry.length < 3) entry += d;
	};
</script>

<svelte:head><title>Üben · FamHub</title></svelte:head>

<div class="flex min-h-0 grow flex-col gap-4">
	{#if !cur}
		{#if data.work.length}
			<section aria-labelledby="work-heading" class="flex flex-col gap-2">
				<h2 id="work-heading" class="text-2xl font-black">📝 Hausaufgaben & Arbeiten</h2>
				<ul class="grid grid-cols-2 gap-3" data-testid="kiosk-work">
					{#each data.work as w (w.id)}
						<li class="flex items-center gap-3 rounded-card border border-line bg-surface p-4">
							<span class="text-3xl" aria-hidden="true">{w.kind === 'exam' ? '📝' : '📚'}</span>
							<div class="min-w-0 grow">
								<p class="truncate text-xl font-bold">{w.label}</p>
								<p
									class="text-lg {w.days < 0
										? 'text-danger'
										: w.days <= 1
											? 'text-warn'
											: 'text-muted'}"
								>
									{w.name} · {w.kind === 'exam' ? w.due : `bis ${w.due}`}
								</p>
								{#if w.step}
									<p class="text-lg">Heute: {w.step.text}</p>
								{/if}
							</div>
							{#if w.step}
								<form method="POST" action="?/planStep" {@attach submit()}>
									<input type="hidden" name="id" value={w.id} />
									<input type="hidden" name="day" value={w.step.day} />
									<button
										class="min-h-14 rounded-full border border-line bg-raised px-5 text-lg"
										aria-pressed={w.step.done}
										aria-label="Lernschritt {w.step.done ? 'geschafft' : 'abhaken'}: {w.label}"
									>
										{w.step.done ? '✅' : '⬜'} Lernschritt
									</button>
								</form>
							{:else if w.kind === 'homework'}
								<form method="POST" action="?/workDone" {@attach submit()}>
									<input type="hidden" name="id" value={w.id} />
									<button
										class="btn-primary min-h-14 px-5 text-lg"
										aria-label="Erledigt: {w.label}"
									>
										✓ Erledigt
									</button>
								</form>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/if}
		<a
			href="/kiosk/lesen"
			class="flex min-h-14 items-center gap-3 self-start rounded-full border border-line bg-raised px-6 text-xl"
			data-testid="to-reading"
		>
			📖 Hör mir zu – eine Buchseite vorlesen
		</a>
		{#if !data.sets.length}
			<KioskEmpty
				icon="📚"
				title="Noch keine Übungen."
				text="Lernwörter und Einmaleins-Reihen legt ihr in der App unter Mehr → Lernen an."
				app="Mehr → Lernen"
			/>
		{:else}
			<h2 class="text-3xl font-black">📚 Was möchtest du üben?</h2>
			<ul class="grid grid-cols-3 gap-4">
				{#each data.sets as s (s.id)}
					{#each modesFor(s.kind) as mode (mode)}
						<li>
							<form method="POST" action="?/start" {@attach submit()}>
								<input type="hidden" name="setId" value={s.id} />
								<input type="hidden" name="mode" value={mode} />
								<button
									class="flex min-h-28 w-full flex-col items-start justify-center gap-1 rounded-card border border-line bg-surface p-5 text-left"
									data-testid="drill-start"
								>
									<span class="text-2xl font-bold">{ICON[mode]} {PRACTICE_MODES[mode]}</span>
									<span class="text-lg text-muted">{s.name} · {s.title}</span>
								</button>
							</form>
						</li>
					{/each}
				{/each}
			</ul>
			<p class="text-lg text-muted">Oder sag: „Frag mich das Einmaleins“ oder „Diktat üben“.</p>
		{/if}
	{:else}
		<div class="flex items-center justify-between gap-4">
			<h2 class="text-3xl font-black">
				{ICON[cur.mode]}
				{PRACTICE_MODES[cur.mode]} · {cur.name}
			</h2>
			<div class="flex items-center gap-4">
				{#if !cur.done}
					<span class="text-xl text-muted" data-testid="drill-progress">
						{cur.index} / {cur.total}
					</span>
				{/if}
				<form method="POST" action="?/end" {@attach enhanced(kioskSubmit(ctx))}>
					<button class="min-h-14 rounded-full border border-line bg-raised px-6 text-xl">
						Beenden
					</button>
				</form>
			</div>
		</div>

		{#if cur.done}
			<section
				class="flex min-h-0 grow flex-col gap-4 rounded-card border border-line bg-surface p-6"
			>
				<p class="text-3xl font-bold" data-testid="drill-summary" role="status">{cur.summary}</p>
				{#if cur.words.length}
					<p class="text-xl text-muted">Zum Vergleichen:</p>
					<ul class="flex flex-wrap gap-3" data-testid="drill-words">
						{#each cur.words as w (w)}
							<li
								class="rounded-control border px-4 py-2 text-2xl {cur.wrong.includes(w)
									? 'border-warn bg-warn-soft text-warn'
									: 'border-line'}"
							>
								{w}
							</li>
						{/each}
					</ul>
					<form
						method="POST"
						action="?/sheet"
						enctype="multipart/form-data"
						class="flex items-center gap-3"
						{@attach submit()}
					>
						<label class="btn-secondary flex min-h-14 cursor-pointer items-center px-6 text-xl">
							📷 Blatt prüfen
							<input
								type="file"
								name="photo"
								accept="image/*"
								capture="environment"
								data-testid="sheet-photo"
								class="sr-only"
								onchange={(e) => e.currentTarget.form?.requestSubmit()}
							/>
						</label>
						<span class="text-lg text-muted">
							Halt das Blatt in die Kamera – die KI vergleicht.
						</span>
					</form>
					{#if items.length}
						<ul class="grid grid-cols-2 gap-2" data-testid="sheet-items">
							{#each items as it (it.word)}
								<li
									class="rounded-control px-4 py-2 text-xl {it.ok
										? 'bg-success-soft text-success'
										: 'bg-warn-soft text-warn'}"
								>
									{it.ok ? '✓' : '✗'}
									{it.word}{#if !it.ok}<span class="block text-base">
											{it.written ? `geschrieben: ${it.written}` : 'fehlt'}{it.hint
												? ` – ${it.hint}`
												: ''}
										</span>{/if}
								</li>
							{/each}
						</ul>
					{/if}
				{/if}
			</section>
		{:else if cur.mode === 'times'}
			<section
				class="flex min-h-0 grow items-center gap-8 rounded-card border border-line bg-surface p-6"
			>
				<div class="flex grow flex-col items-center gap-4">
					<p class="text-8xl font-black tabular-nums" data-testid="drill-question">
						{cur.question} = <span class="text-accent">{entry || '?'}</span>
					</p>
					{#if cur.note}<p class="text-2xl" role="status" data-testid="drill-note">
							{cur.note}
						</p>{/if}
				</div>
				<form
					method="POST"
					action="?/answer"
					class="grid w-80 grid-cols-3 gap-2"
					{@attach submit()}
				>
					<input type="hidden" name="value" value={entry} />
					{#each ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as d (d)}
						<button
							type="button"
							class="min-h-16 rounded-control border border-line bg-raised text-3xl"
							onclick={() => press(d)}
						>
							{d}
						</button>
					{/each}
					<button
						type="button"
						class="min-h-16 rounded-control border border-line bg-raised text-2xl"
						aria-label="Löschen"
						onclick={() => (entry = entry.slice(0, -1))}
					>
						⌫
					</button>
					<button
						type="button"
						class="min-h-16 rounded-control border border-line bg-raised text-3xl"
						onclick={() => press('0')}
					>
						0
					</button>
					<button class="btn-primary min-h-16 text-2xl" disabled={!entry}>OK</button>
				</form>
			</section>
			<form method="POST" action="?/answer" {@attach submit()}>
				<input type="hidden" name="value" value="" />
				<button class="min-h-14 rounded-full border border-line bg-raised px-6 text-xl">
					Weiß ich nicht
				</button>
			</form>
		{:else if cur.mode === 'diktat'}
			<section
				class="flex min-h-0 grow flex-col items-center justify-center gap-6 rounded-card border border-line bg-surface p-6"
			>
				<p class="text-5xl font-black" data-testid="drill-question">
					✏️ Wort {cur.index} von {cur.total}
				</p>
				<p class="text-2xl text-muted">Hör gut zu und schreib das Wort auf.</p>
				<div class="flex gap-4">
					<button
						class="btn-secondary min-h-16 px-8 text-2xl"
						onclick={() => cur.say && speakLocal(cur.say)}
					>
						🔊 Nochmal
					</button>
					<form method="POST" action="?/step" {@attach submit()}>
						<input type="hidden" name="delta" value="1" />
						<button class="btn-primary min-h-16 px-8 text-2xl">Weiter</button>
					</form>
				</div>
			</section>
		{:else}
			<section
				class="flex min-h-0 grow flex-col items-center justify-center gap-6 rounded-card border border-line bg-surface p-6"
			>
				{#if cur.hidden}
					<p class="text-5xl font-black text-muted" data-testid="drill-question">
						🙈 Verdeckt – schreib es auf!
					</p>
					<form method="POST" action="?/hide" {@attach submit()}>
						<input type="hidden" name="hidden" value="0" />
						<button class="btn-secondary min-h-16 px-8 text-2xl">Aufdecken</button>
					</form>
				{:else}
					<p class="text-8xl font-black" data-testid="drill-question">{cur.question}</p>
					{#if cur.note}<p class="text-2xl" role="status">{cur.note}</p>{/if}
					<div class="flex gap-4">
						<form method="POST" action="?/hide" {@attach submit()}>
							<input type="hidden" name="hidden" value="1" />
							<button class="btn-secondary min-h-16 px-8 text-2xl">Verdecken</button>
						</form>
						<form method="POST" action="?/self" {@attach submit()}>
							<input type="hidden" name="ok" value="1" />
							<button class="btn-primary min-h-16 px-8 text-2xl">✓ Richtig</button>
						</form>
						<form method="POST" action="?/self" {@attach submit()}>
							<input type="hidden" name="ok" value="0" />
							<button class="min-h-16 rounded-full border border-line bg-raised px-8 text-2xl">
								Noch üben
							</button>
						</form>
					</div>
				{/if}
			</section>
		{/if}
	{/if}
</div>
