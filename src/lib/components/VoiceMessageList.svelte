<script lang="ts">
	import Play from '@lucide/svelte/icons/play';
	import Pause from '@lucide/svelte/icons/pause';
	import { invalidateAll } from '$app/navigation';
	import Avatar from './Avatar.svelte';
	import { durationText } from '#lib/together.js';

	type Message = {
		id: string;
		fromMemberId: string | null;
		fromDevice: boolean;
		toMemberId: string | null;
		durationMs: number;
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
		ondelete
	}: {
		messages: Message[];
		people: Person[];
		timezone: string;
		big?: boolean;
		/** Wer schaut? „Von dir“ statt Name */
		viewerId?: string | null;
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
	<p class="text-muted {big ? 'text-lg' : 'text-sm'}">
		Keine Sprachnachrichten in den letzten 7 Tagen.
	</p>
{:else}
	<ul class="space-y-2" data-testid="voice-messages">
		{#each messages as m (m.id)}
			<li
				class="flex items-center gap-3 rounded-card border p-3 {m.listenedAt
					? 'border-line bg-surface'
					: 'border-accent/60 bg-raised'}"
				data-testid="voice-message"
				data-new={!m.listenedAt}
			>
				<button
					type="button"
					class="btn-primary shrink-0 rounded-full {big ? 'size-16' : 'size-12'} p-0"
					aria-label="{from(m)} {toText(m)} {playing === m.id ? 'anhalten' : 'abspielen'}"
					onclick={() => toggle(m)}
				>
					{#if playing === m.id}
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
					<span class="text-sm text-muted">
						{durationText(m.durationMs)} · {when(m.createdAt)}{m.listenedAt ? '' : ' · neu'}
					</span>
				</span>
				{#if ondelete}
					<button
						type="button"
						class="btn-ghost min-h-10 px-2 text-sm text-danger"
						onclick={() => ondelete(m.id)}
					>
						Löschen
					</button>
				{/if}
			</li>
		{/each}
	</ul>
{/if}
