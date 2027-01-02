<script lang="ts">
	import { CHECK_LABELS, DEVICE_CHECKS } from '#lib/device-health.js';
	import { DEVICE_AREAS } from '#lib/device-profile.js';
	import { DEVICE_KINDS, MAX_STAY_DAYS, untilLabel } from '#lib/tv.js';
	import { addDays } from '#lib/chores/schedule.js';
	import Tablet from '@lucide/svelte/icons/tablet';
	import Tv from '@lucide/svelte/icons/tv';
	import { enhanced } from '#lib/forms.js';
	import { page } from '$app/state';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const fmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
	/** Das Tablet meldet sich laufend; wer sich seit 10 Minuten nicht meldet, ist wohl aus */
	const ONLINE_MS = 10 * 60_000;
	const online = (seen: Date | null) => !!seen && Date.now() - new Date(seen).getTime() < ONLINE_MS;
	const maxDay = $derived(addDays(data.today, MAX_STAY_DAYS));
	/** Nur auf Zeit koppeln (Urlaub)? Mit Rückreisedatum aus dem Verreist-Modus vorbelegt */
	let onlyUntil = $state(false);
</script>

<svelte:head><title>Tablets & Fernseher · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Tablets & Fernseher</h1>

<FormError {form} />
{#if form && 'paired' in form}
	<p class="alert-success" role="status">
		„{form.paired}“ wurde gekoppelt. Das Tablet wechselt in wenigen Sekunden zum Dashboard.
	</p>
{/if}
{#if form && 'staySaved' in form}
	<p class="alert-success" role="status">{form.staySaved}</p>
{/if}
{#if form && 'profileSaved' in form}
	<p class="alert-success" role="status">
		Profil gespeichert. Das Tablet übernimmt es beim nächsten Auffrischen.
	</p>
{/if}

{#if isParent}
	<section class="space-y-4 card">
		<h2 class="text-lg font-bold">Tablet oder Fernseher koppeln</h2>
		<ol class="list-inside list-decimal space-y-1 text-sm text-muted">
			<li>
				Am Tablet oder im Browser des Fernsehers <strong>{page.url.origin}/kiosk</strong> öffnen (im Kiosk-Browser
				als Startseite eintragen).
			</li>
			<li>Den angezeigten 6-stelligen Code hier eingeben.</li>
		</ol>
		<form method="POST" action="?/pair" {@attach enhanced()} class="flex flex-wrap items-end gap-3">
			<div>
				<label class="label" for="code">Code vom Tablet oder Fernseher</label>
				<input
					class="input w-44 font-mono text-xl tracking-widest uppercase"
					id="code"
					name="code"
					defaultValue={form?.values?.code ?? ''}
					required
					maxlength="12"
					autocomplete="off"
					autocapitalize="characters"
					spellcheck="false"
					enterkeyhint="next"
					aria-invalid={form?.error ? true : undefined}
				/>
			</div>
			<div class="min-w-48 grow">
				<label class="label" for="name">Name (optional)</label>
				<input
					class="input"
					id="name"
					name="name"
					placeholder="z. B. Küche"
					defaultValue={form?.values?.name ?? ''}
					maxlength="40"
					autocomplete="off"
					enterkeyhint="go"
				/>
			</div>
			<div>
				<label class="label" for="kind">Gerät</label>
				<select class="input" id="kind" name="kind">
					{#each DEVICE_KINDS as k (k.key)}
						<option value={k.key}>{k.label}</option>
					{/each}
				</select>
			</div>
			<fieldset class="flex flex-wrap items-end gap-3" data-testid="pair-stay">
				<legend class="sr-only">Wie lange gekoppelt</legend>
				<label class="flex h-11 items-center gap-2">
					<input type="checkbox" bind:checked={onlyUntil} />
					Nur auf Zeit (Urlaub)
				</label>
				{#if onlyUntil}
					<div>
						<label class="label" for="until">Letzter Tag</label>
						<input
							class="input"
							type="date"
							id="until"
							name="until"
							required
							min={data.today}
							max={maxDay}
							value={form?.values?.until || data.tripLastDay || ''}
						/>
					</div>
				{/if}
			</fieldset>
			{#if data.devices.length}
				<div class="min-w-48">
					<label class="label" for="replaces">Ersetzt</label>
					<select class="input" id="replaces" name="replaces">
						<option value="">– neues Tablet –</option>
						{#each data.devices as d (d.id)}
							<option value={d.id}>{d.name}</option>
						{/each}
					</select>
				</div>
			{/if}
			<button class="btn-primary">Koppeln</button>
		</form>
		<p class="text-sm text-muted">
			<strong>Im Urlaub:</strong> Den Fernseher in der Ferienwohnung „nur auf Zeit“ koppeln – nach
			dem letzten Tag wird die Kopplung automatisch gelöscht, der Fernseher sieht dann nichts mehr
			von euch. Ein Fernseher startet ohne Kamera und Mikro; bedient wird er mit den Pfeiltasten der
			Fernbedienung oder mit dem Handy als
			<a class="text-accent underline" href="/app/fernbedienung">Fernbedienung</a>.
		</p>
		{#if data.devices.length}
			<p class="text-sm text-muted">
				„Ersetzt“ übernimmt Name und Profil des alten Tablets und meldet das alte ab – praktisch bei
				einem neuen Gerät oder nach dem Zurücksetzen.
			</p>
		{/if}
	</section>
{/if}

{#if isParent}
	<section class="space-y-3 card" aria-labelledby="local-heading" data-testid="local-url">
		<h2 id="local-heading" class="text-lg font-bold">🏠 Wenn das Internet weg ist</h2>
		<p class="hint text-muted">
			Läuft FamHub bei euch zu Hause, erreichen die Tablets den Server auch ohne Internet über seine
			Adresse im Heimnetz. Tragt sie hier ein: Antwortet die Hauptadresse eine Weile nicht, wechselt
			das Tablet dorthin und kommt von selbst zurück, sobald das Internet wieder da ist.
		</p>
		{#if form && 'localUrlSaved' in form}
			<p class="alert-success" role="status">{form.localUrlSaved}</p>
		{/if}
		<form
			method="POST"
			action="?/localUrl"
			class="flex flex-wrap items-end gap-3"
			{@attach enhanced(
				() =>
					async ({ update }) =>
						update({ reset: false })
			)}
		>
			<div class="min-w-64 grow">
				<label class="label" for="localUrl">Adresse im Heimnetz</label>
				<input
					class="input"
					id="localUrl"
					name="localUrl"
					placeholder="http://192.168.1.10:3000"
					value={form && 'localUrlInput' in form ? form.localUrlInput : data.localUrl}
					autocomplete="off"
					spellcheck="false"
				/>
			</div>
			<button class="btn-secondary" data-testid="local-url-save">Adresse speichern</button>
		</form>
	</section>
{/if}

<section class="card">
	<h2 class="mb-2 text-lg font-semibold">Gekoppelte Geräte</h2>
	{#if data.devices.length === 0}
		<div class="flex items-start gap-3">
			<span
				class="flex size-10 shrink-0 items-center justify-center rounded-full bg-raised text-muted"
				aria-hidden="true"
			>
				<Tablet class="size-5" />
			</span>
			<div>
				<p class="font-semibold">Noch kein Tablet gekoppelt.</p>
				<p class="text-sm text-muted">
					{isParent
						? 'Öffne FamHub am Tablet und gib oben den angezeigten Code ein.'
						: 'Ein Elternteil kann hier ein Tablet koppeln.'}
				</p>
			</div>
		</div>
	{:else}
		<ul class="divide-y divide-line">
			{#each data.devices as device (device.id)}
				<li class="flex items-center justify-between gap-4 py-3">
					<div>
						<p class="flex items-center gap-2 font-semibold">
							{#if device.profile.kind === 'tv'}
								<Tv class="size-4 text-muted" aria-hidden="true" />
							{:else}
								<Tablet class="size-4 text-muted" aria-hidden="true" />
							{/if}{device.name}
							{#if device.profile.room}
								<span class="text-sm font-normal text-muted">· {device.profile.room}</span>
							{/if}
						</p>
						<p class="text-sm text-muted">
							{#if online(device.lastSeenAt)}
								<span class="inline-flex items-center gap-1.5 font-semibold text-success">
									<span class="size-2 rounded-full bg-success" aria-hidden="true"></span>Gerade
									aktiv
								</span>
							{:else}
								Zuletzt aktiv {device.lastSeenAt ? fmt.format(device.lastSeenAt) : '–'}
							{/if}
							<span class="block">Gekoppelt {fmt.format(device.createdAt)}</span>
						</p>
						{#if device.battery || Object.keys(device.checks).length}
							<p class="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm" data-testid="device-health">
								{#if device.battery}
									<span>
										Akku {device.battery.level} %{device.battery.charging ? ' · lädt' : ''}
									</span>
								{/if}
								{#each DEVICE_CHECKS as key (key)}
									{#if device.checks[key] !== undefined}
										<span class={device.checks[key] ? 'text-muted' : 'font-semibold text-danger'}>
											{device.checks[key] ? '✓' : '✗'}
											{CHECK_LABELS[key]}
										</span>
									{/if}
								{/each}
							</p>
						{/if}
						{#if device.lastDay}
							<p class="mt-1 text-sm font-semibold text-warn" data-testid="device-stay">
								Auf Zeit gekoppelt bis {untilLabel(device.lastDay, data.today)} – danach wird die Kopplung
								automatisch gelöscht.
							</p>
						{/if}
						<p class="mt-1 text-sm">
							<a class="text-accent underline" href="/app/fernbedienung?d={device.id}">
								{device.name} mit dem Handy steuern
							</a>
						</p>
						{#if isParent}
							<details class="mt-2" data-testid="device-stay-edit">
								<summary class="cursor-pointer font-semibold">
									Wie lange gekoppelt: {device.lastDay ? 'auf Zeit' : 'dauerhaft'}
								</summary>
								<form
									method="POST"
									action="?/stay"
									class="mt-3 flex flex-wrap items-end gap-3"
									{@attach enhanced()}
								>
									<input type="hidden" name="id" value={device.id} />
									<div>
										<label class="label" for="until-{device.id}">Letzter Tag</label>
										<input
											class="input"
											type="date"
											id="until-{device.id}"
											name="until"
											min={data.today}
											max={maxDay}
											value={device.lastDay ?? data.tripLastDay ?? ''}
										/>
									</div>
									<button class="btn-secondary">Bis dahin koppeln</button>
									{#if device.lastDay}
										<button class="btn-secondary" name="forever" value="1">
											Dauerhaft koppeln
										</button>
									{/if}
								</form>
							</details>
						{/if}
						{#each device.warnings as w (w.key)}
							<p
								class="mt-2 rounded-control border p-2 text-sm {w.level === 'bad'
									? 'border-danger/60 bg-danger-soft text-danger'
									: 'border-warn/50 bg-warn-soft'}"
								data-testid="device-warning"
							>
								{w.text}
							</p>
						{/each}
						{#if isParent}
							<details class="mt-2" data-testid="device-profile-{device.name}">
								<summary class="cursor-pointer font-semibold">
									Profil: Raum, Bereiche, Personen, Nachtruhe
								</summary>
								<form
									method="POST"
									action="?/profile"
									class="mt-3 space-y-3"
									{@attach enhanced(
										() =>
											async ({ update }) =>
												update({ reset: false })
									)}
								>
									<input type="hidden" name="id" value={device.id} />
									<div>
										<label class="label" for="kind-{device.id}">Gerät</label>
										<select class="input" id="kind-{device.id}" name="kind">
											{#each DEVICE_KINDS as k (k.key)}
												<option value={k.key} selected={device.profile.kind === k.key}>
													{k.label}
												</option>
											{/each}
										</select>
									</div>
									<div>
										<label class="label" for="room-{device.id}">Raum</label>
										<input
											class="input"
											id="room-{device.id}"
											name="room"
											maxlength="30"
											placeholder="z. B. Kinderzimmer"
											value={device.profile.room}
										/>
									</div>
									<fieldset>
										<legend class="label">
											Bereiche auf der Startseite (keine Auswahl = alle)
										</legend>
										<div class="flex flex-wrap gap-x-4 gap-y-1">
											{#each DEVICE_AREAS as a (a.key)}
												<label class="flex items-center gap-2">
													<input
														type="checkbox"
														name="areas"
														value={a.key}
														checked={(device.profile.areas as string[]).includes(a.key)}
													/>
													{a.label}
												</label>
											{/each}
										</div>
									</fieldset>
									<fieldset>
										<legend class="label">Wer sich hier anmeldet (keine Auswahl = alle)</legend>
										<div class="flex flex-wrap gap-x-4 gap-y-1">
											{#each data.members as m (m.id)}
												<label class="flex items-center gap-2">
													<input
														type="checkbox"
														name="members"
														value={m.id}
														checked={device.profile.members.includes(m.id)}
													/>
													{m.name}
												</label>
											{/each}
										</div>
									</fieldset>
									<fieldset class="flex flex-wrap items-end gap-3">
										<legend class="label">Nachtruhe: Kamera und Mikro aus</legend>
										<div>
											<label class="label" for="nf-{device.id}">Von</label>
											<input
												class="input"
												type="time"
												id="nf-{device.id}"
												name="nightFrom"
												value={device.profile.nightFrom ?? ''}
											/>
										</div>
										<div>
											<label class="label" for="nt-{device.id}">Bis</label>
											<input
												class="input"
												type="time"
												id="nt-{device.id}"
												name="nightTo"
												value={device.profile.nightTo ?? ''}
											/>
										</div>
									</fieldset>
									<div class="flex flex-wrap gap-x-4">
										<label class="flex items-center gap-2">
											<input type="checkbox" name="camera" checked={device.profile.camera} />
											Kamera an
										</label>
										<label class="flex items-center gap-2">
											<input type="checkbox" name="mic" checked={device.profile.mic} />
											Mikro an
										</label>
									</div>
									<button class="btn-secondary" data-testid="profile-save">Profil speichern</button>
								</form>
							</details>
						{/if}
					</div>
					{#if isParent}
						<form
							method="POST"
							action="?/revoke"
							{@attach enhanced(({ cancel }) => {
								if (!confirm(`„${device.name}“ wirklich entkoppeln?`)) cancel();
							})}
						>
							<input type="hidden" name="id" value={device.id} />
							<button class="btn-danger">Entkoppeln</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>
