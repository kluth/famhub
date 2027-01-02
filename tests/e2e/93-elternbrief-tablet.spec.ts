import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { ANTHROPIC_KEY } from './mock-anthropic.mjs';
import {
	addChild,
	createFamily,
	gotoReady,
	MOCK_URL,
	newPage,
	pairTablet,
	TABLET,
	gotoOpen
} from './helpers';

/**
 * P13: Elternbrief am Tablet fotografieren, Ausweichtermin ersetzt den alten Termin, Geld
 * mitgeben landet auf der Mitbringliste, Briefe sind durchsuchbar (App und Sprache).
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.brief@example.test',
	password: 'elternbrief-93-tablet',
	family: 'Familie Ranzenpost'
};
const TZ = 'Europe/Berlin';
const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
function plus(n: number) {
	const d = new Date(`${today}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

test('Brief am Tablet: Ausweichtermin, Geld mitgeben, Suche', async ({ browser }) => {
	test.setTimeout(120_000);
	const mama = await createFamily(browser, MAMA);
	await sql`update families set voice_enabled = true where name = ${MAMA.family}`;
	await addChild(mama, 'Ben');
	const mock = (await browser.newContext()).request;
	await mock.delete(`${MOCK_URL}/mock/anthropic`);
	await gotoOpen(mama, '/app/settings');
	const section = mama.locator('#verstehen');
	await section.getByTestId('ai-key').fill(ANTHROPIC_KEY);
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(
		mama.getByText('Anthropic-Schlüssel geprüft und gespeichert.', { exact: false })
	).toBeVisible();

	// Im Kalender steht schon das Sportfest
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	await mama.goto('/app/calendar');
	const [cal] = await sql<{ id: string }[]>`
		select id from calendars where family_id = ${fam.id} and writable limit 1`;
	const old = new Date(`${plus(5)}T08:00:00Z`);
	await sql`insert into events (family_id, calendar_id, title, start_at, end_at)
		values (${fam.id}, ${cal.id}, 'Sportfest Grundschule', ${old}, ${new Date(old.getTime() + 3 * 3_600_000)})`;

	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const r = await tablet.request.post('/kiosk/voice', {
		data: { text: 'Ich hab einen Elternbrief' }
	});
	expect(((await r.json()) as { navigate?: string }).navigate).toBe('/kiosk/brief');

	await gotoReady(tablet, '/kiosk/school');
	await tablet.getByTestId('to-letter').click();
	await expect(tablet.getByRole('heading', { name: '📄 Elternbrief' })).toBeVisible();
	await axe(tablet);

	await mock.post(`${MOCK_URL}/mock/anthropic`, {
		data: {
			readable: true,
			title: 'Sportfest verschoben',
			summary: 'Das Sportfest wird wegen Regen verschoben. Bitte 3 € für Getränke mitgeben.',
			sensitive: false,
			moved: [
				{
					title: 'Sportfest',
					from: plus(5),
					date: plus(8),
					start: '09:00',
					end: '12:00',
					child: null
				}
			],
			money: [{ purpose: 'Getränke Sportfest', amount: 3, date: plus(8), child: 'Ben' }],
			deadlines: [{ title: 'Abschnitt unterschreiben', date: plus(2), child: 'Ben' }]
		}
	});
	await tablet.getByTestId('letter-photo').setInputFiles('tests/e2e/fixtures/foto-wald.jpg');
	await expect(tablet.getByTestId('letter-pages')).toHaveText('1 Seite fotografiert');
	await tablet.getByTestId('letter-send').click();
	const read = tablet.getByTestId('letter-read');
	await expect(read).toContainText('Sportfest verschoben');
	await expect(read).toContainText('3 Vorschläge');
	await axe(tablet);

	// Suche in der App
	await gotoReady(mama, '/app/letters');
	await mama.getByLabel('In Briefen suchen').fill('Regen');
	await mama.getByRole('button', { name: 'Suchen' }).click();
	await expect(mama.getByTestId('letter-hit')).toContainText('wegen Regen');
	await mama.getByLabel('In Briefen suchen').fill('Zirkus');
	await mama.getByRole('button', { name: 'Suchen' }).click();
	await expect(mama.getByTestId('letter-none')).toBeVisible();
	await axe(mama);

	await gotoReady(mama, '/app/letters');
	await mama.getByTestId('letter-scan').first().click();
	await expect(mama.getByRole('heading', { name: 'Sportfest verschoben' })).toBeVisible();
	await expect(mama.getByTestId('moved-replace')).toContainText('„Sportfest Grundschule“');
	await expect(mama.getByLabel('Betrag in Euro')).toHaveValue('3,00');
	await axe(mama);
	await mama.getByTestId('letter-apply').click();
	await expect(mama.getByTestId('letter-applied')).toHaveText(
		'Übernommen: 1 Termin, 1 Mitbringsel, 1 Frist.'
	);

	// Der alte Termin liegt im Papierkorb, der neue steht am Ausweichtag
	const titles = await sql<{ title: string; day: string }[]>`
		select title, to_char(start_at at time zone ${TZ}, 'YYYY-MM-DD') as day
		from events where family_id = ${fam.id} order by title`;
	expect(titles).toEqual([{ title: 'Sportfest', day: plus(8) }]);
	const trash = await sql<{ title: string }[]>`
		select title from event_trash where family_id = ${fam.id}`;
	expect(trash.map((t) => t.title)).toEqual(['Sportfest Grundschule']);
	const pack = await sql<{ item: string; icon: string }[]>`
		select item, icon from pack_items where family_id = ${fam.id}`;
	expect(pack).toEqual([{ item: '3 € für Getränke Sportfest (passend)', icon: '💶' }]);

	// Per Sprache nachsehen
	const s = await tablet.request.post('/kiosk/voice', {
		data: { text: 'Was stand im Elternbrief zum Sportfest?' }
	});
	expect(((await s.json()) as { say: string }).say).toMatch(
		/^Im Brief „Sportfest verschoben“ vom .+: Das Sportfest wird wegen Regen verschoben\./
	);
});
