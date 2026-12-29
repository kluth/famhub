import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { TABLET, createFamily, gotoReady, newPage, pairTablet } from './helpers';

/** Einzelideen: Durchsage vom Handy aufs Tablet (DZ-17) und Kerzen-Wächter (DZ-08, ON-09) */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.durchsage@example.test',
	password: 'durchsage-105-gong',
	family: 'Familie Gong'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

test.afterAll(async () => {
	await sql.end();
});

test('Durchsage vom Handy erscheint am Tablet, Kerzen-Wächter an und aus', async ({ browser }) => {
	test.setTimeout(150_000);
	const mama = await createFamily(browser, MAMA);
	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	await tablet.goto('/kiosk');

	await gotoReady(mama, '/app/durchsage');
	await mama.getByRole('button', { name: 'Essen ist fertig!' }).click();
	await expect(mama.getByLabel('Text')).toHaveValue('Essen ist fertig!');
	await axe(mama);
	await mama.getByTestId('announce-send').click();
	await expect(mama.getByRole('status')).toHaveText('Durchgesagt: „Essen ist fertig!“');

	const card = tablet.getByTestId('kiosk-announcement');
	await expect(card).toContainText('Durchsage von Mama');
	await expect(card).toContainText('Essen ist fertig!');
	// Nach dem Neuladen nicht noch einmal
	await card.getByRole('button', { name: 'OK' }).click();
	await tablet.reload();
	await expect(tablet.getByTestId('tile-chores')).toBeVisible();
	await expect(card).toHaveCount(0);

	// Nicht im Sekundentakt
	await mama.getByLabel('Text').fill('Nochmal');
	await mama.getByTestId('announce-send').click();
	await expect(mama.getByRole('alert')).toContainText('bitte kurz warten');

	// Kerzen per Sprache an – am Tablet sichtbar
	await sql`update families set voice_enabled = true where name = ${MAMA.family}`;
	const res = await tablet.request.post('/kiosk/voice', { data: { text: 'Kerzen an' } });
	expect(((await res.json()) as { say: string }).say).toContain('ich passe auf');
	const badge = tablet.getByTestId('kiosk-candles');
	await expect(badge).toBeVisible();
	await mama.reload();
	await expect(mama.getByTestId('candles')).toContainText('Kerzen brennen seit');

	// Seit 11 Minuten niemand gesehen: der Wächter fragt nach (Minuten-Takt)
	await sql`update families set candles_since = now() - interval '11 minutes'
		where name = ${MAMA.family}`;
	await expect
		.poll(
			async () =>
				(
					await sql<{ nag: Date | null }[]>`select candles_nag_at as nag from families
						where name = ${MAMA.family}`
				)[0].nag !== null,
			{ timeout: 80_000, intervals: [2_000] }
		)
		.toBe(true);

	// Am Tablet ausmachen
	await badge.click();
	await expect(badge).toHaveCount(0);
	await mama.reload();
	await expect(mama.getByTestId('candles-on')).toBeVisible();
});
