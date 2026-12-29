<script lang="ts">
	import MessageRecorder from '#lib/components/MessageRecorder.svelte';
	import { enhanced } from '#lib/forms.js';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import { speakLocal } from '#lib/read-aloud.js';
	import type { ReadingResult } from '#lib/reading.js';

	const ctx = kiosk();
	/** Der Seitentext bleibt nur hier auf dem Bildschirm – gespeichert wird nichts */
	let text = $state('');
	let result = $state<ReadingResult | null>(null);
	let problem = $state('');

	const onPage = (out: Record<string, unknown> | undefined) => {
		if (typeof out?.text === 'string') {
			text = out.text;
			result = null;
			problem = '';
		}
		if (typeof out?.say === 'string') speakLocal(out.say);
	};
	const onResult = (out: Record<string, unknown>) => {
		problem = '';
		result = out as unknown as ReadingResult;
		speakLocal(result.praise);
	};
	const fail = (message: string) => {
		problem = message;
	};
	const reset = () => {
		text = '';
		result = null;
		problem = '';
	};
</script>

<svelte:head><title>Hör mir zu · FamHub</title></svelte:head>

<div class="flex min-h-0 grow flex-col gap-4">
	<div class="flex items-center justify-between gap-4">
		<div>
			<h1 class="text-4xl font-black">📖 Hör mir zu</h1>
			<p class="text-xl text-muted">
				Lies mir eine Seite vor – ich höre zu und sage dir, welche Wörter wir noch üben.
			</p>
		</div>
		{#if text}
			<button type="button" class="btn-secondary min-h-14 px-6 text-xl" onclick={reset}>
				📷 Neue Seite
			</button>
		{/if}
	</div>

	{#if problem}<p class="alert-error text-xl" role="alert">{problem}</p>{/if}

	{#if !text}
		<form
			method="POST"
			action="?/page"
			enctype="multipart/form-data"
			class="flex grow flex-col items-center justify-center gap-6 rounded-card border border-line bg-surface p-8"
			{@attach enhanced(kioskSubmit(ctx, onPage))}
		>
			<span class="text-8xl" aria-hidden="true">📚</span>
			<label class="btn-primary flex min-h-16 cursor-pointer items-center px-8 text-2xl">
				📷 Buchseite fotografieren
				<input
					type="file"
					name="photo"
					accept="image/*"
					capture="environment"
					class="sr-only"
					data-testid="book-photo"
					onchange={(e) => e.currentTarget.form?.requestSubmit()}
				/>
			</label>
			<p class="max-w-xl text-center text-xl text-muted">
				Halt die Seite gerade in die Kamera. Die KI liest den Text ab – danach liest du ihn laut
				vor.
			</p>
		</form>
	{:else}
		<section
			class="flex min-h-0 grow gap-6 rounded-card border border-line bg-surface p-6"
			aria-label="Die Buchseite"
		>
			<div
				class="flex min-h-0 grow flex-wrap content-start gap-x-2 overflow-y-auto text-3xl leading-relaxed"
				data-testid="book-text"
			>
				{#if result}
					{#each result.words as w, i (i)}
						<span
							class="rounded px-0.5 {w.ok ? '' : 'bg-warn-soft text-warn underline'}"
							data-ok={w.ok}
						>
							{w.word}
						</span>
					{/each}
					{#if result.rest}<span class="text-muted"> … (ab hier nicht mehr vorgelesen)</span>{/if}
				{:else}
					{text}
				{/if}
			</div>
			<div class="flex w-80 shrink-0 flex-col gap-4">
				<MessageRecorder
					endpoint="/kiosk/lesen/hoeren"
					fields={{ text }}
					big
					wide
					label={result ? 'Nochmal vorlesen' : 'Ich lese vor'}
					sendLabel="Fertig"
					sendingLabel="Ich höre nach …"
					onresponse={onResult}
					onfail={fail}
				/>
				{#if result}
					<div class="space-y-3" data-testid="reading-result" aria-live="polite">
						<p class="text-2xl font-bold">{result.praise}</p>
						{#if result.practice.length}
							<p class="text-lg text-muted">Zum Üben – tippe zum Anhören:</p>
							<ul class="flex flex-wrap gap-2" data-testid="practice-words">
								{#each result.practice as w (w)}
									<li>
										<button
											type="button"
											class="min-h-14 rounded-full border border-warn bg-warn-soft px-5 text-2xl font-bold text-warn"
											onclick={() => speakLocal(w)}
										>
											{w}
										</button>
									</li>
								{/each}
							</ul>
						{/if}
						<p class="text-base text-muted">Ich speichere nichts davon.</p>
					</div>
				{:else}
					<p class="text-xl text-muted">
						Tippe auf „Ich lese vor“, lies laut – und tippe auf „Fertig“, wenn du am Ende bist.
					</p>
				{/if}
			</div>
		</section>
	{/if}
</div>
