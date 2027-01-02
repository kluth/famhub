import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	MOCK_URL,
	TABLET,
	addChild,
	createFamily,
	enterPin,
	gotoReady,
	newPage,
	pairTablet,
	setOwnPin,
	gotoOpen
} from './helpers';
import { ANTHROPIC_KEY } from './mock-anthropic.mjs';

test.describe.configure({ mode: 'serial' });

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

const PAPA = {
	name: 'Papa Kurt',
	email: 'papa.regel@example.test',
	password: 'regeln-sind-da-1',
	family: 'Familie Regel'
};

const ASK = {
	intent: 'ask',
	speaker: null,
	member: null,
	day: null,
	page: null,
	meal_slot: null,
	waste_type: null,
	countdown: null,
	countdown_ref: null,
	chore_ids: [],
	items: [],
	list_id: null
};

let papa: Page;
let tablet: Page;
let familyId = '';
let mamaId = '';
let linaId = '';

type Reply = { say: string; understood: boolean };
async function say(text: string): Promise<Reply> {
	const res = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(res.status()).toBe(200);
	return (await res.json()) as Reply;
}
async function asked(): Promise<{ prompt: string }[]> {
	const res = await tablet.request.get(`${MOCK_URL}/mock/anthropic`);
	return ((await res.json()) as { asked: { prompt: string }[] }).asked;
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	await (await browser.newContext()).request.delete(`${MOCK_URL}/mock/anthropic`);
	papa = await createFamily(browser, PAPA);
	await setOwnPin(papa, PAPA.name, '2468');
	await addChild(papa, 'Lina');
	tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet, 'Küche');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	familyId = fam.id;
	const [lina] = await sql<{ id: string }[]>`
		select id from members where family_id = ${familyId} and display_name = 'Lina'`;
	linaId = lina.id;
	// Mama ohne eigenes Konto – nur, damit es einen zweiten Elternteil gibt
	const [mama] = await sql<{ id: string }[]>`
		insert into members (family_id, role, display_name, avatar, color)
		values (${familyId}, 'parent', 'Mama Uschi', '🦊', '#f59e0b')
		returning id`;
	mamaId = mama.id;
	await gotoOpen(papa, '/app/settings');
	const box = papa.getByTestId('voice-enabled');
	await box.check();
	await box.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	await expect(papa.getByText('Sprachsteuerung eingeschaltet.', { exact: false })).toBeVisible();
});

test.afterAll(async () => {
	await sql.end();
});

test('Regelbuch: Regel gilt, Widerspruch wartet auf den anderen Elternteil', async () => {
	await papa.goto('/app/regeln');
	await papa.getByLabel('Regel', { exact: true }).fill('Fernsehen höchstens 30 Minuten am Tag.');
	await papa.getByRole('button', { name: 'Regel speichern' }).click();
	await expect(papa.getByText('Regel gilt ab sofort.')).toBeVisible();
	const active = papa.getByTestId('rules-active');
	await expect(active.getByRole('heading', { name: 'Medien' })).toBeVisible();
	await expect(active.getByTestId('rule')).toContainText('Fernsehen höchstens 30 Minuten am Tag.');

	// Mama hat schon eine Süßes-Regel; Papa schreibt eine andere – die wartet auf Mama
	await sql`insert into family_rules (family_id, topic, text, author_id)
		values (${familyId}, 'suesses', 'Süßes nur am Wochenende.', ${mamaId})`;
	await papa.reload();
	await papa.getByLabel('Regel', { exact: true }).fill('Ein Eis am Tag ist okay.');
	await papa.getByLabel('Thema').selectOption({ label: 'Süßes' });
	await papa.getByRole('button', { name: 'Regel speichern' }).click();
	await expect(papa.getByText(/Widerspricht vielleicht „Süßes nur am Wochenende.“/)).toBeVisible();
	const proposal = papa.getByTestId('rule-proposal');
	await expect(proposal).toContainText('wartet auf Mama Uschi');
	await expect(proposal.getByTestId('rule-conflict')).toContainText('Süßes nur am Wochenende.');
	// Papa darf seinen eigenen Widerspruch nicht selbst bestätigen
	await expect(proposal.getByRole('button', { name: '👍 Passt' })).toHaveCount(0);
	await proposal.getByRole('button', { name: 'Ablehnen' }).click();
	await expect(papa.getByTestId('rule-proposal')).toHaveCount(0);
});

test('Per Sprache: Kind schlägt vor, Strichliste, Regeln vorlesen', async () => {
	await gotoReady(tablet, '/kiosk');
	await tablet.getByTestId('member-Lina').click();
	await expect(tablet.getByTestId('member-Lina')).toHaveAttribute('aria-pressed', 'true');
	expect((await say('Neue Regel: Am Samstag dürfen wir länger aufbleiben')).say).toBe(
		'Dein Vorschlag ist notiert. Mama und Papa schauen ihn sich an.'
	);
	expect((await say('Lina hatte ein Eis')).say).toBe(
		'Notiert: Lina, Eis. Diese Woche das erste Mal.'
	);
	expect((await say('Lina hat noch ein Eis gegessen')).say).toBe(
		'Notiert: Lina, Eis. Diese Woche 2 Mal.'
	);
	expect((await say('Welche Regeln gelten für Fernsehen?')).say).toBe(
		`Medien: Fernsehen höchstens 30 Minuten am Tag, sagt ${PAPA.name}.`
	);

	await papa.goto('/app/regeln');
	const proposal = papa.getByTestId('rule-proposal');
	await expect(proposal).toContainText('Am Samstag dürfen wir länger aufbleiben');
	await expect(proposal).toContainText('von Lina');
	await proposal.getByRole('button', { name: '👍 Passt' }).click();
	await expect(papa.getByText('Regel gilt jetzt.')).toBeVisible();
	await expect(papa.getByTestId('rules-active')).toContainText('Bettzeit');
	await expect(papa.getByTestId('tally')).toContainText('Eis: 2×');
});

test('Familienwissen: die freie Frage bekommt die Daten mit Quelle – nach Rechten gefiltert', async () => {
	// Daten, nach denen gefragt wird
	await sql`insert into pantry_items (family_id, name, quantity, expires_on)
		values (${familyId}, 'Mehl', '400 g', '2099-01-01')`;
	const [med] = await sql<{ id: string }[]>`
		insert into medications (family_id, member_id, name, dose, as_needed, start_on)
		values (${familyId}, ${linaId}, 'Fiebersaft', '5 ml', true, '2020-01-01') returning id`;
	await sql`insert into medication_doses (family_id, medication_id, day, time)
		values (${familyId}, ${med.id}, to_char(now(), 'YYYY-MM-DD'), to_char(now(), 'HH24:MI'))`;

	await gotoOpen(papa, '/app/settings');
	await papa.locator('#verstehen').getByTestId('ai-key').fill(ANTHROPIC_KEY);
	await papa.locator('#verstehen').getByRole('button', { name: 'Speichern' }).click();
	await expect(
		papa.getByText('Anthropic-Schlüssel geprüft und gespeichert.', { exact: false })
	).toBeVisible();
	await tablet.request.delete(`${MOCK_URL}/mock/anthropic`);

	// Lina ist angemeldet: Vorrat ja, Medizin nein
	await tablet.request.post(`${MOCK_URL}/mock/anthropic`, { data: ASK });
	await tablet.request.post(`${MOCK_URL}/mock/anthropic`, {
		data: { text: 'Laut Vorrat habt ihr noch 400 g Mehl.' }
	});
	expect((await say('Haben wir noch Mehl?')).say).toBe('Laut Vorrat habt ihr noch 400 g Mehl.');
	let prompt = (await asked()).at(-1)!.prompt;
	expect(prompt).toContain('<familie>');
	expect(prompt).toContain('## Vorrat (Quelle: Vorratsliste in FamHub');
	expect(prompt).toContain('- Mehl: 400 g, haltbar bis');
	expect(prompt).toContain(`Medien: „Fernsehen höchstens 30 Minuten am Tag.“ – ${PAPA.name}`);
	expect(prompt).toContain('Lina: Eis 2×');
	expect(prompt).not.toContain('Fiebersaft');
	expect(prompt).toContain('Wer fragt: Lina, ein Kind');

	// Papa meldet sich an: jetzt auch Medizin mit letzter Gabe
	await gotoReady(tablet, '/kiosk');
	await tablet.getByTestId(`member-${PAPA.name}`).click();
	await enterPin(tablet, '2468');
	await tablet.request.post(`${MOCK_URL}/mock/anthropic`, { data: ASK });
	await tablet.request.post(`${MOCK_URL}/mock/anthropic`, {
		data: { text: 'Bei Fieber, laut Medikamentenplan.' }
	});
	// „Wann hatte … zuletzt?“ beantwortet das Tablet selbst (dose.last) – hier eine freie Frage
	await say('Wofür ist Linas Fiebersaft?');
	prompt = (await asked()).at(-1)!.prompt;
	expect(prompt).toMatch(/Lina: Fiebersaft 5 ml bei Bedarf, zuletzt gegeben /);
	expect(prompt).toContain(`Wer fragt: ${PAPA.name} (erwachsen)`);
});
