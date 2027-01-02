import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, newPage, pairTablet, TABLET } from './helpers';

/**
 * Mitreden und dranbleiben (P12b): Vorschlags-Postfach (Kind schlägt vor, Eltern sagen 👍,
 * FamHub legt es an), Vorschlag per Sprache, Zwischen-Abzeichen, Serie mit Joker und der
 * Motivationstrend für die Eltern.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Vorschlag',
	email: 'mama.vorschlag@example.test',
	password: 'vorschlag-und-abzeichen-74',
	family: 'Familie Vorschlag'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
function plus(n: number) {
	const d = new Date(`${today}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

let mama: Page;
let lina: Page;
let familyId = '';
const ids: Record<string, string> = {};

async function phoneFor(browser: Browser, name: string) {
	await mama.goto('/app/members');
	const phone = mama.getByTestId('child-phone').filter({ hasText: name });
	await phone.getByRole('button', { name: `QR-Code fürs Handy von ${name}` }).click();
	const url = await phone.getByTestId('child-qr').getByTestId('invite-url').inputValue();
	const page = await newPage(browser);
	await page.goto(url);
	await expect(page).toHaveURL(/\/app$/);
	return page;
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');
	await addChild(mama, 'Ben');
	const rows = await sql<{ id: string; display_name: string; family_id: string }[]>`
		select m.id, m.display_name, m.family_id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family}`;
	for (const r of rows) ids[r.display_name] = r.id;
	familyId = rows[0].family_id;
	lina = await phoneFor(browser, 'Lina');
});

test.afterAll(async () => {
	await sql.end();
});

test('Vorschlags-Postfach: Kind schlägt eine Belohnung vor, Mama sagt ja', async () => {
	await lina.goto('/app/chores');
	const box = lina.locator('#vorschlaege');
	await box.getByText('Belohnung').click();
	await box.getByLabel('Was genau?').fill('Kinoabend mit Popcorn');
	await box.getByLabel('Kostet Sterne').fill('80');
	await box.getByRole('button', { name: 'Vorschlagen' }).click();
	await expect(box.getByText('Das entscheiden Mama oder Papa')).toBeVisible();
	await expect(box.getByTestId('proposal')).toContainText('wartet auf Mama oder Papa');

	await mama.goto('/app/chores');
	const item = mama.getByTestId('proposal').filter({ hasText: 'Kinoabend mit Popcorn' });
	await expect(item).toContainText('Lina');
	await item.getByLabel('Sterne').fill('60');
	await item.getByRole('button', { name: '👍 Ja' }).click();
	await expect(item.getByTestId('proposal-status')).toContainText('angenommen');
	const [reward] = await sql<{ cost: number; member_ids: string[] }[]>`
		select cost, member_ids from rewards where family_id = ${familyId} and title = 'Kinoabend mit Popcorn'`;
	expect(reward.cost).toBe(60);
	expect(reward.member_ids).toEqual([ids.Lina]);
	const results = await new AxeBuilder({ page: mama }).analyze();
	expect(results.violations).toEqual([]);
});

test('Abstimmung vorschlagen und ablehnen mit Begründung', async () => {
	await lina.goto('/app/chores');
	const box = lina.locator('#vorschlaege');
	await box.getByText('Abstimmung').click();
	await box.getByLabel('Was genau?').fill('Ausflug: Zoo oder Schwimmbad?');
	await box.getByRole('button', { name: 'Vorschlagen' }).click();
	await expect(box.getByText('Das entscheiden Mama oder Papa')).toBeVisible();

	await mama.goto('/app/chores');
	const item = mama.getByTestId('proposal').filter({ hasText: 'Ausflug' });
	await item.getByText('Nein').click();
	await item.getByLabel('Warum nicht? (optional)').fill('Diesen Monat sind wir schon unterwegs');
	await item.getByRole('button', { name: 'Ablehnen' }).click();
	await expect(item.getByTestId('proposal-status')).toContainText(
		'diesmal nicht – Diesen Monat sind wir schon unterwegs'
	);
	await lina.goto('/app/chores');
	await expect(
		lina.getByTestId('proposal').filter({ hasText: 'Ausflug' }).getByTestId('proposal-status')
	).toContainText('Diesen Monat sind wir schon unterwegs');
});

test('Vorschlag per Sprache am Tablet: „Das entscheiden Mama oder Papa“', async ({ browser }) => {
	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	await tablet.getByTestId('member-Ben').click();
	// Erst weiter, wenn die Anmeldung gespeichert ist (unter Last kann die Sprache sonst schneller sein)
	await expect
		.poll(async () => {
			const [d] = await sql<{ id: string | null }[]>`
				select active_member_id as id from devices where family_id = ${familyId}`;
			return d?.id;
		})
		.toBe(ids.Ben);
	await sql`update families set voice_enabled = true where id = ${familyId}`;
	try {
		const res = await tablet.request.post('/kiosk/voice', {
			data: { text: 'Ich schlage vor, dass ich jeden Abend die Blumen gieße' }
		});
		expect(res.status()).toBe(200);
		const { say } = (await res.json()) as { say: string };
		expect(say).toContain('Das entscheiden Mama oder Papa');
	} finally {
		await sql`update families set voice_enabled = false where id = ${familyId}`;
	}
	await mama.goto('/app/chores');
	const item = mama.getByTestId('proposal').filter({ hasText: 'Ich jeden Abend die Blumen gieße' });
	await expect(item).toContainText('Ben');
	await item.getByRole('button', { name: '👍 Ja' }).click();
	await expect(item.getByTestId('proposal-status')).toContainText('angenommen');
	// Eine Gewohnheit für Ben, mit Garten
	const [habit] = await sql<{ habit: boolean; recurrence: string; assignee_ids: string[] }[]>`
		select habit, recurrence, assignee_ids from chores where family_id = ${familyId} and title like '%Blumen%'`;
	expect(habit).toEqual({ habit: true, recurrence: 'daily', assignee_ids: [ids.Ben] });
	await tablet.close();
});

test('Serie mit Joker, Abzeichen und Motivationstrend', async () => {
	// Ben hat eine tägliche Aufgabe seit drei Wochen, jeden Tag erledigt – außer vor drei Tagen
	const created = new Date(`${plus(-20)}T08:00:00Z`);
	const [chore] = await sql<{ id: string }[]>`
		insert into chores (family_id, title, icon, points, recurrence, assignment, assignee_ids, created_at)
		values (${familyId}, 'Zähne putzen', '🪥', 3, 'daily', 'each', ${[ids.Ben]}::uuid[], ${created})
		returning id`;
	for (let n = -20; n <= -1; n++) {
		if (n === -3) continue;
		await sql`
			insert into chore_completions (family_id, chore_id, member_id, slot, done_on, period_key, points)
			values (${familyId}, ${chore.id}, ${ids.Ben}, ${ids.Ben}, ${plus(n)}, ${plus(n)}, 3)`;
	}
	// Früher viel geschafft (für den Trend): Ben in den Wochen davor deutlich mehr
	await sql`
		insert into points_ledger (family_id, member_id, delta, kind, reason)
		values (${familyId}, ${ids.Ben}, 40, 'chore', 'Früher erledigt')`;

	// Heute erledigen am Handy der Mama (für Ben) – Abzeichen werden vergeben
	await mama.goto('/app/chores');
	await mama
		.getByTestId('today-Zähne putzen')
		.getByRole('button', { name: 'Erledigt von Ben' })
		.click();
	await expect(
		mama.getByTestId('finished-Zähne putzen').getByRole('button', { name: /Ben hat es erledigt/ })
	).toBeVisible();

	await mama.goto('/app/chores');
	const ben = mama.getByTestId('progress-Ben');
	// Einer verpasst und vom Joker gerettet: die Serie hält. Heute zählt noch nicht, weil die
	// neue Blumen-Gewohnheit offen ist – bis gestern sind es 19 Tage.
	await expect(ben.getByTestId('streak')).toContainText('19 Tage');
	await expect(ben.getByTestId('badge').first()).toBeVisible();
	const badges = await sql<{ key: string }[]>`
		select key from member_badges where member_id = ${ids.Ben} order by key`;
	expect(badges.map((b) => b.key)).toEqual(expect.arrayContaining(['p25', 's14', 's3', 's7']));
	await expect(ben).toContainText('Nächstes Abzeichen');
});
