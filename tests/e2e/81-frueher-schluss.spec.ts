import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	addChild,
	createFamily,
	gotoReady,
	newPage,
	pairTablet,
	TABLET,
	gotoOpen
} from './helpers';

/**
 * P21c (Teil 1): Ferienprogramm wie ein Schultag (Zeiten → Bringen & Abholen), früher Schluss
 * per Sprache (Abholen umgelegt, wer frei ist) und Mitbringsel mit Vorlauf (Einkaufsliste).
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.schluss@example.test',
	password: 'frueher-81',
	family: 'Familie Schluss'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let tablet: Page;
let familyId = '';
const ids: Record<string, string> = {};
const berlinDay = (offset: number) =>
	new Date(Date.now() + offset * 86_400_000).toLocaleDateString('sv-SE', {
		timeZone: 'Europe/Berlin'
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

const say = async (text: string) => {
	const r = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(r.status()).toBe(200);
	return ((await r.json()) as { say: string }).say;
};

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Ben');
	const rows = await sql<{ id: string; display_name: string; family_id: string }[]>`
		select m.id, m.display_name, m.family_id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family}`;
	for (const r of rows) ids[r.display_name] = r.id;
	familyId = rows[0].family_id;
	await sql`update families set voice_enabled = true, state = 'SL' where id = ${familyId}`;
	await sql`insert into school_holidays (state, name, start, "end")
		values ('SL', 'Testferien SL', ${berlinDay(3)}, ${berlinDay(9)}) on conflict do nothing`;
	await sql`insert into members (family_id, display_name, role, avatar, color)
		values (${familyId}, 'Papa', 'parent', '🧔', '#2563eb')`;
	const [papa] = await sql<{ id: string }[]>`
		select id from members where family_id = ${familyId} and display_name = 'Papa'`;
	ids.Papa = papa.id;
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
});

test.afterAll(async () => {
	await sql`delete from school_holidays where name = 'Testferien SL'`;
	await sql.end();
});

test('Ferienprogramm mit Zeiten steht bei Bringen & Abholen', async () => {
	await gotoReady(mama, '/app/care');
	// Erster Werktag der Ferien (Neujahr und Wochenenden fallen weg)
	const first = (await mama.getByTestId('care-day').first().getAttribute('data-day')) ?? '';
	const cell = mama
		.locator(`[data-testid="care-day"][data-day="${first}"]`)
		.getByTestId('care-cell')
		.first();
	await cell.getByRole('combobox').selectOption({ label: 'Ferienprogramm/Hort' });
	await expect(cell).toHaveAttribute('data-status', 'set');

	const camp = mama.getByTestId('care-camp');
	await expect(camp).toContainText('Ben');
	await camp.getByLabel('Hinbringen um').fill('08:30');
	await camp.getByLabel('Abholen um').fill('15:00');
	await camp.getByRole('button', { name: 'Zeiten übernehmen' }).click();
	await expect(camp.getByText('Zeiten für 1 Tag übernommen', { exact: false })).toBeVisible();
	await axe(mama);

	await gotoReady(mama, '/app/escort');
	const entries = mama.getByTestId('escort-entry').filter({ hasText: 'Ferienprogramm' });
	await expect(entries.filter({ hasText: 'Ben bringen · 08:30' })).toHaveCount(1);
	await expect(entries.filter({ hasText: 'Ben abholen · 15:00' })).toHaveCount(1);
	await expect(entries.first().getByTestId('escort-who')).toContainText('Niemand');

	// Wieder raus aus dem Programm: die Einträge verschwinden
	await gotoReady(mama, '/app/care');
	await cell.getByRole('combobox').selectOption({ label: '– offen –' });
	await expect(cell).toHaveAttribute('data-status', 'open');
	await gotoReady(mama, '/app/escort');
	await expect(mama.getByTestId('escort-entry').filter({ hasText: 'Ferienprogramm' })).toHaveCount(
		0
	);
});

test('Früher Schluss per Sprache: Abholen umgelegt, wer frei ist', async () => {
	// Papa hat morgen von 11 bis 13 Uhr einen Termin
	await gotoReady(mama, '/app/calendar'); // legt den Familienkalender an
	const [cal] = await sql<{ id: string }[]>`
		select id from calendars where family_id = ${familyId} order by is_default desc limit 1`;
	const tomorrow = berlinDay(1);
	const start = new Date(`${tomorrow}T11:00:00+01:00`);
	await sql`insert into events (family_id, calendar_id, title, start_at, end_at, member_ids)
		values (${familyId}, ${cal.id}, 'Zahnarzt', ${start}, ${new Date(start.getTime() + 7_200_000)},
			${[ids.Papa]})`;

	const reply = await say('Ich bin Mama. Ben hat morgen schon um halb zwölf aus');
	expect(reply).toContain('Ben hat morgen schon um 11:30 Schluss');
	expect(reply).toContain('Frei wäre Mama.');
	const [row] = await sql<{ status: string; time: string; note: string }[]>`
		select status, time, note from escort_changes
		where member_id = ${ids.Ben} and day = ${tomorrow} and kind = 'pick'`;
	expect(row).toEqual({ status: 'open', time: '11:30', note: 'Früher Schluss' });

	await gotoReady(mama, '/app/escort');
	const entry = mama
		.getByTestId('escort-entry')
		.filter({ hasText: 'Ben abholen · 11:30 · Früher Schluss' });
	await expect(entry).toHaveCount(1);
	await entry.getByRole('button', { name: /Ich übernehme/ }).click();
	await expect(entry.getByTestId('escort-who')).toContainText('Mama');
});

test('Mitbringsel mit Vorlauf: besorgen → Einkaufsliste, backen → Hinweis', async () => {
	await gotoOpen(mama, '/app/morning');
	const add = async (item: string) => {
		await mama.getByRole('button', { name: 'Neuer Eintrag' }).click();
		await mama.getByLabel('Was mitnehmen?').fill(item);
		await mama.getByLabel('Für wen?').selectOption({ label: 'Ben' });
		await mama.getByRole('button', { name: 'Nur an einem Tag' }).click();
		await mama.getByLabel('Am', { exact: true }).fill(berlinDay(2));
		await mama.getByRole('button', { name: 'Hinzufügen' }).click();
		await expect(mama.getByTestId('pack-item').filter({ hasText: item })).toBeVisible();
	};
	await add('Kostüm für Fasching');
	await add('Kuchen fürs Sommerfest');
	await expect(
		mama.getByTestId('pack-item').filter({ hasText: 'Kostüm' }).getByTestId('pack-prep')
	).toContainText('vorher besorgen');
	await expect(
		mama.getByTestId('pack-item').filter({ hasText: 'Kuchen' }).getByTestId('pack-prep')
	).toContainText('am Vortag backen');
	await axe(mama);

	const items = await sql<{ name: string }[]>`
		select i.name from shopping_items i join shopping_lists l on l.id = i.list_id
		where l.family_id = ${familyId}`;
	expect(items.map((i) => i.name).join(' ')).toMatch(/Kostüm/);
	expect(items.map((i) => i.name).join(' ')).not.toMatch(/Kuchen/);
});
