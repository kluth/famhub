import { expect, test, type Page } from '@playwright/test';
import { createPushClient } from '../helpers/push-client';
import { MOCK_URL, TABLET, createFamily, focusItem, kioskAt, newPage, pairTablet } from './helpers';

test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.tonne@example.test',
	password: 'tonne-raus-123',
	family: 'Familie Tonne'
};

function berlinDate(offsetDays = 0) {
	const d = new Date(Date.now() + offsetDays * 86_400_000);
	return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(d);
}
const TOMORROW = berlinDate(1);

let parent: Page;
let tablet: Page;
const phone = createPushClient();

async function saveFeed(url: string) {
	await parent.getByLabel('iCal-Adresse').fill(url);
	await parent.getByRole('button', { name: 'Speichern' }).click();
}

async function pushTitles() {
	const all = (await (await parent.request.get(`${MOCK_URL}/mock/push`)).json()) as {
		id: string;
		body: string;
	}[];
	return all
		.filter((r) => r.id === 'mama-tonne')
		.map(
			(r) => (JSON.parse(phone.decrypt(Buffer.from(r.body, 'base64'))) as { title: string }).title
		);
}

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, MAMA);
	tablet = await newPage(browser, TABLET);
});

test('Ungültige Kalender-Adressen werden abgelehnt', async () => {
	await parent.goto('/app/waste');
	await expect(parent.getByText('Noch keine Abholtermine.')).toBeVisible();

	await saveFeed('ftp://example.org/abfall.ics');
	await expect(parent.getByText('Bitte eine https-Adresse angeben.')).toBeVisible();

	await saveFeed(`${MOCK_URL}/mock/no-calendar`);
	await expect(parent.getByText('Unter der Adresse liegt kein Kalender (iCal/ICS).')).toBeVisible();

	await saveFeed(`${MOCK_URL}/mock/fehlt.ics`);
	await expect(parent.getByText('Der Kalender konnte nicht geladen werden (404).')).toBeVisible();
	await expect(parent.getByTestId('pickup-day')).toHaveCount(0);
});

test('Abfuhrkalender verbinden – am Vorabend kommt genau eine Mitteilung', async () => {
	const res = await parent.request.post('/app/notifications/subscription', {
		headers: { 'content-type': 'application/json' },
		data: { endpoint: `${MOCK_URL}/mock/push/mama-tonne`, keys: phone.keys }
	});
	expect(res.ok()).toBe(true);

	// Über eine Weiterleitung, wie bei vielen Abfall-Portalen
	await saveFeed(`${MOCK_URL}/mock/waste-redirect`);
	await expect(parent.getByText('Abfuhrkalender verbunden: 12 Abholtermine.')).toBeVisible();
	await expect(parent.getByTestId('feed-status')).toContainText('Zuletzt geladen');

	const days = parent.getByTestId('pickup-day');
	await expect(days.first()).toContainText('Morgen');
	await expect(days.first()).toContainText('Gelber Sack');
	await expect(days.nth(1)).toContainText('Restmüll');
	await expect(days.nth(2)).toContainText('Papier');

	const expected = '🟡 Morgen: Gelber Sack';
	await expect.poll(pushTitles, { timeout: 15_000 }).toContain(expected);
});

test('Fester Rhythmus ergänzt den Kalender', async () => {
	await parent.getByLabel('Müllart').selectOption('bio');
	await parent.getByLabel('Nächster Abholtag').fill(TOMORROW);
	await parent.getByLabel('Rhythmus').selectOption('1');
	await parent.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(parent.getByText('Rhythmus gespeichert.')).toBeVisible();
	await expect(parent.getByTestId('waste-rule')).toContainText('Biotonne · jede Woche');

	const tomorrow = parent.getByTestId('pickup-day').first();
	await expect(tomorrow).toContainText('Biotonne');
	await expect(tomorrow).toContainText('Gelber Sack');

	await parent.goto('/app');
	await expect(parent.getByTestId('app-waste')).toContainText('Morgen: Biotonne, Gelber Sack');
	// Danach: die nächsten Abholtage, farbig
	await expect(parent.getByTestId('app-waste').getByTestId('waste-next').first()).toBeVisible();
	await parent.getByTestId('app-waste').screenshot({ path: 'test-results/app-muell.png' });

	// Auch im Kalender der App
	await parent.goto('/app/calendar');
	const calWaste = parent.getByTestId('calendar-waste').first();
	await expect(calWaste).toContainText('Müllabfuhr: Biotonne, Gelber Sack');
	await expect(calWaste.getByTestId('waste-chip')).toHaveCount(2);
	await parent.screenshot({ path: 'test-results/app-muell-kalender.png' });

	// Der Hinweis für morgen ist schon raus – kein zweiter
	await parent.waitForTimeout(4000);
	expect((await pushTitles()).filter((t) => t.includes('Morgen:'))).toHaveLength(1);
});

test('Tablet zeigt, welche Tonne raus muss – auch im Kalender', async ({ browser }) => {
	await pairTablet(parent, tablet);
	await expect(focusItem(tablet, 'waste')).toContainText('Biotonne, Gelber Sack');
	// Am Abend vorher steht die Tonne groß in der Mitte
	const evening = await kioskAt(browser, tablet, '19:00');
	await expect(evening.getByTestId('focus-hero')).toHaveAttribute('data-key', 'waste');
	await expect(evening.getByTestId('focus-hero')).toContainText('Heute Abend rausstellen');
	await expect(evening.getByTestId('focus-hero')).toContainText('Biotonne, Gelber Sack');
	await evening.screenshot({ path: 'test-results/kiosk-muell.png' });
	await evening.context().close();

	await tablet.goto(`/kiosk/calendar/week/${TOMORROW}`);
	await expect(
		tablet.getByRole('img', { name: 'Müllabfuhr: Biotonne, Gelber Sack' })
	).toBeVisible();
	await tablet.screenshot({ path: 'test-results/kiosk-muell-woche.png' });
	await tablet.goto(`/kiosk/calendar/month/${TOMORROW}`);
	await expect(
		tablet.getByRole('img', { name: 'Müllabfuhr: Biotonne, Gelber Sack' })
	).toBeVisible();
	await tablet.screenshot({ path: 'test-results/kiosk-muell-monat.png' });
	await tablet.goto('/kiosk');
});

test('Rhythmus löschen und Kalender trennen – live am Tablet', async () => {
	await parent.goto('/app/waste');
	// Löschen fragt nach
	parent.once('dialog', (d) => {
		expect(d.message()).toContain('Biotonne');
		void d.accept();
	});
	await parent.getByRole('button', { name: 'Biotonne löschen' }).click();
	await expect(parent.getByText('Rhythmus gelöscht.')).toBeVisible();
	await expect(focusItem(tablet, 'waste').getByText('Gelber Sack', { exact: true })).toBeVisible();

	await saveFeed('');
	await expect(parent.getByText('Abfuhrkalender entfernt.')).toBeVisible();
	await expect(parent.getByTestId('pickup-day')).toHaveCount(0);
	await expect(focusItem(tablet, 'waste')).toHaveCount(0);
});
