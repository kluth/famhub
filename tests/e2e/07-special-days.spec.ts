import { expect, test, type Page } from '@playwright/test';
import { createPushClient } from '../helpers/push-client';
import { MOCK_URL, TABLET, addChild, createFamily, newPage, pairTablet } from './helpers';

test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.feste@example.test',
	password: 'feste-feiern-123',
	family: 'Familie Fest'
};

function berlinDate(offsetDays = 0) {
	const d = new Date(Date.now() + offsetDays * 86_400_000);
	return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(d);
}
const TODAY = berlinDate();
const IN_5_DAYS = berlinDate(5);
const TOMORROW = berlinDate(1);
/** Lina hat heute ihren 7. Geburtstag */
const LINA_BIRTHDAY = `${Number(TODAY.slice(0, 4)) - 7}${TODAY.slice(4)}`;

let parent: Page;
let tablet: Page;
const phone = createPushClient();

async function addCountdown(
	page: Page,
	opts: { title: string; date: string; kind: string; icon: string }
) {
	await page.goto('/app/countdowns');
	await page.getByLabel('Was?').fill(opts.title);
	await page.getByText(opts.kind, { exact: true }).click();
	await page.getByLabel(/Datum/).fill(opts.date);
	await page.getByRole('radio', { name: opts.icon }).check({ force: true });
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, PAPA);
	tablet = await newPage(browser, TABLET);
	await addChild(parent, 'Lina');
});

test('Geburtstag im Profil eintragen (nicht in der Zukunft)', async () => {
	await parent.goto('/app/members');
	await parent.getByRole('link', { name: /Lina/ }).click();
	await parent.getByLabel('Geburtstag (optional)').fill(TOMORROW);
	await parent.getByRole('button', { name: 'Speichern' }).first().click();
	await expect(parent.getByText('Der Geburtstag kann nicht in der Zukunft liegen.')).toBeVisible();

	await parent.getByLabel('Geburtstag (optional)').fill(LINA_BIRTHDAY);
	await parent.getByRole('button', { name: 'Speichern' }).first().click();
	await expect(parent.getByText('Profil gespeichert.')).toBeVisible();
});

test('Countdown anlegen – Liste zeigt Geburtstag und Countdown sortiert', async () => {
	await addCountdown(parent, {
		title: 'Urlaub',
		date: IN_5_DAYS,
		kind: 'Einmalig',
		icon: '🏖️'
	});
	const days = parent.getByTestId('special-day');
	await expect(days).toHaveCount(2);
	await expect(days.nth(0)).toContainText('Lina wird 7');
	await expect(days.nth(0)).toContainText('heute 🎉');
	await expect(days.nth(1)).toContainText('Urlaub');
	await expect(days.nth(1)).toContainText('in 5 Tagen');

	await parent.goto('/app');
	await expect(parent.getByTestId('app-special')).toContainText('Lina wird 7 · heute');
	await expect(parent.getByTestId('app-special')).toContainText('Urlaub · in 5 Tagen');
});

test('Tablet zählt die Nächte und gratuliert dem Geburtstagskind', async () => {
	await pairTablet(parent, tablet);
	// Der Geburtstag steht groß in der Mitte, der Urlaub klein daneben
	const hero = tablet.getByTestId('focus-hero');
	await expect(hero).toContainText('Lina wird 7');
	await expect(hero).toContainText('Heute');
	await expect(tablet.getByTestId('focus-item').filter({ hasText: 'Urlaub' })).toContainText(
		'Noch 5× schlafen'
	);

	await tablet.getByTestId('member-Lina').click();
	await expect(tablet.getByRole('heading', { name: 'Alles Gute, Lina!' })).toBeVisible();
});

test('Am Vorabend kommt eine Mitteilung – genau einmal', async () => {
	const res = await parent.request.post('/app/notifications/subscription', {
		headers: { 'content-type': 'application/json' },
		data: { endpoint: `${MOCK_URL}/mock/push/papa-feste`, keys: phone.keys }
	});
	expect(res.ok()).toBe(true);

	await addCountdown(parent, {
		title: 'Omas Geburtstag',
		date: `1950${TOMORROW.slice(4)}`,
		kind: 'Jedes Jahr',
		icon: '👵'
	});

	const titles = async () => {
		const all = (await (await parent.request.get(`${MOCK_URL}/mock/push`)).json()) as {
			id: string;
			body: string;
		}[];
		return all
			.filter((r) => r.id === 'papa-feste')
			.map(
				(r) => (JSON.parse(phone.decrypt(Buffer.from(r.body, 'base64'))) as { title: string }).title
			);
	};
	const expected = `👵 Morgen: Omas Geburtstag (${Number(TOMORROW.slice(0, 4)) - 1950}.)`;
	await expect.poll(titles, { timeout: 15_000 }).toContain(expected);
	await parent.waitForTimeout(4000);
	expect((await titles()).filter((t) => t === expected)).toHaveLength(1);
});

test('Gelöschter Countdown verschwindet live vom Tablet', async () => {
	await parent.goto('/app/countdowns');
	// Löschen fragt nach
	parent.once('dialog', (d) => {
		expect(d.message()).toContain('Urlaub');
		void d.accept();
	});
	await parent.getByRole('button', { name: 'Urlaub löschen' }).click();
	await expect(parent.getByText('Gelöscht.')).toBeVisible();
	await expect(tablet.getByTestId('focus').filter({ hasText: 'Urlaub' })).toHaveCount(0);
	await tablet.screenshot({ path: 'test-results/kiosk-geburtstag.png' });
});
