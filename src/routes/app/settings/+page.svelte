<script lang="ts">
	import MapPin from '@lucide/svelte/icons/map-pin';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { VOICE_WAKE_WORDS } from '#lib/voice/intents.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const keep =
		() =>
		({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
			update({ reset: false });

	function locationLabel(r: { name: string; region: string | null }) {
		return [r.name, r.region].filter(Boolean).join(', ');
	}
</script>

<h1 class="text-2xl font-bold">Einstellungen</h1>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success">{form.saved}</p>
{/if}

{#if isParent && data.family}
	<section class="card">
		<form method="POST" action="?/family" {@attach enhanced(keep)} class="space-y-4">
			<h2 class="text-lg font-bold">Familie</h2>
			<div>
				<label class="label" for="name">Familienname</label>
				<input
					class="input"
					id="name"
					name="name"
					value={data.family.name}
					required
					maxlength="60"
				/>
			</div>
			<div>
				<label class="label" for="timezone">Zeitzone</label>
				<select class="input" id="timezone" name="timezone" value={data.family.timezone}>
					{#each data.timezones as tz (tz)}<option value={tz}>{tz}</option>{/each}
				</select>
			</div>
			<button class="btn-primary">Speichern</button>
		</form>
	</section>

	<section class="space-y-4 card">
		<h2 class="text-lg font-bold">Standort für das Wetter</h2>
		{#if data.family.locationName}
			<div class="flex items-center justify-between gap-3">
				<p class="flex items-center gap-2">
					<MapPin class="size-4 text-muted" aria-hidden="true" /><strong>
						{data.family.locationName}
					</strong>
				</p>
				<form method="POST" action="?/clearLocation" {@attach enhanced()}>
					<button class="btn-secondary">Entfernen</button>
				</form>
			</div>
		{:else}
			<p class="text-sm text-muted">
				Noch kein Standort gesetzt – das Tablet zeigt dann kein Wetter an.
			</p>
		{/if}
		<form method="POST" action="?/searchLocation" {@attach enhanced(keep)} class="flex gap-3">
			<input
				class="input"
				name="query"
				placeholder="Ort suchen, z. B. Freiburg"
				aria-label="Ort suchen"
				value={form && 'query' in form ? form.query : ''}
				required
				minlength="2"
			/>
			<button class="btn-secondary">Suchen</button>
		</form>
		{#if form && 'results' in form && form.results}
			{#if form.results.length === 0}
				<p class="text-sm text-muted">Kein Ort gefunden.</p>
			{:else}
				<ul class="divide-y divide-line">
					{#each form.results as r, i (i)}
						<li>
							<form
								method="POST"
								action="?/setLocation"
								{@attach enhanced()}
								class="flex items-center justify-between gap-3 py-2"
							>
								<input type="hidden" name="locationName" value={locationLabel(r)} />
								<input type="hidden" name="latitude" value={r.latitude} />
								<input type="hidden" name="longitude" value={r.longitude} />
								<input type="hidden" name="timezone" value={r.timezone ?? ''} />
								<span>{locationLabel(r)}<span class="text-muted"> · {r.country}</span></span>
								<button class="btn-secondary">Übernehmen</button>
							</form>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
		<p class="text-xs text-muted">
			Wetterdaten von Open-Meteo.com (CC BY 4.0). Die Zeitzone wird beim Übernehmen angepasst.
		</p>
	</section>

	<section class="card">
		<form method="POST" action="?/voice" {@attach enhanced(keep)} class="space-y-4">
			<h2 class="text-lg font-bold">Sprachsteuerung am Tablet</h2>
			<p class="text-sm text-muted">
				Die Kinder sagen das Aktivierungswort und dann z. B. „Was gibt es heute zu essen?“, „Ich
				habe Zähne geputzt“ oder „Schreib Milch auf die Einkaufsliste“. Das Aktivierungswort erkennt
				das Tablet selbst, der Satz danach wird auf eurem Server erkannt.
			</p>
			<label class="flex items-center gap-3">
				<input
					type="checkbox"
					name="enabled"
					class="size-5 rounded"
					checked={data.family.voiceEnabled}
					data-testid="voice-enabled"
				/>
				<span>Sprachsteuerung einschalten</span>
			</label>
			<div>
				<label class="label" for="wakeWord">Aktivierungswort</label>
				<select class="input" id="wakeWord" name="wakeWord" value={data.family.voiceWakeWord}>
					{#each VOICE_WAKE_WORDS as w (w.value)}<option value={w.value}>{w.label}</option>{/each}
				</select>
			</div>
			<p class="text-sm" data-testid="voice-stt-status">
				{#if data.stt === 'ok'}
					Spracherkennung (Whisper) auf dem Server ist erreichbar.
				{:else if data.stt === 'unreachable'}
					Der Whisper-Dienst ist eingetragen, antwortet aber nicht. Läuft der Container „whisper“?
				{:else}
					Auf dem Server ist noch keine Spracherkennung eingerichtet. Im Fully Kiosk Browser braucht
					es dafür den Whisper-Dienst. Nachrüsten auf dem Server (lädt ~3 GB):
				{/if}
			</p>
			{#if data.stt === 'off'}
				<pre
					class="overflow-x-auto rounded-control bg-canvas p-3 text-xs ring-1 ring-line"
					data-testid="voice-install-command"><code
						>docker run --rm --pull always ghcr.io/kluth/famhub:latest cat /app/deploy/install.sh | FAMHUB_VOICE=1 bash</code
					></pre>
			{/if}
			<p class="text-xs text-muted">
				Kinder ohne PIN dürfen per Sprache Aufgaben abhaken, indem sie ihren Namen sagen. Für alle
				anderen lässt sich das bei <a class="underline" href="/app/members">Mitglieder</a> freischalten.
				Das Tablet braucht dafür die https-Adresse und Zugriff aufs Mikrofon.
			</p>
			<button class="btn-primary">Speichern</button>
		</form>
	</section>
{/if}

<section class="card">
	<form method="POST" action="?/account" {@attach enhanced(keep)} class="space-y-4">
		<h2 class="text-lg font-bold">Mein Konto</h2>
		<p class="text-sm text-muted">{data.user.email}</p>
		<div>
			<label class="label" for="displayName">Name</label>
			<input
				class="input"
				id="displayName"
				name="displayName"
				value={data.user.displayName}
				required
				maxlength="60"
			/>
		</div>
		<button class="btn-primary">Speichern</button>
	</form>
</section>

<section class="card">
	<form method="POST" action="?/password" {@attach enhanced()} class="space-y-4">
		<h2 class="text-lg font-bold">Passwort ändern</h2>
		<div>
			<label class="label" for="currentPassword">Aktuelles Passwort</label>
			<input
				class="input"
				id="currentPassword"
				name="currentPassword"
				type="password"
				required
				autocomplete="current-password"
			/>
		</div>
		<div>
			<label class="label" for="newPassword">Neues Passwort (mind. 10 Zeichen)</label>
			<input
				class="input"
				id="newPassword"
				name="newPassword"
				type="password"
				minlength="10"
				required
				autocomplete="new-password"
			/>
		</div>
		<button class="btn-primary">Passwort ändern</button>
	</form>
</section>
