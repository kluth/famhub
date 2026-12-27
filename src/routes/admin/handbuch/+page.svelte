<script lang="ts">
	import Printer from '@lucide/svelte/icons/printer';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const fmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
	const when = (iso: string | null) => (iso ? fmt.format(new Date(iso)) : 'noch nie');
</script>

<svelte:head><title>Notfall-Handbuch · FamHub</title></svelte:head>

<main class="mx-auto max-w-3xl space-y-6 px-4 pt-safe pb-safe sm:px-6 print:max-w-none">
	<header class="flex flex-wrap items-end justify-between gap-4">
		<div>
			<p class="eyebrow">FamHub · Stand {fmt.format(new Date())}</p>
			<h1 class="text-2xl font-bold">Notfall-Handbuch</h1>
		</div>
		<div class="flex gap-2 print:hidden">
			<a href="/admin" class="btn-secondary">Zurück</a>
			<button class="btn-primary" onclick={() => window.print()}>
				<Printer class="size-5" aria-hidden="true" />Drucken
			</button>
		</div>
	</header>

	<p class="text-sm text-muted">
		Für den Fall, dass die Person ausfällt, die FamHub sonst betreut. Ausdrucken und zu den
		wichtigen Unterlagen legen – und nach größeren Änderungen neu drucken.
	</p>

	<section class="space-y-2 card" data-testid="handbook-access">
		<h2 class="text-lg font-bold">1. Wo FamHub läuft</h2>
		<ul class="list-disc space-y-1 pl-5 text-sm">
			<li>Adresse: <strong>{data.origin}</strong> (Admin-Seite: {data.origin}/admin)</li>
			<li>Version: {data.version}</li>
			<li>
				Server-Admins:
				{#each data.admins as a, i (a.id)}{i ? ', ' : ''}<strong>{a.displayName}</strong>
					({a.email}){/each}
				{#if data.admins.length < 2}
					<span class="text-danger"> – bitte einen zweiten Admin festlegen!</span>
				{/if}
			</li>
			<li>
				FamHub läuft mit Docker Compose im Ordner, in dem das Installationsskript lief (meist
				<code>~/famhub</code>). Dort liegen <code>.env</code> (Datenbank-Passwort und Adresse) und
				der Ordner <code>backups</code>.
			</li>
		</ul>
	</section>

	<section class="space-y-2 card" data-testid="handbook-backups">
		<h2 class="text-lg font-bold">2. Sicherungen</h2>
		<ul class="list-disc space-y-1 pl-5 text-sm">
			<li>
				Täglich: <code>backups/famhub-DATUM.sql.gz</code> – jüngste:
				{data.daily === null
					? 'Ordner nicht eingebunden'
					: data.daily === 'none'
						? 'keine gefunden'
						: when(data.daily)}
			</li>
			<li>
				Vor Updates: herunterladbar auf der Admin-Seite unter „Betrieb“ ({data.backups.length}
				vorhanden{data.backups[0] ? `, jüngste ${when(data.backups[0].at)}` : ''}).
			</li>
			<li>
				Wiederherstellen (im FamHub-Ordner):
				<code class="block break-all">
					docker compose stop app && gunzip -c backups/DATEI.sql.gz | docker compose exec -T db psql
					-q -U famhub famhub && docker compose up -d app
				</code>
			</li>
		</ul>
	</section>

	<section class="space-y-2 card">
		<h2 class="text-lg font-bold">3. Wenn etwas nicht geht</h2>
		<ul class="list-disc space-y-1 pl-5 text-sm">
			<li>Neu starten: <code>docker compose restart app</code></li>
			<li>Fehler ansehen: <code>docker compose logs --tail 100 app</code></li>
			<li>
				Update: Installationsskript erneut ausführen – am besten abends oder am Wochenende, nicht
				morgens vor der Schule. Vorher sichert FamHub die Datenbank selbst.
			</li>
			<li>
				Tablet zeigt nichts: Fully Kiosk Browser neu starten; hilft das nicht, unter „Geräte“ in der
				App neu koppeln.
			</li>
			<li>Passwort vergessen: ein anderer Admin kann über die Familien-App neu einladen.</li>
		</ul>
		{#if data.ops.length}
			<p class="text-sm font-semibold">Gerade offen:</p>
			<ul class="list-disc space-y-1 pl-5 text-sm">
				{#each data.ops as o, i (i)}<li>{o.title} – {o.detail}</li>{/each}
			</ul>
		{/if}
	</section>

	<section class="space-y-3 card" data-testid="handbook-families">
		<h2 class="text-lg font-bold">4. Familien, Tablets und Dienste</h2>
		<p class="text-sm">
			Google Kalender am Server: {data.googleReady ? 'eingerichtet' : 'nicht eingerichtet'}
		</p>
		{#each data.families as f (f.id)}
			<div class="space-y-1 text-sm">
				<h3 class="font-semibold">{f.name}</h3>
				<p>Erwachsene: {f.parents.join(', ') || '–'} · Kinder: {f.children.join(', ') || '–'}</p>
				<p>
					Tablets:
					{#each f.tablets as t, i (t.name + i)}{i ? ', ' : ''}{t.name} (zuletzt {when(
							t.lastSeenAt
						)}){:else}keine{/each}
				</p>
				<p>Angebunden: {f.services.join(', ') || 'nichts Externes'}</p>
			</div>
		{/each}
		<p class="text-xs text-muted">
			Zugangsdaten (Schlüssel, Passwörter) stehen bewusst nicht hier. Sie liegen verschlüsselt in
			der Datenbank und werden in den Einstellungen neu eingetragen.
		</p>
	</section>
</main>
