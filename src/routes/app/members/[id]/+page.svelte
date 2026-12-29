<script lang="ts">
	import A11yFields from '#lib/components/A11yFields.svelte';
	import { roleLabel } from '#lib/roles.js';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import ScanFace from '@lucide/svelte/icons/scan-face';
	import { deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import FaceScan from '#lib/components/FaceScan.svelte';
	import VoiceScan from '#lib/components/VoiceScan.svelte';
	import AudioLines from '@lucide/svelte/icons/audio-lines';
	import BackLink from '#lib/components/BackLink.svelte';
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import ProfilePicker from '#lib/components/ProfilePicker.svelte';
	import { PIN_HTML_PATTERN } from '#lib/profile.js';
	import { START_PRESETS, START_TOPICS, type StartPreset } from '#lib/start-view.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const presets = Object.entries(START_PRESETS) as [
		StartPreset,
		(typeof START_PRESETS)[StartPreset]
	][];

	// Formularzustand aus den Daten ableiten; nach Navigation zu einem anderen Mitglied neu setzen
	let avatar = $derived(data.target.avatar);
	let color = $derived(data.target.color);
	const preview = $derived({ ...data.target, avatar, color });

	/** Gesicht bzw. Stimme mit Kamera/Mikrofon dieses Geräts einlernen */
	let enrolling = $state<'face' | 'voice' | null>(null);
	let bioSaved = $state<{ kind: 'face' | 'voice'; text: string } | null>(null);

	async function saveSamples(kind: 'face' | 'voice', vectors: number[][]) {
		const body = new FormData();
		body.set('kind', kind);
		body.set('vectors', JSON.stringify(vectors));
		try {
			const res = await fetch('?/bioAdd', {
				method: 'POST',
				body,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const result = deserialize(await res.text());
			if (result.type !== 'success') {
				const error =
					result.type === 'failure' ? (result.data?.error as string | undefined) : undefined;
				return { done: false, message: error ?? 'Speichern fehlgeschlagen.' };
			}
			bioSaved = { kind, text: kind === 'face' ? 'Gesicht gespeichert.' : 'Stimme gespeichert.' };
			await invalidateAll();
			return { done: true, message: 'Gespeichert!' };
		} catch {
			return { done: false, message: 'Keine Verbindung zum Server.' };
		}
	}
</script>

<svelte:head><title>{data.target.displayName} · FamHub</title></svelte:head>

<BackLink href="/app/members" label="Mitglieder" />

<div class="flex items-center gap-4">
	<Avatar member={preview} size="lg" />
	<div>
		<h1 class="text-2xl font-bold">{data.target.displayName}</h1>
		<p class="text-muted">{roleLabel(data.target.role)}</p>
	</div>
</div>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

{#if data.can.edit}
	<section class="card">
		<form
			method="POST"
			action="?/update"
			{@attach enhanced(
				() =>
					({ update }) =>
						update({ reset: false })
			)}
			class="space-y-4"
		>
			<h2 class="text-lg font-bold">Profil</h2>
			<div>
				<label class="label" for="displayName">Name</label>
				<input
					class="input"
					id="displayName"
					name="displayName"
					value={data.target.displayName}
					required
					maxlength="40"
				/>
			</div>
			<div>
				<label class="label" for="birthday">Geburtstag (optional)</label>
				<input
					class="input max-w-xs"
					id="birthday"
					name="birthday"
					type="date"
					value={data.target.birthday ?? ''}
				/>
			</div>
			{#if data.target.role === 'child'}
				<label class="flex items-start gap-3">
					<input
						type="checkbox"
						name="readAloud"
						class="mt-1 size-5"
						checked={data.target.readAloud}
						aria-describedby="readAloud-hint"
					/>
					<span>
						<span class="font-semibold">Kann noch nicht lesen – Tablet liest vor</span>
						<span class="block text-sm text-muted" id="readAloud-hint">
							Am Tablet sagt FamHub laut, was {data.target.displayName} antippt, und zeigt den Knopf „Was
							kommt jetzt?“.
						</span>
					</span>
				</label>
			{/if}
			<details class="rounded-lg border border-line p-3" open={data.a11yOn}>
				<summary class="cursor-pointer font-semibold">👓 Lesen und Hören</summary>
				<div class="mt-3 space-y-3">
					<A11yFields profile={data.target.a11y} />
				</div>
			</details>
			{#if data.target.role !== 'child'}
				<div>
					<label class="label" for="callName">So nennen die Kinder diese Person (optional)</label>
					<input
						class="input max-w-xs"
						id="callName"
						name="callName"
						value={data.callName}
						maxlength="30"
						placeholder="z. B. Papa oder Oma"
						aria-describedby="callName-hint"
					/>
					<p class="mt-1 text-sm text-muted" id="callName-hint">
						Damit „Sag Papa, dass …“ am Tablet bei der richtigen Person ankommt.
					</p>
				</div>
			{/if}
			<ProfilePicker bind:avatar bind:color />
			<button class="btn-primary">Speichern</button>
		</form>
	</section>
{/if}

{#if data.can.setPin}
	<section class="space-y-4 card">
		<h2 class="text-lg font-bold">Tablet-PIN</h2>
		<p class="text-sm text-muted">
			{#if data.target.hasPin}
				Eine PIN ist gesetzt.
			{:else if data.target.role === 'parent'}
				Noch keine PIN – ohne PIN ist keine Anmeldung am Tablet möglich.
			{:else}
				Keine PIN – das Kind meldet sich am Tablet durch Antippen des Avatars an.
			{/if}
			{#if data.pinLocked}<strong class="text-danger">
					Wegen Fehlversuchen vorübergehend gesperrt. Eine neue PIN hebt die Sperre auf.
				</strong>{/if}
		</p>
		<form
			method="POST"
			action="?/setPin"
			{@attach enhanced()}
			class="flex flex-wrap items-end gap-3"
		>
			<div>
				<label class="label" for="pin">Neue PIN</label>
				<input
					class="input w-36"
					id="pin"
					name="pin"
					type="password"
					inputmode="numeric"
					pattern={PIN_HTML_PATTERN}
					maxlength="6"
					required
					autocomplete="off"
					enterkeyhint="next"
				/>
			</div>
			<div>
				<label class="label" for="pinConfirm">Wiederholen</label>
				<input
					class="input w-36"
					id="pinConfirm"
					name="pinConfirm"
					type="password"
					inputmode="numeric"
					pattern={PIN_HTML_PATTERN}
					maxlength="6"
					required
					autocomplete="off"
					enterkeyhint="done"
				/>
			</div>
			<button class="btn-primary">PIN speichern</button>
		</form>
		{#if data.can.clearPin}
			<form method="POST" action="?/clearPin" {@attach enhanced()}>
				<button class="btn-secondary">PIN entfernen</button>
			</form>
		{/if}
	</section>
{/if}

{#if data.can.edit}
	<section class="card">
		{#if data.target.role === 'child' && !data.target.hasPin}
			<!-- Kinder ohne PIN: immer erlaubt – ein ausgegrautes Häkchen sähe aus wie „aus“ -->
			<div class="space-y-2" data-testid="voice-by-name-auto">
				<h2 class="text-lg font-bold">Sprachsteuerung</h2>
				<p class="flex items-start gap-2">
					<CircleCheck class="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
					<span>
						<strong>Eingeschaltet:</strong>
						{data.target.displayName} kann am Tablet per Sprache Aufgaben abhaken, z. B. „Ich bin {data
							.target.displayName}, ich habe Zähne geputzt“.
						<span class="block text-sm text-muted">
							Das gilt automatisch, weil {data.target.displayName} keine PIN hat. Mit PIN lässt es sich
							hier ein- und ausschalten.
						</span>
					</span>
				</p>
			</div>
		{:else}
			<form method="POST" action="?/voice" {@attach enhanced()} class="space-y-3">
				<h2 class="text-lg font-bold">Sprachsteuerung</h2>
				<label class="flex items-start gap-3">
					<input
						type="checkbox"
						name="voiceByName"
						class="mt-1 size-5 rounded"
						checked={data.voiceByName}
						data-testid="voice-by-name"
					/>
					<span>
						Darf am Tablet per Sprache Aufgaben abhaken, wenn {data.target.displayName} den eigenen Namen
						sagt („Ich bin {data.target.displayName}, ich habe Zähne geputzt“) – ohne PIN.
					</span>
				</label>
				<button class="btn-secondary">Speichern</button>
			</form>
		{/if}
	</section>
{/if}

{#if data.can.edit && data.target.role === 'child'}
	<form
		method="POST"
		action="?/beliefs"
		{@attach enhanced()}
		class="space-y-3 card"
		aria-labelledby="beliefs-heading"
		data-testid="beliefs"
	>
		<h2 id="beliefs-heading" class="text-lg font-bold">Kinderglaube</h2>
		<p class="text-sm text-muted">
			Woran {data.target.displayName} noch glaubt, verrät das Tablet nie – auch nicht, wenn ein Erwachsener
			fragt. Geschichten und der Babysitter-Hinweis halten sich daran.
		</p>
		<div class="flex flex-wrap gap-x-5 gap-y-2">
			{#each data.beliefs as b (b.key)}
				<label class="flex items-center gap-2">
					<input
						type="checkbox"
						name="beliefs"
						value={b.key}
						checked={b.on}
						class="size-5 rounded"
					/>
					{b.label}
				</label>
			{/each}
		</div>
		<button class="btn-secondary">Kinderglaube speichern</button>
	</form>
{/if}

{#if data.can.edit}
	<section class="space-y-3 card" aria-labelledby="start-heading" data-testid="start-settings">
		<h2 id="start-heading" class="text-lg font-bold">Startseite am Tablet</h2>
		<p class="text-sm text-muted">
			Wenn {data.target.displayName} am Tablet angemeldet ist (unten aufs eigene Bild tippen), zeigt die
			Startseite nur diese Bereiche – und bei Kindern nur, was sie selbst betrifft. Ist niemand angemeldet,
			sieht das Tablet alles.
		</p>
		<p class="text-sm" data-testid="start-current">
			{#if data.start.custom}
				Eingestellt: <strong>
					{data.start.preset ? START_PRESETS[data.start.preset].label : 'eigene Auswahl'}
				</strong>
			{:else}
				Automatisch: <strong>{START_PRESETS[data.start.auto].label}</strong>
				<span class="text-muted">
					({data.target.role === 'parent'
						? 'Erwachsene'
						: data.start.age !== null
							? `${data.start.age} Jahre`
							: 'ohne Geburtstag'})
				</span>
			{/if}
		</p>
		<form
			method="POST"
			action="?/start"
			class="space-y-3"
			{@attach enhanced(
				() =>
					async ({ update }) =>
						update({ reset: false })
			)}
		>
			<div class="flex flex-wrap gap-2" role="group" aria-label="Vorlagen">
				{#each presets as [key, p] (key)}
					<button
						class={data.start.custom && data.start.preset === key ? 'btn-primary' : 'btn-secondary'}
						name="preset"
						value={key}
						aria-pressed={data.start.custom && data.start.preset === key}
						title={p.hint}
					>
						{p.label}
					</button>
				{/each}
				{#if data.start.custom}
					<button class="btn-ghost" name="preset" value="auto">Automatisch nach Alter</button>
				{/if}
			</div>
			<details>
				<summary
					class="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-accent"
				>
					Einzeln auswählen
				</summary>
				<fieldset class="mt-2 grid gap-2 sm:grid-cols-2">
					<legend class="sr-only">Bereiche der Startseite</legend>
					{#each START_TOPICS as t (t.key)}
						<label class="flex items-start gap-2">
							<input
								type="checkbox"
								name="topics"
								value={t.key}
								class="mt-1 size-5 rounded"
								checked={data.start.topics.includes(t.key)}
							/>
							<span>
								<span aria-hidden="true">{t.icon}</span>
								{t.label}
								{#if 'hint' in t}<span class="block text-xs text-muted">{t.hint}</span>{/if}
							</span>
						</label>
					{/each}
				</fieldset>
				<button class="mt-3 btn-secondary">Auswahl speichern</button>
			</details>
		</form>
	</section>
{/if}

{#snippet bioCard(kind: 'face' | 'voice')}
	{@render bioBody(
		kind,
		kind === 'face'
			? {
					count: data.biometrics.face,
					level: data.biometrics.faceLevel,
					heading: 'Am Tablet mit dem Gesicht anmelden',
					what: 'Gesicht',
					ready:
						'Am Tablet auf „Gesicht“ oder das eigene Bild tippen und in die Kamera schauen – statt PIN.',
					none: 'Noch nicht eingelernt. Dabei werden nur Zahlenwerte gespeichert, keine Fotos.',
					parent:
						'Für Eltern nur bedingt sicher: Ein gutes Foto kann die Kamera täuschen. Kinder hätten dann Eltern-Rechte am Tablet.',
					remote: 'Kamera am Tablet öffnen',
					local: 'Mit dieser Kamera',
					tip: 'Am besten am Tablet einlernen – gleiche Kamera, gleiches Licht wie später.'
				}
			: {
					count: data.biometrics.voice,
					level: data.biometrics.voiceLevel,
					heading: 'Am Tablet an der Stimme erkennen',
					what: 'Stimme',
					ready:
						'Am Tablet auf „Stimme“ oder das eigene Bild tippen und etwas sagen – statt PIN. Sprachbefehle („Ich habe Zähne geputzt“) wissen dann auch ohne Namen, wer spricht.',
					none: 'Noch nicht eingelernt. Dabei werden nur Zahlenwerte gespeichert, keine Aufnahmen.',
					parent:
						'Für Eltern nur bedingt sicher: Eine Aufnahme der Stimme kann das Tablet täuschen. Geschwister mit ähnlicher Stimme können verwechselt werden.',
					remote: 'Mikrofon am Tablet öffnen',
					local: 'Mit diesem Mikrofon',
					tip: 'Am besten am Tablet einlernen – gleiches Mikrofon wie später. Fünf kurze Sätze nachsprechen; wer noch nicht liest, spricht sie nach.'
				}
	)}
{/snippet}

{#snippet bioBody(
	kind: 'face' | 'voice',
	t: {
		count: number;
		level: string;
		heading: string;
		what: string;
		ready: string;
		none: string;
		parent: string;
		remote: string;
		local: string;
		tip: string;
	}
)}
	<section class="space-y-4 card" aria-labelledby="{kind}-heading" data-testid="{kind}-card">
		<h2 id="{kind}-heading" class="flex items-center gap-2 text-lg font-bold">
			{#if kind === 'face'}
				<ScanFace class="size-5 text-accent" aria-hidden="true" />
			{:else}
				<AudioLines class="size-5 text-accent" aria-hidden="true" />
			{/if}
			{t.heading}
		</h2>
		{#if bioSaved?.kind === kind}<p class="alert-success" role="status">{bioSaved.text}</p>{/if}
		{#if t.level === 'off'}
			<p class="text-sm text-muted">
				Ausgeschaltet. Unter <a class="text-accent underline" href="/app/settings#anmeldung">
					Einstellungen
				</a> lässt es sich einschalten.
			</p>
		{:else if kind === 'voice' && !data.biometrics.voiceModel}
			<p class="text-sm text-muted">
				Auf dem Server fehlt das Sprecher-Modell. Im Docker-Image ist es enthalten; bei eigener
				Installation <code>sh scripts/fetch-speaker-model.sh</code> ausführen.
			</p>
		{:else}
			<p class="text-sm text-muted" data-testid="{kind}-count">
				{#if t.count >= data.biometrics.min}
					<strong class="text-success">Eingelernt</strong> ({t.count} Aufnahmen). {t.ready}
				{:else if t.count > 0}
					Erst {t.count} Aufnahmen – bitte noch einmal einlernen.
				{:else}
					{t.none}
				{/if}
			</p>
			{#if data.target.role === 'parent'}
				<p class="text-sm text-warn">{t.parent}</p>
			{/if}
			{#if data.biometrics.tablets.length}
				<form method="POST" action="?/bioRemote" {@attach enhanced()}>
					<input type="hidden" name="kind" value={kind} />
					<label class="label" for="{kind}-tablet">Am Tablet einlernen</label>
					<div class="flex flex-wrap gap-2">
						<select class="input w-auto min-w-36 grow" id="{kind}-tablet" name="deviceId">
							{#each data.biometrics.tablets as tablet (tablet.id)}
								<option value={tablet.id}>{tablet.name}</option>
							{/each}
						</select>
						<button class="btn-primary grow sm:grow-0">{t.remote}</button>
					</div>
					{#if t.count > 0}
						<label class="mt-2 flex items-center gap-2 text-sm">
							<input
								type="checkbox"
								name="fresh"
								class="size-5 rounded"
								data-testid="{kind}-fresh"
							/>
							Neu einlernen: alte Aufnahmen ersetzen (wenn es nur noch knapp klappt)
						</label>
					{/if}
				</form>
			{/if}
			<div class="flex flex-wrap items-center gap-3">
				<button type="button" class="btn-secondary" onclick={() => (enrolling = kind)}>
					{t.local}
				</button>
				{#if t.count > 0}
					<form
						method="POST"
						action="?/bioClear"
						{@attach enhanced(({ cancel }) => {
							if (!confirm(`Eingelernte ${t.what} löschen?`)) cancel();
						})}
					>
						<input type="hidden" name="kind" value={kind} />
						<button class="btn-ghost text-danger">Löschen</button>
					</form>
				{/if}
			</div>
			<p class="text-xs text-subtle">{t.tip}</p>
		{/if}
	</section>
{/snippet}

{#if data.can.edit}
	{@render bioCard('face')}
	{@render bioCard('voice')}
{/if}

{#if enrolling === 'face'}
	<FaceScan
		mode="enroll"
		title="{data.target.displayName}: Gesicht einlernen"
		onshots={(v: number[][]) => saveSamples('face', v)}
		onclose={() => (enrolling = null)}
	/>
{:else if enrolling === 'voice'}
	<VoiceScan
		mode="enroll"
		name={data.target.displayName}
		title="{data.target.displayName}: Stimme einlernen"
		embedUrl="/app/voice-embed"
		onshots={(v: number[][]) => saveSamples('voice', v)}
		onclose={() => (enrolling = null)}
	/>
{/if}

{#if data.access}
	<section class="space-y-3 card" aria-labelledby="lost-heading" data-testid="lost-phone">
		<h2 id="lost-heading" class="text-lg font-bold">📵 Handy verloren?</h2>
		<p class="text-sm text-muted">
			{data.target.displayName} ist auf {data.access.sessions}
			{data.access.sessions === 1 ? 'Gerät' : 'Geräten'} angemeldet und bekommt auf {data.access
				.push}
			{data.access.push === 1 ? 'Gerät' : 'Geräten'} Benachrichtigungen. Mit einem Tipp ist überall Schluss
			– das Konto bleibt, auf dem neuen Handy geht es mit Passwort oder neuem QR-Code weiter.
		</p>
		<form
			method="POST"
			action="?/lockOut"
			{@attach enhanced(({ cancel }) => {
				if (!confirm(`${data.target.displayName} wirklich überall abmelden?`)) cancel();
			})}
		>
			<button class="btn-danger">Überall abmelden</button>
		</form>
	</section>
{/if}

{#if data.can.remove}
	<section class="space-y-3 card">
		<h2 class="text-lg font-bold">Aus der Familie entfernen</h2>
		<p class="text-sm text-muted">
			{data.target.role === 'parent'
				? 'Das Konto bleibt bestehen, verliert aber den Zugriff auf diese Familie.'
				: 'Das Profil und später alle zugehörigen Daten werden gelöscht.'}
		</p>
		<form
			method="POST"
			action="?/remove"
			{@attach enhanced(({ cancel }) => {
				if (!confirm(`${data.target.displayName} wirklich entfernen?`)) cancel();
			})}
		>
			<button class="btn-danger">Entfernen</button>
		</form>
	</section>
{/if}
