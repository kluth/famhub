<script lang="ts">
	import Smartphone from '@lucide/svelte/icons/smartphone';
	import X from '@lucide/svelte/icons/x';
	import { untrack } from 'svelte';
	import Avatar from './Avatar.svelte';

	/**
	 * Anmelden per Bestätigung auf dem eigenen Handy (krank, heiser, Maske): fragt an und
	 * schaut alle 2 Sekunden nach, ob bestätigt wurde.
	 */
	let {
		member,
		onapproved,
		onclose
	}: {
		member: { id: string; displayName: string; avatar: string; color: string };
		onapproved: () => void;
		onclose: () => void;
	} = $props();

	let message = $state('Frage an …');
	let failed = $state(false);

	$effect(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		// Nur einmal anfragen: neue Daten (Live-Aktualisierung) dürfen keine zweite Anfrage auslösen
		const memberId = untrack(() => member.id);
		async function poll(id: string) {
			if (stopped) return;
			const res = await fetch(`/kiosk/session/ask/${id}`).catch(() => null);
			const body = res?.ok ? ((await res.json()) as { status: string }) : null;
			if (stopped) return;
			if (body?.status === 'approved') return onapproved();
			if (body?.status === 'declined') {
				message = 'Auf dem Handy abgelehnt.';
				failed = true;
				return;
			}
			if (body?.status === 'expired') {
				message = 'Keine Bestätigung bekommen. Bitte noch einmal versuchen.';
				failed = true;
				return;
			}
			timer = setTimeout(() => void poll(id), 2000);
		}
		void (async () => {
			const res = await fetch('/kiosk/session/ask', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ memberId })
			}).catch(() => null);
			const body = res
				? ((await res.json().catch(() => ({}))) as {
						ok?: boolean;
						id?: string;
						error?: string;
						hint?: string;
					})
				: {};
			if (stopped) return;
			if (!body.ok || !body.id) {
				message = body.error ?? 'Keine Verbindung zum Server.';
				failed = true;
				return;
			}
			message = body.hint ?? 'Schau auf dein Handy und tippe auf die Mitteilung.';
			void poll(body.id);
		})();
		return () => {
			stopped = true;
			clearTimeout(timer);
		};
	});
</script>

<div class="scrim" role="dialog" aria-modal="true" aria-label="Am Handy bestätigen">
	<div class="w-[30rem] panel p-6" data-testid="phone-confirm">
		<div class="flex flex-col items-center gap-4 text-center">
			<Avatar {member} size="lg" />
			<p class="text-2xl font-bold">{member.displayName}</p>
			<Smartphone
				class="size-12 {failed ? 'text-muted' : 'text-accent motion-safe:animate-pulse'}"
				aria-hidden="true"
			/>
			<p class="text-lg" role="status">{message}</p>
		</div>
		<button
			type="button"
			class="mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-card text-lg font-semibold text-muted active:bg-raised"
			onclick={onclose}
		>
			<X class="size-6" aria-hidden="true" />{failed ? 'Schließen' : 'Abbrechen'}
		</button>
	</div>
</div>
