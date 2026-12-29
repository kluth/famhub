<script lang="ts">
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { REVIEW_DAYS } from '#lib/topics.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Themen · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">💭 Was beschäftigt …?</h1>
<p class="text-muted">
	{#if data.isParent}
		Wenn ihr es für ein Kind einschaltet, merkt sich FamHub seine Wissensfragen am Tablet („Warum
		ist der Himmel blau?“) und zeigt hier die Themen der letzten {REVIEW_DAYS / 7} Wochen. Das Kind sieht
		dieselbe Liste in seiner App und kann Fragen löschen. Ausschalten löscht alles.
	{:else}
		Deine Eltern sehen hier, welche Wissensfragen du am Tablet gestellt hast. Du kannst jede Frage
		löschen.
	{/if}
</p>

<FormError {form} />
{#if form && 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}

{#if !data.kids.length}
	<p class="card text-muted">Legt zuerst ein Kind in der Familie an.</p>
{/if}
{#each data.kids as k (k.id)}
	<section class="space-y-3 card" aria-labelledby="kid-{k.id}">
		<div class="flex flex-wrap items-center gap-2">
			<h2 id="kid-{k.id}" class="grow text-lg font-bold">{k.name}</h2>
			{#if data.isParent}
				<form method="POST" action="?/toggle" {@attach enhanced()}>
					<input type="hidden" name="memberId" value={k.id} />
					<input type="hidden" name="on" value={k.enabled ? '0' : '1'} />
					<button class="btn-secondary" aria-pressed={k.enabled} data-testid="topics-toggle">
						{k.enabled ? 'Merken: an' : 'Merken: aus'}
					</button>
				</form>
			{/if}
		</div>
		{#if !k.enabled}
			<p class="text-muted">
				{data.isParent ? 'Ausgeschaltet – es wird nichts gemerkt.' : 'Es wird nichts gemerkt.'}
			</p>
		{:else if !k.questions.length}
			<p class="text-muted">Noch keine Fragen in den letzten {REVIEW_DAYS / 7} Wochen.</p>
		{:else}
			{#if k.topics.length}
				<ul class="flex flex-wrap gap-2" aria-label="Themen von {k.name}" data-testid="topics">
					{#each k.topics as t (t.topic)}
						<li class="rounded-full bg-raised px-3 py-1">
							{t.topic}{t.count > 1 ? ` ×${t.count}` : ''}
						</li>
					{/each}
				</ul>
			{/if}
			<details>
				<summary class="cursor-pointer text-accent">Alle Fragen ({k.questions.length})</summary>
				<ul class="mt-2 divide-y divide-line">
					{#each k.questions as q (q.id)}
						<li class="flex items-center gap-2 py-1" data-testid="topic-question">
							<span class="grow">{q.question}</span>
							<form method="POST" action="?/forget" {@attach enhanced()}>
								<input type="hidden" name="id" value={q.id} />
								<button
									class="btn-ghost min-w-11 px-0 text-danger"
									aria-label="Frage löschen: {q.question}"
								>
									<Trash2 class="size-5" aria-hidden="true" />
								</button>
							</form>
						</li>
					{/each}
				</ul>
			</details>
		{/if}
	</section>
{/each}
