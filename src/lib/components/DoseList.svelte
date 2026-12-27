<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import Avatar from './Avatar.svelte';
	import { enhanced } from '#lib/forms.js';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import type { DoseSlot } from '#lib/health.js';
	import type { SubmitFunction } from '$app/forms';
	import type { PublicMember } from '#lib/server/public.js';

	type Props = {
		slots: DoseSlot[];
		doses: { id: string; medicationId: string; time: string }[];
		asNeeded: {
			id: string;
			memberId: string;
			name: string;
			dose: string | null;
			given: string[];
			/** Mindestabstand/Höchstmenge: frühestens wieder ab */
			next?: string | null;
		}[];
		members: PublicMember[];
		/** Nur diese Personen (Babysitter: Kinder) */
		only?: string[] | null;
		/** Babysitter-Modus: abhaken ohne Anmeldung */
		open?: boolean;
	};
	let { slots, doses, asNeeded, members, only = null, open = false }: Props = $props();

	/** Medizin haken nur Eltern oder Gäste ab (oder die Babysitterin); sonst erst anmelden lassen */
	function gate(e: MouseEvent) {
		if (open || ctx.activeMember?.role === 'parent' || ctx.activeMember?.role === 'guest') return;
		e.preventDefault();
		const form = (e.currentTarget as HTMLButtonElement).form;
		if (ctx.activeMember) {
			ctx.notify('Medizin hakt nur Mama oder Papa ab.');
			return;
		}
		ctx.withMember(() => {
			if (ctx.activeMember?.role === 'parent' || ctx.activeMember?.role === 'guest')
				form?.requestSubmit();
			else ctx.notify('Medizin hakt nur Mama oder Papa ab.');
		}, 'Mama oder Papa: bitte unten aufs Bild tippen 👇');
	}
	const ctx = kiosk();

	const shown = $derived(slots.filter((s) => !only || only.includes(s.memberId)));
	const needed = $derived(asNeeded.filter((m) => !only || only.includes(m.memberId)));
	const memberOf = (id: string) => members.find((m) => m.id === id);
	/** Gerade abgeschickt: sofort sichtbar, bis der Server antwortet */
	let busy = $state<string | null>(null);
	function submit(key: string): SubmitFunction {
		const inner = kioskSubmit(ctx);
		return (input) => {
			busy = key;
			const after = inner(input);
			return async (opts) => {
				try {
					if (typeof after === 'function') await after(opts);
				} finally {
					busy = null;
				}
			};
		};
	}
	const doseOf = (s: DoseSlot) =>
		doses.find((d) => d.medicationId === s.medicationId && d.time === s.time);
</script>

{#if !shown.length && !needed.length}
	<div class="flex flex-col items-center gap-2 py-8 text-center" data-testid="dose-empty">
		<span class="text-6xl" aria-hidden="true">🌿</span>
		<p class="text-2xl font-semibold">Heute ist keine Medizin dran.</p>
		<p class="text-lg text-muted">Medikamente tragen Mama oder Papa in der App ein.</p>
	</div>
{:else}
	<ul class="space-y-2" data-testid="dose-list">
		{#each shown as s (s.medicationId + s.time)}
			<li
				class="flex items-center gap-3 rounded-card border p-3 {s.given
					? 'border-line bg-surface'
					: s.inMinutes < -15
						? 'border-danger/60 bg-danger-soft'
						: 'border-line bg-raised'}"
				data-testid="kiosk-dose"
			>
				<span class="flex w-20 shrink-0 flex-col">
					<span class="text-2xl font-bold tabular-nums">{s.time}</span>
					{#if !s.given && s.inMinutes < -15}
						<span class="text-base font-semibold text-danger">⚠ fällig</span>
					{:else if !s.given && s.inMinutes <= 30}
						<span class="text-base font-semibold text-warn">gleich</span>
					{/if}
				</span>
				{#if memberOf(s.memberId)}<Avatar member={memberOf(s.memberId)!} size="md" />{/if}
				<span class="min-w-0 grow">
					<span class="block text-xl font-bold">{s.name}</span>
					<span class="text-lg text-muted">
						{memberOf(s.memberId)?.displayName ?? ''}{s.dose ? ` · ${s.dose}` : ''}
					</span>
				</span>
				{#if s.given}
					<span class="flex items-center gap-1 text-lg font-semibold text-success">
						<Check class="size-6" aria-hidden="true" />Gegeben
					</span>
					<form
						method="POST"
						action="/kiosk/health?/undo"
						{@attach enhanced(submit(`${s.medicationId}${s.time}`))}
					>
						<input type="hidden" name="id" value={doseOf(s)?.id} />
						<button
							class="btn-ghost min-h-14 px-3"
							aria-label="{s.name} {s.time}: zurücknehmen"
							onclick={gate}
						>
							<Undo2 class="size-5" aria-hidden="true" />
						</button>
					</form>
				{:else}
					<form
						method="POST"
						action="/kiosk/health?/give"
						{@attach enhanced(submit(`${s.medicationId}${s.time}`))}
					>
						<input type="hidden" name="medicationId" value={s.medicationId} />
						<input type="hidden" name="time" value={s.time} />
						<button
							class="btn-primary min-h-14 px-6 text-xl active:scale-95 {busy ===
							`${s.medicationId}${s.time}`
								? 'animate-pulse'
								: ''}"
							aria-busy={busy === `${s.medicationId}${s.time}` || undefined}
							aria-label="{s.name} {s.time}: gegeben"
							onclick={gate}
						>
							<Check class="size-6" aria-hidden="true" />Gegeben
						</button>
					</form>
				{/if}
			</li>
		{/each}
		{#each needed as m (m.id)}
			<li class="flex items-center gap-3 rounded-card border border-line bg-raised p-3">
				<span class="w-20 shrink-0 text-base leading-tight text-muted">bei Bedarf</span>
				{#if memberOf(m.memberId)}<Avatar member={memberOf(m.memberId)!} size="md" />{/if}
				<span class="min-w-0 grow">
					<span class="block text-xl font-bold">{m.name}</span>
					<span class="text-lg text-muted">
						{memberOf(m.memberId)?.displayName ?? ''}{m.dose ? ` · ${m.dose}` : ''}{m.given.length
							? ` · heute ${m.given.join(', ')}`
							: ''}
					</span>
					{#if m.next}
						<span class="block text-lg font-semibold text-warn" data-testid="prn-next">
							wieder ab {m.next} Uhr
						</span>
					{/if}
				</span>
				<form method="POST" action="/kiosk/health?/give" {@attach enhanced(submit(m.id))}>
					<input type="hidden" name="medicationId" value={m.id} />
					<button
						class="btn-secondary min-h-14 px-5 text-lg active:scale-95 {busy === m.id
							? 'animate-pulse'
							: ''}"
						aria-busy={busy === m.id || undefined}
						aria-label="{m.name}: jetzt gegeben"
						onclick={gate}
					>
						Jetzt gegeben
					</button>
				</form>
			</li>
		{/each}
	</ul>
{/if}
