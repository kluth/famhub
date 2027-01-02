<script lang="ts">
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const open = $derived(data.vouchers.filter((v) => v.state === 'open' || v.state === 'soon'));
	const done = $derived(data.vouchers.filter((v) => v.state === 'used' || v.state === 'expired'));
	const confirmFirst =
		(question: string): SubmitFunction =>
		({ cancel }) => {
			if (!confirm(question)) cancel();
		};
	const de = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}`;
	const value = (name: 'title' | 'fromName' | 'expiresOn') =>
		(form && 'values' in form ? form.values?.[name] : '') ?? '';
</script>

<svelte:head><title>Gutscheine · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">🎟️ Gutscheine</h1>
<p class="hint text-muted">
	Geschenkte Gutscheine – „Kino mit Oma“, „Eis bei Opa“. FamHub erinnert 30 und 7 Tage vor Ablauf.
</p>

<FormError {form} fields={['expiresOn', 'title']} />
{#if form && 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}

<section class="card p-0" aria-labelledby="open-heading">
	<h2 id="open-heading" class="px-4 pt-4 text-lg font-bold">Offen</h2>
	{#if !open.length}
		<p class="px-4 py-3 text-sm text-muted">Gerade keine offenen Gutscheine.</p>
	{/if}
	<ul class="mt-2 divide-y divide-line">
		{#each open as v (v.id)}
			<li class="flex items-start gap-3 px-4 py-3" data-testid="voucher">
				<div class="min-w-0 grow">
					<p class="font-semibold">{v.title}{v.fromName ? ` von ${v.fromName}` : ''}</p>
					<p class="text-sm {v.state === 'soon' ? 'font-semibold text-warn' : 'text-muted'}">
						{[
							v.forName ? `für ${v.forName}` : null,
							v.expiresOn ? `bis ${de(v.expiresOn)}` : null,
							v.left
						]
							.filter(Boolean)
							.join(' · ')}
					</p>
					{#if v.note}<p class="text-sm">{v.note}</p>{/if}
				</div>
				<form method="POST" action="?/used" {@attach enhanced()}>
					<input type="hidden" name="id" value={v.id} />
					<button class="btn-secondary px-3" aria-label="Eingelöst: {v.title}">Eingelöst</button>
				</form>
			</li>
		{/each}
	</ul>
</section>

<section class="space-y-3 card" aria-labelledby="new-heading">
	<h2 id="new-heading" class="text-lg font-bold">Neuer Gutschein</h2>
	<form method="POST" action="?/add" class="grid gap-3 sm:grid-cols-2" {@attach enhanced()}>
		<div>
			<label class="label" for="title">Was</label>
			<input
				class="input"
				id="title"
				name="title"
				required
				maxlength="80"
				placeholder="z. B. Kino"
				value={value('title')}
			/>
		</div>
		<div>
			<label class="label" for="fromName">Von (optional)</label>
			<input
				class="input"
				id="fromName"
				name="fromName"
				maxlength="40"
				placeholder="z. B. Oma"
				value={value('fromName')}
			/>
		</div>
		<div>
			<label class="label" for="memberId">Für</label>
			<select class="input" id="memberId" name="memberId">
				<option value="">Alle</option>
				{#each data.people as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
			</select>
		</div>
		<div>
			<label class="label" for="expiresOn">Gültig bis (optional)</label>
			<input
				class="input"
				id="expiresOn"
				name="expiresOn"
				type="date"
				value={value('expiresOn')}
				aria-invalid={form?.field === 'expiresOn' || undefined}
				aria-describedby={form?.field === 'expiresOn' ? 'expiresOn-fehler' : undefined}
			/>
			<FieldError {form} name="expiresOn" />
		</div>
		<div class="sm:col-span-2">
			<label class="label" for="note">Hinweis (optional)</label>
			<input
				class="input"
				id="note"
				name="note"
				maxlength="300"
				placeholder="z. B. Code steht auf der Karte im Flur"
			/>
		</div>
		<button class="btn-primary sm:col-span-2">Gutschein speichern</button>
	</form>
</section>

{#if done.length}
	<section class="card p-0" aria-labelledby="done-heading">
		<h2 id="done-heading" class="px-4 pt-4 text-lg font-bold">Eingelöst und abgelaufen</h2>
		<ul class="mt-2 divide-y divide-line">
			{#each done as v (v.id)}
				<li class="flex items-center gap-3 px-4 py-2" data-testid="voucher-done">
					<div class="min-w-0 grow">
						<p>{v.title}{v.fromName ? ` von ${v.fromName}` : ''}</p>
						<p class="text-sm text-muted">{v.left}</p>
					</div>
					{#if v.state === 'used'}
						<form method="POST" action="?/used" {@attach enhanced()}>
							<input type="hidden" name="id" value={v.id} />
							<button class="btn-ghost px-3" aria-label="{v.title} wieder öffnen">↩</button>
						</form>
					{/if}
					<form
						method="POST"
						action="?/remove"
						{@attach enhanced(confirmFirst(`„${v.title}“ löschen?`))}
					>
						<input type="hidden" name="id" value={v.id} />
						<button class="btn-ghost min-w-11 px-0 text-danger" aria-label="{v.title} löschen">
							<Trash2 class="size-5" aria-hidden="true" />
						</button>
					</form>
				</li>
			{/each}
		</ul>
	</section>
{/if}
