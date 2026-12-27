<script lang="ts">
	import Avatar from './Avatar.svelte';
	import { NOTE_STYLES, type NoteColorName } from '#lib/notes.js';
	import { postPhotoAlt } from '#lib/post-photo.js';
	import type { Snippet } from 'svelte';
	import Hourglass from '@lucide/svelte/icons/hourglass';
	import Pin from '@lucide/svelte/icons/pin';

	type Post = {
		id: string;
		text: string;
		color: NoteColorName;
		pinned: boolean;
		expiresAt: Date | null;
		/** Zeitversetzt: noch nicht für andere sichtbar */
		showAt?: Date | null;
		createdAt: Date;
		author: { displayName: string; avatar: string; color: string } | null;
		photo?: { width: number; height: number } | null;
		/** Geheim vor jemandem bzw. nur für die schreibende Person */
		secret?: boolean;
		private?: boolean;
	};

	let {
		post,
		timezone,
		size = 'md',
		compact = false,
		actions,
		onclick
	}: {
		post: Post;
		timezone: string;
		size?: 'md' | 'lg';
		/** Startseite: höchstens drei Zeilen, Antippen zeigt alles */
		compact?: boolean;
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

{#snippet photo(p: { width: number; height: number })}
	{#if compact}
		<img
			src="/media/post/{post.id}?thumb"
			alt={postPhotoAlt(post.author?.displayName, post.text)}
			class="h-24 w-full rounded-control object-cover"
			loading="lazy"
			data-testid="note-image"
		/>
	{:else}
		<img
			src="/media/post/{post.id}"
			alt={postPhotoAlt(post.author?.displayName, post.text)}
			width={p.width}
			height={p.height}
			class="h-auto w-full rounded-control object-contain {size === 'lg'
				? 'max-h-[55vh]'
				: 'max-h-96'}"
			loading="lazy"
			data-testid="note-image"
		/>
	{/if}
{/snippet}

{#snippet content()}
	{#if post.pinned}
		<span
			class="absolute top-3 right-3 flex size-7 items-center justify-center rounded-full bg-canvas/60 text-fg"
			title="Angeheftet"
		>
			<Pin class="size-4" aria-hidden="true" /><span class="sr-only">Angeheftet</span>
		</span>
	{/if}
	{#if post.private || post.secret}
		<p class="text-sm font-semibold" data-testid="note-secret">
			{post.private ? '🔒 Nur für dich' : '🤫 Geheim'}
		</p>
	{/if}
	{#if post.showAt}
		<p class="text-sm font-semibold" data-testid="note-scheduled">
			🎁 Überraschung – erscheint am {new Intl.DateTimeFormat('de-DE', {
				day: 'numeric',
				month: 'numeric',
				hour: '2-digit',
				minute: '2-digit',
				timeZone: timezone
			}).format(post.showAt)}
		</p>
	{/if}
	{#if post.photo}
		{@render photo(post.photo)}
	{/if}
	{#if post.text}
		<p
			class="break-words whitespace-pre-line {post.pinned && !post.photo ? 'pr-8' : ''} {size ===
			'lg'
				? 'text-xl leading-snug'
				: ''} {compact ? (post.photo ? 'line-clamp-1' : 'line-clamp-3') : ''}"
		>
			{post.text}
		</p>
	{/if}
	<div class="mt-auto flex items-center gap-2 text-sm text-muted">
		{#if post.author}
			<Avatar member={post.author} size="sm" />
			<span class="font-semibold">{post.author.displayName}</span>
		{/if}
		<span class="ml-auto inline-flex items-center gap-1">
			{#if post.expiresAt}<span class="inline-flex" title="Läuft automatisch ab">
					<Hourglass class="size-3.5" aria-hidden="true" /><span class="sr-only">
						Läuft automatisch ab,
					</span>
				</span>{/if}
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
		class="relative flex w-full flex-col rounded-card border text-left transition-transform active:scale-[0.98] {compact
			? 'gap-2 p-3'
			: 'gap-3 p-4'} {style.bg} {style.ring}"
		data-testid="note"
		data-post-id={post.id}
	>
		{@render content()}
	</button>
{:else}
	<article
		class="relative flex w-full flex-col gap-3 rounded-card border p-4 {style.bg} {style.ring}"
		data-testid="note"
		data-post-id={post.id}
	>
		{@render content()}
	</article>
{/if}
