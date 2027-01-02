import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';

export const SETUP_TOKEN = 'e2e-setup-token';
export const ADMIN = { name: 'Mama', email: 'mama@example.test', password: 'sehr-geheim-123' };
export const TABLET = { width: 1280, height: 800 };
export const MOCK_URL = `http://localhost:${process.env.E2E_MOCK_PORT ?? 4199}`;

export async function newPage(browser: Browser, viewport?: { width: number; height: number }) {
	const context = await browser.newContext(viewport ? { viewport } : {});
	return context.newPage();
}

/** Meldet den Server-Admin an; legt ihn an, falls der Server noch frisch ist. */
export async function loginAdmin(page: Page) {
	await page.goto('/login');
	if (await page.getByText('Dieser Server ist noch nicht eingerichtet').isVisible()) {
		await page.goto(`/setup?token=${SETUP_TOKEN}`);
		await page.getByLabel('Dein Name').fill(ADMIN.name);
		await page.getByLabel('E-Mail').fill(ADMIN.email);
		await page.getByLabel('Passwort').fill(ADMIN.password);
		await page.getByRole('button', { name: 'Konto anlegen' }).click();
		await expect(page).toHaveURL(/\/admin$/);
		return;
	}
	await page.getByLabel('E-Mail').fill(ADMIN.email);
	await page.getByLabel('Passwort').fill(ADMIN.password);
	await page.getByRole('button', { name: 'Anmelden' }).click();
	await expect(page).not.toHaveURL(/\/login/);
}

/** Admin erzeugt eine Familien-Einladung, ein neuer Benutzer legt damit Konto und Familie an. */
/**
 * Seite öffnen und warten, bis Svelte hydriert ist. Nötig vor Klicks auf reine Client-Knöpfe
 * (z. B. „Neue Aufgabe“): vorher steht der Knopf schon da, der Klick verpufft aber.
 */
export async function gotoReady(page: Page, url: string) {
	await page.goto(url);
	await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
}

/** Klappt alle zugeklappten Bereiche der Seite auf (Einstellungen, Fahrpläne …) */
export async function unfold(page: Page) {
	await page.locator('details[data-fold]:not([open])').evaluateAll((all) => {
		for (const d of all) (d as HTMLDetailsElement).open = true;
	});
}

/** Wie gotoReady, danach sind alle zugeklappten Bereiche offen */
export async function gotoOpen(page: Page, url: string) {
	await gotoReady(page, url);
	await unfold(page);
}

export async function createFamily(
	browser: Browser,
	user: { name: string; email: string; password: string; family: string }
): Promise<Page> {
	// Bei einer Wiederholung gibt es das Konto schon: neue Adresse (das Objekt teilen alle Tests der Datei)
	const retry = test.info().retry;
	if (retry > 0 && !user.email.includes('+r')) {
		user.email = user.email.replace('@', `+r${retry}-${Date.now()}@`);
		// Tests suchen ihre Familie per Name: sonst fänden sie die vom ersten Versuch
		user.family = `${user.family} ${retry}`;
	}
	const admin = await newPage(browser);
	await loginAdmin(admin);
	await admin.goto('/admin');
	await admin.getByRole('button', { name: 'Einladungslink erstellen' }).click();
	const inviteUrl = await admin.getByTestId('invite-url').inputValue();
	await admin.context().close();

	const page = await newPage(browser);
	await page.goto(inviteUrl);
	await page.getByLabel('Name eurer Familie').fill(user.family);
	await page.getByLabel('Dein Name').fill(user.name);
	await page.getByLabel('E-Mail').fill(user.email);
	await page.getByLabel('Passwort').fill(user.password);
	await page.getByRole('button', { name: 'Konto & Familie anlegen' }).click();
	// Passwort-Hashing braucht unter Last in CI auch mal länger
	await expect(page).toHaveURL(/\/app$/, { timeout: 30_000 });
	return page;
}

export async function addChild(parent: Page, name: string, pin?: string) {
	await parent.goto('/app/members');
	// Der Knopf öffnet das Formular erst, wenn die Seite im Browser läuft: bis dahin wiederholen
	const nameField = parent.getByLabel('Name', { exact: true });
	await expect(async () => {
		const open = parent.getByRole('button', { name: 'Kind', exact: true });
		if (await open.isVisible()) await open.click();
		await expect(nameField).toBeVisible({ timeout: 1000 });
	}).toPass({ timeout: 15_000 });
	await nameField.fill(name);
	if (pin) await parent.getByLabel('PIN (optional, 4–6 Ziffern)').fill(pin);
	await parent.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(parent.getByText(`${name} wurde hinzugefügt.`)).toBeVisible();
}

export async function setOwnPin(parent: Page, ownName: string, pin: string) {
	await parent.goto('/app/members');
	await parent.getByRole('link', { name: new RegExp(`${ownName} \\(du\\)`) }).click();
	await parent.getByLabel('Neue PIN').fill(pin);
	await parent.getByLabel('Wiederholen').fill(pin);
	await parent.getByRole('button', { name: 'PIN speichern' }).click();
	await expect(parent.getByText('PIN gespeichert.')).toBeVisible();
}

export async function pairTablet(parent: Page, tablet: Page, name = 'Küche') {
	await tablet.goto('/kiosk');
	await expect(tablet).toHaveURL(/\/kiosk\/pair$/);
	const code = (await tablet.getByTestId('pairing-code').textContent())!.replace(/\s/g, '');
	await parent.goto('/app/devices');
	await parent.getByLabel('Code vom Tablet').fill(code);
	await parent.getByLabel('Name (optional)').fill(name);
	await parent.getByRole('button', { name: 'Koppeln', exact: true }).click();
	await expect(parent.getByText(`„${name}“ wurde gekoppelt.`)).toBeVisible();
	await expect(tablet).toHaveURL(/\/kiosk$/, { timeout: 10_000 });
}

export async function enterPin(tablet: Page, pin: string) {
	const dialog = tablet.getByRole('dialog', { name: 'PIN eingeben' });
	for (const d of pin) await dialog.getByRole('button', { name: d, exact: true }).click();
	await dialog.getByRole('button', { name: 'OK' }).click();
	await expect(dialog).toBeHidden();
}

/** Eintrag der Startseite „Im Blick“ (groß oder klein daneben), z. B. `waste` oder `meal` */
export function focusItem(page: Page, key: string) {
	return page.getByTestId('focus').locator(`[data-key="${key}"]`);
}

/** Datum und Uhrzeit heute in Berlin (Sommer- und Winterzeit) */
export function berlinTime(hhmm: string): Date {
	const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
	for (const offset of ['+01:00', '+02:00']) {
		const d = new Date(`${today}T${hhmm}:00${offset}`);
		const local = new Intl.DateTimeFormat('en-GB', {
			timeZone: 'Europe/Berlin',
			hour: '2-digit',
			minute: '2-digit',
			hourCycle: 'h23'
		}).format(d);
		if (local === hhmm) return d;
	}
	throw new Error(`Keine Berliner Zeit ${hhmm}`);
}

/**
 * Die Startseite des Tablets zu einer bestimmten Uhrzeit ansehen – in einem eigenen Fenster
 * mit denselben Cookies, damit die Uhr des eigentlichen Tablets weiterläuft.
 */
export async function kioskAt(browser: Browser, tablet: Page, hhmm: string): Promise<Page> {
	const context = await browser.newContext({
		viewport: TABLET,
		storageState: await tablet.context().storageState()
	});
	const page = await context.newPage();
	await page.clock.setFixedTime(berlinTime(hhmm));
	await page.goto('/kiosk');
	return page;
}

/**
 * Sprachsteuerung am Tablet bereit: Das Mikrofon ist schon vor dem Hydrieren sichtbar,
 * `window.famhubVoice` gibt es erst, wenn die Seite läuft.
 */
export async function voiceReady(tablet: Page) {
	await expect(tablet.getByTestId('voice-mic')).toBeVisible({ timeout: 10_000 });
	await tablet.waitForFunction(() => 'famhubVoice' in window, null, { timeout: 10_000 });
}

/**
 * Startseite am Tablet: blättert, bis `target` (eine Kachel oder etwas darin) zu sehen ist.
 * Die Kacheln liegen auf mehreren Seiten; der Knopf unten rechts blättert weiter.
 */
export async function showTile(tablet: Page, target: Locator) {
	const pager = tablet.getByTestId('tile-pager');
	const tiles = tablet.getByTestId('tiles');
	for (let i = 0; i < 4; i++) {
		if (await target.isVisible()) return target;
		// Den Knopf setzt die Startseite erst, wenn sie im Browser läuft – kurz darauf warten
		const paged = await pager.waitFor({ state: 'visible', timeout: 5000 }).then(
			() => true,
			() => false
		);
		if (await target.isVisible()) return target;
		if (!paged) break;
		// Erst weiterblättern, wenn die neue Seite wirklich da ist – sonst springt man drüber
		const before = await tiles.getAttribute('data-page');
		await pager.click();
		await expect(tiles).not.toHaveAttribute('data-page', before ?? '');
	}
	await expect(target).toBeVisible();
	return target;
}

/** Am Tablet einen Bereich öffnen: auf der Startseite über die Kachel, sonst über die Leiste */
export async function openArea(tablet: Page, name: RegExp) {
	const rail = tablet.getByRole('navigation', { name: 'Bereiche' });
	if (await rail.isVisible()) {
		await rail.getByRole('link', { name }).click();
		return;
	}
	const tile = tablet.getByTestId('tiles').getByRole('link', { name }).first();
	await (await showTile(tablet, tile)).click();
}

/** Heute in Berlin (JJJJ-MM-TT) */
export function berlinToday(): string {
	return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
}

/** Bundesweiter Feiertag (Neujahr, Ostern …)? Dann gibt es kein Bringen, Abholen oder Schule */
export function isNationalHoliday(day = berlinToday()): boolean {
	const year = Number(day.slice(0, 4));
	const a = year % 19;
	const b = Math.floor(year / 100);
	const c = year % 100;
	const h = (19 * a + b - Math.floor(b / 4) - Math.floor((8 * b + 13) / 25) + 15) % 30;
	const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
	const m = Math.floor((a + 11 * h + 22 * l) / 451);
	const month = Math.floor((h + l - 7 * m + 114) / 31);
	const easter = Date.UTC(year, month - 1, ((h + l - 7 * m + 114) % 31) + 1);
	const shift = (days: number) => new Date(easter + days * 86_400_000).toISOString().slice(0, 10);
	const fixed = ['01-01', '05-01', '10-03', '12-25', '12-26'].map((d) => `${year}-${d}`);
	return [...fixed, ...[-2, 1, 39, 50].map(shift)].includes(day);
}
