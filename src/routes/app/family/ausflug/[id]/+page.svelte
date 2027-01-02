<script lang="ts">
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const o = $derived(data.outing);
	const keep: SubmitFunction =
		() =>
		async ({ update }) =>
			update({ reset: false });
	const de = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}`;
</script>

<svelte:head><title>{o.title} · Ausflug · FamHub</title></svelte:head>

<BackLink href="/app/family#ausfluege" label="Ausflüge" />
<h1 class="text-2xl font-bold">🌳 {o.title}</h1>
<p class="text-muted">
	{[
		o.place,
		o.startOn ? `am ${de(o.startOn)}` : null,
		o.doneOn ? `zuletzt am ${de(o.doneOn)}` : null
	]
		.filter(Boolean)
		.join(' · ') || 'Ausflug vorbereiten'}
</p>

<FormError {form} fields={['where', 'items']} />
{#if form && 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}

{#if o.nextTime}
	<p class="alert-warn" data-testid="next-time-hint">📝 Letztes Mal notiert: {o.nextTime}</p>
{/if}

<section class="space-y-3 card" aria-labelledby="weather-heading">
	<h2 id="weather-heading" class="text-lg font-bold">🌤️ Wetter am Ziel</h2>
	{#if data.weather}
		<p class="text-lg" data-testid="outing-weather">{data.weather.line}</p>
		{#if data.weather.missing.length}
			<form
				method="POST"
				action="?/pack"
				class="flex flex-wrap items-center gap-2"
				{@attach enhanced(keep)}
			>
				<input type="hidden" name="items" value={data.weather.missing.join(', ')} />
				<span class="text-sm">Passend dazu: {data.weather.missing.join(', ')}</span>
				<button class="btn-secondary px-3" data-testid="weather-pack">Einpacken</button>
			</form>
		{/if}
	{:else if data.weatherNote}
		<p class="text-muted">{data.weatherNote}</p>
	{/if}
	<form
		method="POST"
		action="?/locate"
		class="flex flex-wrap items-end gap-2"
		{@attach enhanced(keep)}
	>
		<div class="grow">
			<label class="label" for="where">
				{o.geoLabel ? `Zielort: ${o.geoLabel}` : 'Wo genau? (für das Wetter)'}
			</label>
			<input
				class="input"
				id="where"
				name="where"
				maxlength="80"
				required
				value={(form && 'values' in form ? form.values?.where : null) ?? o.place ?? ''}
				placeholder="z. B. Musterstadt"
				aria-invalid={form?.field === 'where' || undefined}
				aria-describedby={form?.field === 'where' ? 'where-fehler' : undefined}
			/>
			<FieldError {form} name="where" />
		</div>
		<button class="btn-secondary">{o.geoLabel ? 'Ändern' : 'Ort suchen'}</button>
	</form>
</section>

<section class="card p-0" aria-labelledby="pack-heading" data-testid="packing">
	<h2 id="pack-heading" class="flex items-baseline justify-between px-4 pt-4 text-lg font-bold">
		<span>🎒 Packliste</span>
		{#if data.progress.total}
			<span class="text-sm font-normal text-muted" data-testid="pack-progress">
				{data.progress.done} von {data.progress.total} eingepackt
			</span>
		{/if}
	</h2>
	{#if !o.packing.length}
		<p class="px-4 pt-2 text-sm text-muted">
			Noch leer. Nimm eine Vorlage oder schreib selbst etwas dazu.
		</p>
	{/if}
	<ul class="mt-2 divide-y divide-line">
		{#each o.packing as item, i (item.text)}
			<li class="flex items-center gap-2 px-4" data-testid="pack-item">
				<form method="POST" action="?/toggle" class="grow" {@attach enhanced(keep)}>
					<input type="hidden" name="index" value={i} />
					<button
						class="flex min-h-12 w-full items-center gap-3 text-left"
						aria-pressed={item.done}
					>
						<span
							class="flex size-6 shrink-0 items-center justify-center rounded border-2 {item.done
								? 'border-success bg-success text-black'
								: 'border-line'}"
							aria-hidden="true"
						>
							{item.done ? '✓' : ''}
						</span>
						<span class={item.done ? 'text-muted line-through' : ''}>{item.text}</span>
					</button>
				</form>
				<form method="POST" action="?/removeItem" {@attach enhanced(keep)}>
					<input type="hidden" name="index" value={i} />
					<button class="btn-ghost min-w-11 px-0 text-danger" aria-label="{item.text} streichen">
						<Trash2 class="size-5" aria-hidden="true" />
					</button>
				</form>
			</li>
		{/each}
	</ul>
	<div class="space-y-3 border-t border-line p-4">
		<p class="text-sm font-semibold">Vorlagen</p>
		<div class="flex flex-wrap gap-2">
			{#each data.templates as t (t.key)}
				<form method="POST" action="?/pack" {@attach enhanced(keep)}>
					<input type="hidden" name="template" value={t.key} />
					<button class="{t.suggested ? 'btn-secondary' : 'btn-ghost border border-line'} px-3">
						{t.icon}
						{t.label}{t.suggested ? ' ★' : ''}
					</button>
				</form>
			{/each}
		</div>
		<form method="POST" action="?/pack" class="flex flex-wrap items-end gap-2" {@attach enhanced()}>
			<div class="grow">
				<label class="label" for="items">Selbst dazuschreiben (mit Komma trennen)</label>
				<input
					class="input"
					id="items"
					name="items"
					maxlength="600"
					placeholder="z. B. Fußball, Fernglas"
				/>
			</div>
			<button class="btn-secondary">Dazu</button>
		</form>
		{#if data.progress.done}
			<form method="POST" action="?/reset" {@attach enhanced()}>
				<button class="btn-ghost px-3">Zurück und fürs nächste Mal leeren</button>
			</form>
		{/if}
	</div>
</section>

<section class="space-y-2 card" aria-labelledby="next-heading">
	<h2 id="next-heading" class="text-lg font-bold">📝 Fürs nächste Mal</h2>
	<p class="hint text-sm text-muted">
		Was war gut, was lieber anders? Steht beim nächsten Mal ganz oben.
	</p>
	<form method="POST" action="?/nextTime" class="space-y-2" {@attach enhanced(keep)}>
		<label class="sr-only" for="nextTime">Notiz fürs nächste Mal</label>
		<textarea
			class="input"
			id="nextTime"
			name="nextTime"
			rows="3"
			maxlength="500"
			placeholder="z. B. Parkhaus B ist günstiger, Spielplatz hinten bei den Ziegen"
			value={o.nextTime ?? ''}></textarea>
		<button class="btn-secondary">Notiz speichern</button>
	</form>
</section>
