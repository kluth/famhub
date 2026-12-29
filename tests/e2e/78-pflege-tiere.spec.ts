import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, berlinTime, createFamily, newPage, pairTablet, TABLET } from './helpers';

/**
 * Angehörige pflegen und Haustiere (P20c): Oma mit Fahrdienst, Frist und Pflegetagebuch,
 * Warnung in der Krank-Hilfe, wenn Oma gefährdet ist, und Bello mit Tagesablauf am Tablet,
 * per Sprache und Tiersitter-Zettel.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Pflege',
	email: 'mama.pflege@example.test',
	password: 'pflege-tiere-78',
	family: 'Familie Pflege'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let tablet: Page;
let familyId = '';
const ids: Record<string, string> = {};
const day = (offset = 0) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offset * 86_400_000)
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
	await sql`update families set voice_enabled = true where id = ${familyId}`;
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
});

test.afterAll(async () => {
	await sql.end();
});

test('Oma pflegen: Fahrdienst, Frist, Pflegetagebuch', async () => {
	await mama.goto('/app/health');
	await mama.getByRole('link', { name: /Angehörige pflegen/ }).click();
	await expect(mama.getByRole('heading', { name: 'Angehörige pflegen', level: 1 })).toBeVisible();
	await mama.getByLabel('Name').fill('Oma Erna');
	await mama.getByLabel('Pflegegrad').selectOption('2');
	await mama.getByRole('button', { name: 'Eintragen' }).click();
	await expect(mama.getByText('Oma Erna eingetragen.')).toBeVisible();
	const oma = mama.getByTestId('relative-Oma Erna');
	await expect(oma).toContainText('Pflegegrad 2');
	await expect(oma).toContainText('gefährdet');

	// Fahrt morgen, noch ohne Fahrer – dann „Ich fahre“
	await oma.getByText('🚗 Fahrt eintragen').click();
	await oma.getByLabel('Wohin?').fill('Hausarzt Dr. Meier');
	await oma.getByLabel('Tag').first().fill(day(1));
	await oma.getByLabel('Uhrzeit').fill('09:30');
	await oma.getByRole('button', { name: 'Fahrt eintragen' }).click();
	await expect(oma.getByText(/Fahrt eingetragen/)).toBeVisible();
	const ride = oma.getByTestId('care-upcoming').filter({ hasText: 'Hausarzt' });
	await expect(ride).toContainText('Wer fährt? Noch niemand');
	await ride.getByRole('button', { name: 'Ich fahre' }).click();
	await expect(ride).toContainText(`${MAMA.name} fährt`);

	// Frist aus der Vorlage
	await oma.getByText('📌 Frist eintragen').click();
	await oma.getByLabel('Was?').fill('Verhinderungspflege beantragen');
	await oma.getByLabel('Bis wann?').fill(day(7));
	await oma.getByRole('button', { name: 'Frist eintragen' }).click();
	await expect(
		oma.getByTestId('care-upcoming').filter({ hasText: 'Verhinderungspflege' })
	).toBeVisible();

	// Pflegetagebuch
	await oma.getByText('📓 Ins Pflegetagebuch').click();
	await oma.getByLabel('Was wurde gemacht?').fill('Beim Duschen geholfen');
	await oma.getByLabel('Minuten').fill('30');
	await oma.getByRole('button', { name: 'Eintragen', exact: true }).first().click();
	await expect(oma.getByTestId('diary')).toContainText('Beim Duschen geholfen (30 Min.)');
	await axe(mama);
	await oma.getByRole('link', { name: 'Ganzes Pflegetagebuch als Text' }).click();
	await expect(mama.getByTestId('diary-text')).toContainText('Zusammen 30 Minuten an 1 Tag.');
});

test('Ben krank: Hinweis, dass Oma gefährdet ist', async () => {
	await mama.goto('/app/calendar');
	const [cal] = await sql<{ id: string }[]>`
		select id from calendars where family_id = ${familyId} limit 1`;
	await sql`insert into events (family_id, calendar_id, title, start_at, end_at)
		values (${familyId}, ${cal.id}, 'Kaffee bei Oma Erna', ${berlinTime('23:00')}, ${berlinTime('23:30')})`;
	await mama.goto('/app/escort');
	const absences = mama.getByTestId('escort-absences');
	await absences.getByLabel('Wer fällt aus?').selectOption({ label: 'Ben' });
	await absences.getByLabel('Grund').selectOption('sick');
	await absences.getByRole('button', { name: 'Eintragen' }).click();
	const warn = mama.getByTestId('sick-current').getByTestId('vulnerable');
	await expect(warn).toContainText('Oma Erna ist gefährdet');
	await expect(warn).toContainText('„Kaffee bei Oma Erna“');
	await expect(warn).toContainText('solange Ben krank ist');
});

test('Haustier: Tagesablauf am Tablet und per Sprache, Vorsorge, Tiersitter-Zettel', async () => {
	await mama.goto('/app/more');
	await mama.getByRole('link', { name: /Haustiere/ }).click();
	await expect(mama.getByRole('heading', { name: 'Haustiere', level: 1 })).toBeVisible();
	await mama.getByLabel('Name').fill('Bello');
	await mama.getByLabel('Tierart').selectOption('hund');
	await mama.getByLabel('Tierarzt (optional)', { exact: true }).fill('Tierarztpraxis Wuff');
	await mama.getByRole('button', { name: 'Tier eintragen' }).click();
	await expect(mama.getByText(/Bello ist dabei/)).toBeVisible();
	const bello = mama.getByTestId('pet-Bello');
	await expect(bello.getByTestId('slot')).toHaveCount(5);
	await expect(bello.getByTestId('pet-care').first()).toContainText('Impfung');
	await axe(mama);

	// Am Tablet abhaken (ohne Anmeldung erlaubt)
	await tablet.goto('/kiosk/tiere');
	const card = tablet.getByTestId('kiosk-pet');
	await card.getByRole('button', { name: /07:00 Gassi/ }).click();
	await expect(card.getByRole('button', { name: /07:00 Gassi/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);

	// Per Sprache: abhaken und nachfragen
	expect(await say('Bello ist gefüttert')).toMatch(/Bello: Füttern \(\d\d:\d\d\) ist abgehakt/);
	expect(await say('Hat jemand Bello gefüttert?')).toMatch(/erledigt: .*Füttern/);
	const done = await sql`select slot from pet_done d join pets p on p.id = d.pet_id
		where p.family_id = ${familyId} order by slot`;
	expect(done.length).toBe(2);

	// Vorsorge erledigt → zuletzt heute
	await mama.reload();
	const vacc = mama.getByTestId('pet-Bello').getByTestId('pet-care').filter({ hasText: 'Impfung' });
	await vacc.getByRole('button', { name: 'Heute gemacht' }).click();
	await expect(vacc).toContainText(`zuletzt ${day().split('-').reverse().join('.')}`);

	// Zettel für den Tiersitter
	await mama.getByRole('link', { name: '📝 Zettel für den Tiersitter' }).click();
	const sheet = mama.getByTestId('sitter-text');
	await expect(sheet).toContainText('🐕 Bello (Hund)');
	await expect(sheet).toContainText('– 07:00 Gassi');
	await expect(sheet).toContainText('Tierarzt: Tierarztpraxis Wuff');
});
