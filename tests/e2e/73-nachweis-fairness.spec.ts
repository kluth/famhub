import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, newPage, openArea, pairTablet, TABLET } from './helpers';

/**
 * Motivation fair und nachweisbar (P12a): Eltern-Daumen und Foto-Nachweis mit Teilpunkten,
 * Punkte-Faktor und Wochenziel je Kind, Punkte privat am Tablet, Belohnungs-Grenzen, offene
 * Gutscheine in der Übergabe.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Fair',
	email: 'mama.fair@example.test',
	password: 'fair-und-nachweisbar-73',
	family: 'Familie Fair'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
// 1×1 PNG
const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
	'base64'
);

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

async function chore(title: string, icon: string, points: number, who: string, proof: string) {
	await sql`
		insert into chores (family_id, title, icon, points, recurrence, assignment, assignee_ids, proof)
		values (${familyId}, ${title}, ${icon}, ${points}, 'daily', 'each', ${[ids[who]]}::uuid[], ${proof})`;
}

async function balance(name: string) {
	const [row] = await sql<{ total: number }[]>`
		select coalesce(sum(delta), 0)::int as total from points_ledger where member_id = ${ids[name]}`;
	return row.total;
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
	await chore('Zimmer aufräumen', '🧸', 10, 'Lina', 'parent');
	await chore('Tisch decken', '🍽️', 4, 'Lina', 'photo');
	await chore('Schuhe wegräumen', '👟', 4, 'Ben', 'none');
	lina = await phoneFor(browser, 'Lina');
});

test.afterAll(async () => {
	await sql.end();
});

test('Eltern-Daumen: erst nachsehen, dann Teilpunkte mit Begründung', async () => {
	await lina.goto('/app/chores');
	const row = lina.getByTestId('today-Zimmer aufräumen');
	await row.getByRole('button', { name: 'Erledigt von Lina' }).click();
	// Fertig (wartet auf den Daumen): steht jetzt bei „Erledigt heute“
	await expect(
		lina.getByTestId('finished-Zimmer aufräumen').getByTestId('chore-pending')
	).toBeVisible();
	expect(await balance('Lina')).toBe(0);

	await mama.goto('/app/chores');
	const item = mama.getByTestId('review-item').filter({ hasText: 'Zimmer aufräumen' });
	await expect(item).toContainText('wartet, ⭐ 10');
	await item.getByText('Teilpunkte').click();
	await item.getByLabel('Punkte').fill('6');
	await item.getByLabel('Warum?').fill('Wäsche liegt noch auf dem Boden');
	await item.getByRole('button', { name: 'Geben' }).click();
	await expect(item).toHaveCount(0);
	expect(await balance('Lina')).toBe(6);
	// Lina sieht im Verlauf, warum es weniger gab
	await lina.goto('/app/chores/rewards');
	await expect(lina.getByText('Teilpunkte: Wäsche liegt noch auf dem Boden')).toBeVisible();
	const results = await new AxeBuilder({ page: mama }).analyze();
	expect(results.violations).toEqual([]);
});

test('Foto-Nachweis: Kind fotografiert, Eltern sehen das Bild', async () => {
	await lina.goto('/app/chores');
	const row = lina.getByTestId('today-Tisch decken');
	await row.locator('input[name=photo]').first().setInputFiles({
		name: 'tisch.png',
		mimeType: 'image/png',
		buffer: PNG
	});
	await expect(
		lina.getByTestId('finished-Tisch decken').getByRole('button', { name: /Lina hat es erledigt/ })
	).toBeVisible();
	expect(await balance('Lina')).toBe(10);

	await mama.goto('/app/chores');
	const item = mama.getByTestId('review-item').filter({ hasText: 'Tisch decken' });
	await expect(item.getByRole('img', { name: 'Nachweis: Tisch decken' })).toBeVisible();
	const photo = await mama.request.get(
		(await item.getByRole('img').getAttribute('src')) ?? '/missing'
	);
	expect(photo.headers()['content-type']).toBe('image/png');
	// Kinder sehen fremde Fotos nicht
	const denied = await lina.request.get(
		(await item.getByRole('img').getAttribute('src')) ?? '/missing',
		{ maxRedirects: 0 }
	);
	expect(denied.status()).not.toBe(200);
	// Nachträglich zurückgeben: Punkte gehen wieder weg
	await item.getByText('Noch einmal').click();
	await item.getByLabel('Was fehlt noch?').fill('Gabeln fehlen');
	await item.getByRole('button', { name: 'Zurückgeben' }).click();
	await expect(mama.getByTestId('review-item').filter({ hasText: 'Tisch decken' })).toHaveCount(0);
	expect(await balance('Lina')).toBe(6);
});

test('Fairness: Faktor, Wochenziel und private Punkte', async () => {
	await mama.goto('/app/chores/rewards');
	const ben = mama.getByTestId('fair-Ben');
	await ben.getByLabel('Punkte').selectOption('150');
	await ben.getByLabel('Wochenziel').fill('20');
	await mama.getByText('Punkte am Tablet privat').click();
	await mama.getByRole('button', { name: 'Speichern' }).last().click();
	await expect
		.poll(async () => {
			const [m] = await sql<{ points_factor: number; week_goal: number | null }[]>`
				select points_factor, week_goal from members where id = ${ids.Ben}`;
			return `${m.points_factor}/${m.week_goal}`;
		})
		.toBe('150/20');

	await mama.goto('/app/chores');
	await mama
		.getByTestId('today-Schuhe wegräumen')
		.getByRole('button', { name: 'Erledigt von Ben' })
		.click();
	await expect.poll(() => balance('Ben')).toBe(6);
	await expect(
		mama.getByRole('listitem').filter({ hasText: 'Ben' }).getByTestId('week-goal')
	).toContainText('noch 14');
});

test('Belohnungs-Grenzen und Gutscheine in der Übergabe', async ({ browser }) => {
	await mama.goto('/app/chores/rewards');
	const create = mama.locator('form[action="?/createReward"]');
	await create.getByLabel('Belohnung').fill('Eis essen');
	await create.getByLabel('Kostet Punkte').fill('2');
	await create.getByText('Grenzen (wie oft, wann)').click();
	await create.getByLabel('Höchstens je Tag').fill('1');
	await create.getByRole('button', { name: 'Belohnung anlegen' }).click();
	await expect(mama.getByTestId('reward-limits')).toHaveText('1× am Tag');

	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	await openArea(tablet, /Belohnung/);
	await expect(tablet.getByTestId('reward-limits')).toHaveText('1× am Tag');
	await tablet.getByRole('button', { name: 'Eis essen, 2 Punkte' }).click();
	await expect(tablet.getByText('Wer möchte etwas einlösen?')).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	const dialog = tablet.getByRole('dialog', { name: 'Belohnung einlösen' });
	await dialog.getByRole('button', { name: 'Einlösen' }).click();
	await expect(tablet.getByText('Eingelöst! Mama oder Papa wissen Bescheid.')).toBeVisible();
	await tablet.getByRole('button', { name: 'Schließen' }).click();

	await tablet.getByRole('button', { name: 'Eis essen, 2 Punkte' }).click();
	await expect(tablet.getByText('Wer möchte etwas einlösen?')).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	await dialog.getByRole('button', { name: 'Einlösen' }).click();
	await expect(tablet.getByText('Heute schon eingelöst – morgen wieder.')).toBeVisible();

	// Punkte privat: ohne Anmeldung keine Sterne in den Spalten
	if (await dialog.isVisible()) await dialog.getByRole('button', { name: 'Abbrechen' }).click();
	const logout = tablet.getByRole('button', { name: /Abmelden/ });
	if (await logout.isVisible()) await logout.click();
	await expect(tablet.getByText('Wer bist du?')).toBeVisible();
	await openArea(tablet, /Aufgaben/);
	const linaCol = tablet.getByRole('region', { name: 'Aufgaben von Lina' });
	await expect(linaCol).toBeVisible();
	await expect(linaCol.locator('header')).not.toContainText('⭐');
	await expect(tablet.getByTestId('footer-points-Ben')).toHaveCount(0);

	// Übergabe: der Babysitter sieht den offenen Gutschein
	await mama.goto('/app/uebergabe');
	const form = mama.locator('form[action="?/handover"]');
	await form.getByLabel('An wen').fill('Oma Fair');
	await form.getByRole('button', { name: 'Briefing-Link erstellen' }).click();
	await expect(mama.getByRole('status')).toContainText('Link erstellt.');
	const link = (await mama.getByTestId('new-link').getAttribute('href')) ?? '';
	const sitter = await newPage(browser);
	await sitter.goto(link);
	await expect(sitter.getByTestId('handover-vouchers')).toContainText('Eis essen');
});
