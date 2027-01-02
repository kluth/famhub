<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import BackLink from '#lib/components/BackLink.svelte';
	import MessageRecorder from '#lib/components/MessageRecorder.svelte';
	import VoiceMessageList from '#lib/components/VoiceMessageList.svelte';
	import { VOICE_KEEP_DAYS } from '#lib/together.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let status = $state<{ ok: boolean; text: string } | null>(null);

	async function remove(id: string) {
		const body = new FormData();
		body.set('id', id);
		const res = await fetch('?/delete', {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		}).catch(() => null);
		status = res?.ok
			? { ok: true, text: 'Gelöscht.' }
			: { ok: false, text: 'Löschen hat nicht geklappt. Bitte gleich noch einmal versuchen.' };
		await invalidateAll();
	}
</script>

<svelte:head><title>Sprachnachrichten · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Sprachnachrichten</h1>
<p class="text-sm text-muted">
	Eine kurze Nachricht ans Tablet – die Kinder hören sie dort. Was die Kinder am Tablet aufnehmen,
	kommt hier an. Nachrichten verschwinden nach {VOICE_KEEP_DAYS} Tagen.
</p>

<section class="space-y-3 card" aria-labelledby="send-heading">
	<h2 id="send-heading" class="text-lg font-bold">🎙️ Ans Tablet schicken</h2>
	<MessageRecorder
		endpoint="/app/messages/send"
		label="Aufnehmen"
		wide
		onsent={async () => {
			status = { ok: true, text: 'Geschickt – das Tablet zeigt die Nachricht an.' };
			await invalidateAll();
		}}
		onfail={(text: string) => (status = { ok: false, text })}
	/>
	<p class="hint text-sm text-muted">
		Antippen, sprechen, nochmal antippen zum Senden. Höchstens 2 Minuten. Alle Kinder hören sie am
		Tablet.
	</p>
	{#if status}
		<p class={status.ok ? 'alert-success' : 'alert-error'} role={status.ok ? 'status' : 'alert'}>
			{status.text}
		</p>
	{/if}
</section>

<section class="space-y-3 card" aria-labelledby="list-heading">
	<h2 id="list-heading" class="text-lg font-bold">Nachrichten</h2>
	<VoiceMessageList
		messages={data.messages}
		people={data.people}
		timezone={data.family?.timezone ?? 'Europe/Berlin'}
		viewerId={data.member?.id ?? null}
		ondelete={remove}
	/>
</section>
