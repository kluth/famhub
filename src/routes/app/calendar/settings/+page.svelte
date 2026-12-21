<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Settings from '@lucide/svelte/icons/settings';
	import BackLink from '#lib/components/BackLink.svelte';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { colorName } from '#lib/profile.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const isParent = $derived(data.member?.role === 'parent');
	const dateFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' });

	function memberName(id: string) {
		return data.members.find((m) => m.id === id)?.displayName ?? '–';
	}
</script>

<svelte:head><title>Kalender & Google · FamHub</title></svelte:head>

<BackLink href="/app/calendar" label="Kalender" />
<h1 class="text-2xl font-bold">Kalender & Google</h1>

{#if data.connected}
	<p class="alert-success" role="status">
		Google-Konto verbunden. Die Termine werden jetzt geholt.
	</p>
{/if}
{#if data.oauthError}
	<p class="alert-error" role="alert">{data.oauthError}</p>
{/if}
<FormError {form} />
{#if form && 'synced' in form}
	<p class="alert-success" role="status">Abgleich abgeschlossen.</p>
{/if}

<section class="space-y-4 card" aria-labelledby="google-titel">
	<h2 id="google-titel" class="text-lg font-bold">Google Kalender</h2>
	{#if !data.googleConfigured}
		<div class="space-y-3 text-sm text-muted">
			<p>Auf diesem Server ist der Google-Abgleich noch nicht eingerichtet.</p>
			{#if data.isServerAdmin}
				<p>
					Als Server-Admin richtest du ihn einmal für alle Familien ein. Eine Anleitung führt
					Schritt für Schritt durch die Google Cloud Console.
				</p>
				<a href="/admin#google" class="btn-primary">
					<Settings class="size-4" aria-hidden="true" />Google einrichten
				</a>
			{:else}
				<p>
					Das macht einmal die Person, die FamHub betreibt (Server-Admin), in der
					Server-Administration. Danach kannst du hier dein Google-Konto verbinden.
				</p>
			{/if}
		</div>
	{:else}
		{#if data.accounts.length === 0}
			<p class="text-sm text-muted">
				Verbinde dein Google-Konto: Termine erscheinen dann auf dem Tablet, und was ihr in FamHub
				eintragt, landet auch in Google.
			</p>
		{/if}
		<ul class="divide-y divide-line">
			{#each data.accounts as account (account.id)}
				<li class="flex flex-wrap items-center gap-3 py-3" data-testid="google-account">
					<div class="min-w-0 grow">
						<p class="font-semibold break-all">{account.email}</p>
						<p class="text-xs text-muted">
							verbunden von {memberName(account.memberId)} ·
							{account.lastSyncAt
								? `zuletzt abgeglichen ${dateFmt.format(account.lastSyncAt)}`
								: 'noch nicht abgeglichen'}
						</p>
						{#if account.lastError}
							<p class="mt-1 text-sm text-danger" role="alert">{account.lastError}</p>
						{/if}
					</div>
					{#if isParent}
						{#if account.lastError}
							<!-- Ohne enhance: der Browser muss zu Google weitergeleitet werden -->
							<form method="POST" action="?/connect">
								<input type="hidden" name="accountId" value={account.id} />
								<button class="btn-primary">
									<RefreshCw class="size-4" aria-hidden="true" />Neu verbinden
								</button>
							</form>
						{/if}
						<form method="POST" action="?/sync" {@attach enhanced()}>
							<input type="hidden" name="accountId" value={account.id} />
							<button class="btn-secondary">Jetzt abgleichen</button>
						</form>
						<form
							method="POST"
							action="?/disconnect"
							{@attach enhanced()}
							onsubmit={(e) => {
								if (!confirm(`${account.email} trennen? Die Termine verschwinden aus FamHub.`)) {
									e.preventDefault();
								}
							}}
						>
							<input type="hidden" name="accountId" value={account.id} />
							<button class="btn-danger">Trennen</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
		{#if isParent}
			<form method="POST" action="?/connect">
				<button class={data.accounts.length ? 'btn-secondary' : 'btn-primary'}>
					{#if data.accounts.length}<Plus class="size-4" aria-hidden="true" />Weiteres Google-Konto
					{:else}Mit Google verbinden{/if}
				</button>
			</form>
			<p class="text-xs text-muted">
				Abgleich alle {data.syncMinutes === 1 ? 'Minute' : `${data.syncMinutes} Minuten`} und sofort,
				wenn ihr in FamHub etwas ändert.
				{#if !data.googlePublished}
					Die Google-App dieses Servers ist noch im Testmodus: Die Verbindung läuft dann nach 7
					Tagen ab und muss mit „Neu verbinden“ erneuert werden.
				{/if}
			</p>
		{/if}
	{/if}
</section>

<section class="space-y-3 card">
	<h2 class="text-lg font-bold">Kalender</h2>
	<p class="text-sm text-muted">
		Ordne Kalender einer Person zu: Ihre Termine erscheinen dann in deren Farbe.
	</p>
	<ul class="space-y-3">
		{#each data.calendars as cal (cal.id)}
			<li class="rounded-control ring-1 ring-line" data-testid="calendar-{cal.name}">
				<form
					method="POST"
					action="?/updateCalendar"
					class="space-y-3 p-3"
					{@attach enhanced(
						() =>
							async ({ update }) =>
								update({ reset: false })
					)}
				>
					<input type="hidden" name="calendarId" value={cal.id} />
					<div class="flex items-center gap-2">
						<span class="size-4 shrink-0 rounded-full" style="background: {cal.color}"></span>
						<p class="grow font-semibold">{cal.name}</p>
						<span class="text-xs text-muted">
							{cal.accountEmail ?? 'nur in FamHub'}{cal.writable ? '' : ' · nur lesen'}
						</span>
					</div>
					<fieldset disabled={!isParent} class="grid gap-3 sm:grid-cols-3">
						{#if cal.accountId}
							<label class="flex items-center gap-2 text-sm">
								<input
									type="checkbox"
									name="syncEnabled"
									checked={cal.syncEnabled}
									class="rounded"
								/>
								In FamHub anzeigen
							</label>
						{:else}
							<input type="hidden" name="syncEnabled" value="on" />
						{/if}
						<label class="block text-sm">
							<span class="sr-only">Gehört zu</span>
							<select name="memberId" class="input py-1.5" aria-label="Gehört zu">
								<option value="">Ganze Familie</option>
								{#each data.members as m (m.id)}
									<option value={m.id} selected={cal.memberId === m.id}>{m.displayName}</option>
								{/each}
							</select>
						</label>
						{#if cal.writable}
							<label class="flex items-center gap-2 text-sm">
								<input type="checkbox" name="isDefault" checked={cal.isDefault} class="rounded" />
								Neue Termine hier
							</label>
						{/if}
					</fieldset>
					<div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Farbe">
						{#each data.colors as c (c)}
							<label
								class="size-8 cursor-pointer rounded-full ring-offset-4 ring-offset-surface focus-within-ring has-checked:ring-2 has-checked:ring-fg"
								style="background: {c}"
							>
								<input
									type="radio"
									name="color"
									value={c}
									checked={c === cal.color}
									class="sr-only"
									disabled={!isParent}
								/>
								<span class="sr-only">{colorName(c)}</span>
							</label>
						{/each}
					</div>
					{#if isParent}
						<div class="flex flex-wrap items-center gap-3">
							<button class="btn-secondary">Speichern</button>
							<span class="text-sm text-success" role="status">
								{form && 'saved' in form && form.saved === cal.id ? 'Gespeichert' : ''}
							</span>
						</div>
					{/if}
				</form>
			</li>
		{/each}
	</ul>
</section>
