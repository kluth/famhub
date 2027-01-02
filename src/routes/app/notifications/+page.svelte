<script lang="ts">
	import { quota, quotaText } from '#lib/push-stats.js';
	import { invalidateAll } from '$app/navigation';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type DeviceState = 'checking' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on';
	let deviceState = $state<DeviceState>('checking');
	let busy = $state(false);
	let problem = $state<string | null>(null);
	let currentEndpoint = $state<string | null>(null);

	/** Welches Formular zuletzt abgeschickt wurde: dort erscheint die Rückmeldung */
	let where = $state<'prefs' | 'devices' | 'budget' | null>(null);
	const keep = (key: 'prefs' | 'devices' | 'budget') => () => {
		where = key;
		return ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
			update({ reset: false });
	};

	const statOf = (kind: string) => data.stats.find((s) => s.kind === kind && s.sent > 0) ?? null;
	const quotaLow = (kind: string) => {
		const row = statOf(kind);
		return !!row && quota(row).low;
	};
	/** „Letzte 3 Monate: 2 von 14 geöffnet (14 %)“ – mit Hinweis, wenn kaum jemand hinschaut */
	const quotaLine = (kind: string) => {
		const row = statOf(kind);
		if (!row) return null;
		return `Letzte 3 Monate: ${quotaText(row)}${quotaLow(kind) ? ' – kaum geöffnet, vielleicht abbestellen?' : ''}`;
	};

	const KINDS = [
		{
			key: 'calendar',
			label: 'Termine',
			hint: '30 Minuten vorher, ganztägige morgens um 7 Uhr'
		},
		{ key: 'chores', label: 'Aufgaben & Belohnungen', hint: 'Wenn jemand Punkte einlöst' },
		{ key: 'board', label: 'Pinnwand', hint: 'Neue Nachrichten der Familie' },
		{ key: 'waste', label: 'Müllabfuhr', hint: 'Am Vorabend: was morgen abgeholt wird' },
		{
			key: 'orga',
			label: 'Fristen, Ferien, Bringen & Abholen',
			hint: 'Fällige Fristen, Ferien in 6 Wochen, wenn jemand nicht abholen kann'
		},
		{
			key: 'travel',
			label: 'Schule & Pakete',
			hint: 'Ausfälle und Vertretungen im Stundenplan, Paket in Zustellung oder angekommen'
		},
		{
			key: 'health',
			label: 'Gesundheit',
			hint: 'Medikament noch nicht gegeben, Vorsorge-Untersuchung und Impfung fällig'
		},
		{
			key: 'family',
			label: 'Familie',
			hint: 'Neue Abstimmung und Ergebnis, Sprachnachricht vom Tablet, Ausflug am Wochenende'
		}
	] as const;

	function keyBytes(base64url: string) {
		const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
		const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
		return Uint8Array.from(bin, (c) => c.charCodeAt(0));
	}

	function sendSubscription(method: 'POST' | 'DELETE', body: unknown) {
		return fetch('/app/notifications/subscription', {
			method,
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
	}

	async function registration() {
		return navigator.serviceWorker.ready;
	}

	async function detect() {
		const supported =
			'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
		if (!supported) {
			const ios = /iPhone|iPad/.test(navigator.userAgent);
			const standalone = window.matchMedia('(display-mode: standalone)').matches;
			deviceState = ios && !standalone ? 'ios-install' : 'unsupported';
			return;
		}
		if (Notification.permission === 'denied') {
			deviceState = 'denied';
			return;
		}
		const sub = await (await registration()).pushManager.getSubscription();
		currentEndpoint = sub?.endpoint ?? null;
		if (sub && !data.subscriptions.some((s) => s.endpoint === sub.endpoint)) {
			// Abo existiert im Browser, aber nicht (mehr) am Server: erneut melden
			const res = await sendSubscription('POST', sub.toJSON());
			if (res.ok) await invalidateAll();
		}
		deviceState = sub ? 'on' : 'off';
	}

	$effect(() => {
		detect().catch(() => (deviceState = 'unsupported'));
	});

	async function enable() {
		busy = true;
		problem = null;
		try {
			const permission = await Notification.requestPermission();
			if (permission !== 'granted') {
				deviceState = permission === 'denied' ? 'denied' : 'off';
				return;
			}
			const reg = await registration();
			const sub = await reg.pushManager.subscribe({
				userVisibleOnly: true,
				applicationServerKey: keyBytes(data.vapidPublicKey)
			});
			const res = await sendSubscription('POST', sub.toJSON());
			if (!res.ok) {
				await sub.unsubscribe();
				throw new Error('Server hat das Abo abgelehnt');
			}
			currentEndpoint = sub.endpoint;
			deviceState = 'on';
			await invalidateAll();
		} catch (e) {
			console.warn('Mitteilungen aktivieren', e);
			problem =
				'Das Aktivieren hat nicht geklappt. Prüfe die Verbindung und versuch es gleich noch einmal.';
		} finally {
			busy = false;
		}
	}

	async function disable() {
		busy = true;
		problem = null;
		try {
			const sub = await (await registration()).pushManager.getSubscription();
			if (sub) {
				await sendSubscription('DELETE', { endpoint: sub.endpoint });
				await sub.unsubscribe();
			}
			currentEndpoint = null;
			deviceState = 'off';
			await invalidateAll();
		} finally {
			busy = false;
		}
	}

	const dateFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' });
</script>

<svelte:head><title>Mitteilungen · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Mitteilungen</h1>

{#snippet feedback(key: 'prefs' | 'devices' | 'budget' | null)}
	{#if where === key}
		<FormError {form} />
		{#if form && 'saved' in form}
			<p class="alert-success" role="status">{form.saved}</p>
		{/if}
	{/if}
{/snippet}

{@render feedback(null)}

<section class="space-y-3 card" aria-labelledby="device-heading">
	<h2 id="device-heading" class="text-lg font-semibold">Dieses Gerät</h2>
	{#if problem}
		<p class="alert-error" role="alert">{problem}</p>
	{/if}
	{#if deviceState === 'checking'}
		<p class="text-sm text-muted">Wird geprüft …</p>
	{:else if deviceState === 'unsupported'}
		<p class="text-sm text-muted">
			Dieser Browser kann keine Push-Mitteilungen empfangen. Auf Android klappt es mit Chrome oder
			Firefox, am PC mit jedem aktuellen Browser.
		</p>
	{:else if deviceState === 'ios-install'}
		<p class="text-sm text-muted">
			Auf iPhone und iPad gibt es Mitteilungen nur, wenn FamHub auf dem Home-Bildschirm liegt:
			<strong>Teilen</strong> → <strong>Zum Home-Bildschirm</strong>, dann FamHub von dort öffnen
			und hier aktivieren.
		</p>
	{:else if deviceState === 'denied'}
		<p class="text-sm text-muted">
			Mitteilungen sind für FamHub im Browser blockiert. Erlaube sie in den Website-Einstellungen
			(Schloss-Symbol neben der Adresse) und lade die Seite neu.
		</p>
	{:else if deviceState === 'on'}
		<div class="flex flex-wrap items-center justify-between gap-3">
			<p>Mitteilungen sind auf diesem Gerät aktiv.</p>
			<button class="btn-secondary" onclick={disable} disabled={busy}>Ausschalten</button>
		</div>
	{:else}
		<div class="flex flex-wrap items-center justify-between gap-3">
			<p class="hint text-sm text-muted">Erhalte Erinnerungen und Neuigkeiten auf dieses Gerät.</p>
			<button class="btn-primary" onclick={enable} disabled={busy}>
				Auf diesem Gerät aktivieren
			</button>
		</div>
	{/if}
</section>

<section class="card">
	<form method="POST" action="?/prefs" {@attach enhanced(keep('prefs'))} class="space-y-4">
		<h2 class="text-lg font-bold">Worüber möchtest du informiert werden?</h2>
		<p class="hint text-sm text-muted">Gilt für alle deine Geräte in dieser Familie.</p>
		<div class="space-y-3">
			{#each KINDS as kind (kind.key)}
				<label
					class="-mx-2 flex min-h-11 cursor-pointer items-start gap-3 rounded-control px-2 py-1 hover:bg-raised"
				>
					<input
						type="checkbox"
						class="mt-1 size-5 rounded text-accent"
						name={kind.key}
						checked={data.prefs[kind.key]}
					/>
					<span>
						<span class="block font-semibold">{kind.label}</span>
						<span class="block text-sm text-muted">{kind.hint}</span>
						{#if quotaLine(kind.key)}
							<span
								class="block text-sm {quotaLow(kind.key)
									? 'font-semibold text-warn'
									: 'text-muted'}"
								data-testid="push-quota-{kind.key}"
							>
								{quotaLine(kind.key)}
							</span>
						{/if}
					</span>
				</label>
			{/each}
		</div>
		{@render feedback('prefs')}
		<button class="btn-primary">Speichern</button>
	</form>
</section>

<section class="space-y-3 card" aria-labelledby="budget-heading" data-testid="push-budget">
	<h2 id="budget-heading" class="text-lg font-bold">🌙 Ruhezeit und weniger Klingeln</h2>
	<p class="hint text-sm text-muted">
		In der Ruhezeit sammelt FamHub deine Meldungen und schickt danach eine Zusammenfassung.
		Dringendes vom Tablet („Kannst du kommen?“) kommt trotzdem.
	</p>
	{#if data.budget.held > 0}
		<p class="text-sm font-semibold" data-testid="push-held">
			{data.budget.held === 1 ? '1 Meldung wartet' : `${data.budget.held} Meldungen warten`} auf das Ende
			der Ruhezeit.
		</p>
	{/if}
	<form method="POST" action="?/budget" class="space-y-3" {@attach enhanced(keep('budget'))}>
		<fieldset class="flex flex-wrap items-end gap-3">
			<legend class="label">Ruhezeit (leer lassen: keine)</legend>
			<div>
				<label class="text-sm" for="quietFrom">Von</label>
				<input
					class="input"
					type="time"
					id="quietFrom"
					name="quietFrom"
					value={data.budget.quietFrom}
				/>
			</div>
			<div>
				<label class="text-sm" for="quietTo">Bis</label>
				<input class="input" type="time" id="quietTo" name="quietTo" value={data.budget.quietTo} />
			</div>
		</fieldset>
		<div>
			<label class="label" for="loudPerHour">Laut höchstens</label>
			<select
				class="input max-w-xs"
				id="loudPerHour"
				name="loudPerHour"
				value={data.budget.loudPerHour}
			>
				<option value={0}>ohne Grenze</option>
				<option value={3}>3 Meldungen pro Stunde</option>
				<option value={5}>5 Meldungen pro Stunde</option>
				<option value={10}>10 Meldungen pro Stunde</option>
			</select>
			<p class="mt-1 text-sm text-muted">Darüber kommen Meldungen ohne Ton.</p>
		</div>
		<label class="flex items-start gap-3">
			<input
				type="checkbox"
				name="quietHolidays"
				class="mt-1 size-5"
				checked={data.budget.quietHolidays}
			/>
			<span>
				<span class="font-semibold">Feiertage ohne Ton</span>
				<span class="block text-sm text-muted">
					Aufgaben- und Müll-Erinnerungen kommen an Feiertagen leise.
				</span>
			</span>
		</label>
		{@render feedback('budget')}
		<button class="btn-primary" data-testid="budget-save">Ruhezeit speichern</button>
	</form>
</section>

<section class="space-y-3 card" aria-labelledby="devices-heading">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 id="devices-heading" class="text-lg font-semibold">Deine Geräte</h2>
		{#if data.subscriptions.length > 0}
			<form method="POST" action="?/test" {@attach enhanced(keep('devices'))}>
				<button class="btn-secondary">Testnachricht senden</button>
			</form>
		{/if}
	</div>
	{@render feedback('devices')}
	{#if data.subscriptions.length === 0}
		<p class="text-sm text-muted">
			Noch auf keinem Gerät aktiviert. Oben bei „Dieses Gerät“ geht es mit einem Tipp.
		</p>
	{:else}
		<ul class="divide-y divide-line">
			{#each data.subscriptions as sub (sub.id)}
				<li class="flex items-center justify-between gap-3 py-3" data-testid="push-device">
					<span>
						<span class="block font-semibold">
							{sub.label}
							{#if sub.endpoint === currentEndpoint}
								<span class="text-sm font-normal text-accent">(dieses Gerät)</span>
							{/if}
						</span>
						<span class="block text-sm text-muted">
							seit {dateFmt.format(sub.createdAt)}{sub.lastSuccessAt
								? ` · zuletzt zugestellt ${dateFmt.format(sub.lastSuccessAt)}`
								: ''}
						</span>
					</span>
					<form method="POST" action="?/removeDevice" {@attach enhanced(keep('devices'))}>
						<input type="hidden" name="id" value={sub.id} />
						<button class="btn-secondary" aria-label="{sub.label} entfernen">Entfernen</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</section>
