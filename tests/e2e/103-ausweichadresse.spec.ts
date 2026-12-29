import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { TABLET, createFamily, newPage, pairTablet } from './helpers';

/** P14: Lokale Ausweichadresse – Tablet wechselt ins Heimnetz und kommt zurück */
test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.heimnetz@example.test',
	password: 'heimnetz-103-fritzbox',
	family: 'Familie Heimnetz'
};

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

test('Ausweichadresse: eintragen, im Heimnetz weiter, zurück zur Hauptadresse', async ({
	browser
}) => {
	test.setTimeout(120_000);
	const papa = await createFamily(browser, PAPA);
	const primary = new URL(papa.url()).origin;
	const local = primary.replace('localhost', '127.0.0.1');

	// Nur Adressen im Heimnetz
	await papa.goto('/app/devices');
	const card = papa.getByTestId('local-url');
	await card.getByLabel('Adresse im Heimnetz').fill('https://famhub.example.de');
	await card.getByTestId('local-url-save').click();
	await expect(papa.getByRole('alert')).toContainText('Bitte eine Adresse im Heimnetz angeben');
	await card.getByLabel('Adresse im Heimnetz').fill(local);
	await card.getByTestId('local-url-save').click();
	await expect(card.getByRole('status')).toHaveText('Gespeichert.');
	await axe(papa);

	// Tablet holt sich ein Ticket
	const tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet);
	await tablet.reload();
	const ticket = await expect
		.poll(() =>
			tablet.evaluate(
				() =>
					(JSON.parse(localStorage.getItem('famhub.handoff') ?? 'null') as { url?: string } | null)
						?.url ?? ''
			)
		)
		.toContain(`${local}/kiosk/handoff?t=`)
		.then(() =>
			tablet.evaluate(
				() => (JSON.parse(localStorage.getItem('famhub.handoff')!) as { url: string }).url
			)
		);

	// Fremde Tickets gelten nicht
	const bad = await tablet.request.get(`${local}/kiosk/handoff?t=falsch`, { maxRedirects: 0 });
	expect(bad.status()).toBe(403);

	// Internet weg: das Tablet läuft im Heimnetz weiter …
	await tablet.goto(ticket);
	await expect(tablet).toHaveURL(`${local}/kiosk`);
	await expect(tablet.getByTestId('kiosk-local')).toBeVisible();
	await expect(tablet.getByTestId('tile-chores')).toBeVisible();
	// … Formulare gehen auch unter der lokalen Adresse, fremde Seiten weiterhin nicht
	const fromLocal = await tablet.request.post(`${local}/kiosk/session`, {
		data: { memberId: 'x', pin: '0000' }
	});
	expect(fromLocal.status()).not.toBe(403);
	const evil = await tablet.request.post(`${local}/app/board?/create`, {
		form: { text: 'CSRF' },
		headers: { origin: 'https://boese.example' }
	});
	expect(evil.status()).toBe(403);
	const sameLocal = await tablet.request.post(`${local}/app/board?/create`, {
		form: { text: 'lokal' },
		headers: { origin: local },
		maxRedirects: 0
	});
	expect(sameLocal.status()).not.toBe(403);

	// … und kehrt zurück, sobald die Hauptadresse antwortet
	await expect(tablet).toHaveURL(`${primary}/kiosk`, { timeout: 20_000 });
	await expect(tablet.getByTestId('kiosk-local')).toHaveCount(0);
});
