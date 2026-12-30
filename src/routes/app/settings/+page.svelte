<script lang="ts">
	import { BIOMETRIC_LEVELS, LEVEL_LABELS } from '#lib/biometrics.js';
	import MapPin from '@lucide/svelte/icons/map-pin';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import PasswordInput from '#lib/components/PasswordInput.svelte';
	import { VOICE_WAKE_WORDS } from '#lib/voice/intents.js';
	import { VOICE_AI_MODELS } from '#lib/voice/ai.js';
	import { GREET_STYLES } from '#lib/greeting.js';
	import type { SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** „17 KB“, „4,2 MB“ */
	const megabytes = (bytes: number) =>
		bytes < 1024 * 1024
			? `${Math.max(1, Math.round(bytes / 1024))} KB`
			: `${(bytes / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;

	function dateText(iso: string, withTime = false) {
		return new Date(iso).toLocaleString('de-DE', {
			day: 'numeric',
			month: 'numeric',
			year: withTime ? undefined : 'numeric',
			...(withTime ? { hour: '2-digit', minute: '2-digit' } : {})
		});
	}
	const isParent = $derived(data.member?.role === 'parent');
	// Mit Bereichs-Überschriften (Eltern) sind Karten eine Ebene tiefer
	const cardHeading = $derived(isParent && data.family ? 'h3' : 'h2');

	/**
	 * Welches Formular zuletzt abgeschickt wurde: Erfolg und Fehler erscheinen dort, nicht
	 * oben auf der langen Seite. Ohne JavaScript (null) bleiben sie oben.
	 */
	let where = $state<string | null>(null);

	const keep = (key: string) => () => {
		where = key;
		return ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
			update({ reset: false });
	};

	/** Wie keep, aber der eingegebene Schlüssel verschwindet nach dem Speichern aus dem Feld */
	const keepButKey =
		(key: string): SubmitFunction =>
		({ formElement }) => {
			where = key;
			return async ({ update, result }) => {
				await update({ reset: false });
				if (result.type === 'success') {
					for (const input of formElement.querySelectorAll<HTMLInputElement>(
						'input[type=password]'
					))
						input.value = '';
				}
			};
		};
	const mark = (key: string) => () => {
		where = key;
	};

	/** Gewähltes und angemeldetes Abo – dann fragt FamHub das statt des API-Schlüssels */
	const activeSub = $derived(
		data.subscriptions?.items.find((i) => i.value === data.subscriptions?.provider && i.loggedIn)
	);

	/** Während installiert oder auf die ChatGPT-Anmeldung gewartet wird: Stand nachladen */
	const aiBusy = $derived(
		!!data.subscriptions &&
			(data.subscriptions.items.some((i) => i.state.installing) ||
				data.subscriptions.device?.state === 'waiting')
	);
	$effect(() => {
		if (!aiBusy) return;
		const timer = setInterval(() => void invalidateAll(), 3000);
		return () => clearInterval(timer);
	});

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

{#snippet subscription(
	item: NonNullable<typeof data.subscriptions>['items'][number],
	device: NonNullable<typeof data.subscriptions>['device']
)}
	<div class="space-y-3 rounded-control p-3 ring-1 ring-line" data-testid="ai-sub-{item.value}">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<h4 class="font-semibold">{item.label}</h4>
			<span class="text-sm" data-testid="ai-sub-status-{item.value}">
				{item.loggedIn ? '✓ Angemeldet' : 'Nicht angemeldet'}
			</span>
		</div>
		<p class="text-sm text-muted" data-testid="ai-program-{item.value}">
			Programm: {item.program}
			{#if item.state.installed}
				– installiert{item.state.version ? ` (${item.state.version})` : ''}
			{:else if item.state.installing}
				– wird installiert …
			{:else}
				– noch nicht installiert
			{/if}
		</p>
		{#if item.state.error}<p class="alert-error" role="alert">{item.state.error}</p>{/if}
		{#if !item.state.provided && !item.state.installing}
			<form method="POST" action="?/aiInstall" {@attach enhanced(keep(`ai-${item.value}`))}>
				<input type="hidden" name="provider" value={item.value} />
				<button class="btn-secondary" data-testid="ai-install-{item.value}">
					{item.state.installed ? 'Aktualisieren' : `${item.program} installieren`}
				</button>
			</form>
		{/if}

		{#if item.state.installed && !item.loggedIn}
			{#if item.value === 'chatgpt'}
				{#if device?.state === 'waiting' && device.url}
					<div class="space-y-2 rounded-control bg-canvas p-3" data-testid="chatgpt-device">
						<p class="text-sm">1. Diesen Link öffnen und bei ChatGPT anmelden:</p>
						<a
							class="font-semibold break-all underline"
							href={device.url}
							target="_blank"
							rel="noopener noreferrer"
							data-testid="chatgpt-url"
						>
							{device.url}
						</a>
						<p class="text-sm">2. Diesen Code eingeben (15 Minuten gültig):</p>
						<p class="font-mono text-2xl font-bold tracking-widest" data-testid="chatgpt-code">
							{device.code}
						</p>
						<p class="text-sm text-muted" role="status">Warte auf die Anmeldung …</p>
					</div>
				{:else}
					{#if device?.state === 'failed'}
						<p class="alert-error" role="alert">{device.error}</p>
					{/if}
					<p class="text-sm text-muted">
						Du bekommst einen Link und einen Code. Die Anmeldung machst du im Browser, auf dem Handy
						oder am PC.
					</p>
					<form method="POST" action="?/aiLogin" {@attach enhanced(keep(`ai-${item.value}`))}>
						<input type="hidden" name="provider" value="chatgpt" />
						<button class="btn-primary" data-testid="ai-login-chatgpt">
							Mit ChatGPT anmelden
						</button>
					</form>
				{/if}
			{:else}
				<form
					method="POST"
					action="?/aiLogin"
					{@attach enhanced(keep(`ai-${item.value}`))}
					class="space-y-2"
				>
					<input type="hidden" name="provider" value={item.value} />
					{#if item.value === 'claude'}
						<p class="text-sm text-muted">
							Einmal auf deinem Computer im Terminal
							<code class="rounded bg-canvas px-1">npx {item.pkg} setup-token</code>
							ausführen, im Browser mit deinem Claude-Konto anmelden und das angezeigte Token (beginnt
							mit <code>sk-ant-oat</code>, gilt ein Jahr) hier einfügen.
						</p>
						<label class="label" for="cred-claude">Token</label>
						<input
							class="input"
							id="cred-claude"
							name="credential"
							type="password"
							autocomplete="off"
							spellcheck="false"
							data-testid="ai-credential-claude"
						/>
					{:else}
						<p class="text-sm text-muted">
							Einmal auf deinem Computer im Terminal
							<code class="rounded bg-canvas px-1">npx {item.pkg}</code>
							starten, „Login with Google“ wählen und danach den Inhalt der Datei
							<code>~/.gemini/oauth_creds.json</code> hier einfügen.
						</p>
						<label class="label" for="cred-gemini">Inhalt von oauth_creds.json</label>
						<textarea
							class="input min-h-24 font-mono text-xs"
							id="cred-gemini"
							name="credential"
							autocomplete="off"
							spellcheck="false"
							data-testid="ai-credential-gemini"></textarea>
					{/if}
					<FieldError {form} name="credential" />
					<button class="btn-primary" data-testid="ai-login-{item.value}">
						Prüfen und anmelden
					</button>
				</form>
			{/if}
		{/if}

		{#if item.loggedIn}
			<div class="flex flex-wrap gap-3">
				<form method="POST" action="?/aiCheck" {@attach enhanced(keep(`ai-${item.value}`))}>
					<input type="hidden" name="provider" value={item.value} />
					<button class="btn-secondary" data-testid="ai-check-{item.value}">
						Verbindung prüfen
					</button>
				</form>
				<form method="POST" action="?/aiLogout" {@attach enhanced(keep(`ai-${item.value}`))}>
					<input type="hidden" name="provider" value={item.value} />
					<button class="btn-ghost text-danger" data-testid="ai-logout-{item.value}">
						Abmelden
					</button>
				</form>
			</div>
		{/if}
		{@render feedback(`ai-${item.value}`)}
	</div>
{/snippet}

{#snippet feedback(key: string | null)}
	{#if where === key}
		<FormError {form} />
		{#if form && 'saved' in form}
			<p class="alert-success" role="status">{form.saved}</p>
		{/if}
	{/if}
{/snippet}

<svelte:head><title>Einstellungen · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Einstellungen</h1>

{#if isParent && data.family}
	<nav aria-label="Bereiche der Einstellungen" class="flex flex-wrap gap-2">
		<a class="chip" href="#familie">Familie & Wetter</a>
		<a class="chip" href="#tablet">Tablet & Sprache</a>
		<a class="chip" href="#konto">Mein Konto</a>
	</nav>
{/if}

{@render feedback(null)}

{#if isParent && data.family}
	<h2 id="familie" class="scroll-mt-20 pt-2 eyebrow">Familie & Wetter</h2>
	<section class="card">
		<form method="POST" action="?/family" {@attach enhanced(keep('family'))} class="space-y-4">
			<h3 class="text-lg font-bold">Familie</h3>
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
				<select
					class="input"
					id="timezone"
					name="timezone"
					value={data.family.timezone}
					aria-invalid={form && 'field' in form && form.field === 'timezone' ? true : undefined}
				>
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
			<div>
				<label class="label" for="schoolStartList">Schulstart-Liste</label>
				<textarea
					class="input min-h-28"
					id="schoolStartList"
					name="schoolStartList"
					rows="4"
					aria-describedby="school-start-hint">{data.family.schoolStartList.join('\n')}</textarea
				>
				<p class="mt-1 text-xs text-muted" id="school-start-hint">
					Drei Tage vor Ferienende kommen diese Punkte als Aufgaben zu den Schulkindern. Eine Zeile
					je Punkt, leer lassen heißt: keine Liste.
				</p>
			</div>
			{@render feedback('family')}
			<button class="btn-primary">Speichern</button>
		</form>
	</section>

	<section class="space-y-4 card">
		<h3 class="text-lg font-bold">Standort für das Wetter</h3>
		{@render feedback('location')}
		{#if data.family.locationName}
			<div class="flex items-center justify-between gap-3">
				<p class="flex items-center gap-2">
					<MapPin class="size-4 text-muted" aria-hidden="true" /><strong>
						{data.family.locationName}
					</strong>
				</p>
				<form method="POST" action="?/clearLocation" {@attach enhanced(mark('location'))}>
					<button class="btn-secondary">Entfernen</button>
				</form>
			</div>
		{:else}
			<p class="text-sm text-muted">
				Noch kein Standort gesetzt – das Tablet zeigt dann kein Wetter an.
			</p>
		{/if}
		<form
			method="POST"
			action="?/searchLocation"
			{@attach enhanced(keep('location'))}
			class="flex gap-3"
			role="search"
		>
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
								{@attach enhanced(mark('location'))}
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

	<section
		class="scroll-mt-20 space-y-4 card"
		id="zuhause"
		aria-labelledby="home-title"
		data-testid="home-address"
	>
		<h3 class="text-lg font-bold" id="home-title">Adresse des Haushalts</h3>
		<p class="text-sm text-muted">
			Für Entfernungen und Routen bei Terminen mit Ort. Ohne Adresse zeigt FamHub keine Entfernung
			an – die Ortsmitte des Wetter-Standorts wäre zu ungenau. Die Adresse bleibt auf eurem Server;
			nur die Suche fragt einmal beim Kartendienst nach.
		</p>
		{@render feedback('home')}
		{#if data.homeAddress}
			<div class="flex items-center justify-between gap-3">
				<p class="flex items-center gap-2">
					<MapPin class="size-4 text-muted" aria-hidden="true" /><strong>{data.homeAddress}</strong>
				</p>
				<form method="POST" action="?/clearHome" {@attach enhanced(mark('home'))}>
					<button class="btn-secondary">Adresse entfernen</button>
				</form>
			</div>
		{/if}
		<form
			method="POST"
			action="?/searchHome"
			{@attach enhanced(keep('home'))}
			class="flex gap-3"
			role="search"
			aria-label="Adresse des Haushalts suchen"
		>
			<input
				class="input"
				name="homeQuery"
				placeholder="Straße, Hausnummer, Ort"
				aria-label="Adresse suchen"
				autocomplete="street-address"
				value={form && 'homeQuery' in form ? form.homeQuery : ''}
				required
				minlength="3"
			/>
			<button class="btn-secondary">Adresse finden</button>
		</form>
		{#if form && 'homeResults' in form && form.homeResults}
			{#if form.homeResults.length === 0}
				<p class="text-sm text-muted">
					Keine Adresse gefunden – mit Ort oder Postleitzahl probieren.
				</p>
			{:else}
				<ul class="divide-y divide-line" aria-label="Gefundene Adressen">
					{#each form.homeResults as r, i (i)}
						<li>
							<form
								method="POST"
								action="?/setHome"
								{@attach enhanced(mark('home'))}
								class="flex items-center justify-between gap-3 py-2"
							>
								<input type="hidden" name="address" value={r.label} />
								<input type="hidden" name="lat" value={r.lat} />
								<input type="hidden" name="lon" value={r.lon} />
								<input type="hidden" name="city" value={r.city ?? ''} />
								<span>{r.label}</span>
								<button class="btn-secondary" aria-label="Übernehmen: {r.label}">Übernehmen</button>
							</form>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
	</section>

	<section class="card" id="warnungen" aria-labelledby="warnings-title">
		<form
			method="POST"
			action="?/warnings"
			{@attach enhanced(mark('warnings'))}
			class="space-y-3"
			data-testid="warning-settings"
		>
			<h3 id="warnings-title" class="text-lg font-bold">Unwetter, Schnee und Glätte</h3>
			{@render feedback('warnings')}
			<label class="flex items-start gap-3">
				<input
					type="checkbox"
					name="warnings"
					class="mt-1 size-5"
					checked={data.family.weatherWarnings}
				/>
				<span>
					Amtliche Warnungen des Deutschen Wetterdienstes zeigen
					<span class="block text-sm text-muted">
						Am Tablet als Hinweis, ab „markant“ einmal als Mitteilung an die Erwachsenen – mit Tipp,
						wenn der Weg am Morgen betroffen ist. Braucht einen Standort.
					</span>
				</span>
			</label>
			<label class="flex items-start gap-3">
				<input
					type="checkbox"
					name="clearing"
					class="mt-1 size-5"
					checked={data.family.clearingDuty}
				/>
				<span>
					Wir haben Räumpflicht
					<span class="block text-sm text-muted">
						Bei Schnee- oder Glättewarnung kommt einmal am Tag die Aufgabe „Gehweg räumen und
						streuen“ dazu.
					</span>
				</span>
			</label>
			<button class="btn-secondary">Speichern</button>
			<p class="text-xs text-muted">Warnungen: Deutscher Wetterdienst über Bright Sky.</p>
		</form>
	</section>

	<h2 id="tablet" class="scroll-mt-20 pt-4 eyebrow">Tablet & Sprache</h2>
	{#if data.signin}
		<section class="scroll-mt-20 card" id="anmeldung">
			<form method="POST" action="?/signin" {@attach enhanced(keep('signin'))} class="space-y-4">
				<h3 class="text-lg font-bold">Anmeldung am Tablet</h3>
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
				<div class="space-y-2 rounded-control p-3 ring-1 ring-line">
					<label class="flex items-center gap-3">
						<input
							type="checkbox"
							name="greetOnFace"
							class="size-5 rounded"
							checked={data.signin.greet}
							data-testid="greet-on-face"
						/>
						<span>Begrüßen, wenn das Tablet jemanden am Gesicht erkennt</span>
					</label>
					<p class="text-sm text-muted" data-testid="greet-hint">
						Das Tablet sagt mit der eingestellten Stimme (z. B. ElevenLabs) Hallo – passend zur
						Person und Tageszeit, mit Geburtstag, nächstem Termin, offenen Aufgaben, Sternen oder
						Wetter. Jede Person höchstens alle 3 Stunden, nie in der Nachtruhe.
						{data.signin.ai
							? 'Die KI schreibt jede Begrüßung neu (dafür gehen Vorname und diese Hinweise an den Anbieter).'
							: 'Mit einem Anthropic-Schlüssel oder KI-Abo schreibt die KI jede Begrüßung neu; ohne wechseln sich viele Vorlagen ab.'}
						{#if !data.signin.voiceOn}
							<strong class="text-warn">Dafür muss die Sprachsteuerung eingeschaltet sein.</strong>
						{/if}
					</p>
					<div>
						<label class="label" for="greetStyle">Wie begrüßen?</label>
						<select
							class="input"
							id="greetStyle"
							name="greetStyle"
							value={data.signin.greetStyle}
							data-testid="greet-style"
						>
							{#each GREET_STYLES as style (style.value)}
								<option value={style.value}>{style.label}</option>
							{/each}
						</select>
					</div>
					<fieldset class="space-y-1">
						<legend class="text-sm font-semibold">Wer darf veräppelt werden?</legend>
						<p class="text-xs text-muted">
							Frech heißt: ein kleiner, gutmütiger Spaß über Uhrzeit, Aufgaben oder Wetter – nie
							über Aussehen, Schule oder Gefühle, und am Geburtstag gibt es Glückwünsche.
						</p>
						<div class="flex flex-wrap gap-x-5 gap-y-1">
							{#each data.signin.people as person (person.id)}
								<label class="flex items-center gap-2">
									<input
										type="checkbox"
										name="teaseOk"
										value={person.id}
										class="size-5 rounded"
										checked={person.teaseOk}
										data-testid="tease-ok-{person.name}"
									/>
									<span>{person.name}</span>
								</label>
							{/each}
						</div>
					</fieldset>
				</div>
				<div class="space-y-2 rounded-control p-3 ring-1 ring-line">
					<label class="flex items-center gap-3">
						<input
							type="checkbox"
							name="faceWatch"
							class="size-5 rounded"
							checked={data.signin.watch}
							data-testid="face-watch-on"
						/>
						<span>Kamera bleibt an: erkennt, wer vorbeikommt</span>
					</label>
					<p class="text-sm text-muted">
						Dann muss niemand mehr „Gesicht“ antippen – das Tablet sagt von selbst Hallo, sobald es
						jemanden erkennt. Angemeldet wird dabei niemand. Die Kamerabilder verlassen das Tablet
						nie, nur die Merkmale zum Vergleichen. In der Nachtruhe ist die Kamera aus; am Tablet
						zeigt „Kamera an“, dass sie läuft. Braucht die Sprachsteuerung und „Begrüßen“. In Fully
						Kiosk die eigene Bewegungserkennung ausschalten, falls die Kamera sonst belegt ist.
					</p>
					<label class="flex items-center gap-3 pt-2">
						<input
							type="checkbox"
							name="gestures"
							class="size-5 rounded"
							checked={data.signin.gestures}
							data-testid="gestures-on"
						/>
						<span>Gesten erkennen</span>
					</label>
					<p class="text-sm text-muted">
						Mit „Kamera bleibt an“: 👍/👎 beantwortet Rückfragen (sonst bewertet es die letzte
						Antwort, z. B. einen Witz), offene Hand 2 Sekunden = Kamera und Mikro eine Stunde aus,
						Hand ans Ohr = nochmal, mit offener Hand nach links wischen = zurück. Zählt nur, wer zum
						Tablet schaut und höchstens 2,5 m entfernt steht; die Hand muss kurz stillhalten. Wer
						mit Gesten spielt, hat 30 Sekunden Pause.
					</p>
					{#if data.signin.ratings.length}
						<details class="pt-1" data-testid="ratings">
							<summary class="cursor-pointer text-sm font-semibold">Zuletzt bewertet</summary>
							<ul class="mt-2 space-y-1 text-sm">
								{#each data.signin.ratings as r, i (i)}
									<li>
										{r.value > 0 ? '👍' : '👎'}
										<span class="text-muted">{r.who ? `${r.who}: ` : ''}„{r.subject}“ →</span>
										{r.answer}
									</li>
								{/each}
							</ul>
						</details>
					{/if}
				</div>
				{@render feedback('signin')}
				<button class="btn-primary">Speichern</button>
			</form>
			<div class="mt-6 space-y-4 border-t border-line pt-4" data-testid="recognition">
				<h4 class="font-bold">Erkennung im Blick</h4>
				<p class="text-sm text-muted">
					Kinder verändern sich. Erkennt das Tablet jemanden sehr sicher, lernt es höchstens einmal
					pro Woche ein neues Bild bzw. eine neue Aufnahme dazu. Wird jemand nur noch knapp erkannt,
					steht es hier.
				</p>
				{#each data.signin.health.notes as note (note.text)}
					<p
						class="flex flex-wrap items-center justify-between gap-2 rounded-control border border-warn/50 bg-warn-soft p-3 text-sm"
						data-testid="recognition-note"
					>
						<span>{note.text}</span>
						<a class="btn-secondary" href="/app/members/{note.memberId}#{note.kind}-heading">
							Neu einlernen
						</a>
					</p>
				{/each}
				{#if data.signin.health.rows.length}
					<table class="w-full text-left text-sm" data-testid="recognition-table">
						<caption class="sr-only">Erkennung der letzten 30 Tage</caption>
						<thead class="text-muted">
							<tr>
								<th scope="col" class="py-1 font-semibold">Wer</th>
								<th scope="col" class="py-1 font-semibold">Versuche</th>
								<th scope="col" class="py-1 font-semibold">erkannt</th>
								<th scope="col" class="py-1 font-semibold">dazugelernt</th>
							</tr>
						</thead>
						<tbody>
							{#each data.signin.health.rows as row (row.name + row.kind)}
								<tr class="border-t border-line">
									<td class="py-1">{row.name} · {row.kind}</td>
									<td class="py-1 tabular-nums">{row.tries}</td>
									<td class="py-1 tabular-nums">{row.ok}</td>
									<td class="py-1 tabular-nums">{row.learned}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				{:else}
					<p class="text-sm text-muted">
						In den letzten 30 Tagen hat sich niemand erkennen lassen.
					</p>
				{/if}
				<form
					method="POST"
					action="?/disguise"
					{@attach enhanced(keep('disguise'))}
					class="space-y-2 rounded-control p-3 ring-1 ring-line"
				>
					<p class="font-semibold">Verkleidungstag</p>
					<p class="text-sm text-muted">
						Fasching oder Halloween: Bis heute Abend meldet das Gesicht niemanden an und begrüßt
						niemanden – so wird kein verkleidetes Kind für Mama gehalten. PIN, Stimme und „Am Handy
						bestätigen“ gehen weiter.
					</p>
					<input type="hidden" name="on" value={data.signin.disguiseUntil ? 'false' : 'true'} />
					{#if data.signin.disguiseUntil}
						<p class="text-sm" data-testid="disguise-on">Heute ist Verkleidungstag.</p>
					{/if}
					<button class="btn-secondary">
						{data.signin.disguiseUntil ? 'Verkleidungstag beenden' : 'Heute ist Verkleidungstag'}
					</button>
					{@render feedback('disguise')}
				</form>
			</div>
		</section>
	{/if}

	{#if data.company !== undefined && data.signin}
		<section class="scroll-mt-20 space-y-3 card" id="besuch" data-testid="company-settings">
			<h3 class="text-lg font-bold">Besuch &amp; Party am Tablet</h3>
			<p class="text-sm text-muted">
				<strong>Besuch:</strong> keine Namen, Medizin, Punkte, Abwesenheiten und Nachrichten am
				Tablet. <strong>Party:</strong> Kamera aus, nur Uhr, Timer, Ablauf und Witze. Am Tablet geht das
				auch mit „Wir haben Besuch“ oder „Party bis 23 Uhr“. Kommen Unbekannte vor die Kamera, blendet
				das Tablet Privates von selbst aus.
			</p>
			{#if data.company}
				<p class="text-sm" data-testid="company-on">
					{data.company.mode === 'party' ? 'Party' : 'Besuch'} bis {data.company.until}.
				</p>
			{/if}
			<form
				method="POST"
				action="?/company"
				{@attach enhanced(keep('company'))}
				class="flex flex-wrap items-end gap-3"
			>
				<label class="flex flex-col gap-1 text-sm">
					<span>Art</span>
					<select name="mode" class="input" data-testid="company-mode">
						<option value="visitors">Besuch</option>
						<option value="party">Party</option>
					</select>
				</label>
				<label class="flex flex-col gap-1 text-sm">
					<span>Bis (Uhrzeit, leer = 3 Std. / Party bis 1 Uhr)</span>
					<input type="time" name="until" class="input" />
				</label>
				<button class="btn-secondary">Starten</button>
			</form>
			{#if data.company}
				<form method="POST" action="?/company" {@attach enhanced(keep('company'))}>
					<input type="hidden" name="mode" value="end" />
					<button class="btn-secondary" data-testid="company-end">Beenden</button>
				</form>
			{/if}
			{@render feedback('company')}
		</section>
	{/if}

	<section class="card">
		<form method="POST" action="?/voice" {@attach enhanced(keep('voice'))} class="space-y-4">
			<h3 class="text-lg font-bold">Sprachsteuerung am Tablet</h3>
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
			<label class="flex items-center gap-3">
				<input
					type="checkbox"
					name="whisperAtNight"
					class="size-5 rounded"
					checked={data.family.whisperAtNight}
					data-testid="whisper-at-night"
				/>
				<span>Nachts nur anzeigen, nicht vorlesen (Nachtzeit wie beim Bildschirmschoner)</span>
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
			{@render feedback('voice')}
			<button class="btn-primary">Speichern</button>
		</form>
	</section>

	{#if data.speech}
		<section class="scroll-mt-20 space-y-4 card" id="sprachausgabe">
			<form
				method="POST"
				action="?/speech"
				{@attach enhanced(keepButKey('speech'))}
				class="space-y-4"
			>
				<h3 class="text-lg font-bold">Erkennen und antworten</h3>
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
					<h4 class="font-semibold">ElevenLabs</h4>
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
					{#if data.speech.hasKey}
						<input type="hidden" name="cacheSentencesShown" value="1" />
						<label class="flex items-start gap-3">
							<input
								type="checkbox"
								name="cacheSentences"
								class="mt-1"
								checked={data.speech.cacheSentences}
							/>
							<span>
								Ansagen Satz für Satz speichern
								<span class="block text-sm text-muted">
									Jede Ansage wird gespeichert und wiederverwendet. Satzweise kosten auch Sätze, die
									in neuen Antworten wiederkehren („Sag „zurück“, wenn das falsch war.“), kein
									Kontingent mehr. Klingt an den Satzgrenzen minimal anders.
								</span>
							</span>
						</label>
					{/if}
				</div>
				{@render feedback('speech')}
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
			{#if data.speech.hasKey || data.speech.saved.count > 0}
				<div class="space-y-2 rounded-control p-3 ring-1 ring-line" data-testid="speech-saved">
					<h4 class="font-semibold">Gespeicherte Ansagen</h4>
					<p class="text-sm">
						{#if data.speech.saved.count === 0}
							Noch keine. Jede Ansage von ElevenLabs wird ab jetzt gespeichert und beim nächsten Mal
							wiederverwendet.
						{:else}
							{data.speech.saved.count === 1
								? 'Eine Ansage'
								: `${data.speech.saved.count.toLocaleString('de-DE')} Ansagen`} gespeichert ({megabytes(
								data.speech.saved.bytes
							)}), {data.speech.saved.hits.toLocaleString('de-DE')}-mal wiederverwendet – {`etwa ${data.speech.saved.savedChars.toLocaleString('de-DE')} Zeichen`}
							ElevenLabs-Kontingent gespart.
						{/if}
					</p>
					<p class="text-xs text-muted">
						Höchstens 50 MB je Familie; was am längsten nicht gebraucht wurde, fliegt zuerst raus.
					</p>
					{#if data.speech.saved.count > 0}
						<form method="POST" action="?/forgetSpeech" {@attach enhanced(keep('speech'))}>
							<button class="btn-ghost">Gespeicherte Ansagen löschen</button>
						</form>
					{/if}
				</div>
			{/if}
			{#if data.speech.hasKey}
				<form method="POST" action="?/forgetElevenKey" {@attach enhanced(keep('speech'))}>
					<button class="btn-ghost text-danger" data-testid="eleven-forget">
						ElevenLabs-Schlüssel löschen
					</button>
				</form>
			{/if}
		</section>
	{/if}

	{#if data.understanding}
		<section class="scroll-mt-20 space-y-4 card" id="verstehen">
			<form
				method="POST"
				action="?/understanding"
				{@attach enhanced(keepButKey('understanding'))}
				class="space-y-4"
			>
				<h3 class="text-lg font-bold">Verstehen</h3>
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
					<h4 class="font-semibold">Freie Sätze verstehen mit Claude (optional)</h4>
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
						{#if activeSub}
							Gerade gilt: {activeSub.label} (siehe „KI über ein Abo“).
						{:else if data.understanding.hasKey}
							Claude ist eingerichtet.
						{:else}
							Kein Schlüssel und kein Abo – das Tablet versteht mit Regeln.
						{/if}
					</p>
				</div>
				{@render feedback('understanding')}
				<button class="btn-primary">Speichern</button>
			</form>
			{#if data.understanding.hasKey}
				<form method="POST" action="?/forgetAiKey" {@attach enhanced(keep('understanding'))}>
					<button class="btn-ghost text-danger" data-testid="ai-forget">
						Anthropic-Schlüssel löschen
					</button>
				</form>
			{/if}
		</section>
	{/if}

	{#if data.subscriptions}
		<section class="scroll-mt-20 space-y-4 card" id="ki-abo" data-testid="ai-subscriptions">
			<h3 class="text-lg font-bold">KI über ein Abo</h3>
			<p class="text-sm text-muted">
				Statt des API-Schlüssels kann FamHub euer Abo bei Anthropic, OpenAI oder Google nutzen –
				fürs Verstehen am Tablet und für die Begrüßung. Elternbriefe lesen geht nur mit dem
				API-Schlüssel.
			</p>
			<details class="text-sm text-muted">
				<summary class="cursor-pointer font-semibold text-fg">So funktioniert das</summary>
				<p class="mt-2">
					FamHub ruft das offizielle Programm des Anbieters auf eurem Server auf, jedes Mal in einem
					leeren Ordner und ohne dessen Werkzeuge (keine Befehle, keine Dateien, kein Web). Das ist
					langsamer als der API-Schlüssel (meist 3 bis 10 Sekunden) und zählt auf das Kontingent des
					Abos. Antwortet das Programm nicht rechtzeitig, versteht das Tablet mit den Regeln weiter.
				</p>
				<p class="mt-2">
					Ob euer Abo so genutzt werden darf, regeln die Bedingungen des Anbieters – lies sie im
					Zweifel nach.
				</p>
			</details>
			<form
				method="POST"
				action="?/aiProvider"
				{@attach enhanced(keep('ai-provider'))}
				class="flex flex-wrap items-end gap-3"
			>
				<div class="min-w-60 flex-1">
					<label class="label" for="aiProvider">KI-Zugang</label>
					<select
						class="input"
						id="aiProvider"
						name="aiProvider"
						value={data.subscriptions.provider}
						data-testid="ai-provider"
					>
						<option value="api">
							{data.subscriptions.hasApiKey
								? 'Anthropic-API-Schlüssel (oben)'
								: 'Kein Abo (API-Schlüssel oben)'}
						</option>
						{#each data.subscriptions.items as item (item.value)}<option value={item.value}>
								{item.label}{item.loggedIn ? '' : ' – noch nicht angemeldet'}
							</option>{/each}
					</select>
				</div>
				<button class="btn-primary">Speichern</button>
			</form>
			{@render feedback('ai-provider')}

			<div class="space-y-3">
				{#each data.subscriptions.items as item (item.value)}
					{@render subscription(item, data.subscriptions.device)}
				{/each}
			</div>
		</section>
	{/if}
	{#if data.aiStatus}
		<section class="scroll-mt-20 space-y-4 card" id="ki-status" data-testid="ai-usage">
			<h3 class="text-lg font-bold">KI-Status</h3>
			<p class="text-sm text-muted">Läuft über: {data.aiStatus.via}</p>
			{#if data.aiStatus.modelProblem}
				<p class="alert-error" data-testid="ai-model-problem">{data.aiStatus.modelProblem}</p>
			{/if}
			{#if data.aiStatus.capReached}
				<p class="alert-error" data-testid="ai-cap-reached">
					Die Grenze für diesen Monat ist erreicht. Bis zum Monatsende versteht das Tablet nur mit
					Regeln.
				</p>
			{/if}
			{#if data.aiStatus.tokenEnd}
				<p class={data.aiStatus.tokenStage ? 'alert-error' : 'text-sm'} data-testid="ai-token-end">
					{data.aiStatus.tokenStage === 'over'
						? 'Claude-Token abgelaufen am'
						: 'Claude-Token gilt bis'}
					{dateText(data.aiStatus.tokenEnd)}{data.aiStatus.tokenStage &&
					data.aiStatus.tokenStage !== 'over'
						? ' – bitte bald neu anmelden.'
						: ''}
				</p>
			{/if}
			<dl class="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
				<div>
					<dt class="text-muted">Anfragen im Monat</dt>
					<dd class="text-lg font-semibold" data-testid="ai-calls">{data.aiStatus.calls}</dd>
				</div>
				<div>
					<dt class="text-muted">davon gescheitert</dt>
					<dd class="text-lg font-semibold" data-testid="ai-failures">{data.aiStatus.failures}</dd>
				</div>
				{#if data.aiStatus.paid}
					<div>
						<dt class="text-muted">Kosten (ca.)</dt>
						<dd class="text-lg font-semibold" data-testid="ai-cost">{data.aiStatus.cost}</dd>
					</div>
				{/if}
				<div>
					<dt class="text-muted">Zuletzt geklappt</dt>
					<dd class="text-lg font-semibold">
						{data.aiStatus.lastOkAt ? dateText(data.aiStatus.lastOkAt, true) : '–'}
					</dd>
				</div>
			</dl>
			{#if data.aiStatus.lastError}
				<p class="text-sm" data-testid="ai-last-error">
					Letzter Fehler{data.aiStatus.lastErrorAt
						? ` (${dateText(data.aiStatus.lastErrorAt, true)})`
						: ''}: {data.aiStatus.lastError}
				</p>
			{/if}
			{#if data.aiStatus.paid}
				<form
					method="POST"
					action="?/aiCap"
					{@attach enhanced(keep('ai-cap'))}
					class="flex flex-wrap items-end gap-3"
				>
					<div>
						<label class="label" for="cap">Höchstens im Monat (Dollar)</label>
						<input
							class="input w-32"
							id="cap"
							name="cap"
							inputmode="numeric"
							value={data.aiStatus.capDollars ?? ''}
							placeholder="keine Grenze"
							aria-describedby="cap-hint"
						/>
					</div>
					<button class="btn-secondary">Grenze speichern</button>
					<p class="w-full text-xs text-muted" id="cap-hint">
						Geschätzt nach den Listenpreisen von Anthropic. Ist die Grenze erreicht, gelten bis zum
						Monatsende die Regeln.
					</p>
				</form>
				{@render feedback('ai-cap')}
			{/if}
		</section>
	{/if}
{/if}

{#if isParent && data.family}
	<h2 id="konto" class="scroll-mt-20 pt-4 eyebrow">Mein Konto</h2>
{/if}
<section class="card">
	<form method="POST" action="?/account" {@attach enhanced(keep('account'))} class="space-y-4">
		<svelte:element this={cardHeading} class="text-lg font-bold">Mein Konto</svelte:element>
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
				autocomplete="name"
			/>
		</div>
		{@render feedback('account')}
		<button class="btn-primary">Speichern</button>
	</form>
</section>

<section class="card">
	<form method="POST" action="?/password" {@attach enhanced(mark('password'))} class="space-y-4">
		<svelte:element this={cardHeading} class="text-lg font-bold">Passwort ändern</svelte:element>
		<!-- Für Passwort-Manager: zu welchem Konto das neue Passwort gehört -->
		<input type="text" name="username" value={data.user.email} autocomplete="username" hidden />
		<div>
			<PasswordInput
				id="currentPassword"
				label="Aktuelles Passwort"
				name="currentPassword"
				required
				autocomplete="current-password"
				enterkeyhint="next"
				invalid={where === 'password' &&
					!!form &&
					'field' in form &&
					form.field === 'currentPassword'}
				errorId="currentPassword-fehler"
			/>
			{#if where === 'password'}<FieldError {form} name="currentPassword" />{/if}
		</div>
		<div>
			<PasswordInput
				id="newPassword"
				label="Neues Passwort"
				hint="Mindestens 10 Zeichen. Danach werden andere Geräte abgemeldet."
				name="newPassword"
				minlength={10}
				required
				autocomplete="new-password"
				enterkeyhint="done"
				invalid={where === 'password' && !!form && 'field' in form && form.field === 'newPassword'}
				errorId="newPassword-fehler"
			/>
			{#if where === 'password'}<FieldError {form} name="newPassword" />{/if}
		</div>
		{#if where === 'password'}
			<FormError {form} fields={['currentPassword', 'newPassword']} />
			{#if form && 'saved' in form}
				<p class="alert-success" role="status">{form.saved}</p>
			{/if}
		{/if}
		<button class="btn-primary">Passwort ändern</button>
	</form>
</section>
