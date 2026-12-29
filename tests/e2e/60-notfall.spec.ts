import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, newPage } from './helpers';

/**
 * Notfall-Betreuung (P16): Mama fragt Oma, Tante Uli und Herrn Berg gleichzeitig. Jeder hat einen
 * eigenen Link ohne Konto; die erste Zusage gewinnt, die anderen sehen „schon geregelt“. Auch
 * zwei Zusagen im selben Moment ergeben genau eine Betreuung.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Streik',
	email: 'mama.streik@example.test',
	password: 'kita-zu-wer-kann-helfen-3',
	family: 'Familie Streik'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let browserRef: Browser;
const links: Record<string, string> = {};

async function stranger() {
	return newPage(browserRef, { width: 390, height: 844 });
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	browserRef = browser;
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Mats');
	await addChild(mama, 'Lou');
	const [row] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	await sql`insert into health_contacts (family_id, kind, name, phone)
		values (${row.id}, 'family', 'Oma Gisela', '0171 2345678')`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Mama fragt drei Menschen auf einmal', async () => {
	await mama.goto('/app/more');
	await mama.getByRole('link', { name: /Notfall-Betreuung/ }).click();
	await expect(mama.getByRole('heading', { name: 'Notfall-Betreuung', level: 1 })).toBeVisible();
	await mama.getByLabel('Von').fill('14:00');
	await mama.getByLabel('Bis').fill('18:00');
	await mama.getByLabel("Worum geht's? (optional)").fill('Die Kita streikt.');
	await mama.getByLabel('Oma Gisela').check();
	await mama
		.getByLabel('Weitere (Name, Telefon – eine je Zeile)')
		.fill('Tante Uli, 0160 9876543\nHerr Berg');
	await mama.getByRole('button', { name: 'Anfrage erstellen' }).click();
	await expect(mama.getByRole('status')).toHaveText(
		'Anfrage erstellt – jetzt die Links verschicken.'
	);

	const request = mama.getByTestId('emergency-request');
	await expect(request).toContainText('⏳ Wartet auf Zusage · heute 14:00–18:00');
	const rows = request.getByTestId('emergency-recipient');
	await expect(rows).toHaveCount(3);
	for (const name of ['Oma Gisela', 'Tante Uli', 'Herr Berg']) {
		const row = rows.filter({ hasText: name });
		links[name] = (await row.getByTestId('emergency-link').getAttribute('href')) ?? '';
		expect(links[name]).toMatch(/^\/notfall\/[A-Za-z0-9_-]{20,40}$/);
	}
	const wa = await rows
		.filter({ hasText: 'Oma Gisela' })
		.getByRole('link', { name: /Per WhatsApp/ })
		.getAttribute('href');
	expect(wa).toMatch(/^https:\/\/wa\.me\/491712345678\?text=/);
	expect(decodeURIComponent(wa!.split('text=')[1])).toContain(
		'Kannst du heute von 14:00 bis 18:00 Uhr auf Mats und Lou aufpassen?'
	);
	expect((await new AxeBuilder({ page: mama }).analyze()).violations).toEqual([]);
});

test('Absage, Zusage, und wer zu spät kommt, sieht „schon geregelt“', async () => {
	const berg = await stranger();
	await berg.goto(links['Herr Berg']);
	await expect(berg.getByTestId('emergency-ask')).toContainText(
		'Familie Streik sucht heute von 14:00 bis 18:00 Uhr jemanden für Mats, Lou.'
	);
	expect((await new AxeBuilder({ page: berg }).analyze()).violations).toEqual([]);
	await berg.getByRole('button', { name: 'Leider nicht' }).click();
	await expect(berg.getByRole('status')).toHaveText('Danke für die Rückmeldung.');

	const uli = await stranger();
	await uli.goto(links['Tante Uli']);
	await uli.getByRole('button', { name: 'Ich kann' }).click();
	await expect(uli.getByRole('status')).toHaveText('Danke! Die Familie weiß Bescheid.');
	await expect(uli.getByTestId('emergency-state')).toHaveText('✅ Du übernimmst – danke!');

	const oma = await stranger();
	await oma.goto(links['Oma Gisela']);
	await expect(oma.getByTestId('emergency-state')).toHaveText('Schon geregelt – danke trotzdem!');
	await expect(oma.getByRole('button', { name: 'Ich kann' })).toHaveCount(0);

	await mama.reload();
	await expect(mama.getByTestId('emergency-request')).toContainText('✅ Tante Uli übernimmt');
	await mama.getByRole('button', { name: 'Erledigt – entfernen' }).click();
	await expect(mama.getByTestId('emergency-request')).toHaveCount(0);
	expect((await oma.request.get(links['Oma Gisela'])).status()).toBe(404);
});

test('Zwei Zusagen im selben Moment: genau eine gewinnt', async () => {
	await mama.getByLabel('Von').fill('08:00');
	await mama.getByLabel('Bis').fill('12:00');
	await mama
		.getByLabel('Weitere (Name, Telefon – eine je Zeile)')
		.fill('Nachbarin Eva\nNachbar Tom');
	await mama.getByRole('button', { name: 'Anfrage erstellen' }).click();
	const rows = mama.getByTestId('emergency-recipient');
	await expect(rows).toHaveCount(2);
	const [eva, tom] = await Promise.all([stranger(), stranger()]);
	await eva.goto((await rows.nth(0).getByTestId('emergency-link').getAttribute('href'))!);
	await tom.goto((await rows.nth(1).getByTestId('emergency-link').getAttribute('href'))!);
	await Promise.all([
		eva.getByRole('button', { name: 'Ich kann' }).click(),
		tom.getByRole('button', { name: 'Ich kann' }).click()
	]);
	const texts = await Promise.all(
		[eva, tom].map(async (p) => {
			await expect(p.getByRole('status')).toBeVisible();
			return p.getByRole('status').textContent();
		})
	);
	expect(texts.sort()).toEqual([
		'Danke – jemand anderes war schneller, es ist schon geregelt.',
		'Danke! Die Familie weiß Bescheid.'
	]);
	const yes = await sql<{ n: number }[]>`
		select count(*)::int as n from emergency_recipients r
		join emergency_requests q on q.id = r.request_id
		where r.answer = 'yes' and q.from_time = '08:00'`;
	expect(yes[0].n).toBe(1);
});
