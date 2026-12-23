<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import Avatar from './Avatar.svelte';
	import { enhanced } from '#lib/forms.js';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import type { DoseSlot } from '#lib/health.js';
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
		}[];
		members: PublicMember[];
		/** Nur diese Personen (Babysitter: Kinder) */
		only?: string[] | null;
	};
	let { slots, doses, asNeeded, members, only = null }: Props = $props();
	const ctx = kiosk();

	const shown = $derived(slots.filter((s) => !only || only.includes(s.memberId)));
	const needed = $derived(asNeeded.filter((m) => !only || only.includes(m.memberId)));
	const memberOf = (id: string) => members.find((m) => m.id === id);
	const doseOf = (s: DoseSlot) =>
		doses.find((d) => d.medicationId === s.medicationId && d.time === s.time);
</script>

{#if !shown.length && !needed.length}
	<p class="text-lg text-muted">Heute ist keine Medizin dran.</p>
{:else}
	<ul class="space-y-2" data-testid="dose-list">
		{#each shown as s (s.medicationId + s.time)}
			<li
				class="flex items-center gap-3 rounded-card border p-3 {s.given
					? 'border-line bg-surface opacity-70'
					: s.inMinutes < -15
						? 'border-danger/60 bg-danger-soft'
						: 'border-line bg-raised'}"
				data-testid="kiosk-dose"
			>
				<span class="w-16 shrink-0 text-xl font-bold tabular-nums">{s.time}</span>
				{#if memberOf(s.memberId)}<Avatar member={memberOf(s.memberId)!} size="md" />{/if}
				<span class="min-w-0 grow">
					<span class="block text-xl font-bold">{s.name}</span>
					<span class="text-muted">
						{memberOf(s.memberId)?.displayName ?? ''}{s.dose ? ` · ${s.dose}` : ''}
					</span>
				</span>
				{#if s.given}
					<span class="flex items-center gap-1 text-lg font-semibold text-success">
						<Check class="size-6" aria-hidden="true" />Gegeben
					</span>
					<form method="POST" action="/kiosk/health?/undo" {@attach enhanced(kioskSubmit(ctx))}>
						<input type="hidden" name="id" value={doseOf(s)?.id} />
						<button class="btn-ghost min-h-14 px-3" aria-label="{s.name} {s.time}: zurücknehmen">
							<Undo2 class="size-5" aria-hidden="true" />
						</button>
					</form>
				{:else}
					<form method="POST" action="/kiosk/health?/give" {@attach enhanced(kioskSubmit(ctx))}>
						<input type="hidden" name="medicationId" value={s.medicationId} />
						<input type="hidden" name="time" value={s.time} />
						<button
							class="btn-primary min-h-14 px-6 text-xl"
							aria-label="{s.name} {s.time}: gegeben"
						>
							Gegeben
						</button>
					</form>
				{/if}
			</li>
		{/each}
		{#each needed as m (m.id)}
			<li class="flex items-center gap-3 rounded-card border border-line bg-raised p-3">
				<span class="w-16 shrink-0 text-sm text-muted">bei Bedarf</span>
				{#if memberOf(m.memberId)}<Avatar member={memberOf(m.memberId)!} size="md" />{/if}
				<span class="min-w-0 grow">
					<span class="block text-xl font-bold">{m.name}</span>
					<span class="text-muted">
						{memberOf(m.memberId)?.displayName ?? ''}{m.dose ? ` · ${m.dose}` : ''}{m.given.length
							? ` · heute ${m.given.join(', ')}`
							: ''}
					</span>
				</span>
				<form method="POST" action="/kiosk/health?/give" {@attach enhanced(kioskSubmit(ctx))}>
					<input type="hidden" name="medicationId" value={m.id} />
					<button class="btn-secondary min-h-14 px-5 text-lg" aria-label="{m.name}: jetzt gegeben">
						Jetzt gegeben
					</button>
				</form>
			</li>
		{/each}
	</ul>
{/if}
