import { mkdirSync, writeFileSync } from 'node:fs';
import { test, expect, type Browser, type Page } from '@playwright/test';
import { enterPin, gotoReady, loginAdmin, newPage, pairTablet, TABLET } from '../e2e/helpers';
import { sceneFamily, zoneForHour, type SceneKind } from './seed';
import { audit, type Finding } from '../e2e/layout-audit';

/**
 * Screenshot-Matrix: jede Ansicht in jedem Zustand und zu jeder Tageszeit.
 *
 *   npm run build && npx playwright test -c playwright.shots.config.ts matrix
 *
 * Filter (Umgebungsvariablen):
 *   SHOTS_SCENES=morgen,nacht   nur diese Szenen (frueh, morgen, tag, nachmittag, abend, nacht, leer, zugang)
 *   SHOTS_ONLY=kiosk-start      nur Aufnahmen, deren Name passt (RegExp)
 *   SHOTS_DIR=…                 Ablage (Standard test-results/shots), darin matrix/<szene>/<name>.png
 * Parallel in eigenen Worktrees: E2E_PORT, E2E_MOCK_PORT, TEST_DATABASE_URL setzen.
 */

const DIR = `${process.env.SHOTS_DIR ?? 'test-results/shots'}/matrix`;
const PHONE = { width: 390, height: 844 };
const ONLY = process.env.SHOTS_ONLY ? new RegExp(process.env.SHOTS_ONLY) : null;
const SCENES = process.env.SHOTS_SCENES?.split(',').map((s) => s.trim());
const want = (scene: string) => !SCENES || SCENES.includes(scene);

type Shot = {
	scene: string;
	name: string;
	file: string;
	url: string;
	note?: string;
	layout?: Finding[];
};
const index: Shot[] = [];

async function shoot(
	page: Page,
	scene: string,
	name: string,
	opts: { full?: boolean; note?: string } = {}
) {
	if (ONLY && !ONLY.test(name)) return;
	mkdirSync(`${DIR}/${scene}`, { recursive: true });
	await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
	await page.waitForTimeout(400);
	const file = `${scene}/${name}.png`;
	// Am Tablet zusätzlich die Layout-Prüfung (Überlappen, Scrollen, Tippflächen)
	const layout = page.viewportSize()?.width === 1280 ? await audit(page) : undefined;
	await page.screenshot({
		path: `${DIR}/${file}`,
		fullPage: opts.full ?? true,
		animations: 'disabled'
	});
	index.push({
		scene,
		name,
		file,
		url: new URL(page.url()).pathname + new URL(page.url()).search,
		note: opts.note,
		layout
	});
	writeFileSync(`${DIR}/index.json`, JSON.stringify(index, null, '\t'));
}

/** Warten, bis der Service Worker die Seite steuert (für Offline-Aufnahmen) */
async function swControlled(page: Page) {
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
		if (navigator.serviceWorker.controller) return;
		await new Promise((resolve) =>
			navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true })
		);
	});
}

async function phoneOf(browser: Browser, parent: Page) {
	const ctx = await browser.newContext({
		viewport: PHONE,
		storageState: await parent.context().storageState(),
		colorScheme: 'dark',
		hasTouch: true,
		isMobile: true
	});
	return ctx.newPage();
}

/** Am Tablet unten auf das Bild tippen (mit PIN, falls nötig) */
async function kioskLogin(tablet: Page, name: string, pin?: string) {
	await tablet.getByTestId(`member-${name}`).click();
	if (pin) await enterPin(tablet, pin);
	await tablet.waitForTimeout(300);
}

async function kioskLogout(tablet: Page) {
	const out = tablet.getByRole('button', { name: /Abmelden/ });
	if (await out.isVisible().catch(() => false)) await out.click();
}

const APP_ROUTES: [string, string][] = [
	['/app', 'app-start'],
	['/app/calendar', 'app-kalender'],
	['/app/calendar/new', 'app-termin-neu'],
	['/app/calendar/settings', 'app-kalender-einstellungen'],
	['/app/chores', 'app-aufgaben'],
	['/app/chores/rewards', 'app-belohnungen'],
	['/app/shopping', 'app-einkauf'],
	['/app/shopping/angebote', 'app-angebote'],
	['/app/shopping/picnic', 'app-picnic'],
	['/app/shopping/vorrat', 'app-vorrat'],
	['/app/board', 'app-pinnwand'],
	['/app/meals', 'app-essen'],
	['/app/meals/rezeptbuch', 'app-rezeptbuch'],
	['/app/meals/rezepte', 'app-rezeptsuche'],
	['/app/countdowns', 'app-besondere-tage'],
	['/app/waste', 'app-muell'],
	['/app/deadlines', 'app-fristen'],
	['/app/escort', 'app-bringen-abholen'],
	['/app/letters', 'app-elternbriefe'],
	['/app/morning', 'app-morgen'],
	['/app/evening', 'app-abend'],
	['/app/turns', 'app-wer-ist-dran'],
	['/app/family', 'app-familie-abstimmen'],
	['/app/wishes', 'app-wunschzettel'],
	['/app/messages', 'app-sprachnachrichten'],
	['/app/photos', 'app-fotos'],
	['/app/health', 'app-gesundheit'],
	['/app/health/babysitter', 'app-babysitter'],
	['/app/school', 'app-schule'],
	['/app/departures', 'app-abfahrten'],
	['/app/parcels', 'app-pakete'],
	['/app/members', 'app-mitglieder'],
	['/app/devices', 'app-geraete'],
	['/app/notifications', 'app-mitteilungen'],
	['/app/settings', 'app-einstellungen'],
	['/app/more', 'app-mehr'],
	['/app/share?title=Rezept&text=Mehl%2C%20Zucker%2C%20Eier', 'app-teilen']
];

/** Detailseiten: erster passender Link der Liste */
const APP_DETAILS: [string, string, string][] = [
	[
		'/app/calendar',
		'a[href^="/app/calendar/"]:not([href$="/new"]):not([href$="/settings"])',
		'app-termin'
	],
	[
		'/app/chores',
		'a[href^="/app/chores/"]:not([href$="/rewards"]):not([href$="/new"])',
		'app-aufgabe'
	],
	['/app/members', 'a[href^="/app/members/"]', 'app-mitglied'],
	['/app/health', 'a[href^="/app/health/"]:not([href$="/babysitter"])', 'app-gesundheit-person'],
	['/app/letters', 'a[href^="/app/letters/"]', 'app-elternbrief'],
	['/app/meals/rezeptbuch', 'a[href^="/app/meals/rezeptbuch/"]', 'app-rezept']
];

const KIOSK_ROUTES: [string, string][] = [
	['/kiosk/calendar', 'kiosk-kalender-tag'],
	['/kiosk/calendar/week', 'kiosk-kalender-woche'],
	['/kiosk/calendar/month', 'kiosk-kalender-monat'],
	['/kiosk/chores', 'kiosk-aufgaben'],
	['/kiosk/rewards', 'kiosk-belohnungen'],
	['/kiosk/garden', 'kiosk-garten'],
	['/kiosk/shopping', 'kiosk-einkauf'],
	['/kiosk/shopping/vorrat', 'kiosk-vorrat'],
	['/kiosk/meals', 'kiosk-essen'],
	['/kiosk/family?tab=polls', 'kiosk-familie-abstimmen'],
	['/kiosk/family?tab=voice', 'kiosk-familie-nachrichten'],
	['/kiosk/family?tab=wishes', 'kiosk-familie-wuensche'],
	['/kiosk/family?tab=outings', 'kiosk-familie-ausfluege'],
	['/kiosk/health', 'kiosk-gesundheit'],
	['/kiosk/school', 'kiosk-schule'],
	['/kiosk/unterwegs', 'kiosk-unterwegs']
];

async function appPages(browser: Browser, parent: Page, scene: string) {
	const p = await phoneOf(browser, parent);
	for (const [path, name] of APP_ROUTES) {
		const res = await p.goto(path);
		await shoot(p, scene, name, {
			note: res && res.status() >= 400 ? `HTTP ${res.status()}` : undefined
		});
	}
	for (const [list, selector, name] of APP_DETAILS) {
		await p.goto(list);
		const href = await p
			.locator(`main ${selector}`)
			.first()
			.getAttribute('href', { timeout: 2000 })
			.catch(() => null);
		if (!href) continue;
		await p.goto(href);
		await shoot(p, scene, name);
	}
	// Aufgeklappte Navigation und Formular mit Fehlermeldung
	// Fehler innerhalb der App (Navigation bleibt): unbekanntes Mitglied
	await p.goto('/app/members/00000000-0000-4000-8000-000000000000');
	await shoot(p, scene, 'app-fehler-404-mitglied', { note: 'Fehlerseite im App-Rahmen' });
	// erst nach der Hydration klicken, sonst greift die Prüfung am Feld noch nicht
	await gotoReady(p, '/app/calendar/new');
	await p
		.getByRole('button', { name: /Speichern|Anlegen/ })
		.first()
		.click()
		.catch(() => {});
	await shoot(p, scene, 'app-termin-neu-fehler', { note: 'leer abgeschickt' });
	await p.context().close();
}

async function kioskPages(tablet: Page, scene: string, suffix = '') {
	for (const [path, name] of KIOSK_ROUTES) {
		await tablet.goto(path);
		await tablet.waitForTimeout(600);
		await shoot(tablet, scene, `${name}${suffix}`, { full: false });
	}
	await tablet.goto('/kiosk/meals');
	const recipe = await tablet
		.locator('a[href^="/kiosk/meals/rezept/"]')
		.first()
		.getAttribute('href', { timeout: 2000 })
		.catch(() => null);
	if (recipe) {
		await tablet.goto(recipe);
		await shoot(tablet, scene, `kiosk-rezept${suffix}`, { full: false });
	}
}

const TIMES: { scene: SceneKind; hour: number; label: string }[] = [
	{ scene: 'frueh', hour: 5, label: 'früh vor dem Aufstehen (Ampel gelb, Nacht)' },
	{ scene: 'morgen', hour: 7, label: 'Morgen-Aufbruch' },
	{ scene: 'tag', hour: 10, label: 'Vormittag, niemand da' },
	{ scene: 'nachmittag', hour: 15, label: 'Nachmittag, Termine stehen an' },
	{ scene: 'abend', hour: 19, label: 'Abendroutine' },
	{ scene: 'nacht', hour: 23, label: 'Nacht (abgedunkelt, Ampel rot)' }
];

test.describe.configure({ mode: 'serial' });
test.setTimeout(15 * 60_000);

for (const t of TIMES) {
	test(`Szene ${t.scene}: ${t.label}`, async ({ browser }) => {
		test.skip(!want(t.scene));
		const tz = zoneForHour(t.hour);
		const { parent } = await sceneFamily(browser, `Familie ${t.scene}`, tz, true, t.scene);
		const tablet = await newPage(browser, TABLET);
		await pairTablet(parent, tablet);

		await tablet.goto('/kiosk');
		await tablet.waitForTimeout(1500);
		await shoot(tablet, t.scene, 'kiosk-start-familie', { full: false });
		for (const [name, pin] of [
			['Mama', '1111'],
			['Lina', undefined],
			['Ben', '1234']
		] as const) {
			await tablet.goto('/kiosk');
			await kioskLogin(tablet, name, pin);
			await shoot(tablet, t.scene, `kiosk-start-${name.toLowerCase()}`, { full: false });
			await kioskLogout(tablet);
		}

		// Ruhezustand: nachts abgedunkelt mit Ampel, tagsüber Bildschirmschoner
		const idle = await newPage(browser, TABLET);
		await idle.context().addCookies(await tablet.context().cookies());
		await idle.clock.install();
		await idle.goto('/kiosk');
		await idle.waitForTimeout(800);
		await idle.clock.fastForward('00:40');
		await idle.waitForTimeout(800);
		await shoot(idle, t.scene, 'kiosk-ruhe-40s', { full: false });
		await idle.clock.fastForward('06:00');
		await idle.waitForTimeout(1500);
		await shoot(idle, t.scene, 'kiosk-ruhe-6min', { full: false });
		await idle.context().close();

		if (t.scene === 'frueh' || t.scene === 'nacht') {
			await tablet.goto('/kiosk/ampel');
			await shoot(tablet, t.scene, 'kiosk-ampel-seite', { full: false });
		}
		if (t.scene === 'tag') {
			await kioskPages(tablet, t.scene);
			await kioskLogin(tablet, 'Lina');
			for (const [path, name] of [
				['/kiosk/chores', 'kiosk-aufgaben-lina'],
				['/kiosk/rewards', 'kiosk-belohnungen-lina'],
				['/kiosk/garden', 'kiosk-garten-lina'],
				['/kiosk/family?tab=wishes', 'kiosk-familie-wuensche-lina']
			] as const) {
				await tablet.goto(path);
				await shoot(tablet, t.scene, name, { full: false });
			}
			await kioskLogout(tablet);
			await tablet.goto('/kiosk/chores');
			await tablet.getByTestId('member-Ben').click();
			await expect(tablet.getByRole('dialog')).toBeVisible();
			await shoot(tablet, t.scene, 'kiosk-pin-dialog', { full: false });
			await tablet.keyboard.press('Escape');
			await tablet.context().setOffline(true);
			await tablet.goto('/kiosk').catch(() => {});
			await tablet.waitForTimeout(1500);
			await shoot(tablet, t.scene, 'kiosk-offline', {
				full: false,
				note: 'Netz aus, Seite neu geladen'
			});
			await tablet.context().setOffline(false);
			await appPages(browser, parent, t.scene);
		} else {
			const p = await phoneOf(browser, parent);
			for (const [path, name] of [
				['/app', 'app-start'],
				['/app/calendar', 'app-kalender']
			]) {
				await p.goto(path);
				await shoot(p, t.scene, name);
			}
			await p.context().close();
		}
		if (t.scene === 'abend') await kioskPages(tablet, t.scene);
		await tablet.context().close();
		await parent.context().close();
	});
}

test('Szene leer: neue Familie ohne Inhalte', async ({ browser }) => {
	test.skip(!want('leer'));
	const { parent } = await sceneFamily(browser, 'Familie Leer', zoneForHour(10), false);
	const tablet = await newPage(browser, TABLET);
	await pairTablet(parent, tablet);
	await tablet.goto('/kiosk');
	await tablet.waitForTimeout(1200);
	await shoot(tablet, 'leer', 'kiosk-start-familie', { full: false });
	await kioskPages(tablet, 'leer');
	await appPages(browser, parent, 'leer');
});

test('Szene zugang: Anmelden, Einladung, Koppeln, Fehler', async ({ browser }) => {
	test.skip(!want('zugang'));
	const anon = await newPage(browser, PHONE);
	await anon.goto('/login');
	await shoot(anon, 'zugang', 'login');
	await anon
		.getByRole('button', { name: /Anmelden/ })
		.first()
		.click();
	await shoot(anon, 'zugang', 'login-fehler', { note: 'leer abgeschickt' });
	await anon.goto('/app/gibt-es-nicht');
	await shoot(anon, 'zugang', 'fehler-404-abgemeldet');
	const admin = await newPage(browser, PHONE);
	await loginAdmin(admin);
	await admin.goto('/admin');
	await shoot(admin, 'zugang', 'admin');
	await admin.getByRole('button', { name: 'Einladungslink erstellen' }).click();
	const invite = await admin.getByTestId('invite-url').inputValue();
	await anon.goto(invite);
	await shoot(anon, 'zugang', 'einladung');
	await admin.goto('/app/gibt-es-nicht');
	await shoot(admin, 'zugang', 'fehler-404-app');
	const tablet = await newPage(browser, TABLET);
	await tablet.goto('/kiosk');
	await shoot(tablet, 'zugang', 'kiosk-koppeln', { full: false });
	await tablet.goto('/kiosk/gibt-es-nicht');
	await shoot(tablet, 'zugang', 'fehler-404-kiosk', { full: false });

	// Weitere Zustände: Einladung mit Fehler am Feld, ungültiger Link, falsches Passwort
	await anon.goto(invite);
	await anon.getByLabel('Name eurer Familie').fill('Familie Doppelt');
	await anon.getByLabel('Dein Name').fill('Mama');
	await anon.getByLabel('E-Mail').fill('mama@example.test');
	await anon.getByLabel('Passwort').fill('sehr-geheim-123');
	await anon.getByRole('button', { name: 'Konto & Familie anlegen' }).click();
	await anon.getByRole('alert').first().waitFor();
	await shoot(anon, 'zugang', 'einladung-fehler', { note: 'E-Mail schon vergeben' });
	await anon.goto('/invite/kaputt');
	await shoot(anon, 'zugang', 'einladung-ungueltig');
	await anon.goto('/login');
	await anon.getByLabel('E-Mail').fill('mama@example.test');
	await anon.getByLabel('Passwort').fill('falsches-passwort');
	await anon.getByRole('button', { name: 'Anmelden' }).click();
	await anon.getByRole('alert').first().waitFor();
	await shoot(anon, 'zugang', 'login-falsch', { note: 'falsches Passwort' });

	// Nachts am Tablet: Fehlerseite in Amber auf Schwarz (Uhr des Tablets auf 23 Uhr)
	const night = await newPage(browser, TABLET);
	await night.clock.setFixedTime(new Date('2026-12-23T23:00:00'));
	await night.goto('/kiosk/gibt-es-nicht');
	await shoot(night, 'zugang', 'fehler-404-kiosk-nacht', { full: false });
	await night.context().close();

	// Offline-Seite der PWA: Seite, die noch nicht gespeichert ist, ohne Netz öffnen
	await admin.goto('/app');
	await swControlled(admin);
	await admin.context().setOffline(true);
	await admin.goto('/app/noch-nie-geoeffnet').catch(() => {});
	await shoot(admin, 'zugang', 'offline-handy', { note: 'Netz aus, Seite nicht gespeichert' });
	await admin.context().setOffline(false);
	await tablet.goto('/kiosk');
	await swControlled(tablet);
	await tablet.context().setOffline(true);
	await tablet.goto('/kiosk/noch-nie-geoeffnet').catch(() => {});
	await shoot(tablet, 'zugang', 'offline-tablet', { full: false, note: 'Netz aus' });
	await tablet.context().setOffline(false);
});
