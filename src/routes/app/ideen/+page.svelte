<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { IDEA_PLACES } from '#lib/boredom.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const placeLabel = (p: string) => IDEA_PLACES.find((x) => x.value === p)?.label ?? p;
</script>

<svelte:head><title>Ideen-Glas · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">🫙 Ideen-Glas</h1>
<p class="hint text-muted">
	Sagt ein Kind am Tablet „Mir ist langweilig“, zieht FamHub eine Idee – passend zum Wetter, zur
	Uhrzeit und zum Alter. Draußen-Ideen gibt es nur, wenn es draußen gerade geht.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

<section class="space-y-3 card" aria-labelledby="own-h" data-testid="ideas-own">
	<h2 id="own-h" class="text-lg font-bold">Eure Ideen</h2>
	{#if data.ideas.length}
		<ul class="space-y-2">
			{#each data.ideas as i (i.id)}
				<li class="flex items-center justify-between gap-3" data-testid="idea">
					<span>
						{i.text}
						<span class="text-sm text-muted">
							· {placeLabel(i.place)}{i.minAge ? ` · ab ${i.minAge}` : ''}
						</span>
					</span>
					<form method="POST" action="?/remove" {@attach enhanced()}>
						<input type="hidden" name="id" value={i.id} />
						<button class="btn-secondary" aria-label="Herausnehmen: {i.text}">Herausnehmen</button>
					</form>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-muted">Noch keine eigenen Ideen – was machen eure Kinder gern?</p>
	{/if}
	<form
		method="POST"
		action="?/add"
		class="space-y-3 border-t border-line pt-3"
		{@attach enhanced()}
	>
		<div>
			<label class="label" for="i-text">Neue Idee</label>
			<input
				class="input"
				id="i-text"
				name="text"
				required
				maxlength="160"
				placeholder="Mit Kreide die Einfahrt bemalen"
			/>
		</div>
		<div class="grid gap-3 sm:grid-cols-2">
			<div>
				<label class="label" for="i-place">Wo</label>
				<select class="input" id="i-place" name="place">
					{#each IDEA_PLACES as p (p.value)}
						<option value={p.value}>{p.label}</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="i-age">Ab welchem Alter</label>
				<input class="input" id="i-age" name="minAge" type="number" min="0" max="18" value="0" />
			</div>
		</div>
		<button class="btn-primary" data-testid="idea-add">Ins Glas</button>
	</form>
</section>

<section class="space-y-2 card" aria-labelledby="def-h">
	<h2 id="def-h" class="text-lg font-bold">Mitgelieferte Ideen</h2>
	<form method="POST" action="?/defaults" {@attach enhanced()}>
		<input type="hidden" name="on" value={data.useDefaults ? '0' : '1'} />
		<p class="text-muted">
			{data.useDefaults ? 'Sind mit im Glas.' : 'Sind nicht dabei.'}
			<button class="ml-2 btn-secondary" data-testid="ideas-defaults">
				{data.useDefaults ? 'Herausnehmen' : 'Wieder dazu'}
			</button>
		</p>
	</form>
	<ul class="list-disc space-y-1 pl-5 text-sm text-muted">
		{#each data.defaults as d (d.id)}
			<li>{d.text}</li>
		{/each}
	</ul>
</section>
