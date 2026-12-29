<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { STEP_KINDS } from '#lib/routines.js';
	import { KIOSK_PAGES } from '#lib/voice/intents.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const kinds = Object.entries(STEP_KINDS);
	const pages = Object.entries(KIOSK_PAGES);
	const iconOf = (k: string) => STEP_KINDS[k as keyof typeof STEP_KINDS]?.icon ?? '•';
	const timeFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' });
</script>

<svelte:head><title>Routinen · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">⚡ Eigene Routinen</h1>
<p class="text-muted">
	Ein Satz am Tablet – und FamHub erledigt mehrere Dinge auf einmal. „Wir haben verschlafen!“ zeigt
	die Schnell-fertig-Liste, schaut, wer fahren kann, und warnt vor Terminen. Jede Funktion der App
	kann ein Baustein sein: Der Baustein „Sprachbefehl“ nimmt jeden Satz, den das Tablet versteht. Die
	Bausteine laufen nacheinander – oder mit „⇉ gleichzeitig“ zusammen mit dem Baustein davor; das
	Tablet fasst alles in der Reihenfolge der Liste zu einer Ansage zusammen. Routinen „im
	Schnellzugriff“ stehen am Tablet auch als Knopf bereit.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

<section class="space-y-3 card" aria-labelledby="new-h">
	<h2 id="new-h" class="text-lg font-bold">Neue Routine</h2>
	<div class="flex flex-wrap gap-2">
		{#each data.templates as t (t.key)}
			<form method="POST" action="?/template" {@attach enhanced()}>
				<input type="hidden" name="key" value={t.key} />
				<button class="btn-secondary">Vorlage: {t.icon} {t.name}</button>
			</form>
		{/each}
	</div>
	<form
		method="POST"
		action="?/create"
		class="grid gap-2 sm:grid-cols-[5rem_1fr_1fr_auto] sm:items-end"
		data-testid="routine-new"
		{@attach enhanced()}
	>
		<label class="block">
			<span class="text-sm">Symbol</span>
			<input name="icon" class="input" maxlength="4" placeholder="⚡" />
		</label>
		<label class="block">
			<span class="text-sm">Name</span>
			<input
				name="name"
				class="input"
				required
				maxlength="40"
				placeholder="Wir haben verschlafen"
			/>
		</label>
		<label class="block">
			<span class="text-sm">Auslöse-Satz (optional)</span>
			<input name="phrases" class="input" maxlength="200" placeholder="Wir sind zu spät" />
		</label>
		<button class="btn-primary">Anlegen</button>
	</form>
</section>

<datalist id="voice-examples">
	{#each data.examples as e (e)}
		<option value={e}></option>
	{/each}
</datalist>

{#each data.routines as r (r.id)}
	<section class="space-y-3 card" aria-labelledby="r-{r.id}" data-testid="routine">
		<h2 id="r-{r.id}" class="text-lg font-bold">
			{r.icon}
			{r.name}
			{#if !r.enabled}<span class="text-sm font-normal text-muted">(aus)</span>{/if}
		</h2>
		<p class="text-sm text-muted">
			Sag am Tablet: {r.phrases.map((p) => `„${p}“`).join(' oder ')}
			{#if r.lastRunAt}· zuletzt {timeFmt.format(new Date(r.lastRunAt))}{/if}
		</p>

		<ol class="space-y-2" aria-label="Bausteine von {r.name}">
			{#each r.steps as s, i (i)}
				<li
					class="flex flex-wrap items-center gap-2 rounded border border-line p-2 {s.together
						? 'ml-6 border-l-4 border-l-accent'
						: ''}"
					data-testid="routine-step"
				>
					<span class="grow">
						{#if s.together}<span class="block text-sm font-semibold text-accent">
								⇉ gleichzeitig mit dem davor
							</span>{/if}
						{iconOf(s.kind)}
						{s.summary}
					</span>
					{#if i > 0}
						<form method="POST" action="?/together" {@attach enhanced()}>
							<input type="hidden" name="id" value={r.id} />
							<input type="hidden" name="index" value={i} />
							<button
								class="btn-secondary"
								aria-pressed={s.together}
								aria-label="Baustein {i + 1} ⇉ gleichzeitig"
							>
								⇉ gleichzeitig
							</button>
						</form>
					{/if}
					<form method="POST" action="?/moveStep" {@attach enhanced()}>
						<input type="hidden" name="id" value={r.id} />
						<input type="hidden" name="index" value={i} />
						<input type="hidden" name="dir" value="up" />
						<button
							class="btn-secondary"
							disabled={i === 0}
							aria-label="Baustein {i + 1} nach oben"
						>
							↑
						</button>
					</form>
					<form method="POST" action="?/moveStep" {@attach enhanced()}>
						<input type="hidden" name="id" value={r.id} />
						<input type="hidden" name="index" value={i} />
						<input type="hidden" name="dir" value="down" />
						<button
							class="btn-secondary"
							disabled={i === r.steps.length - 1}
							aria-label="Baustein {i + 1} nach unten"
						>
							↓
						</button>
					</form>
					<form method="POST" action="?/removeStep" {@attach enhanced()}>
						<input type="hidden" name="id" value={r.id} />
						<input type="hidden" name="index" value={i} />
						<button class="btn-secondary" aria-label="Baustein {i + 1} entfernen">✕</button>
					</form>
				</li>
			{:else}
				<li class="text-muted">Noch keine Bausteine.</li>
			{/each}
		</ol>

		<details class="rounded border border-line p-2">
			<summary class="cursor-pointer font-semibold">➕ Baustein hinzufügen</summary>
			<form
				method="POST"
				action="?/addStep"
				class="mt-2 grid gap-2 sm:grid-cols-2"
				data-testid="routine-add-step"
				{@attach enhanced()}
			>
				<input type="hidden" name="id" value={r.id} />
				<label class="block sm:col-span-2">
					<span class="text-sm">Baustein</span>
					<select name="kind" class="input">
						{#each kinds as [k, v] (k)}
							<option value={k}>{v.icon} {v.label} – {v.hint}</option>
						{/each}
					</select>
				</label>
				<label class="block sm:col-span-2">
					<span class="text-sm">Text (Ansage, Befehl, Name der Checkliste, Push oder Timer)</span>
					<input name="text" class="input" maxlength="200" list="voice-examples" />
				</label>
				<label class="block">
					<span class="text-sm">Punkte der Checkliste (je Zeile)</span>
					<textarea name="items" class="input" rows="3"></textarea>
				</label>
				<div class="space-y-2">
					<label class="block">
						<span class="text-sm">Minuten (Timer, Fahren, Konflikte)</span>
						<input name="minutes" class="input" inputmode="numeric" />
					</label>
					<label class="block">
						<span class="text-sm">Seite am Tablet</span>
						<select name="page" class="input">
							<option value="">–</option>
							{#each pages as [p, label] (p)}
								<option value={p}>{label}</option>
							{/each}
						</select>
					</label>
				</div>
				{#if r.steps.length}
					<label class="flex items-center gap-2 sm:col-span-2">
						<input type="checkbox" name="together" /> Gleichzeitig mit dem Baustein davor
					</label>
				{/if}
				<button class="btn-primary sm:col-span-2">Baustein hinzufügen</button>
			</form>
		</details>

		<details class="rounded border border-line p-2">
			<summary class="cursor-pointer font-semibold">⚙️ Einstellungen</summary>
			<form method="POST" action="?/update" class="mt-2 space-y-2" {@attach enhanced()}>
				<input type="hidden" name="id" value={r.id} />
				<div class="grid gap-2 sm:grid-cols-[5rem_1fr]">
					<label class="block">
						<span class="text-sm">Symbol</span>
						<input name="icon" class="input" maxlength="4" value={r.icon} />
					</label>
					<label class="block">
						<span class="text-sm">Name</span>
						<input name="name" class="input" required maxlength="40" value={r.name} />
					</label>
				</div>
				<label class="block">
					<span class="text-sm">Auslöse-Sätze (je Zeile)</span>
					<textarea name="phrases" class="input" rows="3" value={r.phrases.join('\n')}></textarea>
				</label>
				<label class="flex items-center gap-2">
					<input type="checkbox" name="enabled" checked={r.enabled} /> Eingeschaltet
				</label>
				<label class="flex items-center gap-2">
					<input type="checkbox" name="onTablet" checked={r.onTablet} /> Als Knopf im Schnellzugriff am
					Tablet
				</label>
				<label class="flex items-center gap-2">
					<input type="checkbox" name="parentsOnly" checked={r.parentsOnly} /> Nur Erwachsene dürfen auslösen
				</label>
				<button class="btn-primary">Speichern</button>
			</form>
			<form method="POST" action="?/remove" class="mt-2" {@attach enhanced()}>
				<input type="hidden" name="id" value={r.id} />
				<button class="btn-secondary">Routine löschen</button>
			</form>
		</details>
	</section>
{/each}
