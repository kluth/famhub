/**
 * Rauchtest für das fertige Docker-Image: läuft gegen eine echte Installation (install.sh).
 * Beim ersten Lauf wird eingerichtet, bei weiteren Läufen (nach einem Update) wird geprüft,
 * dass alles noch da ist.
 */
import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

const ADMIN = { name: 'Admin', email: 'admin@example.test', password: 'rauchtest-admin-123' };
const PARENT = {
	name: 'Mama',
	email: 'mama@example.test',
	password: 'rauchtest-mama-123',
	family: 'Familie Rauch'
};

async function newPage(browser: Browser) {
	return (await browser.newContext()).newPage();
}

async function login(page: Page, user: { email: string; password: string }) {
	await page.goto('/login');
	await page.getByLabel('E-Mail').fill(user.email);
	await page.getByLabel('Passwort').fill(user.password);
	await page.getByRole('button', { name: 'Anmelden' }).click();
	await expect(page).not.toHaveURL(/\/login/);
}

let parent: Page;

test('Server antwortet und die Datenbank ist erreichbar', async ({ request }) => {
	const res = await request.get('/healthz');
	expect(res.status()).toBe(200);
	expect(await res.text()).toBe('ok');
});

test('Ersteinrichtung bzw. Anmeldung nach einem Update', async ({ browser }) => {
	const page = await newPage(browser);
	await page.goto('/login');
	const fresh = await page.getByText('Dieser Server ist noch nicht eingerichtet').isVisible();

	if (fresh) {
		const token = process.env.FAMHUB_SETUP_TOKEN;
		expect(token, 'FAMHUB_SETUP_TOKEN fehlt (steht in der Ausgabe von install.sh)').toBeTruthy();
		await page.goto(`/setup?token=${token}`);
		await page.getByLabel('Dein Name').fill(ADMIN.name);
		await page.getByLabel('E-Mail').fill(ADMIN.email);
		await page.getByLabel('Passwort').fill(ADMIN.password);
		await page.getByRole('button', { name: 'Konto anlegen' }).click();
		await expect(page).toHaveURL(/\/admin$/);

		await page.getByRole('button', { name: 'Einladungslink erstellen' }).click();
		const inviteUrl = await page.getByTestId('invite-url').inputValue();
		expect(new URL(inviteUrl).origin).toBe(new URL(page.url()).origin);
		await page.context().close();

		parent = await newPage(browser);
		await parent.goto(inviteUrl);
		await parent.getByLabel('Name eurer Familie').fill(PARENT.family);
		await parent.getByLabel('Dein Name').fill(PARENT.name);
		await parent.getByLabel('E-Mail').fill(PARENT.email);
		await parent.getByLabel('Passwort').fill(PARENT.password);
		await parent.getByRole('button', { name: 'Konto & Familie anlegen' }).click();
		await expect(parent).toHaveURL(/\/app$/);
	} else {
		await page.context().close();
		parent = await newPage(browser);
		await login(parent, PARENT);
		await expect(parent).toHaveURL(/\/app$/);
	}
	await expect(parent.getByText(PARENT.family).first()).toBeVisible();
});

test('Abmelden und wieder anmelden (Sitzungs-Cookie)', async () => {
	await parent.goto('/app');
	await parent.getByRole('button', { name: 'Abmelden' }).click();
	await expect(parent).toHaveURL(/\/login/);
	await parent.goto('/app');
	await expect(parent).toHaveURL(/\/login/);
	await login(parent, PARENT);
});

test('Bereiche der App laden', async () => {
	for (const [path, heading] of [
		['/app/calendar', 'Kalender'],
		['/app/chores', 'Aufgaben'],
		['/app/meals', 'Essensplan'],
		['/app/waste', 'Müllabfuhr'],
		['/app/countdowns', 'Besondere Tage']
	]) {
		await parent.goto(path);
		await expect(parent.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
	}
});

test('Tablet koppeln (Geräte-Cookie)', async ({ browser }) => {
	const tablet = await newPage(browser);
	await tablet.goto('/kiosk');
	await expect(tablet).toHaveURL(/\/kiosk\/pair$/);
	const code = (await tablet.getByTestId('pairing-code').textContent())!.replace(/\s/g, '');

	await parent.goto('/app/devices');
	await parent.getByLabel('Code vom Tablet').fill(code);
	await parent.getByLabel('Name (optional)').fill(`Rauchtest ${Date.now()}`);
	await parent.getByRole('button', { name: 'Koppeln', exact: true }).click();
	await expect(tablet).toHaveURL(/\/kiosk$/, { timeout: 15_000 });
	await expect(tablet.getByText('Wer bist du?')).toBeVisible();
});

test('Stimmerkennung rechnet auf dem Server (Sprecher-Modell im Image)', async () => {
	const res = await parent.request.post('/app/voice-embed', {
		headers: { origin: new URL(parent.url()).origin },
		multipart: {
			audio: {
				name: 'stimme.wav',
				mimeType: 'audio/wav',
				buffer: readFileSync('tests/e2e/fixtures/hallo-tablet.wav')
			}
		}
	});
	expect(res.status()).toBe(200);
	const body = (await res.json()) as { ok: boolean; vector: number[] };
	expect(body.ok).toBe(true);
	expect(body.vector).toHaveLength(256);
});
