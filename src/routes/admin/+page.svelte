<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import CopyLink from '#lib/components/CopyLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const fmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' });
</script>

<main class="mx-auto max-w-4xl space-y-6 p-6">
	<header class="flex items-center justify-between">
		<div>
			<p class="text-sm font-semibold tracking-wide text-teal-700 uppercase">FamHub</p>
			<h1 class="text-2xl font-bold">Server-Administration</h1>
		</div>
		<div class="flex gap-2">
			<a href="/app" class="btn-secondary">Zur Familien-App</a>
			<form method="POST" action="/logout"><button class="btn-secondary">Abmelden</button></form>
		</div>
	</header>

	<section class="space-y-4 card">
		<h2 class="text-lg font-semibold">Neue Familie einladen</h2>
		<p class="text-sm text-stone-600">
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
			<h3 class="pt-2 font-semibold">Offene Einladungen</h3>
			<ul class="divide-y divide-stone-200">
				{#each data.invites as invite (invite.id)}
					<li class="flex items-center justify-between py-2 text-sm">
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
		<h2 class="mb-4 text-lg font-semibold">Familien ({data.families.length})</h2>
		{#if data.families.length === 0}
			<p class="text-sm text-stone-600">Noch keine Familie angelegt.</p>
		{:else}
			<table class="w-full text-left text-sm">
				<thead class="text-stone-500">
					<tr>
						<th class="py-2">Name</th><th>Mitglieder</th><th>Geräte</th><th>Seit</th><th></th>
					</tr>
				</thead>
				<tbody class="divide-y divide-stone-200">
					{#each data.families as family (family.id)}
						<tr class={family.disabledAt ? 'text-stone-400' : ''}>
							<td class="py-2 font-medium">
								{family.name}{family.disabledAt ? ' (gesperrt)' : ''}
							</td>
							<td>{family.memberCount}</td>
							<td>{family.deviceCount}</td>
							<td>{fmt.format(family.createdAt)}</td>
							<td class="text-right">
								<form method="POST" action="?/toggleFamily" {@attach enhanced()}>
									<input type="hidden" name="id" value={family.id} />
									<button class={family.disabledAt ? 'btn-secondary' : 'btn-danger'}>
										{family.disabledAt ? 'Entsperren' : 'Sperren'}
									</button>
								</form>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
	</section>
</main>
