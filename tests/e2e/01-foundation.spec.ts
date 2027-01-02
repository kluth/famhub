import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

const SETUP_TOKEN = 'e2e-setup-token';
const ADMIN = { name: 'Mama', email: 'mama@example.test', password: 'sehr-geheim-123' };
const OTHER = { name: 'Fremd', email: 'fremd@example.test', password: 'auch-geheim-123' };
const TABLET = { width: 1280, height: 800 };

test.describe.configure({ mode: 'serial' });

let parent: Page;
let tablet: Page;
let lenaUrl = '';
let firstInviteUrl = '';

async function newPage(browser: Browser, viewport?: { width: number; height: number }) {
	const context = await browser.newContext(viewport ? { viewport } : {});
	return context.newPage();
}

/** Seite, deren JavaScript erst nach `releaseScripts()` geladen wird. */
async function slowScriptPage(
	browser: Browser,
	storageState?: Awaited<ReturnType<BrowserContext['storageState']>>
) {
	const context = await browser.newContext({ storageState });
	const page = await context.newPage();
	let release!: () => void;
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/_app/immutable/**/*.js', async (route) => {
		await held;
		await route.continue();
	});
	return Object.assign(page, {
		async releaseScripts() {
			release();
			await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
		}
	});
}

test.beforeAll(async ({ browser }) => {
	parent = await newPage(browser);
	tablet = await newPage(browser, TABLET);
});

test('Ohne Anmeldung wird auf den Login umgeleitet', async () => {
	await parent.goto('/app/members');
	await expect(parent).toHaveURL(/\/login\?redirectTo=%2Fapp%2Fmembers/);
	await expect(parent.getByText('Dieser Server ist noch nicht eingerichtet')).toBeVisible();
});

test('Ersteinrichtung mit falschem Token schlägt fehl', async () => {
	await parent.goto('/setup?token=falsch');
	await parent.getByLabel('Dein Name').fill(ADMIN.name);
	await parent.getByLabel('E-Mail').fill(ADMIN.email);
	await parent.getByLabel('Passwort').fill(ADMIN.password);
	await parent.getByRole('button', { name: 'Konto anlegen' }).click();
	await expect(parent.getByRole('alert')).toContainText('Einrichtungs-Token ist ungültig');
});

test('Eingaben vor dem Laden des Skripts bleiben erhalten', async ({ browser }) => {
	// Langsames Tablet: Man tippt, bevor das JavaScript da ist. Die Hydration
	// darf das Getippte nicht wieder leeren.
	const page = await slowScriptPage(browser);
	await page.goto('/setup?token=falsch', { waitUntil: 'domcontentloaded' });
	await page.getByLabel('Dein Name').fill(ADMIN.name);
	await page.getByLabel('E-Mail').fill(ADMIN.email);
	await page.releaseScripts();
	await expect(page.getByLabel('Dein Name')).toHaveValue(ADMIN.name);
	await expect(page.getByLabel('E-Mail')).toHaveValue(ADMIN.email);
	await page.context().close();
});

test('Ersteinrichtung legt den Server-Admin an', async () => {
	await parent.goto(`/setup?token=${SETUP_TOKEN}`);
	await parent.getByLabel('Dein Name').fill(ADMIN.name);
	await parent.getByLabel('E-Mail').fill(ADMIN.email);
	await parent.getByLabel('Passwort').fill(ADMIN.password);
	await parent.getByRole('button', { name: 'Konto anlegen' }).click();
	await expect(parent).toHaveURL(/\/admin$/);
	await expect(parent.getByRole('heading', { name: 'Server-Administration' })).toBeVisible();

	// Setup ist danach nicht mehr erreichbar
	const res = await parent.request.get(`/setup?token=${SETUP_TOKEN}`, { maxRedirects: 0 });
	expect(res.status()).toBe(303);
});

test('Admin lädt eine Familie ein und legt sie selbst an', async () => {
	await parent.getByLabel('Notiz (optional)').fill('Unsere Familie');
	await parent.getByRole('button', { name: 'Einladungslink erstellen' }).click();
	firstInviteUrl = await parent.getByTestId('invite-url').inputValue();
	expect(firstInviteUrl).toMatch(/\/invite\/[A-Za-z0-9_-]{43}$/);

	await parent.goto(firstInviteUrl);
	await parent.getByLabel('Name eurer Familie').fill('Familie Test');
	await parent.getByRole('button', { name: 'Familie anlegen' }).click();
	await expect(parent).toHaveURL(/\/app$/);
	// Die Begrüßung richtet sich nach der Tageszeit der Familie
	await expect(
		parent.getByRole('heading', { name: /^(Guten Morgen|Hallo|Guten Abend|Gute Nacht) Mama$/ })
	).toBeVisible();
});

test('Auch vorbelegte Felder und Häkchen überstehen die Hydration', async ({ browser }) => {
	const page = await slowScriptPage(browser, await parent.context().storageState());
	await page.goto('/app/settings', { waitUntil: 'domcontentloaded' });
	const name = page.getByLabel('Familienname');
	const voice = page.getByTestId('voice-enabled');
	const wasOn = await voice.isChecked();
	// „Familie“ ist zugeklappt: auch vor dem Skript lässt es sich aufklappen, und es bleibt offen
	await page.locator('summary').filter({ hasText: 'Familie' }).first().click();
	await name.fill('Familie Schnell');
	await page.locator('summary').filter({ hasText: 'Sprachsteuerung am Tablet' }).click();
	await voice.setChecked(!wasOn);
	await page.releaseScripts();
	await expect(name).toHaveValue('Familie Schnell');
	await expect(name).toBeVisible();
	await expect(voice).toBeChecked({ checked: !wasOn });
	await expect(voice).toBeVisible();
	await page.context().close();
});

test('Benutzte Einladungen sind ungültig', async ({ browser }) => {
	const anon = await newPage(browser);
	await anon.goto(firstInviteUrl);
	await expect(anon.getByRole('heading', { name: 'Einladung ungültig' })).toBeVisible();
	await anon.context().close();
});

test('Eltern legen Kinder an und setzen PINs', async () => {
	await parent.goto('/app/members');

	await parent.getByRole('button', { name: 'Kind', exact: true }).click();
	await parent.getByLabel('Name', { exact: true }).fill('Lena');
	await parent.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(parent.getByText('Lena wurde hinzugefügt.')).toBeVisible();

	await parent.getByRole('button', { name: 'Kind', exact: true }).click();
	await parent.getByLabel('Name', { exact: true }).fill('Ben');
	await parent.getByText('🐸').click();
	await parent.getByLabel('PIN (optional, 4–6 Ziffern)').fill('1234');
	await parent.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(parent.getByText('Ben wurde hinzugefügt.')).toBeVisible();

	lenaUrl = (await parent.getByRole('link', { name: /Lena/ }).getAttribute('href')) ?? '';
	expect(lenaUrl).toMatch(/^\/app\/members\/[0-9a-f-]{36}$/);

	// Eigene PIN setzen
	await parent.getByRole('link', { name: /Mama \(du\)/ }).click();
	await parent.getByLabel('Neue PIN').fill('4321');
	await parent.getByLabel('Wiederholen').fill('4321');
	await parent.getByRole('button', { name: 'PIN speichern' }).click();
	await expect(parent.getByText('PIN gespeichert.')).toBeVisible();
});

test('Tablet wird per Code gekoppelt', async () => {
	await tablet.goto('/kiosk');
	await expect(tablet).toHaveURL(/\/kiosk\/pair$/);
	const code = (await tablet.getByTestId('pairing-code').textContent())!.replace(/\s/g, '');
	expect(code).toMatch(/^[A-Z0-9]{6}$/);

	await parent.goto('/app/devices');
	await parent.getByLabel('Code vom Tablet').fill('FALSCH');
	await parent.getByRole('button', { name: 'Koppeln' }).click();
	await expect(parent.getByRole('alert')).toContainText('Code unbekannt');

	await parent.getByLabel('Code vom Tablet').fill(code.toLowerCase());
	await parent.getByLabel('Name (optional)').fill('Küche');
	await parent.getByRole('button', { name: 'Koppeln' }).click();
	await expect(parent.getByText('„Küche“ wurde gekoppelt.')).toBeVisible();

	// Tablet fragt alle 3 s den Status ab und wechselt dann zum Dashboard
	await expect(tablet).toHaveURL(/\/kiosk$/, { timeout: 10_000 });
	await expect(tablet.getByText('Familie Test')).toBeVisible();
	await expect(tablet.getByText('Wer bist du?')).toBeVisible();
});

test('Kind ohne PIN meldet sich per Antippen an', async () => {
	await tablet.getByTestId('member-Lena').click();
	await expect(tablet.getByRole('heading', { level: 1 })).toContainText('Lena');
	await tablet.getByRole('button', { name: /Abmelden/ }).click();
	await expect(tablet.getByText('Wer bist du?')).toBeVisible();
});

test('Kind mit PIN: falsche PIN wird abgelehnt, richtige akzeptiert', async () => {
	await tablet.getByTestId('member-Ben').click();
	const dialog = tablet.getByRole('dialog', { name: 'PIN eingeben' });
	await expect(dialog).toBeVisible();

	for (const d of '9999') await dialog.getByRole('button', { name: d, exact: true }).click();
	await dialog.getByRole('button', { name: 'OK' }).click();
	await expect(tablet.getByRole('dialog').getByRole('alert')).toHaveText('Falsche PIN.');

	for (const d of '1234') {
		await tablet.getByRole('dialog').getByRole('button', { name: d, exact: true }).click();
	}
	await tablet.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
	await expect(tablet.getByRole('dialog')).toBeHidden();
	await expect(tablet.getByRole('heading', { level: 1 })).toContainText('Ben');
});

test('Elternteil meldet sich am Tablet mit PIN an', async () => {
	await tablet.getByTestId('member-Mama').click();
	for (const d of '4321') {
		await tablet.getByRole('dialog').getByRole('button', { name: d, exact: true }).click();
	}
	await tablet.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
	await expect(tablet.getByRole('heading', { level: 1 })).toContainText('Mama');
	await tablet.screenshot({ path: 'test-results/kiosk.png' });
});

test('Familien sind voneinander abgeschottet', async ({ browser }) => {
	// Zweite Familie über eine neue Einladung anlegen
	await parent.goto('/admin');
	await parent.getByRole('button', { name: 'Einladungslink erstellen' }).click();
	const inviteUrl = await parent.getByTestId('invite-url').inputValue();

	const other = await newPage(browser);
	await other.goto(inviteUrl);
	await other.getByLabel('Name eurer Familie').fill('Familie Fremd');
	await other.getByLabel('Dein Name').fill(OTHER.name);
	await other.getByLabel('E-Mail').fill(OTHER.email);
	await other.getByLabel('Passwort').fill(OTHER.password);
	await other.getByRole('button', { name: 'Konto & Familie anlegen' }).click();
	await expect(other).toHaveURL(/\/app$/);
	await expect(other.getByRole('heading', { name: 'Familie Fremd' })).toBeVisible();
	await expect(other.getByText('Lena')).toHaveCount(0);

	// Direkter Zugriff auf ein Mitglied der anderen Familie → 404
	const res = await other.goto(lenaUrl);
	expect(res?.status()).toBe(404);

	// Formular-Action auf fremdes Mitglied → 404, Daten bleiben unverändert
	const post = await other.request.post(`${lenaUrl}?/update`, {
		form: { displayName: 'Gehackt', avatar: '🦊', color: '#e11d48' },
		headers: { origin: `http://localhost:${process.env.E2E_PORT ?? 4174}` }
	});
	expect(post.status()).toBe(404);

	// Kein Admin-Zugriff
	const admin = await other.goto('/admin');
	expect(admin?.status()).toBe(403);
	await other.context().close();

	await parent.goto('/app/members');
	await expect(parent.getByText('Lena', { exact: true })).toBeVisible();
	await expect(parent.getByText('Gehackt')).toHaveCount(0);
});

test('Entkoppeltes Tablet muss sich neu koppeln', async () => {
	await parent.goto('/app/devices');
	parent.once('dialog', (d) => void d.accept());
	await parent.getByRole('button', { name: 'Entkoppeln' }).click();
	await expect(parent.getByText('Noch kein Tablet gekoppelt.')).toBeVisible();

	await tablet.reload();
	await expect(tablet).toHaveURL(/\/kiosk\/pair$/);
});
