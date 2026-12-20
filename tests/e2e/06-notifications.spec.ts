import { expect, test, type Page } from '@playwright/test';
import { createPushClient, verifyVapid } from '../helpers/push-client';
import { MOCK_URL, TABLET, addChild, createFamily, newPage, pairTablet } from './helpers';

test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.push@example.test',
	password: 'push-geheim-123',
	family: 'Familie Klingel'
};

type Received = { id: string; headers: Record<string, string>; body: string };
type Payload = { title: string; body: string; url: string; tag?: string };

let parent: Page;
let tablet: Page;
const phone = createPushClient();

async function received(page: Page): Promise<Received[]> {
	const res = await page.request.get(`${MOCK_URL}/mock/push`);
	return (await res.json()) as Received[];
}

/** Entschlüsselte Nachrichten, die beim „Handy“ angekommen sind. */
async function messages(page: Page): Promise<Payload[]> {
	return (await received(page))
		.filter((r) => r.id === 'mama-phone')
		.map((r) => JSON.parse(phone.decrypt(Buffer.from(r.body, 'base64'))) as Payload);
}

function subscribe(page: Page, endpointId: string, keys = phone.keys) {
	return page.request.post('/app/notifications/subscription', {
		headers: { 'content-type': 'application/json' },
		data: { endpoint: `${MOCK_URL}/mock/push/${endpointId}`, keys }
	});
}

async function kioskNote(text: string) {
	await tablet.getByRole('button', { name: '+ Notiz' }).click();
	const composer = tablet.getByRole('dialog', { name: 'Neue Notiz' });
	if (!(await composer.isVisible())) await tablet.getByTestId('member-Lina').click();
	await composer.getByLabel('Nachricht').fill(text);
	await composer.getByRole('button', { name: 'Anheften' }).click();
	await expect(composer).toBeHidden();
}

/** Uhrzeit/Datum in Berlin, `minutes` Minuten ab jetzt. */
function berlin(minutes: number) {
	const d = new Date(Date.now() + minutes * 60_000);
	const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(d);
	const time = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		minute: '2-digit'
	}).format(d);
	return { date, time };
}

test.beforeAll(async ({ browser }) => {
	await fetch(`${MOCK_URL}/mock/push`, { method: 'DELETE' });
	parent = await createFamily(browser, MAMA);
	tablet = await newPage(browser, TABLET);
	await addChild(parent, 'Lina');
});

test('Übersicht lädt zum Aktivieren ein und zeigt Termine, Aufgaben, Einkauf', async () => {
	await parent.goto('/app');
	await expect(parent.getByRole('region', { name: '📅 Termine' })).toContainText('Keine Termine');
	await expect(parent.getByTestId('app-chores')).toContainText('Heute nichts zu tun.');
	await expect(parent.getByTestId('app-shopping')).toContainText('Alle Listen sind leer.');
	await parent.getByRole('link', { name: /Mitteilungen aktivieren/ }).click();
	await expect(parent).toHaveURL(/\/app\/notifications$/);
	await expect(parent.getByRole('heading', { name: 'Dieses Gerät' })).toBeVisible();
	await expect(parent.getByText('Noch auf keinem Gerät aktiviert.')).toBeVisible();

	// Installierbar: Manifest und Service Worker sind da
	const manifest = (await (await parent.request.get('/manifest.webmanifest')).json()) as {
		start_url: string;
		icons: { src: string }[];
	};
	expect(manifest.start_url).toBe('/app');
	for (const icon of manifest.icons) expect((await parent.request.get(icon.src)).ok()).toBe(true);
	const swActive = await parent.evaluate(async () => {
		const reg = await navigator.serviceWorker.ready;
		return !!reg.active;
	});
	expect(swActive).toBe(true);
	// Die Seite folgt der Browser-Erlaubnis (Headless-Chromium blockiert Mitteilungen immer)
	const permission = await parent.evaluate(() => Notification.permission);
	await expect(
		permission === 'denied'
			? parent.getByText('Mitteilungen sind für FamHub im Browser blockiert.')
			: parent.getByRole('button', { name: 'Auf diesem Gerät aktivieren' })
	).toBeVisible();
});

test('Abo wird geprüft und gespeichert', async () => {
	const noJson = await parent.request.post('/app/notifications/subscription', {
		form: { endpoint: `${MOCK_URL}/mock/push/x` }
	});
	// Formular-Posts blockt schon der CSRF-Schutz von SvelteKit, sonst der Endpunkt selbst
	expect([403, 415]).toContain(noJson.status());
	const broken = await subscribe(parent, 'kaputt', { p256dh: 'abc', auth: 'x' });
	expect(broken.status()).toBe(400);

	expect((await subscribe(parent, 'mama-phone')).ok()).toBe(true);
	expect((await subscribe(parent, 'gone-laptop')).ok()).toBe(true);
	await parent.reload();
	await expect(parent.getByTestId('push-device')).toHaveCount(2);
});

test('Testnachricht kommt verschlüsselt an, abgelaufene Abos verschwinden', async () => {
	await parent.getByRole('button', { name: 'Testnachricht senden' }).click();
	await expect(parent.getByText('Testnachricht gesendet.')).toBeVisible();
	await expect(parent.getByTestId('push-device')).toHaveCount(1);

	const [raw] = await received(parent);
	expect(raw.headers['content-encoding']).toBe('aes128gcm');
	expect(Number(raw.headers.ttl)).toBeGreaterThan(0);
	const claims = verifyVapid(raw.headers.authorization);
	expect(claims.aud).toBe(MOCK_URL);
	expect(claims.sub).toBe('mailto:e2e@example.test');

	expect(await messages(parent)).toEqual([
		{
			title: '🔔 Test von FamHub',
			body: 'So sehen Benachrichtigungen aus.',
			url: '/app/notifications',
			tag: 'test'
		}
	]);
});

test('Neue Notiz eines Kindes am Tablet meldet sich auf dem Handy', async () => {
	await pairTablet(parent, tablet);
	await kioskNote('Bin bei Oma 👵');
	await expect
		.poll(async () => (await messages(parent)).map((m) => `${m.title}|${m.body}`))
		.toContain('📌 Lina|Bin bei Oma 👵');

	// Eigene Nachrichten lösen keine Mitteilung aus
	await parent.goto('/app/board');
	await parent.getByLabel('Nachricht').fill('Von mir selbst');
	await parent.getByRole('button', { name: 'An die Pinnwand' }).click();
	await expect(parent.getByTestId('note').filter({ hasText: 'Von mir selbst' })).toBeVisible();
	await kioskNote('Zweite Notiz');
	await expect
		.poll(async () => (await messages(parent)).map((m) => m.body))
		.toContain('Zweite Notiz');
	expect((await messages(parent)).map((m) => m.body)).not.toContain('Von mir selbst');
});

test('Pinnwand-Mitteilungen lassen sich abbestellen', async () => {
	await parent.goto('/app/notifications');
	await parent.getByLabel(/Pinnwand/).uncheck();
	await parent.getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Gespeichert.')).toBeVisible();
	await expect(parent.getByLabel(/Pinnwand/)).not.toBeChecked();

	const before = (await messages(parent)).length;
	await kioskNote('Das bleibt still');
	await expect(tablet.getByTestId('note').filter({ hasText: 'Das bleibt still' })).toBeVisible();
	// Kurz warten: eine (falsche) Mitteilung würde sofort verschickt
	await parent.waitForTimeout(1500);
	expect((await messages(parent)).length).toBe(before);
});

test('Erinnerung 30 Minuten vor einem Termin', async () => {
	const start = berlin(12);
	const end = berlin(42);
	await parent.goto('/app/calendar/new');
	await parent.getByLabel('Was?').fill('Zahnarzt');
	await parent.getByLabel('Datum', { exact: true }).fill(start.date);
	await parent.getByLabel('Beginn', { exact: true }).fill(start.time);
	await parent.getByLabel('Ende', { exact: true }).fill(end.time);
	await parent.getByRole('button', { name: 'Termin speichern' }).click();
	await expect(parent).toHaveURL(/\/app\/calendar$/);

	await expect
		.poll(async () => (await messages(parent)).find((m) => m.title === '📅 Zahnarzt'), {
			timeout: 15_000
		})
		.toMatchObject({ body: expect.stringMatching(/^In 1[12] Min\. · /) as unknown as string });

	// Nur einmal erinnern
	await parent.waitForTimeout(4000);
	expect((await messages(parent)).filter((m) => m.title === '📅 Zahnarzt')).toHaveLength(1);
});

test('Übersicht auf dem Handy', async () => {
	await parent.setViewportSize({ width: 390, height: 844 });
	await parent.goto('/app');
	await expect(parent.getByRole('region', { name: '📅 Termine' })).toContainText('Zahnarzt');
	await parent.screenshot({ path: 'test-results/app-start-handy.png', fullPage: true });
	await parent.goto('/app/notifications');
	await parent.screenshot({ path: 'test-results/app-mitteilungen.png', fullPage: true });
	await parent.setViewportSize({ width: 1280, height: 720 });
});

test('Gerät entfernen', async () => {
	await parent.goto('/app/notifications');
	await parent.getByRole('button', { name: /entfernen$/ }).click();
	await expect(parent.getByText('Gerät entfernt.')).toBeVisible();
	await expect(parent.getByText('Noch auf keinem Gerät aktiviert.')).toBeVisible();
	await parent.goto('/app');
	await expect(parent.getByRole('link', { name: /Mitteilungen aktivieren/ })).toBeVisible();
});

test('Tablet dunkelt nachts nach kurzer Ruhe ab, Antippen weckt nur auf', async () => {
	// 23:30 Uhr in Berlin
	await tablet.clock.install({ time: new Date('2026-12-20T22:30:00Z') });
	await tablet.goto('/kiosk');
	await expect(tablet.getByTestId('night-dim')).toBeHidden();
	await tablet.clock.runFor(35_000);
	await expect(tablet.getByTestId('night-dim')).toBeVisible();

	// Erstes Antippen öffnet nichts, sondern hellt nur auf
	await tablet.getByTestId('night-dim').click();
	await expect(tablet.getByTestId('night-dim')).toBeHidden();
	await expect(tablet).toHaveURL(/\/kiosk$/);
	await expect(tablet.getByRole('dialog')).toHaveCount(0);

	// Tagsüber bleibt es hell
	await tablet.clock.setSystemTime(new Date('2026-12-21T09:00:00Z'));
	await tablet.clock.runFor(35_000);
	await expect(tablet.getByTestId('night-dim')).toBeHidden();
});
