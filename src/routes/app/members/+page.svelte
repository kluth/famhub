<script lang="ts">
	import { roleLabel } from '#lib/roles.js';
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
							{roleLabel(m.role)} · {pinHint(m)}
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

	{#if hasChildren}
		<section class="space-y-3 card" aria-labelledby="phones-heading" data-testid="child-phones">
			<h2 id="phones-heading" class="text-lg font-bold">Kinder mit eigenem Handy</h2>
			<p class="text-sm text-muted">
				Ältere Kinder können FamHub auf dem eigenen Handy nutzen: eigene Termine, Aufgaben,
				Abholung, Wunschzettel, Nachrichten und Mitteilungen. Termine anlegen, Einstellungen und
				alles der Eltern bleiben zu. Das Handy lässt sich jederzeit wieder trennen.
			</p>
			{#if form && 'childSaved' in form}
				<p class="alert-success" role="status">{form.childSaved}</p>
			{/if}
			<ul class="divide-y divide-line">
				{#each data.members.filter((m) => m.role === 'child') as child (child.id)}
					<li class="py-3" data-testid="child-phone">
						<div class="flex flex-wrap items-center gap-3">
							<Avatar member={child} size="sm" />
							<span class="grow font-semibold">
								{child.displayName}
								<span class="font-normal text-muted">
									{data.childPhones.find((p) => p.id === child.id)?.onPhone
										? '· mit eigenem Handy'
										: '· ohne Handy'}
								</span>
							</span>
							<form method="POST" action="?/childQr" {@attach enhanced()}>
								<input type="hidden" name="id" value={child.id} />
								<button
									class="btn-secondary"
									aria-label="QR-Code fürs Handy von {child.displayName}"
								>
									QR-Code fürs Handy
								</button>
							</form>
							{#if data.childPhones.find((p) => p.id === child.id)?.onPhone}
								<form method="POST" action="?/childDisconnect" {@attach enhanced()}>
									<input type="hidden" name="id" value={child.id} />
									<button class="btn-ghost" aria-label="Handy trennen: {child.displayName}">
										Handy trennen
									</button>
								</form>
							{/if}
						</div>
						{#if form && 'childQr' in form && form.childQr?.id === child.id}
							<div class="mt-3 space-y-2" data-testid="child-qr">
								<div class="w-48 rounded-control bg-white p-2">
									<!-- eslint-disable-next-line svelte/no-at-html-tags -- SVG vom Server, nur aus der URL erzeugt -->
									{@html form.childQr.svg}
								</div>
								<p class="text-sm text-muted">
									Mit der Kamera von {child.displayName}s Handy abscannen – der Link gilt einmal.
								</p>
								<CopyLink url={form.childQr.url} />
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<section class="space-y-4 card" aria-labelledby="guests-heading" data-testid="guests">
		<h2 id="guests-heading" class="text-lg font-bold">Gäste: Oma, Opa, Babysitterin</h2>
		<p class="hint text-sm text-muted">
			Gäste dürfen bis zum gewählten Tag mitmachen: Kalender lesen, Einkaufsliste, Timer, Medizin
			und Abendroutine abhaken, Bringen und Abholen übernehmen, Sprachnachrichten. Geld, Fristen,
			Briefe und Einstellungen bleiben zu. Am Ende löscht FamHub Gesicht, Stimme und Handy-Zugang.
		</p>
		{#if form && 'guestSaved' in form}
			<p class="alert-success" role="status">{form.guestSaved}</p>
		{/if}
		{#if data.guests.length}
			<ul class="space-y-3">
				{#each data.guests as g (g.id)}
					<li class="rounded-control border border-line p-3" data-testid="guest">
						<p class="font-semibold">
							<span aria-hidden="true">{g.avatar}</span>
							{g.name}
							<span class="font-normal text-muted">
								{g.active ? `· bis ${g.until}` : `· beendet (${g.until})`}{g.onPhone
									? ' · mit Handy'
									: ''}
							</span>
						</p>
						{#if g.active}
							<div class="mt-2 flex flex-wrap items-end gap-2">
								<form method="POST" action="?/guestQr" {@attach enhanced()}>
									<input type="hidden" name="id" value={g.id} />
									<button class="btn-secondary">QR-Code fürs Handy</button>
								</form>
								<form
									method="POST"
									action="?/extendGuest"
									{@attach enhanced()}
									class="flex items-end gap-2"
								>
									<input type="hidden" name="id" value={g.id} />
									<label class="flex flex-col gap-1 text-sm">
										Bis
										<input type="date" name="until" class="input" value={g.untilDay} required />
									</label>
									<button class="btn-secondary">Ändern</button>
								</form>
								<form method="POST" action="?/endGuest" {@attach enhanced()}>
									<input type="hidden" name="id" value={g.id} />
									<button class="btn-secondary">Jetzt beenden</button>
								</form>
							</div>
							{#if form && 'guestQr' in form && form.guestQr?.id === g.id}
								<div class="mt-3 space-y-2" data-testid="guest-qr">
									<div class="w-48 rounded-control bg-white p-2">
										<!-- eslint-disable-next-line svelte/no-at-html-tags -- SVG vom Server, nur aus der URL erzeugt -->
										{@html form.guestQr.svg}
									</div>
									<p class="hint text-sm text-muted">
										Mit der Handy-Kamera abscannen – der Link gilt einmal und bis zum Ende des
										Besuchs.
									</p>
									<CopyLink url={form.guestQr.url} />
								</div>
							{/if}
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
		<form
			method="POST"
			action="?/addGuest"
			{@attach enhanced()}
			class="flex flex-wrap items-end gap-3"
		>
			<input type="hidden" name="avatar" value={data.suggested.avatar} />
			<input type="hidden" name="color" value={data.suggested.color} />
			<label class="flex flex-col gap-1 text-sm">
				Name des Gastes
				<input name="displayName" class="input" required maxlength="40" placeholder="Oma Hilde" />
			</label>
			<label class="flex flex-col gap-1 text-sm">
				Bis wann?
				<input type="date" name="until" class="input" required />
			</label>
			<button class="btn-primary">Gast anlegen</button>
		</form>
	</section>

	<section class="space-y-4 card">
		<h2 class="text-lg font-bold">Weiteren Erwachsenen einladen</h2>
		<p class="hint text-sm text-muted">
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
