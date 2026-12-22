<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import Note from '#lib/components/Note.svelte';
	import NoteComposer from '#lib/components/NoteComposer.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let composer: { reset: () => void; attach: (form: FormData) => void } | undefined = $state();
	let photoBusy = $state(false);
	const isParent = $derived(data.member?.role === 'parent');
	const timezone = $derived(data.family?.timezone ?? 'Europe/Berlin');
</script>

<h1 class="text-2xl font-bold">Pinnwand</h1>

<FormError {form} />

<section class="card">
	<form
		method="POST"
		action="?/create"
		enctype="multipart/form-data"
		class="space-y-4"
		{@attach enhanced(({ formData }) => {
			composer?.attach(formData);
			return async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'success') composer?.reset();
			};
		})}
	>
		<NoteComposer bind:this={composer} bind:busy={photoBusy} />
		<button class="btn-primary" disabled={photoBusy}>An die Pinnwand</button>
	</form>
</section>

{#if data.posts.length === 0}
	<p class="text-center text-muted">Noch keine Nachrichten.</p>
{:else}
	<div class="grid items-start gap-4 sm:grid-cols-2">
		{#each data.posts as post (post.id)}
			<Note {post} {timezone}>
				{#snippet actions()}
					{#if isParent}
						<form method="POST" action="?/pin" {@attach enhanced()}>
							<input type="hidden" name="id" value={post.id} />
							<input type="hidden" name="pinned" value={String(!post.pinned)} />
							<button class="btn-secondary">{post.pinned ? 'Lösen' : 'Anheften'}</button>
						</form>
					{/if}
					{#if isParent || post.author?.id === data.member?.id}
						<form method="POST" action="?/delete" {@attach enhanced()}>
							<input type="hidden" name="id" value={post.id} />
							<button class="btn-danger">Löschen</button>
						</form>
					{/if}
				{/snippet}
			</Note>
		{/each}
	</div>
{/if}
