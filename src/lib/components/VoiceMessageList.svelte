<script lang="ts">
	import Play from '@lucide/svelte/icons/play';
	import Pause from '@lucide/svelte/icons/pause';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Lock from '@lucide/svelte/icons/lock';
	import Check from '@lucide/svelte/icons/check';
	import { invalidateAll } from '$app/navigation';
	import Avatar from './Avatar.svelte';
	import { durationText } from '#lib/together.js';

	type Message = {
		id: string;
		fromMemberId: string | null;
		fromDevice: boolean;
		toMemberId: string | null;
		durationMs: number;
		/** „Sag Papa …“: was gesagt wurde (ohne Aufnahme: durationMs 0) */
		text?: string | null;
		listenedAt: string | Date | null;
		createdAt: string | Date;
	};
	type Person = { id: string; displayName: string; avatar: string; color: string };

	let {
		messages,
		people,
		timezone,
		big = false,
		viewerId = null,
		canPlay = () => true,
		onlocked,
		ondelete
	}: {
		messages: Message[];
		people: Person[];
		timezone: string;
		big?: boolean;
		/** Wer schaut? „Von dir“ statt Name */
		viewerId?: string | null;
		/** Darf die angemeldete Person das hören? Sonst 🔒 und `onlocked` */
		canPlay?: (m: Message) => boolean;
		onlocked?: (m: Message) => void;
		ondelete?: (id: string) => void;
	} = $props();

	let playing = $state<string | null>(null);
	let audio: HTMLAudioElement | null = null;
	const personOf = (id: string | null) => people.find((p) => p.id === id);
	const when = (d: string | Date) =>
		new Date(d).toLocaleString('de-DE', {
			timeZone: timezone,
			weekday: 'short',
			hour: '2-digit',
			minute: '2-digit'
		});

	function from(m: Message) {
		if (m.fromMemberId && m.fromMemberId === viewerId) return 'Von dir';
		const name = personOf(m.fromMemberId)?.displayName ?? (m.fromDevice ? 'Tablet' : 'Jemand');
		return `Von ${name}`;
	}
	function toText(m: Message) {
		const p = personOf(m.toMemberId);
		if (p) return p.id === viewerId ? 'an dich' : `an ${p.displayName}`;
		return m.fromDevice ? 'an die Eltern' : 'an alle';
	}

	function toggle(m: Message) {
		if (!canPlay(m)) {
			onlocked?.(m);
			return;
		}
		if (!m.durationMs) {
			// Reine Textnachricht: antippen heißt gelesen
			if (!m.listenedAt) {
				void fetch(`/media/voice/${m.id}`, { method: 'POST' }).then(() => invalidateAll());
			}
			return;
		}
		if (playing === m.id) {
			audio?.pause();
			playing = null;
			return;
		}
		audio?.pause();
		audio = new Audio(`/media/voice/${m.id}`);
		audio.onended = () => (playing = null);
		void audio.play().catch(() => (playing = null));
		playing = m.id;
		if (!m.listenedAt) {
			void fetch(`/media/voice/${m.id}`, { method: 'POST' }).then(() => invalidateAll());
		}
	}

	$effect(() => () => audio?.pause());
</script>

{#if !messages.length}
	<div class="flex items-center gap-3 text-muted {big ? 'text-lg' : 'text-sm'}">
		<span class={big ? 'text-4xl' : 'text-2xl'} aria-hidden="true">📭</span>
		<p>
			Keine Sprachnachrichten in den letzten 7 Tagen.
			{#if !big}<span class="block">Was die Kinder am Tablet aufnehmen, kommt hier an.</span>{/if}
		</p>
	</div>
{:else}
	<ul class="space-y-2" data-testid="voice-messages">
		{#each messages as m (m.id)}
			<li
				class="flex items-center {big
					? 'gap-4 p-3'
					: 'gap-3 p-2.5'} rounded-card border {m.listenedAt
					? 'border-line bg-surface'
					: 'border-accent/60 bg-raised'}"
				data-testid="voice-message"
				data-new={!m.listenedAt}
			>
				<button
					type="button"
					class="btn-primary shrink-0 rounded-full {big ? 'size-16' : 'size-12'} p-0"
					aria-label="{from(m)} {toText(m)} {!canPlay(m)
						? 'gesperrt'
						: !m.durationMs
							? 'gelesen'
							: playing === m.id
								? 'anhalten'
								: 'abspielen'}"
					onclick={() => toggle(m)}
				>
					{#if !canPlay(m)}
						<Lock class="mx-auto size-6" aria-hidden="true" />
					{:else if !m.durationMs}
						<Check class="mx-auto size-6" aria-hidden="true" />
					{:else if playing === m.id}
						<Pause class="mx-auto size-6" aria-hidden="true" />
					{:else}
						<Play class="mx-auto size-6" aria-hidden="true" />
					{/if}
				</button>
				{#if personOf(m.fromMemberId)}
					<Avatar member={personOf(m.fromMemberId)!} size={big ? 'md' : 'sm'} />
				{/if}
				<span class="min-w-0 grow">
					<span class="block font-semibold {big ? 'text-xl' : ''}">
						{from(m)} <span class="font-normal text-muted">{toText(m)}</span>
					</span>
					{#if m.text && canPlay(m)}
						<span class="block {big ? 'text-lg' : ''}" data-testid="voice-text">„{m.text}“</span>
					{/if}
					<span
						class="flex flex-wrap items-center gap-x-2 {big ? 'text-base' : 'text-sm'} text-muted"
					>
						<span class="tabular-nums">
							{m.durationMs ? `${durationText(m.durationMs)} · ` : '💬 '}{when(m.createdAt)}
						</span>
						{#if !m.listenedAt}
							<span
								class="rounded-full bg-accent-soft px-2 text-xs font-bold tracking-wide text-accent uppercase"
							>
								neu
							</span>
						{/if}
					</span>
				</span>
				{#if ondelete}
					<button
						type="button"
						class="btn-ghost min-w-11 shrink-0 px-0 text-danger"
						aria-label="{from(m)} {toText(m)} löschen"
						onclick={() => {
							if (confirm('Sprachnachricht löschen?')) ondelete(m.id);
						}}
					>
						<Trash2 class="size-5" aria-hidden="true" />
					</button>
				{/if}
			</li>
		{/each}
	</ul>
{/if}
