<script lang="ts">
	import { BIOMETRIC_LEVELS, LEVEL_LABELS } from '#lib/biometrics.js';
	import MapPin from '@lucide/svelte/icons/map-pin';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { VOICE_WAKE_WORDS } from '#lib/voice/intents.js';
	import { VOICE_AI_MODELS } from '#lib/voice/ai.js';
	import type { SubmitFunction } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const keep =
		() =>
		({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
			update({ reset: false });

	/** Wie keep, aber der eingegebene Schlüssel verschwindet nach dem Speichern aus dem Feld */
	const keepButKey: SubmitFunction =
		({ formElement }) =>
		async ({ update, result }) => {
			await update({ reset: false });
			if (result.type === 'success') {
				for (const key of formElement.querySelectorAll<HTMLInputElement>('input[type=password]'))
					key.value = '';
			}
		};

	let sampling = $state(false);
	let sampleNote = $state('');

	/** Gespeicherte Stimme probehören – auf dem Handy, nicht am Tablet */
	async function sample() {
		sampling = true;
		sampleNote = '';
		try {
			const res = await fetch('/app/settings/stimme', {
				method: 'POST',
				headers: { accept: 'application/json' }
			});
			if (res.status === 204) {
				sampleNote =
					'Eingestellt ist: Das Tablet spricht selbst. Hören kannst du das nur am Tablet.';
				return;
			}
			if (!res.ok) {
				const body = (await res.json().catch(() => ({}))) as { message?: string };
				sampleNote = body.message ?? 'Die Hörprobe hat nicht geklappt.';
				return;
			}
			const via = res.headers.get('x-famhub-voice');
			const url = URL.createObjectURL(await res.blob());
			const audio = new Audio(url);
			audio.onended = () => URL.revokeObjectURL(url);
			sampleNote =
				via === 'elevenlabs'
					? 'Es spricht: ElevenLabs.'
					: 'Es spricht: die Stimme auf eurem Server.';
			await audio.play().catch(() => (sampleNote = 'Der Browser hat das Abspielen blockiert.'));
		} catch {
			sampleNote = 'Die Hörprobe hat nicht geklappt.';
		} finally {
			sampling = false;
		}
	}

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
			<div>
				<label class="label" for="state">Bundesland</label>
				<select
					class="input"
					id="state"
					name="state"
					value={data.family.state ?? ''}
					aria-describedby="state-hint"
				>
					<option value="">Keins (nur bundesweite Feiertage)</option>
					{#each data.states as s (s.code)}<option value={s.code}>{s.name}</option>{/each}
				</select>
				<p class="mt-1 text-xs text-muted" id="state-hint" data-testid="holidays-status">
					Für Feiertage und Schulferien im Kalender und am Morgen.
					{#if data.holidays}
						{data.holidays.count} Ferienzeiträume gespeichert{data.holidays.fetchedAt
							? `, zuletzt geladen am ${new Date(data.holidays.fetchedAt).toLocaleDateString('de-DE')}`
							: ''}.
					{/if}
				</p>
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

	{#if data.signin}
		<section class="card" id="anmeldung">
			<form method="POST" action="?/signin" {@attach enhanced(keep)} class="space-y-4">
				<h2 class="text-lg font-bold">Anmeldung am Tablet</h2>
				<p class="text-sm text-muted">
					Wer Zahlen noch nicht sicher tippt, kann sich am Tablet auch mit dem Gesicht oder der
					Stimme anmelden. Eingelernt wird bei jedem Mitglied unter
					<a class="underline" href="/app/members">Mitglieder</a>. Gespeichert werden nur
					Zahlenwerte, keine Fotos oder Aufnahmen – alles bleibt auf eurem Server.
				</p>
				<div class="grid gap-4 sm:grid-cols-2">
					<div>
						<label class="label" for="faceLevel">Gesicht erkennen</label>
						<select class="input" id="faceLevel" name="faceLevel" value={data.signin.face}>
							{#each BIOMETRIC_LEVELS as level (level)}
								<option value={level}>{LEVEL_LABELS[level]}</option>
							{/each}
						</select>
					</div>
					<div>
						<label class="label" for="voiceIdLevel">Stimme erkennen</label>
						<select class="input" id="voiceIdLevel" name="voiceIdLevel" value={data.signin.voice}>
							{#each BIOMETRIC_LEVELS as level (level)}
								<option value={level}>{LEVEL_LABELS[level]}</option>
							{/each}
						</select>
					</div>
				</div>
				<p class="text-xs text-muted">
					Werden Geschwister verwechselt, „Streng“ wählen und am Tablet neu einlernen. Erkennt das
					Tablet jemanden oft nicht, „Locker“ wählen. Kamera und Mikrofon brauchen die
					https-Adresse.
				</p>
				<button class="btn-primary">Speichern</button>
			</form>
		</section>
	{/if}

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
				{#if data.speech?.stt === 'elevenlabs' && data.speech.hasKey}
					Die Spracherkennung läuft über ElevenLabs{data.stt === 'ok'
						? ', Whisper auf dem Server springt bei Ausfällen ein'
						: ''}.
				{:else if data.stt === 'ok'}
					Spracherkennung (Whisper) auf dem Server ist erreichbar.
				{:else if data.stt === 'unreachable'}
					Der Whisper-Dienst ist eingetragen, antwortet aber nicht. Läuft der Container „whisper“?
				{:else}
					Auf dem Server ist noch keine Spracherkennung eingerichtet. Im Fully Kiosk Browser braucht
					es dafür den Whisper-Dienst. Nachrüsten auf dem Server (lädt ~3 GB):
				{/if}
			</p>
			{#if data.stt === 'off' && !(data.speech?.stt === 'elevenlabs' && data.speech.hasKey)}
				<p class="text-sm text-muted">
					Alternativ ohne eigenen Dienst: unten bei „Erkennen und antworten“ ElevenLabs wählen.
				</p>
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

	{#if data.speech}
		<section class="space-y-4 card" id="sprachausgabe">
			<form method="POST" action="?/speech" {@attach enhanced(keepButKey)} class="space-y-4">
				<h2 class="text-lg font-bold">Erkennen und antworten</h2>
				<p class="text-sm text-muted">
					Wer versteht, was am Tablet gesagt wird, und mit welcher Stimme antwortet es? Alles auf
					eurem Server bleibt im Haus; ElevenLabs klingt natürlicher, braucht aber ein Konto und
					schickt Aufnahmen und Antworten an ElevenLabs.
				</p>
				<div>
					<label class="label" for="stt">Spracherkennung</label>
					<select class="input" id="stt" name="stt" value={data.speech.stt} data-testid="voice-stt">
						<option value="server">Whisper auf eurem Server</option>
						<option value="elevenlabs">ElevenLabs (Scribe)</option>
					</select>
				</div>
				<div>
					<label class="label" for="tts">Sprachausgabe</label>
					<select class="input" id="tts" name="tts" value={data.speech.tts} data-testid="voice-tts">
						<option value="server">Stimme auf eurem Server (Piper)</option>
						<option value="elevenlabs">ElevenLabs</option>
						<option value="tablet">Das Tablet spricht selbst (Fully Kiosk)</option>
					</select>
					{#if !data.speech.serverVoice}
						<p class="mt-1 text-xs text-muted">
							Die Stimme auf eurem Server kommt mit dem Whisper-Dienst. Ohne ihn spricht das Tablet
							selbst – in Fully Kiosk nur mit PLUS-Lizenz und eingeschalteter
							JavaScript-Schnittstelle.
						</p>
					{/if}
				</div>
				<div class="space-y-3 rounded-control p-3 ring-1 ring-line">
					<h3 class="font-semibold">ElevenLabs</h3>
					<div>
						<label class="label" for="elevenKey">API-Schlüssel</label>
						<input
							class="input"
							id="elevenKey"
							name="elevenKey"
							type="password"
							autocomplete="off"
							spellcheck="false"
							placeholder={data.speech.hasKey ? 'gespeichert – leer lassen zum Behalten' : 'sk_…'}
							aria-describedby="elevenKey-hint"
							aria-invalid={form && 'field' in form && form.field === 'elevenKey'
								? true
								: undefined}
						/>
						<p class="mt-1 text-xs text-muted" id="elevenKey-hint">
							Anlegen unter elevenlabs.io → Developers → API Keys. Rechte: Text to Speech, Speech to
							Text und Voices (lesen). Der Schlüssel wird verschlüsselt gespeichert und nie wieder
							angezeigt.
						</p>
					</div>
					{#if data.speech.eleven}
						{#if data.speech.eleven.error}
							<p class="alert-error" data-testid="eleven-error">{data.speech.eleven.error}</p>
						{:else if data.speech.eleven.voices.length > 0}
							<div>
								<label class="label" for="elevenVoice">Stimme</label>
								<select
									class="input"
									id="elevenVoice"
									name="elevenVoice"
									value={data.speech.voice ?? ''}
									data-testid="eleven-voice"
								>
									{#if !data.speech.voice}<option value="">Erste Stimme des Kontos</option>{/if}
									{#each data.speech.eleven.voices as v (v.id)}<option value={v.id}>
											{v.name}
										</option>{/each}
								</select>
							</div>
						{/if}
					{/if}
				</div>
				<div class="flex flex-wrap items-center gap-3">
					<button class="btn-primary">Speichern</button>
					<button type="button" class="btn-secondary" onclick={sample} disabled={sampling}>
						Hörprobe
					</button>
				</div>
				{#if sampleNote}
					<p class="text-sm" role="status" data-testid="voice-sample-note">{sampleNote}</p>
				{/if}
			</form>
			{#if data.speech.hasKey}
				<form method="POST" action="?/forgetElevenKey" {@attach enhanced(keep)}>
					<button class="btn-ghost text-danger" data-testid="eleven-forget">
						ElevenLabs-Schlüssel löschen
					</button>
				</form>
			{/if}
		</section>
	{/if}

	{#if data.understanding}
		<section class="space-y-4 card" id="verstehen">
			<form method="POST" action="?/understanding" {@attach enhanced(keepButKey)} class="space-y-4">
				<h2 class="text-lg font-bold">Verstehen</h2>
				<p class="text-sm text-muted">
					Das Tablet merkt sich, worüber gerade gesprochen wird: Nach „Wie wird das Wetter?“ reicht
					ein „Und morgen?“, nach „Schreib Milch auf“ ein „Und Brot“.
				</p>
				<label class="flex items-center gap-3">
					<input
						type="checkbox"
						name="followUp"
						class="size-5 rounded"
						checked={data.understanding.followUp}
						data-testid="voice-follow-up"
					/>
					<span>Nach einer Antwort kurz weiter zuhören – für Nachfragen wie „Und morgen?“</span>
				</label>
				<div class="space-y-3 rounded-control p-3 ring-1 ring-line">
					<h3 class="font-semibold">Freie Sätze verstehen mit Claude (optional)</h3>
					<p class="text-sm text-muted">
						Ohne Schlüssel versteht das Tablet feste Muster. Mit einem Anthropic-Schlüssel versteht
						es auch „Brauch ich morgen ’ne Jacke?“, „Der Kaffee ist alle“ oder „Ich geh gleich
						einkaufen“. Dafür gehen der erkannte Satz, die Vornamen, die heutigen Aufgaben und die
						Namen der Einkaufslisten an Anthropic. Das kostet pro Satz etwa ein bis zwei Cent mit
						Opus, mit Haiku nur einen Bruchteil davon.
					</p>
					<div>
						<label class="label" for="aiKey">Anthropic-API-Schlüssel</label>
						<input
							class="input"
							id="aiKey"
							name="aiKey"
							type="password"
							autocomplete="off"
							spellcheck="false"
							placeholder={data.understanding.hasKey
								? 'gespeichert – leer lassen zum Behalten'
								: 'sk-ant-…'}
							aria-describedby="aiKey-hint"
							aria-invalid={form && 'field' in form && form.field === 'aiKey' ? true : undefined}
							data-testid="ai-key"
						/>
						<p class="mt-1 text-xs text-muted" id="aiKey-hint">
							Anlegen unter platform.claude.com → API Keys (Guthaben nötig). Der Schlüssel wird
							verschlüsselt gespeichert und nie wieder angezeigt.
						</p>
					</div>
					<div>
						<label class="label" for="aiModel">Modell</label>
						<select
							class="input"
							id="aiModel"
							name="aiModel"
							value={data.understanding.model}
							data-testid="ai-model"
						>
							{#each VOICE_AI_MODELS as m (m.value)}<option value={m.value}>
									{m.label}
								</option>{/each}
						</select>
						<p class="mt-1 text-xs text-muted">
							Antwortet Claude nicht innerhalb weniger Sekunden, versteht das Tablet mit den Regeln
							weiter.
						</p>
					</div>
					<p class="text-sm" data-testid="ai-status">
						{data.understanding.hasKey
							? 'Claude ist eingerichtet.'
							: 'Kein Schlüssel – das Tablet versteht mit Regeln.'}
					</p>
				</div>
				<button class="btn-primary">Speichern</button>
			</form>
			{#if data.understanding.hasKey}
				<form method="POST" action="?/forgetAiKey" {@attach enhanced(keep)}>
					<button class="btn-ghost text-danger" data-testid="ai-forget">
						Anthropic-Schlüssel löschen
					</button>
				</form>
			{/if}
		</section>
	{/if}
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
