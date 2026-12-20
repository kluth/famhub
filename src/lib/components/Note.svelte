<script lang="ts">
	import Avatar from './Avatar.svelte';
	import { NOTE_STYLES, type NoteColorName } from '#lib/notes.js';
	import type { Snippet } from 'svelte';

	type Post = {
		id: string;
		text: string;
		color: NoteColorName;
		pinned: boolean;
		expiresAt: Date | null;
		createdAt: Date;
		author: { displayName: string; avatar: string; color: string } | null;
	};

	let {
		post,
		timezone,
		size = 'md',
		actions,
		onclick
	}: {
		post: Post;
		timezone: string;
		size?: 'md' | 'lg';
		actions?: Snippet;
		onclick?: () => void;
	} = $props();

	const style = $derived(NOTE_STYLES[post.color]);
	const when = $derived(formatWhen(post.createdAt, timezone));

	function formatWhen(date: Date, timeZone: string) {
		const now = new Date();
		const diffMin = Math.round((now.getTime() - date.getTime()) / 60000);
		if (diffMin < 1) return 'gerade eben';
		if (diffMin < 60) return `vor ${diffMin} Min.`;
		const sameDay =
			date.toLocaleDateString('de-DE', { timeZone }) ===
			now.toLocaleDateString('de-DE', { timeZone });
		const time = date.toLocaleTimeString('de-DE', { timeZone, hour: '2-digit', minute: '2-digit' });
		if (sameDay) return `heute, ${time}`;
		return date.toLocaleDateString('de-DE', {
			timeZone,
			weekday: 'short',
			day: 'numeric',
			month: 'short'
		});
	}
</script>

{#snippet content()}
	{#if post.pinned}
		<span class="absolute -top-2 right-3 text-2xl" title="Angeheftet" aria-label="Angeheftet">
			📌
		</span>
	{/if}
	<p class="break-words whitespace-pre-line {size === 'lg' ? 'text-xl leading-snug' : ''}">
		{post.text}
	</p>
	<div class="mt-auto flex items-center gap-2 text-sm text-stone-600">
		{#if post.author}
			<Avatar member={post.author} size="sm" />
			<span class="font-semibold">{post.author.displayName}</span>
		{/if}
		<span class="ml-auto">
			{#if post.expiresAt}<span title="Läuft automatisch ab">⏳</span>{/if}
			{when}
		</span>
	</div>
	{#if actions}
		<div class="flex flex-wrap gap-2">{@render actions()}</div>
	{/if}
{/snippet}

{#if onclick}
	<button
		type="button"
		{onclick}
		class="relative flex w-full flex-col gap-3 rounded-2xl p-4 text-left shadow-sm ring-1 active:scale-[0.98] {style.bg} {style.ring}"
		data-testid="note"
		data-post-id={post.id}
	>
		{@render content()}
	</button>
{:else}
	<article
		class="relative flex w-full flex-col gap-3 rounded-2xl p-4 shadow-sm ring-1 {style.bg} {style.ring}"
		data-testid="note"
		data-post-id={post.id}
	>
		{@render content()}
	</article>
{/if}
