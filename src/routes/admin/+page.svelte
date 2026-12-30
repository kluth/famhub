<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import CopyLink from '#lib/components/CopyLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import LogOut from '@lucide/svelte/icons/log-out';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import CopyField from '#lib/components/CopyField.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const fmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' });
	const fmtTime = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
	const google = $derived(data.google);
	const minutesLabel = (n: number) => (n === 1 ? '1 Minute' : `${n} Minuten`);
	const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
</script>

{#snippet extern(href: string, text: string)}
	<a {href} target="_blank" rel="noopener noreferrer" class="font-semibold text-accent underline">
		{text}<ExternalLink class="ml-0.5 inline size-3.5" aria-hidden="true" /><span class="sr-only">
			(öffnet in neuem Tab)
		</span>
	</a>
{/snippet}

<svelte:head><title>Server-Administration · FamHub</title></svelte:head>

<main class="mx-auto max-w-4xl space-y-6 px-4 pt-safe pb-safe sm:px-6">
	<header class="flex flex-wrap items-end justify-between gap-4">
		<div>
			<p class="eyebrow">FamHub</p>
			<h1 class="text-2xl font-bold">Server-Administration</h1>
		</div>
		<div class="flex gap-2">
			<a href="/app" class="btn-secondary">Familien-App</a>
			<form method="POST" action="/logout">
				<button class="btn-ghost" aria-label="Abmelden">
					<LogOut class="size-5" aria-hidden="true" /><span class="hidden sm:inline">Abmelden</span>
				</button>
			</form>
		</div>
	</header>

	<section
		id="betrieb"
		class="scroll-mt-6 space-y-4 card"
		aria-labelledby="betrieb-titel"
		data-testid="ops"
		data-level={data.ops.level}
	>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<h2 id="betrieb-titel" class="text-lg font-bold">Betrieb</h2>
			<a href="/admin/handbuch" class="btn-secondary">Notfall-Handbuch</a>
		</div>
		<p class="text-sm" data-testid="ops-summary">
			<span
				class={[
					'mr-1 inline-block size-3 rounded-full',
					data.ops.level === 'ok' && 'bg-success',
					data.ops.level === 'warn' && 'bg-warn',
					data.ops.level === 'bad' && 'bg-danger'
				]}
				aria-hidden="true"
			></span>
			{data.ops.level === 'ok'
				? 'Alles in Ordnung.'
				: data.ops.level === 'warn'
					? 'Bitte ansehen.'
					: 'Hier stimmt etwas nicht.'}
			Version {data.ops.version}.
		</p>
		{#if data.ops.items.length}
			<ul class="space-y-2">
				{#each data.ops.items as item (item.key)}
					<li
						class={item.level === 'bad'
							? 'alert-error'
							: 'rounded-control border border-warn/60 bg-warn-soft px-4 py-3 text-sm text-fg'}
						data-testid="ops-item"
					>
						<p class="font-semibold">{item.title}</p>
						<p class="text-sm">{item.detail}</p>
					</li>
				{/each}
			</ul>
		{/if}
		<dl class="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
			<div>
				<dt class="text-muted">Tägliche Sicherung</dt>
				<dd data-testid="ops-daily">
					{#if data.ops.daily === null}
						nicht eingebunden
					{:else if data.ops.daily === 'none'}
						keine gefunden
					{:else}
						zuletzt {fmtTime.format(new Date(data.ops.daily.at))}
					{/if}
				</dd>
			</div>
			<div>
				<dt class="text-muted">Letztes Update mit Umbau</dt>
				<dd data-testid="ops-update">
					{#if data.ops.update}
						{fmtTime.format(new Date(data.ops.update.at))}: {data.ops.update.from ?? '?'} → {data
							.ops.update.to}, {plural(data.ops.update.migrations.length, 'Änderung', 'Änderungen')}
						{#if data.ops.update.backup}· gesichert{:else}· ohne Sicherung{/if}
					{:else}
						noch keins
					{/if}
				</dd>
			</div>
		</dl>
		<details class="rounded-control ring-1 ring-line">
			<summary class="flex min-h-11 cursor-pointer items-center gap-2 px-3 font-semibold">
				<ChevronDown class="size-4" aria-hidden="true" />
				Sicherungen vor Updates ({data.ops.backups.length})
			</summary>
			<div class="space-y-3 px-3 pb-3">
				{#if data.ops.backups.length}
					<ul class="divide-y divide-line" data-testid="update-backups">
						{#each data.ops.backups as b (b.name)}
							<li class="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
								<span class="break-all">
									{b.name} · {Math.max(1, Math.round(b.bytes / 1024))} KB
								</span>
								<a class="btn-secondary" href="/admin/sicherung/{b.name}" download>Herunterladen</a>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="text-sm text-muted">
						Noch keine. FamHub legt eine an, bevor ein Update die Datenbank umbaut.
					</p>
				{/if}
				<p class="text-sm font-semibold">Zurückrollen, falls ein Update Probleme macht:</p>
				<ol class="list-decimal space-y-1 pl-5 text-sm">
					<li>Sicherung oben herunterladen und in den FamHub-Ordner auf dem Server legen.</li>
					<li>
						Alte Version in <code>.env</code> eintragen:
						<code>FAMHUB_IMAGE=ghcr.io/kluth/famhub:{data.ops.update?.from ?? 'VERSION'}</code>
					</li>
					<li>
						Im FamHub-Ordner ausführen:
						<CopyField
							label="Befehl zum Zurückrollen"
							testid="rollback-command"
							value={`docker compose stop app && gunzip -c ${data.ops.backups[0]?.name ?? 'SICHERUNG.sql.gz'} | docker compose exec -T db psql -q -U famhub famhub && docker compose up -d app`}
						/>
					</li>
				</ol>
			</div>
		</details>
	</section>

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
			<p class="text-sm text-muted">
				Noch keine Familie angelegt. Erstelle oben einen Einladungslink und öffne ihn selbst oder
				schicke ihn weiter – damit entsteht die erste Familie.
			</p>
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
	<section
		id="admins"
		class="scroll-mt-6 space-y-3 card"
		aria-labelledby="admins-titel"
		data-testid="admins"
	>
		<h2 id="admins-titel" class="text-lg font-bold">Server-Admins</h2>
		<p class="text-sm text-muted">
			Admins sehen diese Seite, bekommen Betriebsmeldungen (z. B. fehlende Sicherung) und können im
			Notfall alles einstellen. Am besten sind es zwei.
		</p>
		{#if form && 'adminError' in form}
			<p class="alert-error" role="alert">{form.adminError}</p>
		{/if}
		{#if form && 'adminSaved' in form}
			<p class="alert-success" role="status">{form.adminSaved}</p>
		{/if}
		<ul class="divide-y divide-line">
			{#each data.admins as person (person.id)}
				<li class="flex flex-wrap items-center justify-between gap-3 py-2" data-testid="admin-row">
					<div class="min-w-0">
						<p class="font-semibold">
							{person.displayName}{person.isServerAdmin ? ' · Admin' : ''}
						</p>
						<p class="truncate text-sm text-muted">{person.email}</p>
					</div>
					<form method="POST" action="?/setAdmin" {@attach enhanced()}>
						<input type="hidden" name="id" value={person.id} />
						<input type="hidden" name="admin" value={person.isServerAdmin ? 'false' : 'true'} />
						<button class={person.isServerAdmin ? 'btn-ghost' : 'btn-secondary'}>
							{person.isServerAdmin ? 'Admin-Rechte entziehen' : 'Zum Admin machen'}
						</button>
					</form>
				</li>
			{/each}
		</ul>
	</section>

	<section
		id="karten"
		class="scroll-mt-6 space-y-3 card"
		aria-labelledby="karten-titel"
		data-testid="admin-maps"
	>
		<h2 id="karten-titel" class="text-lg font-bold">Karten</h2>
		<p class="text-sm text-muted">
			Für die Karte bei Terminen mit Ort. Leer lassen heißt OpenStreetMap: Ortssuche über Nominatim
			(höchstens eine Anfrage pro Sekunde, Ergebnisse werden gespeichert) und Kartenbilder vom
			OpenStreetMap-Server, die FamHub zwischenspeichert. Für viel Nutzung lieber einen eigenen oder
			bezahlten Dienst eintragen. Jede Familie kann die Karte in ihren Kalender-Einstellungen
			ausschalten.
		</p>
		{#if form && 'mapsError' in form}<p class="alert-error" role="alert">{form.mapsError}</p>{/if}
		{#if form && 'mapsSaved' in form}<p class="alert-success" role="status">
				{form.mapsSaved}
			</p>{/if}
		<form method="POST" action="?/saveMaps" class="space-y-3" {@attach enhanced()}>
			<div>
				<label class="label" for="maps-tiles">
					Kartenbilder (Adresse mit {'{z}'}, {'{x}'}, {'{y}'})
				</label>
				<input
					id="maps-tiles"
					name="tiles"
					class="input"
					value={data.maps.tiles}
					placeholder={data.maps.defaults.tiles}
				/>
			</div>
			<div>
				<label class="label" for="maps-geocoder">Ortssuche (Nominatim-kompatibel)</label>
				<input
					id="maps-geocoder"
					name="geocoder"
					class="input"
					value={data.maps.geocoder}
					placeholder={data.maps.defaults.geocoder}
				/>
			</div>
			<div>
				<label class="label" for="maps-attribution">Quellenangabe auf der Karte</label>
				<input
					id="maps-attribution"
					name="attribution"
					class="input"
					maxlength="200"
					value={data.maps.attribution}
					placeholder={data.maps.defaults.attribution}
				/>
			</div>
			<button class="btn-secondary">Speichern</button>
		</form>
	</section>

	<section id="google" class="scroll-mt-6 space-y-5 card" aria-labelledby="google-titel">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<h2 id="google-titel" class="text-lg font-bold">Google Kalender</h2>
			<span
				class="rounded-full px-3 py-1 text-sm font-bold {google.configured
					? 'bg-success-soft text-success'
					: 'bg-raised text-muted'}"
				data-testid="google-status"
			>
				{google.configured ? 'Eingerichtet' : 'Nicht eingerichtet'}
			</span>
		</div>
		<p class="text-sm text-muted">
			Damit Familien ihre Google-Kalender verbinden können, braucht FamHub einmal einen eigenen
			Zugang bei Google (einen „OAuth-Client“). Das ist kostenlos und dauert etwa zehn Minuten.
		</p>

		{#if form && 'googleError' in form && form.googleError}
			<p class="alert-error" role="alert">{form.googleError}</p>
		{/if}
		{#if form && 'googleSaved' in form}
			<div class="space-y-1 alert-success" role="status">
				<p class="font-bold">Google-Zugang gespeichert.</p>
				{#if form.changedClient}
					<p>
						Weil es ein anderer Client ist, müssen bereits verbundene Google-Konten einmal neu
						verbunden werden.
					</p>
				{/if}
			</div>
			{#each form.googleWarnings as warning (warning)}
				<p class="flex gap-2 rounded-control border border-warn/50 bg-warn-soft p-3 text-sm">
					<TriangleAlert class="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />{warning}
				</p>
			{/each}
		{/if}
		{#if form && 'googleRemoved' in form}
			<p class="alert-success" role="status">Google-Zugang entfernt.</p>
		{/if}

		{#if google.redirectProblem}
			<div class="flex gap-2 rounded-control border border-warn/50 bg-warn-soft p-3 text-sm">
				<TriangleAlert class="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />
				<div class="space-y-1">
					<p class="font-bold">So nimmt Google die Adresse nicht an</p>
					<p>
						{google.redirectProblem} Die öffentliche Adresse steht bei der Installation als
						<code>FAMHUB_ORIGIN</code> in der Datei <code>.env</code>.
					</p>
				</div>
			</div>
		{/if}

		{#if google.configured}
			<p class="text-sm" data-testid="google-stats">
				{#if google.stats.accounts === 0}
					Noch hat keine Familie ein Google-Konto verbunden. Das geht unter
					<a href="/app/calendar/settings" class="font-semibold text-accent underline">
						Kalender → Einstellungen
					</a>.
				{:else}
					{plural(google.stats.accounts, 'Google-Konto', 'Google-Konten')} in
					{plural(google.stats.families, 'Familie', 'Familien')} verbunden{#if google.stats.failing}
						<span class="text-danger">
							· {plural(google.stats.failing, 'Konto braucht', 'Konten brauchen')} Aufmerksamkeit
						</span>{/if}.
				{/if}
			</p>
		{/if}

		<details class="group rounded-control border border-line" open={!google.configured}>
			<summary
				class="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-2 font-semibold [&::-webkit-details-marker]:hidden"
			>
				<ChevronDown
					class="size-5 shrink-0 text-muted transition-transform group-open:rotate-180"
					aria-hidden="true"
				/>
				Anleitung: Zugang bei Google anlegen
			</summary>
			<ol class="list-decimal space-y-4 px-4 pb-4 pl-9 text-sm leading-relaxed">
				<li>
					Mit dem Google-Konto anmelden, das den Zugang verwalten soll, und ein
					{@render extern(
						'https://console.cloud.google.com/projectcreate',
						'neues Projekt anlegen'
					)}
					(Name zum Beispiel „FamHub“).
				</li>
				<li>
					Die
					{@render extern(
						'https://console.cloud.google.com/apis/library/calendar-json.googleapis.com',
						'Google Calendar API'
					)}
					öffnen und auf <strong>Aktivieren</strong> tippen. Für Fotos im Bildschirmschoner
					zusätzlich die
					{@render extern(
						'https://console.cloud.google.com/apis/library/photospicker.googleapis.com',
						'Google Photos Picker API'
					)}
					aktivieren (optional).
				</li>
				<li>
					Unter
					{@render extern('https://console.cloud.google.com/auth/branding', 'Branding')}
					auf <strong>Jetzt starten</strong>: App-Name „FamHub“, deine E-Mail als Support-Adresse,
					Zielgruppe <strong>Extern</strong>, deine E-Mail als Kontakt.
				</li>
				<li>
					Unter
					{@render extern('https://console.cloud.google.com/auth/scopes', 'Datenzugriff')}
					→ <strong>Bereiche hinzufügen</strong> diese beiden auswählen:
					<ul class="mt-1 space-y-1 font-mono text-xs break-all">
						<li>…/auth/calendar.events</li>
						<li>…/auth/calendar.calendarlist.readonly</li>
					</ul>
					Für Google Fotos zusätzlich
					<span class="font-mono text-xs break-all">…/auth/photospicker.mediaitems.readonly</span>.
				</li>
				<li>
					Unter
					{@render extern('https://console.cloud.google.com/auth/audience', 'Zielgruppe')}
					bei <strong>Testnutzer</strong> die Google-Adressen aller Eltern eintragen, die ihren
					Kalender verbinden wollen. Alternativ dort <strong>App veröffentlichen</strong>: Dann
					laufen Verbindungen nicht mehr nach 7 Tagen ab, Google verlangt dafür aber eine
					Überprüfung.
				</li>
				<li class="space-y-3">
					<p>
						Unter
						{@render extern('https://console.cloud.google.com/auth/clients', 'Clients')}
						→ <strong>Client erstellen</strong>: Typ <strong>Webanwendung</strong>, Name „FamHub“.
						Bei
						<strong>Autorisierte Weiterleitungs-URIs</strong> genau diese Adresse eintragen:
					</p>
					<CopyField
						label="Weiterleitungs-URI"
						value={google.redirectUri}
						testid="google-redirect-uri"
					/>
				</li>
				<li>
					Nach dem Erstellen gleich <strong>JSON herunterladen</strong> – das Client-Secret zeigt Google
					später nicht mehr an. Die Datei hier unten auswählen, fertig.
				</li>
			</ol>
		</details>

		<form
			method="POST"
			action="?/saveGoogle"
			enctype="multipart/form-data"
			{@attach enhanced()}
			class="space-y-4"
		>
			<fieldset class="space-y-4">
				<legend class="mb-2 font-bold">
					{google.configured ? 'Zugang ändern' : 'Zugangsdaten eintragen'}
				</legend>
				<div>
					<label class="label" for="google-file">
						JSON-Datei von Google (client_secret_….json)
					</label>
					<input
						class="block w-full text-sm text-muted file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-control file:border-0 file:bg-raised file:px-4 file:font-semibold file:text-fg hover:file:bg-overlay"
						id="google-file"
						name="file"
						type="file"
						accept="application/json,.json"
					/>
				</div>
				<p class="eyebrow">oder von Hand</p>
				<div>
					<label class="label" for="google-client-id">Client-ID</label>
					<input
						class="input font-mono text-sm"
						id="google-client-id"
						name="clientId"
						value={google.clientId}
						autocomplete="off"
						spellcheck="false"
						placeholder="1234…apps.googleusercontent.com"
						aria-invalid={form && 'field' in form && form.field === 'clientId' ? true : undefined}
					/>
					{#if google.unusualClientId}
						<p class="mt-1 text-xs text-warn">
							Client-IDs von Google enden auf „.apps.googleusercontent.com“.
						</p>
					{/if}
				</div>
				<div>
					<label class="label" for="google-client-secret">Client-Secret</label>
					<input
						class="input font-mono text-sm"
						id="google-client-secret"
						name="clientSecret"
						type="password"
						autocomplete="off"
						spellcheck="false"
						placeholder={google.configured ? `gespeichert (${google.secretHint})` : 'GOCSPX-…'}
						aria-describedby={google.configured ? 'google-secret-hint' : undefined}
						aria-invalid={form && 'field' in form && form.field === 'clientSecret'
							? true
							: undefined}
					/>
					{#if google.configured}
						<p id="google-secret-hint" class="mt-1 text-xs text-muted">
							Leer lassen, um das gespeicherte Secret zu behalten.
						</p>
					{/if}
				</div>
			</fieldset>
			<button class="btn-primary">Prüfen und speichern</button>
		</form>

		{#if google.configured}
			<form
				method="POST"
				action="?/saveGoogleOptions"
				{@attach enhanced(
					() =>
						async ({ update }) =>
							update({ reset: false })
				)}
				class="space-y-4 border-t border-line pt-5"
			>
				<h3 class="font-bold">Abgleich</h3>
				<div>
					<label class="label" for="google-sync-minutes">Termine von Google holen</label>
					<select class="input" id="google-sync-minutes" name="syncMinutes">
						{#each google.syncOptions as n (n)}
							<option value={n} selected={n === google.syncMinutes}>alle {minutesLabel(n)}</option>
						{/each}
					</select>
					<p class="mt-1 text-xs text-muted">
						Was in FamHub geändert wird, geht sofort zu Google. Familien können außerdem jederzeit
						„Jetzt abgleichen“ tippen.
					</p>
				</div>
				<label class="flex items-start gap-3">
					<input
						type="checkbox"
						name="published"
						checked={google.published}
						class="mt-1 rounded"
						aria-describedby="google-published-hint"
					/>
					<span>
						<span class="font-semibold">Die Google-App ist veröffentlicht („In Produktion“)</span>
						<span id="google-published-hint" class="block text-sm text-muted">
							Im Testmodus können sich nur eingetragene Testnutzer verbinden, und die Verbindung
							läuft nach 7 Tagen ab. Familien sehen dann einen Hinweis und können mit einem Tipp neu
							verbinden. Für die Veröffentlichung verlangt Google eine Überprüfung, weil der
							Kalender-Zugriff als „sensibel“ gilt.
						</span>
					</span>
				</label>
				<div class="flex flex-wrap items-center gap-3">
					<button class="btn-secondary">Speichern</button>
					<span class="text-sm text-success" role="status">
						{form && 'googleOptionsSaved' in form ? 'Gespeichert' : ''}
					</span>
				</div>
			</form>

			<form
				method="POST"
				action="?/removeGoogle"
				{@attach enhanced()}
				class="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5"
				onsubmit={(e) => {
					if (
						!confirm(
							'Google-Zugang entfernen? Verbundene Konten gleichen dann nicht mehr ab, bis wieder ein Zugang eingetragen ist.'
						)
					) {
						e.preventDefault();
					}
				}}
			>
				<p class="text-sm text-muted">
					Ohne Zugang hört der Abgleich auf; Termine bleiben in FamHub erhalten.
				</p>
				<button class="btn-danger">Google-Zugang entfernen</button>
			</form>
		{/if}
	</section>
</main>
