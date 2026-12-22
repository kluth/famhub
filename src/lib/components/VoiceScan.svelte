<script lang="ts">
	import { untrack } from 'svelte';
	import X from '@lucide/svelte/icons/x';
	import Mic from '@lucide/svelte/icons/mic';
	import { VOICE_ENROLL_STEPS, micError, voiceRecorder, RecordError } from '#lib/voice/record.js';

	type Reply = { done: boolean; message?: string };

	let {
		mode,
		title,
		name,
		embedUrl,
		onshots,
		onclose,
		fallback,
		large = false
	}: {
		/** recognize: einen Satz sagen · enroll: mehrere Sätze nacheinander */
		mode: 'recognize' | 'enroll';
		title: string;
		/** Name für „Ich bin …“ beim Einlernen */
		name?: string;
		/** Server-Endpunkt, der aus einer Aufnahme das Stimm-Merkmal macht */
		embedUrl: string;
		/** Bekommt die Merkmale; `done` beendet, sonst wird mit `message` neu zugehört. */
		onshots: (vectors: number[][]) => Promise<Reply>;
		onclose: () => void;
		fallback?: { label: string; onclick: () => void };
		large?: boolean;
	} = $props();

	const MAX_ROUNDS = 3;

	let status = $state('Mikrofon startet …');
	let tone = $state<'wait' | 'listen' | 'busy' | 'ok' | 'error'>('wait');
	let level = $state(0);
	let step = $state(0);
	let finished = $state(false);

	const steps = $derived(
		mode === 'enroll'
			? VOICE_ENROLL_STEPS.map((s) => s.replace('{name}', name ?? 'ich'))
			: ['Sag: „Hallo Tablet, ich bin da!“']
	);
	const ring = $derived(
		{
			wait: 'ring-line',
			listen: 'ring-accent',
			busy: 'ring-line-strong',
			ok: 'ring-success',
			error: 'ring-danger'
		}[tone]
	);

	const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

	async function embed(audio: Blob): Promise<number[]> {
		const form = new FormData();
		form.set('audio', audio, 'stimme.wav');
		const res = await fetch(embedUrl, { method: 'POST', body: form });
		const body = (await res.json().catch(() => ({}))) as {
			ok?: boolean;
			vector?: number[];
			error?: string;
		};
		if (!body.ok || !body.vector)
			throw new RecordError(body.error ?? 'Das hat nicht geklappt.', 'mic');
		return body.vector;
	}

	$effect(() => {
		const abort = new AbortController();
		const recorder = voiceRecorder();

		async function listen(prompt: string): Promise<number[] | null> {
			for (let attempt = 0; attempt < 2 && !abort.signal.aborted; attempt++) {
				tone = 'listen';
				status = prompt;
				try {
					const audio = await recorder.record({
						signal: abort.signal,
						onlevel: (l) => (level = l)
					});
					level = 0;
					tone = 'busy';
					status = 'Einen Moment …';
					return await embed(audio);
				} catch (e) {
					level = 0;
					if (abort.signal.aborted) return null;
					if (e instanceof RecordError && e.reason !== 'mic') {
						tone = 'wait';
						status = `${e.message} Noch einmal bitte.`;
						await sleep(1400);
						continue;
					}
					throw e;
				}
			}
			return null;
		}

		async function run() {
			try {
				if (mode === 'enroll') {
					const vectors: number[][] = [];
					for (step = 0; step < steps.length; step++) {
						const vector = await listen(steps[step]);
						if (!vector) throw new RecordError('Ich habe nichts gehört.', 'silence');
						vectors.push(vector);
					}
					tone = 'busy';
					status = 'Wird gespeichert …';
					const reply = await onshots(vectors);
					tone = reply.done ? 'ok' : 'error';
					status = reply.message ?? (reply.done ? 'Fertig!' : 'Das hat nicht geklappt.');
					finished = reply.done;
					return;
				}
				for (let round = 0; round < MAX_ROUNDS; round++) {
					const vector = await listen(steps[0]);
					if (!vector) throw new RecordError('Ich habe nichts gehört.', 'silence');
					tone = 'busy';
					status = 'Ich höre nach …';
					const reply = await onshots([vector]);
					if (reply.done) {
						tone = 'ok';
						status = reply.message ?? 'Fertig!';
						finished = true;
						return;
					}
					tone = 'error';
					status = reply.message ?? 'Das hat nicht geklappt.';
					if (round + 1 < MAX_ROUNDS) await sleep(1800);
				}
			} catch (e) {
				if (abort.signal.aborted) return;
				tone = 'error';
				status = micError(e);
			}
		}

		// Nur beim Öffnen starten – Fortschritt (step, status) soll die Aufnahme nicht neu starten
		void untrack(run);
		return () => abort.abort();
	});
</script>

<div
	class="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-6"
	role="dialog"
	aria-modal="true"
	aria-labelledby="voice-scan-title"
	data-testid="voice-scan"
>
	<div
		class="flex w-full max-w-md flex-col items-center gap-5 rounded-card border border-line bg-surface p-6 shadow-2xl shadow-black/60"
	>
		<div class="flex w-full items-start justify-between gap-3">
			<h2 id="voice-scan-title" class="font-bold {large ? 'text-3xl' : 'text-xl'}">{title}</h2>
			<button
				type="button"
				class="-m-2 btn-ghost size-12 shrink-0 p-0"
				onclick={onclose}
				aria-label="Schließen"
			>
				<X class="size-6" aria-hidden="true" />
			</button>
		</div>

		<!-- Pegel: der Ring wächst, wenn jemand spricht – so sehen Kinder, dass zugehört wird -->
		<div class="flex size-56 items-center justify-center" aria-hidden="true">
			<div
				class="flex size-40 items-center justify-center rounded-full bg-canvas ring-8 transition-[transform,box-shadow] duration-75 {ring}"
				style="transform: scale({1 + level * 0.35});"
			>
				{#if tone === 'ok'}
					<span class="text-7xl">✅</span>
				{:else}
					<Mic class="size-16 {tone === 'listen' ? 'text-accent' : 'text-muted'}" />
				{/if}
			</div>
		</div>

		{#if mode === 'enroll'}
			<ol class="flex gap-2" aria-label="Fortschritt">
				{#each steps as s, i (s)}
					<li
						class="size-3 rounded-full {i < step || finished ? 'bg-accent' : 'bg-overlay'}"
						aria-label="{i + 1}. {s}{i < step || finished ? ' (fertig)' : ''}"
					></li>
				{/each}
			</ol>
		{/if}

		<p
			class="min-h-16 text-center font-semibold {large ? 'text-2xl' : 'text-lg'} {tone === 'error'
				? 'text-danger'
				: tone === 'ok'
					? 'text-success'
					: ''}"
			role="status"
			data-testid="voice-status"
		>
			{status}
		</p>
		{#if mode === 'enroll' && tone === 'listen'}
			<p class="-mt-3 text-center text-sm text-muted">
				Sag den Satz laut – oder erzähl einfach etwas. Es zählt nur die Stimme.
			</p>
		{/if}

		<div class="flex w-full flex-wrap justify-center gap-3">
			{#if fallback}
				<button
					type="button"
					class="btn-secondary {large ? 'min-h-14 px-6 text-lg' : ''}"
					onclick={fallback.onclick}
				>
					{fallback.label}
				</button>
			{/if}
			<button
				type="button"
				class="btn-secondary {large ? 'min-h-14 px-6 text-lg' : ''}"
				onclick={onclose}
			>
				{finished ? 'Schließen' : 'Abbrechen'}
			</button>
		</div>
	</div>
</div>
