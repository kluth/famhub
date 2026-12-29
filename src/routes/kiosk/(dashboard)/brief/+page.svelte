<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import { MAX_PAGES } from '#lib/letters.js';
	import { shrinkPage } from '#lib/letters-client.js';
	import { speakLocal } from '#lib/read-aloud.js';
	import type { SubmitFunction } from '$app/forms';

	const ctx = kiosk();
	let pages = $state<File[]>([]);
	let preparing = $state(false);
	let sending = $state(false);
	let problem = $state('');
	let done = $state<{
		sensitive: boolean;
		title: string | null;
		summary: string | null;
		count: number;
	} | null>(null);
	let input = $state<HTMLInputElement>();

	async function add(e: Event & { currentTarget: HTMLInputElement }) {
		const files = [...(e.currentTarget.files ?? [])];
		e.currentTarget.value = '';
		if (!files.length) return;
		problem = '';
		preparing = true;
		try {
			const ready: File[] = [];
			for (const f of files) ready.push(await shrinkPage(f));
			pages = [...pages, ...ready].slice(0, MAX_PAGES);
		} catch {
			problem = 'Das Foto ließ sich nicht öffnen. Bitte nochmal.';
		} finally {
			preparing = false;
		}
	}

	function attach() {
		if (!input) return;
		const dt = new DataTransfer();
		for (const f of pages) dt.items.add(f);
		input.files = dt.files;
	}

	const onRead = (out: Record<string, unknown> | undefined) => {
		sending = false;
		if (!out) return;
		pages = [];
		done = {
			sensitive: out.sensitive === true,
			title: typeof out.title === 'string' ? out.title : null,
			summary: typeof out.summary === 'string' ? out.summary : null,
			count: typeof out.count === 'number' ? out.count : 0
		};
		if (typeof out.say === 'string') speakLocal(out.say);
	};
	const submit = kioskSubmit(ctx, onRead);
	/** Wie kioskSubmit, nur dass „Ich lese …“ auch nach einem Fehler verschwindet */
	const send: SubmitFunction = async (opts) => {
		sending = true;
		const after = await submit(opts);
		return async (res) => {
			sending = false;
			if (typeof after === 'function') await after(res);
		};
	};
</script>

<svelte:head><title>Elternbrief · FamHub</title></svelte:head>

<div class="flex min-h-0 grow flex-col gap-4">
	<div class="flex items-center justify-between gap-4">
		<div>
			<h1 class="text-4xl font-black">📄 Elternbrief</h1>
			<p class="text-xl text-muted">
				Brief aus dem Ranzen? Fotografiere ihn – die Eltern prüfen die Vorschläge in der App.
			</p>
		</div>
		<a href="/kiosk/steuer" class="btn-ghost flex min-h-14 items-center px-6 text-xl">
			🧾 Beleg für die Steuer
		</a>
		{#if done}
			<button
				type="button"
				class="btn-secondary min-h-14 px-6 text-xl"
				onclick={() => (done = null)}
			>
				📷 Noch ein Brief
			</button>
		{/if}
	</div>

	{#if problem}<p class="alert-error text-xl" role="alert">{problem}</p>{/if}

	{#if done}
		<section
			class="flex grow flex-col items-center justify-center gap-4 rounded-card border border-line bg-surface p-8 text-center"
			data-testid="letter-read"
		>
			<span class="text-8xl" aria-hidden="true">{done.sensitive ? '🔒' : '✅'}</span>
			{#if done.sensitive}
				<p class="text-3xl font-bold">Danke! Der Brief ist vertraulich.</p>
				<p class="text-xl text-muted">Er steht nur in der App der Eltern.</p>
			{:else}
				<p class="text-3xl font-bold">{done.title}</p>
				{#if done.summary}<p class="max-w-3xl text-2xl">{done.summary}</p>{/if}
				<p class="text-xl text-muted">
					{done.count
						? `${done.count} ${done.count === 1 ? 'Vorschlag' : 'Vorschläge'} – die Eltern bekommen eine Mitteilung zum Prüfen.`
						: 'Die Eltern bekommen eine Mitteilung.'}
				</p>
			{/if}
		</section>
	{:else}
		<form
			method="POST"
			action="?/scan"
			enctype="multipart/form-data"
			class="flex grow flex-col items-center justify-center gap-6 rounded-card border border-line bg-surface p-8"
			{@attach enhanced(send)}
		>
			<input type="file" name="pages" multiple class="hidden" bind:this={input} />
			<span class="text-8xl" aria-hidden="true">{pages.length ? '📑' : '✉️'}</span>
			{#if pages.length}
				<p class="text-2xl font-bold" role="status" data-testid="letter-pages">
					{pages.length === 1 ? '1 Seite fotografiert' : `${pages.length} Seiten fotografiert`}
				</p>
			{/if}
			<div class="flex flex-wrap justify-center gap-4">
				{#if pages.length < MAX_PAGES}
					<label
						class="{pages.length
							? 'btn-secondary'
							: 'btn-primary'} flex min-h-16 cursor-pointer items-center px-8 text-2xl"
					>
						{preparing
							? 'Einen Moment …'
							: pages.length
								? '📷 Noch eine Seite'
								: '📷 Brief fotografieren'}
						<input
							type="file"
							accept="image/*"
							capture="environment"
							class="sr-only"
							data-testid="letter-photo"
							disabled={preparing || sending}
							onchange={add}
						/>
					</label>
				{/if}
				{#if pages.length}
					<button
						class="btn-primary min-h-16 px-8 text-2xl"
						disabled={preparing || sending}
						onclick={attach}
						data-testid="letter-send"
					>
						{sending ? 'Ich lese …' : '📄 Brief lesen'}
					</button>
				{/if}
			</div>
			<p class="max-w-xl text-center text-xl text-muted">
				Leg den Brief flach hin und halte das Tablet gerade darüber. Bis zu {MAX_PAGES} Seiten.
			</p>
		</form>
	{/if}
</div>
