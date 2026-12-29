<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import { shrinkPage } from '#lib/letters-client.js';
	import { speakLocal } from '#lib/read-aloud.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();

	let photo = $state<File | null>(null);
	let preparing = $state(false);
	let problem = $state('');
	let saved = $state(0);
	const preview = $derived(photo ? URL.createObjectURL(photo) : null);
	$effect(() => {
		const url = preview;
		return () => {
			if (url) URL.revokeObjectURL(url);
		};
	});
	const isParent = $derived(ctx.activeMember?.role === 'parent');

	async function pick(e: Event & { currentTarget: HTMLInputElement }) {
		const file = e.currentTarget.files?.[0];
		e.currentTarget.value = '';
		if (!file) return;
		problem = '';
		preparing = true;
		try {
			photo = await shrinkPage(file);
		} catch {
			problem = 'Das Foto ließ sich nicht öffnen. Bitte nochmal.';
		} finally {
			preparing = false;
		}
	}

	const submit = kioskSubmit(ctx, (out) => {
		photo = null;
		saved += 1;
		if (typeof out?.say === 'string') speakLocal(out.say);
	});
</script>

<svelte:head><title>Steuerbeleg · FamHub</title></svelte:head>

<div class="flex min-h-0 grow flex-col gap-4">
	<div>
		<h1 class="text-4xl font-black">🧾 Beleg für die Steuer</h1>
		<p class="text-xl text-muted">
			Quittung, Rechnung oder Bescheinigung fotografieren – sie landet in der Steuer-Mappe. Nur für
			Mama oder Papa.
		</p>
	</div>

	{#if problem}<p class="alert-error text-xl" role="alert">{problem}</p>{/if}
	{#if saved && !photo}
		<p class="alert-success text-xl" role="status" data-testid="tax-saved">
			{saved === 1 ? 'Beleg gespeichert.' : `${saved} Belege gespeichert.`} Noch einer?
		</p>
	{/if}

	{#if !isParent}
		<p class="card text-2xl" data-testid="tax-parent-only">
			Bitte erst unten als Mama oder Papa anmelden – mit PIN oder Stimme.
		</p>
	{:else if photo && preview}
		<form
			method="POST"
			action="?/add"
			enctype="multipart/form-data"
			class="grid min-h-0 grow grid-cols-[1fr_26rem] gap-6 rounded-card border border-line bg-surface p-6"
			{@attach enhanced((opts) => {
				if (photo) opts.formData.set('file', photo, 'beleg.jpg');
				return submit(opts);
			})}
		>
			<img src={preview} alt="Fotografierter Beleg" class="max-h-[30rem] w-full object-contain" />
			<div class="flex flex-col gap-4">
				<label class="block text-xl">
					Art
					<select name="category" class="mt-1 input min-h-14 text-xl" required>
						{#each data.categories as c (c.key)}
							<option value={c.key}>{c.label}</option>
						{/each}
					</select>
				</label>
				<label class="block text-xl">
					Steuerjahr
					<select name="year" class="mt-1 input min-h-14 text-xl">
						{#each data.years as y (y)}
							<option value={y}>{y}</option>
						{/each}
					</select>
				</label>
				<label class="block text-xl">
					Bezeichnung (optional)
					<input name="title" class="mt-1 input min-h-14 text-xl" maxlength="80" />
				</label>
				<div class="mt-auto flex gap-3">
					<button
						type="button"
						class="btn-ghost min-h-16 px-6 text-xl"
						onclick={() => (photo = null)}
					>
						Nochmal
					</button>
					<button class="btn-primary min-h-16 grow text-2xl">In die Steuer-Mappe</button>
				</div>
			</div>
		</form>
	{:else}
		<div
			class="flex grow flex-col items-center justify-center gap-6 rounded-card border border-line bg-surface p-8"
		>
			<span class="text-8xl" aria-hidden="true">🧾</span>
			<label class="btn-primary flex min-h-16 cursor-pointer items-center px-8 text-2xl">
				{preparing ? 'Einen Moment …' : '📷 Beleg fotografieren'}
				<input
					type="file"
					accept="image/*"
					capture="environment"
					class="sr-only"
					data-testid="tax-photo"
					disabled={preparing}
					onchange={pick}
				/>
			</label>
		</div>
	{/if}
</div>
