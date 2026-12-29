import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { createPushClient } from '../helpers/push-client';
import { MOCK_URL, TABLET, addChild, createFamily, newPage, pairTablet } from './helpers';

/** P14: Meldungs-Budget – Ruhezeit sammelt, danach eine Zusammenfassung; laut höchstens N pro Stunde */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.ruhezeit@example.test',
	password: 'ruhezeit-100-endlich',
	family: 'Familie Ruhe'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});
const phone = createPushClient();
type Payload = { title: string; body: string; silent?: boolean };

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

/** Uhrzeit in Berlin, `minutes` Minuten ab jetzt */
function berlin(minutes: number) {
	return new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		minute: '2-digit'
	}).format(new Date(Date.now() + minutes * 60_000));
}

test('Ruhezeit sammelt, Zusammenfassung danach, Budget ohne Ton', async ({ browser }) => {
	test.setTimeout(120_000);
	const mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');
	const sub = await mama.request.post('/app/notifications/subscription', {
		headers: { 'content-type': 'application/json' },
		data: { endpoint: `${MOCK_URL}/mock/push/mama-ruhe`, keys: phone.keys }
	});
	expect(sub.ok()).toBe(true);
	const messages = async () => {
		const res = await mama.request.get(`${MOCK_URL}/mock/push`);
		return ((await res.json()) as { id: string; body: string }[])
			.filter((r) => r.id === 'mama-ruhe')
			.map((r) => JSON.parse(phone.decrypt(Buffer.from(r.body, 'base64'))) as Payload);
	};
	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const note = async (text: string) => {
		await tablet.getByRole('button', { name: 'Neue Notiz' }).click();
		const composer = tablet.getByRole('dialog', { name: 'Neue Notiz' });
		if (!(await composer.isVisible())) await tablet.getByTestId('member-Lina').click();
		await composer.getByLabel('Nachricht').fill(text);
		await composer.getByRole('button', { name: 'Anheften' }).click();
		await expect(composer).toBeHidden();
	};

	// Ruhezeit jetzt: eine Stunde zurück bis eine Stunde voraus
	await mama.goto('/app/notifications');
	const card = mama.getByTestId('push-budget');
	await card.getByLabel('Von').fill(berlin(-60));
	await card.getByLabel('Bis').fill(berlin(60));
	await card.getByTestId('budget-save').click();
	await expect(card.getByRole('status')).toHaveText('Gespeichert.');
	await axe(mama);

	await note('Bin im Garten');
	await expect
		.poll(async () =>
			(await sql<{ title: string }[]>`select title from held_notices`).map((r) => r.title)
		)
		.toContain('📌 Lina');
	expect((await messages()).map((m) => m.body)).not.toContain('Bin im Garten');
	await mama.reload();
	await expect(card.getByTestId('push-held')).toHaveText(/1 Meldung wartet/);

	// Ruhezeit aus: die Zusammenfassung kommt sofort
	await card.getByLabel('Von').fill('');
	await card.getByLabel('Bis').fill('');
	await card.getByLabel('Laut höchstens').selectOption('3');
	await card.getByTestId('budget-save').click();
	await expect(card.getByRole('status')).toHaveText('Gespeichert.');
	await expect
		.poll(async () => (await messages()).map((m) => `${m.title}|${m.body}`))
		.toContain('🌅 1 Meldung aus der Ruhezeit|📌 Lina');
	await expect(card.getByTestId('push-held')).toHaveCount(0);

	// Höchstens 3 laute pro Stunde: die vierte kommt ohne Ton
	for (const t of ['Eins', 'Zwei', 'Drei', 'Vier']) await note(t);
	await expect
		.poll(
			async () =>
				(await messages()).filter((m) => ['Eins', 'Zwei', 'Drei', 'Vier'].includes(m.body)).length
		)
		.toBe(4);
	const vier = (await messages()).find((m) => m.body === 'Vier');
	const drei = (await messages()).find((m) => m.body === 'Drei');
	expect(drei?.silent).toBeUndefined();
	expect(vier?.silent).toBe(true);
});
