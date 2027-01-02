import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, berlinTime, createFamily, MOCK_URL, newPage, gotoOpen } from './helpers';
import { ANTHROPIC_KEY } from './mock-anthropic.mjs';

/**
 * Klassenchat auswerten (P21): Text einfügen oder teilen → Vorschläge (Termin, Mitbringsel,
 * Geld, Einkauf, früher Schluss). Teilt ein Kind, entscheiden die Eltern. Vertrauliches bleibt
 * vor den Kindern verborgen, Zeitfenster zur Auswahl werden gegen den Kalender geprüft.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Chat',
	email: 'mama.chat@example.test',
	password: 'klassenchat-79',
	family: 'Familie Chat'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let lina: Page;
let familyId = '';
let linaId = '';
const iso = (offset: number) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offset * 86_400_000)
	);
const dm = (offset: number) => {
	const [, m, d] = iso(offset).split('-');
	return `${Number(d)}.${Number(m)}.`;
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
	await addChild(mama, 'Lina');
	const [row] = await sql<{ id: string; family_id: string }[]>`
		select m.id, m.family_id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family} and m.display_name = 'Lina'`;
	linaId = row.id;
	familyId = row.family_id;
	await sql`insert into shopping_lists (family_id, name, icon) values (${familyId}, 'Einkauf', '🛒')`;
	await mama.goto('/app/members');
	const phone = mama.getByTestId('child-phone').filter({ hasText: 'Lina' });
	await phone.getByRole('button', { name: 'QR-Code fürs Handy von Lina' }).click();
	const url = await phone.getByTestId('child-qr').getByTestId('invite-url').inputValue();
	lina = await newPage(browser);
	await lina.goto(url);
	await expect(lina).toHaveURL(/\/app$/);
});

test.afterAll(async ({ browser }) => {
	await (await browser.newContext()).request.delete(`${MOCK_URL}/mock/anthropic`);
	await sql.end();
});

test('Chat einfügen: Wandertag, Mitbringsel, Geld, Einkauf – ohne KI', async () => {
	await mama.goto('/app/letters');
	await mama
		.getByLabel('Chat-Text')
		.fill(
			[
				`Frau Klein: Am ${dm(4)} ist Wandertag. Bitte Rucksack und Regenjacke mitgeben!`,
				'Frau Klein: Außerdem bitte 5 € für den Eintritt mitgeben.',
				`Tom: Bitte 12 € für die Klassenkasse überweisen bis ${dm(10)}`,
				'Frau Klein: Für Kunst bitte 2 Hefte A4 und einen Klebestift kaufen.'
			].join('\n')
		);
	await mama.getByRole('button', { name: 'Auswerten' }).click();
	await expect(mama).toHaveURL(/\/app\/letters\/[0-9a-f-]{36}$/);
	await expect(mama.getByRole('heading', { name: 'Aus dem Klassenchat' })).toBeVisible();
	const proposals = mama.getByTestId('letter-proposal');
	await expect(proposals).toHaveCount(7);
	await expect(mama.getByLabel('Was kaufen?').first()).toHaveValue('2 Hefte A4');
	await axe(mama);
	await mama.getByTestId('letter-apply').click();
	await expect(mama.getByTestId('letter-applied')).toHaveText(
		'Übernommen: 1 Termin, 3 Mitbringsel, 1 Rechnung (Haushaltsbuch), 2 auf die Einkaufsliste.'
	);
	const items = await sql<{ name: string }[]>`select i.name from shopping_items i
		join shopping_lists l on l.id = i.list_id where l.family_id = ${familyId} order by i.name`;
	expect(items.map((i) => i.name).join(' | ')).toMatch(/Hefte.*\|.*Klebestift/);
	await mama.goto('/app/letters');
	await expect(mama.getByTestId('letter-scan').first()).toContainText('💬 Aus dem Klassenchat');
});

test('Lina teilt Läuse-Info: nur die Eltern sehen sie, der Termin ist vor Lina verborgen', async () => {
	const text = `Die Klasse hat Läuse. Elternabend am ${dm(6)} um 19:30 Uhr.`;
	await lina.goto(`/app/share?text=${encodeURIComponent(text)}`);
	const card = lina.getByTestId('share-analyze');
	await expect(card).toBeVisible();
	await card.getByRole('button', { name: 'Auswerten' }).click();
	await expect(lina.getByTestId('share-sent')).toBeVisible();
	await axe(lina);

	const [scan] = await sql<{ id: string; sensitive: boolean; created_by: string }[]>`
		select id, sensitive, created_by from letter_scans where family_id = ${familyId}
		and source = 'chat' order by created_at desc limit 1`;
	expect(scan).toMatchObject({ sensitive: true, created_by: linaId });
	// Kinder können Briefe nicht öffnen
	const res = await lina.request.get(`/app/letters/${scan.id}`, { maxRedirects: 0 });
	expect(res.status()).not.toBe(200);

	await mama.goto('/app/letters');
	await expect(mama.getByTestId('letter-scan').first()).toContainText('🔒');
	await mama.getByTestId('letter-scan').first().click();
	await expect(mama.getByTestId('letter-sensitive')).toBeVisible();
	await mama.getByTestId('letter-apply').click();
	await expect(mama.getByTestId('letter-applied')).toContainText('1 Termin');
	const [event] = await sql<{ hidden_from: string[] }[]>`
		select hidden_from from events where family_id = ${familyId} and title = 'Elternabend'`;
	expect(event.hidden_from).toEqual([linaId]);
});

test('Elterngespräch: Zeitfenster gegen den Kalender geprüft (mit KI)', async () => {
	await gotoOpen(mama, '/app/settings');
	const section = mama.locator('#verstehen');
	await section.getByTestId('ai-key').fill(ANTHROPIC_KEY);
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('Anthropic-Schlüssel geprüft', { exact: false })).toBeVisible();

	// Am ersten Termin ist schon etwas im Kalender
	await mama.goto('/app/calendar');
	const [cal] = await sql<{ id: string }[]>`
		select id from calendars where family_id = ${familyId} limit 1`;
	const tomorrow = new Date(berlinTime('16:00').getTime() + 86_400_000);
	await sql`insert into events (family_id, calendar_id, title, start_at, end_at)
		values (${familyId}, ${cal.id}, 'Zahnarzt', ${tomorrow}, ${new Date(tomorrow.getTime() + 3_600_000)})`;
	await mama.request.post(`${MOCK_URL}/mock/anthropic`, {
		data: {
			readable: true,
			title: 'Elterngespräche',
			summary: 'Bitte einen Termin für das Elterngespräch wählen.',
			sensitive: false,
			events: [],
			items: [],
			deadlines: [],
			specials: [],
			bills: [],
			shopping: [],
			choices: [
				{ title: 'Elterngespräch', date: iso(1), start: '16:15', end: '16:30', child: 'Lina' },
				{ title: 'Elterngespräch', date: iso(2), start: '17:00', end: '17:15', child: 'Lina' }
			]
		}
	});
	await mama.goto('/app/letters');
	await mama.getByLabel('Chat-Text').fill('Liebe Eltern, bitte tragt euch für ein Gespräch ein.');
	await mama.getByRole('button', { name: 'Auswerten' }).click();
	const fits = mama.getByTestId('choice-fit');
	await expect(fits).toHaveCount(2);
	await expect(fits.first()).toContainText('Überschneidung mit „Zahnarzt“');
	await expect(fits.last()).toContainText('✓ Passt');
	// Nur das passende ist vorgewählt
	await expect(mama.getByTestId('letter-apply')).toHaveText('Angehakte übernehmen (1)');
	await axe(mama);
	await mama.getByTestId('letter-apply').click();
	await expect(mama.getByTestId('letter-applied')).toHaveText('Übernommen: 1 Termin.');
});
