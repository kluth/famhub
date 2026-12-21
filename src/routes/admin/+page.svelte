<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import CopyLink from '#lib/components/CopyLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import LogOut from '@lucide/svelte/icons/log-out';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const fmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' });
</script>

<main class="mx-auto max-w-4xl space-y-6 p-6">
	<header class="flex flex-wrap items-end justify-between gap-4">
		<div>
			<p class="eyebrow">FamHub</p>
			<h1 class="text-2xl font-bold">Server-Administration</h1>
		</div>
		<div class="flex gap-2">
			<a href="/app" class="btn-secondary">Familien-App</a>
			<form method="POST" action="/logout">
				<button class="btn-ghost" aria-label="Abmelden">
					<LogOut class="size-5" aria-hidden="true" />
				</button>
			</form>
		</div>
	</header>

	<section class="space-y-4 card">
		<h2 class="text-lg font-bold">Neue Familie einladen</h2>
		<p class="text-sm text-muted">
			Der Link ist 7 Tage gültig und kann einmal verwendet werden. Die eingeladene Person legt damit
			ihr Konto und ihre Familie an. Auch für deine eigene Familie brauchst du so einen Link.
		</p>
		<FormError {form} />
		{#if form && 'inviteUrl' in form && form.inviteUrl}
			<CopyLink url={form.inviteUrl} />
		{/if}
		<form
			method="POST"
			action="?/createInvite"
			{@attach enhanced()}
			class="flex flex-wrap items-end gap-3"
		>
			<div class="grow">
				<label class="label" for="label">Notiz (optional)</label>
				<input class="input" id="label" name="label" placeholder="z. B. Familie Schmidt" />
			</div>
			<button class="btn-primary">Einladungslink erstellen</button>
		</form>

		{#if data.invites.length}
			<h3 class="pt-2 eyebrow">Offene Einladungen</h3>
			<ul class="divide-y divide-line">
				{#each data.invites as invite (invite.id)}
					<li class="flex items-center justify-between gap-3 py-2 text-sm">
						<span>{invite.label || 'Ohne Notiz'} · gültig bis {fmt.format(invite.expiresAt)}</span>
						<form method="POST" action="?/revokeInvite" {@attach enhanced()}>
							<input type="hidden" name="id" value={invite.id} />
							<button class="btn-danger">Widerrufen</button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<section class="card">
		<h2 class="mb-2 text-lg font-bold">Familien ({data.families.length})</h2>
		{#if data.families.length === 0}
			<p class="text-sm text-muted">Noch keine Familie angelegt.</p>
		{:else}
			<ul class="divide-y divide-line">
				{#each data.families as family (family.id)}
					<li class="flex flex-wrap items-center justify-between gap-3 py-3">
						<div class={['min-w-0', family.disabledAt && 'text-subtle']}>
							<p class="font-semibold">
								{family.name}{family.disabledAt ? ' (gesperrt)' : ''}
							</p>
							<p class="tabular text-sm text-muted">
								{family.memberCount} Mitglieder · {family.deviceCount} Geräte · seit
								{fmt.format(family.createdAt)}
							</p>
						</div>
						<form method="POST" action="?/toggleFamily" {@attach enhanced()}>
							<input type="hidden" name="id" value={family.id} />
							<button class={family.disabledAt ? 'btn-secondary' : 'btn-danger'}>
								{family.disabledAt ? 'Entsperren' : 'Sperren'}
							</button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</main>
