import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { createFamily, gotoReady, newPage, pairTablet, TABLET } from './helpers';

/** P11 Ausflugs-Assistent (Wetter am Ziel, Packliste, Notizen) und Geschenk-Gutscheine */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.ausflug@example.test',
	password: 'ausflug-89',
	family: 'Familie Rucksack'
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

let mama: Page;

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await sql`update families set voice_enabled = true where name = ${MAMA.family}`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Ausflug vorbereiten: Wetter am Ziel, Packliste, Notiz fürs nächste Mal', async () => {
	await gotoReady(mama, '/app/family#ausfluege');
	await mama.getByLabel('Was?').fill('Zoo Musterdorf');
	await mama.getByLabel('Wo? (optional)').fill('Musterdorf');
	await mama.locator('form[action="?/outing"]').getByRole('button', { name: 'Speichern' }).click();
	const outing = mama.getByTestId('outing').filter({ hasText: 'Zoo Musterdorf' });
	await expect(outing).toBeVisible();
	await outing.getByRole('link', { name: 'Vorbereiten' }).click();
	await expect(mama.getByRole('heading', { name: '🌳 Zoo Musterdorf' })).toBeVisible();

	// Zielort finden → Wetter dort, passende Sachen vorgeschlagen
	await mama.getByRole('button', { name: 'Ort suchen' }).click();
	await expect(mama.getByRole('status')).toContainText('Zielort: Musterdorf, Bayern');
	await expect(mama.getByTestId('outing-weather')).toContainText('Heute in Musterdorf, Bayern');
	await expect(mama.getByTestId('outing-weather')).toContainText('16° bis 28°');
	await mama.getByTestId('weather-pack').click();
	await expect(mama.getByTestId('pack-item')).toHaveCount(3);

	// Vorlage Zoo ist als passend markiert; Sonnencreme gibt es nicht doppelt
	await mama.getByRole('button', { name: /Zoo \/ Tierpark ★/ }).click();
	await expect(mama.getByTestId('pack-item').filter({ hasText: 'Sonnencreme' })).toHaveCount(1);
	await expect(mama.getByTestId('pack-item').filter({ hasText: 'Bollerwagen' })).toBeVisible();
	await mama.getByLabel('Selbst dazuschreiben (mit Komma trennen)').fill('Fernglas, Ball');
	await mama.getByRole('button', { name: 'Dazu', exact: true }).click();
	await expect(mama.getByTestId('pack-item').filter({ hasText: 'Fernglas' })).toBeVisible();

	const boller = mama.getByTestId('pack-item').filter({ hasText: 'Bollerwagen' });
	await boller.getByRole('button', { name: 'Bollerwagen', exact: true }).click();
	await expect(boller.getByRole('button', { name: 'Bollerwagen', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(mama.getByTestId('pack-progress')).toContainText('1 von');
	await axe(mama);

	await mama.getByLabel('Notiz fürs nächste Mal').fill('Parkhaus B ist günstiger');
	await mama.getByRole('button', { name: 'Notiz speichern' }).click();
	await expect(mama.getByRole('status')).toContainText('Notiz gespeichert.');
	await mama.reload();
	await expect(mama.getByTestId('next-time-hint')).toContainText('Parkhaus B ist günstiger');

	// Zurück: alles wieder offen, Liste bleibt
	await mama.getByRole('button', { name: 'Zurück und fürs nächste Mal leeren' }).click();
	await expect(mama.getByRole('status')).toContainText('Alles wieder offen');
	await expect(mama.getByTestId('pack-progress')).toContainText('0 von');
});

test('Gutscheine: anlegen, einlösen, Sprache', async ({ browser }) => {
	await gotoReady(mama, '/app/more');
	await mama.getByRole('link', { name: /Gutscheine/ }).click();
	await expect(mama.getByRole('heading', { name: '🎟️ Gutscheine' })).toBeVisible();
	const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
	const inDays = (n: number) => {
		const d = new Date(`${today}T12:00:00Z`);
		d.setUTCDate(d.getUTCDate() + n);
		return d.toISOString().slice(0, 10);
	};
	await mama.getByLabel('Was', { exact: true }).fill('Kino');
	await mama.getByLabel('Von (optional)').fill('Oma');
	await mama.getByLabel('Gültig bis (optional)').fill(inDays(5));
	await mama.getByRole('button', { name: 'Gutschein speichern' }).click();
	await expect(mama.getByRole('status')).toContainText('Gutschein gespeichert.');
	await mama.getByLabel('Was', { exact: true }).fill('Eis');
	await mama.getByLabel('Von (optional)').fill('Opa');
	await mama.getByRole('button', { name: 'Gutschein speichern' }).click();
	const kino = mama.getByTestId('voucher').filter({ hasText: 'Kino von Oma' });
	await expect(kino).toContainText('noch 5 Tage');
	await expect(mama.getByTestId('voucher').first()).toContainText('Kino');
	await axe(mama);

	// Sprache am Tablet
	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	let r = await tablet.request.post('/kiosk/voice', {
		data: { text: 'Welche Gutscheine haben wir?' }
	});
	expect(((await r.json()) as { say: string }).say).toBe(
		'Offen sind: Kino von Oma (noch 5 Tage), Eis von Opa.'
	);
	r = await tablet.request.post('/kiosk/voice', {
		data: { text: 'Was müssen wir für den Ausflug einpacken?' }
	});
	const say = ((await r.json()) as { say: string }).say;
	expect(say).toContain('Für „Zoo Musterdorf“ fehlt noch:');
	expect(say).toContain('Letztes Mal notiert: Parkhaus B ist günstiger');
	await tablet.close();

	// Einlösen und wieder öffnen
	await gotoReady(mama, '/app/gutscheine');
	await kino.getByRole('button', { name: 'Eingelöst: Kino' }).click();
	await expect(mama.getByRole('status')).toContainText('Eingelöst');
	const done = mama.getByTestId('voucher-done').filter({ hasText: 'Kino von Oma' });
	await expect(done).toContainText('eingelöst');
	await done.getByRole('button', { name: 'Kino wieder öffnen' }).click();
	await expect(kino).toBeVisible();
});
