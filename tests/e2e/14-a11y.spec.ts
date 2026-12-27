import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { demoFamily } from './demo';
import { gotoReady, loginAdmin, newPage, pairTablet, TABLET } from './helpers';

// Barrierefreiheit nach WCAG 2.2 AA: axe prüft jede Seite mit echten Inhalten,
// auf dem Handy wie auf dem Tablet, und auch die wichtigsten Dialoge.

const PHONE = { width: 390, height: 844 };
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

async function audit(page: Page, label: string) {
	await page.waitForLoadState('networkidle').catch(() => {});
	let axe = new AxeBuilder({ page }).withTags(TAGS);
	// Das Tablet hängt fest an der Wand: Zoomen per Geste ist dort absichtlich aus,
	// damit niemand versehentlich in einer vergrößerten Ansicht hängen bleibt.
	// Die Vergrößerung von Android selbst (Bedienungshilfen) funktioniert weiterhin.
	if (new URL(page.url()).pathname.startsWith('/kiosk')) axe = axe.disableRules(['meta-viewport']);
	const { violations } = await axe.analyze();
	const report = violations.map(
		(v) =>
			`${label}: ${v.id} (${v.impact}) – ${v.help}\n` +
			v.nodes
				.slice(0, 5)
				.map((n) => `    ${n.target.join(' ')}  ${n.failureSummary?.split('\n')[1] ?? ''}`)
				.join('\n')
	);
	expect.soft(report, report.join('\n')).toEqual([]);
}

test('Anmeldung und Einladung', async ({ browser }) => {
	const anon = await newPage(browser, PHONE);
	await anon.goto('/login');
	await audit(anon, '/login');

	const admin = await newPage(browser, PHONE);
	await loginAdmin(admin);
	await admin.goto('/admin');
	await admin.getByRole('button', { name: 'Einladungslink erstellen' }).click();
	const invite = await admin.getByTestId('invite-url').inputValue();
	await audit(admin, '/admin');
	await anon.goto(invite);
	await audit(anon, '/invite');
	await admin.context().close();
	await anon.context().close();
});

test('Eltern-App und Tablet', async ({ browser }) => {
	test.setTimeout(180_000);
	const parent = await demoFamily(browser, 'Familie Axe');
	await parent.setViewportSize(PHONE);
	for (const path of [
		'/app',
		'/app/shopping',
		'/app/calendar',
		'/app/calendar/new',
		'/app/calendar/settings',
		'/app/chores',
		'/app/chores/rewards',
		'/app/board',
		'/app/meals',
		'/app/meals/rezepte?q=Lasagne',
		'/app/meals/rezepte/mealdb/52844',
		'/app/meals/rezeptbuch',
		'/app/shopping/angebote',
		'/app/countdowns',
		'/app/morning',
		'/app/deadlines',
		'/app/escort',
		'/app/turns',
		'/app/letters',
		'/app/waste',
		'/app/photos',
		'/app/rueckblick',
		'/app/regeln',
		'/app/protokoll',
		'/app/calendar/papierkorb',
		'/app/ueberraschungen',
		'/app/members',
		'/app/devices',
		'/app/settings',
		'/app/notifications',
		'/app/more',
		'/app/share?title=Rezept&text=Mehl%2C%20Eier'
	]) {
		await parent.goto(path);
		await audit(parent, path);
	}
	for (const [list, href] of [
		['/app/calendar', '/app/calendar/'],
		['/app/chores', '/app/chores/'],
		['/app/members', '/app/members/']
	]) {
		await parent.goto(list);
		const link = parent
			.locator(
				`main a[href^="${href}"]:not([href$="/new"]):not([href$="/settings"]):not([href$="/rewards"])`
			)
			.first();
		const path = (await link.getAttribute('href')) as string;
		await parent.goto(path);
		await audit(parent, path);
	}

	// Dialog: Essen eintragen
	await parent.goto('/app/meals');
	await parent
		.getByRole('button', { name: /eintragen/ })
		.first()
		.click();
	await expect(parent.getByRole('dialog')).toBeVisible();
	await audit(parent, '/app/meals (Dialog)');
	await parent.keyboard.press('Escape');

	const tablet = await newPage(browser, TABLET);
	await tablet.goto('/kiosk');
	await audit(tablet, '/kiosk (Koppeln)');
	await pairTablet(parent, tablet);
	for (const path of [
		'/kiosk',
		'/kiosk/calendar',
		'/kiosk/calendar/month',
		'/kiosk/chores',
		'/kiosk/rewards',
		'/kiosk/garden',
		'/kiosk/meals',
		'/kiosk/shopping'
	]) {
		await tablet.goto(path);
		await audit(tablet, path);
	}

	// Dialoge: PIN-Eingabe und neue Notiz
	await tablet.goto('/kiosk/chores');
	await tablet.getByRole('button', { name: /Ben/ }).first().click();
	await expect(tablet.getByRole('dialog')).toBeVisible();
	await audit(tablet, '/kiosk/chores (PIN)');
	await tablet.keyboard.press('Escape');

	await gotoReady(tablet, '/kiosk');
	await tablet.getByRole('button', { name: 'Neue Notiz' }).click();
	await tablet.getByTestId('member-Lina').click();
	await expect(tablet.getByRole('dialog', { name: 'Neue Notiz' })).toBeVisible();
	await audit(tablet, '/kiosk (Notiz)');
});
