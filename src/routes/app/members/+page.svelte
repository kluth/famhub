<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Plus from '@lucide/svelte/icons/plus';
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import CopyLink from '#lib/components/CopyLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import ProfilePicker from '#lib/components/ProfilePicker.svelte';
	import { PIN_HTML_PATTERN } from '#lib/profile.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const fmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' });
	let showAddChild = $state(false);
	const hasChildren = $derived(data.members.some((m) => m.role === 'child'));
	const pinHint = (m: (typeof data.members)[number]) =>
		m.hasPin
			? 'PIN gesetzt'
			: m.role === 'parent'
				? 'keine PIN – Tablet-Anmeldung nicht möglich'
				: 'ohne PIN';
</script>

<svelte:head><title>Mitglieder · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Mitglieder</h1>

<FormError {form} />
{#if form && 'added' in form}
	<p class="alert-success" role="status">{form.added} wurde hinzugefügt.</p>
{/if}

<section class="card">
	<ul class="divide-y divide-line">
		{#each data.members as m (m.id)}
			<li>
				<a
					href="/app/members/{m.id}"
					class="-mx-2 flex min-h-16 items-center gap-4 rounded-control px-2 py-3 hover:bg-raised"
				>
					<Avatar member={m} />
					<div class="min-w-0 grow">
						<p class="font-semibold">{m.displayName}{m.id === data.member?.id ? ' (du)' : ''}</p>
						<p class={['text-sm', m.role === 'parent' && !m.hasPin ? 'text-warn' : 'text-muted']}>
							{m.role === 'parent' ? 'Elternteil' : 'Kind'} · {pinHint(m)}
						</p>
					</div>
					<ChevronRight class="size-5 shrink-0 text-subtle" aria-hidden="true" />
				</a>
			</li>
		{/each}
	</ul>
</section>

{#if isParent}
	<section class="space-y-4 card">
		<div class="flex items-center justify-between gap-3">
			<h2 class="text-lg font-bold">Kind hinzufügen</h2>
			{#if !showAddChild}
				<button class="btn-primary" onclick={() => (showAddChild = true)}>
					<Plus class="size-4" aria-hidden="true" />Kind
				</button>
			{/if}
		</div>
		{#if !showAddChild && !hasChildren}
			<p class="text-sm text-muted">
				Noch keine Kinder in der Familie. Jedes Kind bekommt ein eigenes Bild und eine Farbe – so
				findet es sich am Tablet auch ohne Lesen.
			</p>
		{/if}
		{#if showAddChild}
			<form
				method="POST"
				action="?/addChild"
				class="space-y-4"
				{@attach enhanced(() => async ({ result, update }) => {
					await update();
					if (result.type === 'success') showAddChild = false;
				})}
			>
				<div>
					<label class="label" for="displayName">Name</label>
					<input
						class="input"
						id="displayName"
						name="displayName"
						required
						maxlength="40"
						autocomplete="off"
						enterkeyhint="next"
					/>
				</div>
				<ProfilePicker avatar={data.suggested.avatar} color={data.suggested.color} />
				<div>
					<label class="label" for="pin">PIN (optional, 4–6 Ziffern)</label>
					<input
						class="input w-40"
						id="pin"
						name="pin"
						inputmode="numeric"
						pattern={PIN_HTML_PATTERN}
						maxlength="6"
						autocomplete="off"
						enterkeyhint="done"
						aria-describedby="pin-hinweis"
					/>
					<p class="mt-1 text-xs text-muted" id="pin-hinweis">
						Ohne PIN tippt das Kind am Tablet einfach auf seinen Avatar – praktisch für Kleinkinder.
					</p>
				</div>
				<div class="flex gap-2">
					<button class="btn-primary">Hinzufügen</button>
					<button type="button" class="btn-secondary" onclick={() => (showAddChild = false)}>
						Abbrechen
					</button>
				</div>
			</form>
		{/if}
	</section>

	<section class="space-y-4 card">
		<h2 class="text-lg font-bold">Weiteren Erwachsenen einladen</h2>
		<p class="text-sm text-muted">
			Erzeuge einen Einladungslink (7 Tage gültig, einmal verwendbar) und schicke ihn z. B. per
			Messenger.
		</p>
		{#if form && 'inviteUrl' in form && form.inviteUrl}
			<CopyLink url={form.inviteUrl} />
		{/if}
		<form
			method="POST"
			action="?/inviteAdult"
			{@attach enhanced()}
			class="flex flex-wrap items-end gap-3"
		>
			<div class="grow">
				<label class="label" for="label">Für wen? (optional)</label>
				<input
					class="input"
					id="label"
					name="label"
					placeholder="z. B. Papa"
					autocomplete="off"
					enterkeyhint="go"
				/>
			</div>
			<button class="btn-primary">Einladungslink erstellen</button>
		</form>
		{#if data.invites.length}
			<ul class="divide-y divide-line">
				{#each data.invites as invite (invite.id)}
					<li class="flex items-center justify-between gap-3 py-2 text-sm">
						<span>{invite.label || 'Einladung'} · gültig bis {fmt.format(invite.expiresAt)}</span>
						<form method="POST" action="?/revokeInvite" {@attach enhanced()}>
							<input type="hidden" name="id" value={invite.id} />
							<button class="btn-danger">Widerrufen</button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}
