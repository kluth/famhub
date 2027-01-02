import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import postgres from 'postgres';
import {
	MOCK_URL,
	TABLET,
	createFamily,
	gotoReady,
	newPage,
	pairTablet,
	setOwnPin,
	gotoOpen
} from './helpers';
import { ANTHROPIC_KEY } from './mock-anthropic.mjs';

/**
 * Haushaltsbuch (P9): Ausgaben per Hand und per Sprache, Monatsbudget, Rechnungen mit Frist und
 * „bezahlt“ per Daumen, Rechnung aus dem Brief-Scanner, Geräte-Akte mit Garantie-Frist.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Kasse',
	email: 'mama.kasse@example.test',
	password: 'haushalt-buch-pruefen-3',
	family: 'Familie Kasse'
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

let mama: Page;
let tablet: Page;
let familyId = '';
let mamaId = '';

const send = async (text: string, pending?: unknown) => {
	const r = await tablet.request.post('/kiosk/voice', { data: { text, pending } });
	expect(r.status()).toBe(200);
	return (await r.json()) as { say: string; pending?: unknown };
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

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	await (await browser.newContext()).request.delete(`${MOCK_URL}/mock/anthropic`);
	mama = await createFamily(browser, MAMA);
	await setOwnPin(mama, MAMA.name, '4711');
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const rows = await sql<{ id: string; family_id: string }[]>`
		select m.id, m.family_id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family} and m.display_name = ${MAMA.name}`;
	familyId = rows[0].family_id;
	mamaId = rows[0].id;
	await sql`update families set voice_enabled = true where id = ${familyId}`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Budget festlegen und Ausgabe eintragen – Kategorie wird geraten', async () => {
	await mama.goto('/app/more');
	await mama.getByRole('link', { name: /^Haushaltsbuch/ }).click();
	await expect(mama).toHaveURL(/\/app\/haushalt$/);
	const summary = mama.getByTestId('money-summary');
	await summary.getByText('Monatsbudget festlegen').click();
	await mama.getByLabel('Budget pro Monat in Euro (leer = keins)').fill('500');
	await summary.getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('Budget gespeichert.')).toBeVisible();

	await mama.getByLabel('Wo?').fill('Rewe');
	await mama.getByLabel('Betrag').first().fill('34,20');
	await mama.getByRole('button', { name: 'Eintragen' }).first().click();
	await expect(mama.getByText('Ausgabe eingetragen.')).toBeVisible();
	await expect(mama.getByTestId('money-total')).toHaveText(/34,20\s€/);
	await expect(mama.getByTestId('money-left')).toContainText(/Noch 465,80\s€ von 500,00\s€ übrig/);
	await expect(mama.getByTestId('expense')).toContainText('Lebensmittel');
	await axe(mama);
});

test('Per Sprache: nur Eltern, „dm 12,50“ eintragen, Budget fragen, zurücknehmen', async () => {
	// Ohne Anmeldung: kein Geld am Tablet
	expect((await send('Wie viel haben wir diesen Monat ausgegeben?')).say).toBe(
		'Ums Haushaltsbuch kümmern sich Mama oder Papa – bitte kurz anmelden.'
	);
	const login = await tablet.request.post('/kiosk/session', {
		data: { memberId: mamaId, pin: '4711' }
	});
	expect(login.status()).toBe(200);
	expect((await send('dm 12,50')).say).toBe(
		'Notiert: 12,50 Euro bei Dm. Vom Budget sind noch 453,30 Euro übrig.'
	);
	expect((await send('Wie viel haben wir diesen Monat ausgegeben?')).say).toMatch(
		/^Diesen Monat habt ihr 46,70 Euro ausgegeben, davon 34,20 Euro für Lebensmittel\. Vom Budget sind noch 453,30 Euro übrig/
	);
	await send('Zurück');
	const left = await sql`select 1 from expenses where family_id = ${familyId} and store = 'Dm'`;
	expect(left).toHaveLength(0);
	await gotoReady(mama, '/app/haushalt');
	await expect(mama.getByTestId('expense')).toHaveCount(1);
});

test('Rechnung: Frist entsteht, per Sprache bezahlt – landet im Haushaltsbuch', async () => {
	const bills = mama.getByTestId('bills');
	await bills.getByText('Rechnung eintragen').click();
	await bills.getByLabel('Von wem?').fill('Stadtwerke');
	await bills.getByLabel('Betrag').fill('89');
	await bills.getByLabel('Fällig am').fill(plus(10));
	await bills.getByRole('button', { name: 'Eintragen' }).click();
	await expect(
		mama.getByText('Rechnung eingetragen – die Fälligkeit steht bei den Fristen.')
	).toBeVisible();
	await expect(bills.getByTestId('bill')).toContainText('Stadtwerke');
	const [deadline] = await sql<{ due: string; done_at: Date | null }[]>`
		select due, done_at from deadlines where family_id = ${familyId}
		and title = 'Rechnung Stadtwerke bezahlen'`;
	expect(deadline.due).toBe(plus(10));

	expect((await send('Welche Rechnungen sind offen?')).say).toMatch(
		/^Offen ist eine Rechnung: Stadtwerke über 89 Euro, fällig am \d+\. \p{L}+\.$/u
	);
	const ask = await send('Die Stadtwerke-Rechnung ist bezahlt');
	expect(ask.say).toBe(
		'Die Rechnung von Stadtwerke über 89 Euro als bezahlt eintragen? Daumen hoch reicht.'
	);
	expect(ask.pending).toEqual({ need: 'confirm', action: 'bill' });
	expect((await send('Ja', ask.pending)).say).toBe(
		'Erledigt: Stadtwerke ist bezahlt und steht im Haushaltsbuch. Diesen Monat sind es damit 123,20 Euro.'
	);
	const [done] = await sql<{ done_at: Date | null }[]>`
		select done_at from deadlines where family_id = ${familyId}
		and title = 'Rechnung Stadtwerke bezahlen'`;
	expect(done.done_at).not.toBeNull();
	await gotoReady(mama, '/app/haushalt');
	await expect(mama.getByTestId('bill')).toHaveCount(0);
	await mama.getByText('Bezahlt (1)').click();
	await expect(mama.getByTestId('bill-paid')).toContainText(`Stadtwerke · ${MAMA.name}`);
	await expect(mama.getByTestId('money-category').filter({ hasText: 'Rechnungen' })).toContainText(
		/89,00\s€/
	);
});

test('Brief-Scanner schlägt Rechnungen vor – Betrag lässt sich korrigieren', async () => {
	await gotoOpen(mama, '/app/settings');
	const section = mama.locator('#verstehen');
	await section.getByTestId('ai-key').fill(ANTHROPIC_KEY);
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(
		mama.getByText('Anthropic-Schlüssel geprüft und gespeichert.', { exact: false })
	).toBeVisible();
	await mama.request.post(`${MOCK_URL}/mock/anthropic`, {
		data: {
			readable: true,
			title: 'Beitragsbescheid',
			summary: 'Kita-Beitrag für Januar.',
			events: [],
			items: [],
			deadlines: [],
			specials: [],
			bills: [{ payee: 'Kita Sonnenschein', amount: 210, due: plus(14) }]
		}
	});
	await gotoReady(mama, '/app/letters');
	await mama.getByTestId('letter-file').setInputFiles('tests/e2e/fixtures/foto-wald.jpg');
	await mama.getByRole('button', { name: 'Brief lesen' }).click();
	await expect(mama.getByRole('heading', { name: 'Beitragsbescheid' })).toBeVisible();
	await expect(mama.getByTestId('letter-proposal')).toHaveCount(1);
	await expect(mama.getByLabel('An wen?')).toHaveValue('Kita Sonnenschein');
	await expect(mama.getByLabel('Betrag in Euro')).toHaveValue('210,00');
	await mama.getByLabel('Betrag in Euro').fill('205,50');
	await axe(mama);
	await mama.getByTestId('letter-apply').click();
	await expect(mama.getByTestId('letter-applied')).toHaveText(
		'Übernommen: 1 Rechnung (Haushaltsbuch).'
	);
	await gotoReady(mama, '/app/haushalt');
	await expect(mama.getByTestId('bill')).toContainText('Kita Sonnenschein');
	await expect(mama.getByTestId('bill')).toContainText(/205,50\s€/);
});

test('Geräte-Akte: Garantie wird zur Frist, das Familienwissen kennt das Modell', async () => {
	const box = mama.getByTestId('appliances');
	await box.getByText('Gerät eintragen').click();
	await box.getByLabel('Gerät').fill('Spülmaschine');
	await box.getByLabel('Modell').fill('Bosch SMS4HVI33E');
	await box.getByLabel('Garantie bis').fill(plus(200));
	await box.getByLabel('Kundendienst').fill('0800 1234567');
	await box.getByRole('button', { name: 'Eintragen' }).click();
	await expect(box.getByTestId('appliance')).toContainText('Spülmaschine · Bosch SMS4HVI33E');
	await expect(box.getByTestId('appliance')).toContainText('0800 1234567');
	const [d] = await sql<{ due: string }[]>`
		select due from deadlines where family_id = ${familyId}
		and title = 'Garantie Spülmaschine endet'`;
	expect(d.due).toBe(plus(200));
	await axe(mama);

	// Garantie entfernt → Frist weg
	await box.getByTestId('appliance').getByText('Ändern').click();
	await box.getByTestId('appliance').getByLabel('Garantie bis').fill('');
	await box.getByTestId('appliance').getByRole('button', { name: 'Speichern' }).click();
	await expect(box.getByTestId('appliance-info')).toHaveText('0800 1234567');
	const gone = await sql`select 1 from deadlines where family_id = ${familyId}
		and title = 'Garantie Spülmaschine endet'`;
	expect(gone).toHaveLength(0);
});
