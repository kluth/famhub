<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const dm = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;
</script>

<svelte:head>
	<title>Haussitter · {data.family}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="mx-auto max-w-xl space-y-4 p-4">
	<h1 class="text-2xl font-bold">🏡 Hallo {data.name}!</h1>
	<p class="text-muted">
		Danke, dass du bei {data.family} nach dem Rechten schaust ({dm(data.from)}–{dm(data.to)}).
	</p>
	{#if data.note}<p class="card whitespace-pre-line">{data.note}</p>{/if}
	<FormError {form} />
	{#if form && 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}

	{#if data.storm}
		<section class="space-y-1 alert-warn" role="alert" data-testid="sitter-storm">
			<p class="font-bold">⛈️ {data.storm.title}</p>
			<ul class="list-disc pl-5">
				{#each data.storm.steps as step (step)}<li>{step}</li>{/each}
			</ul>
		</section>
	{/if}
	{#if !data.active}
		<p class="card text-muted">Heute ist nichts zu tun.</p>
	{:else if !data.todos.length}
		<p class="card text-muted">Heute steht nichts an – schönen Tag!</p>
	{:else}
		<h2 class="text-lg font-bold">Heute</h2>
		<ul class="space-y-3">
			{#each data.todos as t (t.key)}
				<li class="space-y-2 card" data-testid="sitter-todo">
					<p class="font-semibold">
						{t.icon}
						{t.label}{t.detail ? `: ${t.detail}` : ''}
					</p>
					{#if t.done}
						<p class="text-success">✅ Erledigt{t.photo ? ' (mit Foto)' : ''}</p>
					{:else}
						<form
							method="POST"
							action="?/done"
							enctype="multipart/form-data"
							class="flex flex-wrap items-center gap-2"
							{@attach enhanced()}
						>
							<input type="hidden" name="task" value={t.key} />
							<label class="text-sm">
								<span class="sr-only">Foto für {t.label} (optional)</span>
								<input type="file" name="photo" accept="image/*" capture="environment" />
							</label>
							<button class="btn-primary">Erledigt</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</main>
