import {
	test,
	expect,
	type Page,
	type Browser,
	type BrowserContextOptions
} from '@playwright/test';
import { demoFamily } from '../e2e/demo';
import { loginAdmin, newPage, pairTablet, TABLET } from '../e2e/helpers';

const DIR = process.env.SHOTS_DIR ?? 'test-results/shots';
const PHONE = { width: 390, height: 844 };

const ONLY = process.env.SHOTS_ONLY ? new RegExp(process.env.SHOTS_ONLY) : null;

async function shoot(page: Page, name: string, full = true) {
	if (ONLY && !ONLY.test(name)) return;
	await page.waitForLoadState('networkidle').catch(() => {});
	await page.waitForTimeout(300);
	await page.screenshot({ path: `${DIR}/${name}.png`, fullPage: full, animations: 'disabled' });
}

async function phone(browser: Browser, storage: BrowserContextOptions['storageState']) {
	const ctx = await browser.newContext({
		viewport: PHONE,
		storageState: storage,
		colorScheme: 'dark'
	});
	return ctx.newPage();
}

test('Screenshots', async ({ browser }) => {
	const anon = await newPage(browser, PHONE);
	await anon.goto('/login');
	await shoot(anon, 'login');

	const parent = await demoFamily(browser);
	const state = await parent.context().storageState();
	const p = await phone(browser, state);

	for (const [path, name] of [
		['/app', 'app-start'],
		['/app/shopping', 'app-einkauf'],
		['/app/calendar', 'app-kalender'],
		['/app/calendar/new', 'app-termin-neu'],
		['/app/chores', 'app-aufgaben'],
		['/app/chores/rewards', 'app-belohnungen'],
		['/app/board', 'app-pinnwand'],
		['/app/meals', 'app-essen'],
		['/app/countdowns', 'app-besondere-tage'],
		['/app/waste', 'app-muell'],
		['/app/members', 'app-familie'],
		['/app/devices', 'app-geraete'],
		['/app/settings', 'app-einstellungen'],
		['/app/notifications', 'app-mitteilungen'],
		['/app/more', 'app-mehr']
	]) {
		await p.goto(path);
		await shoot(p, name);
	}
	for (const [list, href, name] of [
		['/app/calendar', '/app/calendar/', 'app-termin'],
		['/app/chores', '/app/chores/', 'app-aufgabe'],
		['/app/members', '/app/members/', 'app-mitglied']
	]) {
		await p.goto(list);
		const link = p
			.locator(
				`main a[href^="${href}"]:not([href$="/new"]):not([href$="/settings"]):not([href$="/rewards"])`
			)
			.first();
		await p.goto((await link.getAttribute('href')) as string);
		await shoot(p, name);
	}
	await p.goto('/app/calendar/settings');
	await shoot(p, 'app-kalender-einstellungen');
	await p.goto('/app/share?title=Rezept&text=Mehl%2C%20Zucker%2C%20Eier');
	await shoot(p, 'app-teilen');

	const admin = await newPage(browser, PHONE);
	await loginAdmin(admin);
	await admin.goto('/admin');
	await admin.getByRole('button', { name: 'Einladungslink erstellen' }).click();
	const invite = await admin.getByTestId('invite-url').inputValue();
	await shoot(admin, 'admin');
	await anon.goto(invite);
	await shoot(anon, 'einladung');

	const tablet = await newPage(browser, TABLET);
	await tablet.goto('/kiosk');
	await shoot(tablet, 'kiosk-koppeln', false);
	await pairTablet(parent, tablet);
	for (const [path, name] of [
		['/kiosk', 'kiosk-start'],
		['/kiosk/calendar', 'kiosk-kalender'],
		['/kiosk/chores', 'kiosk-aufgaben'],
		['/kiosk/rewards', 'kiosk-belohnungen'],
		['/kiosk/meals', 'kiosk-essen'],
		['/kiosk/shopping', 'kiosk-einkauf']
	]) {
		await tablet.goto(path);
		await shoot(tablet, name, false);
	}
	// Kacheln: zweite Seite der Startseite
	await tablet.goto('/kiosk');
	await tablet.getByTestId('tile-pager').click();
	await shoot(tablet, 'kiosk-start-2', false);
	await tablet.goto('/kiosk/chores');
	await tablet.getByRole('button', { name: /Ben/ }).first().click();
	await expect(tablet.getByRole('dialog')).toBeVisible();
	await shoot(tablet, 'kiosk-pin', false);
});
