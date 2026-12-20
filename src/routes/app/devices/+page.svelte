<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import { page } from '$app/state';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const fmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
</script>

<h1 class="text-2xl font-bold">Tablets</h1>

<FormError {form} />
{#if form && 'paired' in form}
	<p class="alert-success">
		„{form.paired}“ wurde gekoppelt. Das Tablet wechselt in wenigen Sekunden zum Dashboard.
	</p>
{/if}

{#if isParent}
	<section class="space-y-4 card">
		<h2 class="text-lg font-semibold">Tablet koppeln</h2>
		<ol class="list-inside list-decimal space-y-1 text-sm text-stone-600">
			<li>
				Am Tablet <strong>{page.url.origin}/kiosk</strong> öffnen (im Kiosk-Browser als Startseite eintragen).
			</li>
			<li>Den angezeigten 6-stelligen Code hier eingeben.</li>
		</ol>
		<form method="POST" action="?/pair" {@attach enhanced()} class="flex flex-wrap items-end gap-3">
			<div>
				<label class="label" for="code">Code vom Tablet</label>
				<input
					class="input w-40 font-mono text-lg tracking-widest uppercase"
					id="code"
					name="code"
					defaultValue={form?.values?.code ?? ''}
					required
					maxlength="12"
					autocomplete="off"
					autocapitalize="characters"
				/>
			</div>
			<div class="grow">
				<label class="label" for="name">Name (optional)</label>
				<input
					class="input"
					id="name"
					name="name"
					placeholder="z. B. Küche"
					defaultValue={form?.values?.name ?? ''}
					maxlength="40"
				/>
			</div>
			<button class="btn-primary">Koppeln</button>
		</form>
	</section>
{/if}

<section class="card">
	<h2 class="mb-2 text-lg font-semibold">Gekoppelte Geräte</h2>
	{#if data.devices.length === 0}
		<p class="text-sm text-stone-600">Noch kein Tablet gekoppelt.</p>
	{:else}
		<ul class="divide-y divide-stone-200">
			{#each data.devices as device (device.id)}
				<li class="flex items-center justify-between gap-4 py-3">
					<div>
						<p class="font-semibold">📱 {device.name}</p>
						<p class="text-sm text-stone-500">
							Gekoppelt {fmt.format(device.createdAt)} · zuletzt aktiv {device.lastSeenAt
								? fmt.format(device.lastSeenAt)
								: '–'}
						</p>
					</div>
					{#if isParent}
						<form
							method="POST"
							action="?/revoke"
							{@attach enhanced(({ cancel }) => {
								if (!confirm(`„${device.name}“ wirklich entkoppeln?`)) cancel();
							})}
						>
							<input type="hidden" name="id" value={device.id} />
							<button class="btn-danger">Entkoppeln</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>
