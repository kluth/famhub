<script lang="ts">
	import { CHECK_LABELS, DEVICE_CHECKS } from '#lib/device-health.js';
	import Tablet from '@lucide/svelte/icons/tablet';
	import { enhanced } from '#lib/forms.js';
	import { page } from '$app/state';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const fmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
	/** Das Tablet meldet sich laufend; wer sich seit 10 Minuten nicht meldet, ist wohl aus */
	const ONLINE_MS = 10 * 60_000;
	const online = (seen: Date | null) => !!seen && Date.now() - new Date(seen).getTime() < ONLINE_MS;
</script>

<svelte:head><title>Tablets · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Tablets</h1>

<FormError {form} />
{#if form && 'paired' in form}
	<p class="alert-success" role="status">
		„{form.paired}“ wurde gekoppelt. Das Tablet wechselt in wenigen Sekunden zum Dashboard.
	</p>
{/if}

{#if isParent}
	<section class="space-y-4 card">
		<h2 class="text-lg font-bold">Tablet koppeln</h2>
		<ol class="list-inside list-decimal space-y-1 text-sm text-muted">
			<li>
				Am Tablet <strong>{page.url.origin}/kiosk</strong> öffnen (im Kiosk-Browser als Startseite eintragen).
			</li>
			<li>Den angezeigten 6-stelligen Code hier eingeben.</li>
		</ol>
		<form method="POST" action="?/pair" {@attach enhanced()} class="flex flex-wrap items-end gap-3">
			<div>
				<label class="label" for="code">Code vom Tablet</label>
				<input
					class="input w-44 font-mono text-xl tracking-widest uppercase"
					id="code"
					name="code"
					defaultValue={form?.values?.code ?? ''}
					required
					maxlength="12"
					autocomplete="off"
					autocapitalize="characters"
					spellcheck="false"
					enterkeyhint="next"
					aria-invalid={form?.error ? true : undefined}
				/>
			</div>
			<div class="min-w-48 grow">
				<label class="label" for="name">Name (optional)</label>
				<input
					class="input"
					id="name"
					name="name"
					placeholder="z. B. Küche"
					defaultValue={form?.values?.name ?? ''}
					maxlength="40"
					autocomplete="off"
					enterkeyhint="go"
				/>
			</div>
			<button class="btn-primary">Koppeln</button>
		</form>
	</section>
{/if}

<section class="card">
	<h2 class="mb-2 text-lg font-semibold">Gekoppelte Geräte</h2>
	{#if data.devices.length === 0}
		<div class="flex items-start gap-3">
			<span
				class="flex size-10 shrink-0 items-center justify-center rounded-full bg-raised text-muted"
				aria-hidden="true"
			>
				<Tablet class="size-5" />
			</span>
			<div>
				<p class="font-semibold">Noch kein Tablet gekoppelt.</p>
				<p class="text-sm text-muted">
					{isParent
						? 'Öffne FamHub am Tablet und gib oben den angezeigten Code ein.'
						: 'Ein Elternteil kann hier ein Tablet koppeln.'}
				</p>
			</div>
		</div>
	{:else}
		<ul class="divide-y divide-line">
			{#each data.devices as device (device.id)}
				<li class="flex items-center justify-between gap-4 py-3">
					<div>
						<p class="flex items-center gap-2 font-semibold">
							<Tablet class="size-4 text-muted" aria-hidden="true" />{device.name}
						</p>
						<p class="text-sm text-muted">
							{#if online(device.lastSeenAt)}
								<span class="inline-flex items-center gap-1.5 font-semibold text-success">
									<span class="size-2 rounded-full bg-success" aria-hidden="true"></span>Gerade
									aktiv
								</span>
							{:else}
								Zuletzt aktiv {device.lastSeenAt ? fmt.format(device.lastSeenAt) : '–'}
							{/if}
							<span class="block">Gekoppelt {fmt.format(device.createdAt)}</span>
						</p>
						{#if device.battery || Object.keys(device.checks).length}
							<p class="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm" data-testid="device-health">
								{#if device.battery}
									<span>
										Akku {device.battery.level} %{device.battery.charging ? ' · lädt' : ''}
									</span>
								{/if}
								{#each DEVICE_CHECKS as key (key)}
									{#if device.checks[key] !== undefined}
										<span class={device.checks[key] ? 'text-muted' : 'font-semibold text-danger'}>
											{device.checks[key] ? '✓' : '✗'}
											{CHECK_LABELS[key]}
										</span>
									{/if}
								{/each}
							</p>
						{/if}
						{#each device.warnings as w (w.key)}
							<p
								class="mt-2 rounded-control border p-2 text-sm {w.level === 'bad'
									? 'border-danger/60 bg-danger-soft text-danger'
									: 'border-warn/50 bg-warn-soft'}"
								data-testid="device-warning"
							>
								{w.text}
							</p>
						{/each}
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
