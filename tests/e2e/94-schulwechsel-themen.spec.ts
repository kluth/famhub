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

/** P13: Schulwechsel-Projekt und „Was beschäftigt …?“ (Themen aus Wissensfragen, abschaltbar) */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.schulwechsel@example.test',
	password: 'schulwechsel-94-neu',
	family: 'Familie Ranzenwechsel'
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

let mama: Page;

test('Schulwechsel: Schule mit Termin und Frist, Notiz, Checkliste', async ({ browser }) => {
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Ben');
	await gotoReady(mama, '/app/schulwechsel');
	await axe(mama);
	await mama.getByRole('button', { name: '+ Schule für Ben' }).click();
	await mama.getByLabel('Schule').fill('Gymnasium am Park');
	await mama.getByLabel('Schulweg').fill('Bus 12, 3 Stationen');
	await mama.getByLabel('Minuten').fill('20');
	await mama.getByLabel('Tag der offenen Tür', { exact: true }).fill(plus(10));
	await mama.getByLabel('Uhrzeit').fill('10:00');
	await mama.getByLabel('Anmeldung bis').fill(plus(4));
	await mama.getByRole('button', { name: 'Eintragen' }).click();
	await expect(mama.getByText('„Gymnasium am Park“ eingetragen.')).toBeVisible();
	const option = mama.getByTestId('school-option');
	await expect(option).toContainText('Bus 12, 3 Stationen · 20 Min.');
	await expect(mama.getByTestId('school-next')).toContainText('Anmeldung bis');
	await expect(mama.getByTestId('school-next')).toContainText('in 4 Tagen');
	await axe(mama);

	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	const ev = await sql<{ title: string }[]>`select title from events where family_id = ${fam.id}`;
	expect(ev.map((e) => e.title)).toEqual(['Tag der offenen Tür: Gymnasium am Park']);
	const dl = await sql<{ title: string; due: string }[]>`
		select title, due from deadlines where family_id = ${fam.id}`;
	expect(dl).toEqual([{ title: 'Anmeldung Gymnasium am Park', due: plus(4) }]);

	await option.getByText('👍 Gefällt mir').click();
	await option.getByLabel('Notiz von Ben').fill('Die haben eine Kletterwand!');
	await option.getByRole('button', { name: 'Merken' }).click();
	await expect(mama.getByText('Gemerkt.')).toBeVisible();
	await mama.reload();
	await expect(mama.getByLabel('Notiz von Ben')).toHaveValue('Die haben eine Kletterwand!');
	await expect(mama.getByLabel('👍 Gefällt mir')).toBeChecked();

	const check = mama.getByTestId('school-check').first();
	await check.click();
	await expect(check).toHaveAttribute('aria-pressed', 'true');
});

test('Themen: nur eingeschaltet gemerkt, löschbar, Ausschalten löscht', async ({ browser }) => {
	test.setTimeout(90_000);
	await sql`update families set voice_enabled = true where name = ${MAMA.family}`;
	const mock = (await browser.newContext()).request;
	await mock.delete(`${MOCK_URL}/mock/anthropic`);
	await gotoOpen(mama, '/app/settings');
	const section = mama.locator('#verstehen');
	await section.getByTestId('ai-key').fill(ANTHROPIC_KEY);
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(
		mama.getByText('Anthropic-Schlüssel geprüft und gespeichert.', { exact: false })
	).toBeVisible();

	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const [ben] = await sql<{ id: string; family_id: string }[]>`
		select m.id, m.family_id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family} and m.display_name = 'Ben'`;
	const signIn = () => sql`update devices set active_member_id = ${ben.id},
		active_member_expires_at = ${new Date(Date.now() + 5 * 60_000)}
		where family_id = ${ben.family_id}`;
	async function ask(text: string) {
		await mock.post(`${MOCK_URL}/mock/anthropic`, { data: { text: 'Das ist spannend!' } });
		await signIn();
		const r = await tablet.request.post('/kiosk/voice', { data: { text } });
		return ((await r.json()) as { say: string }).say;
	}

	// Aus: nichts gemerkt
	expect(await ask('Warum haben Dinosaurier Federn?')).toBe('Das ist spannend!');
	await gotoReady(mama, '/app/themen');
	await expect(mama.getByText('Ausgeschaltet – es wird nichts gemerkt.')).toBeVisible();
	await axe(mama);
	const [{ n: none }] = await sql<{ n: number }[]>`
		select count(*)::int as n from child_questions where member_id = ${ben.id}`;
	expect(none).toBe(0);

	await mama.getByTestId('topics-toggle').click();
	await expect(mama.getByText('Eingeschaltet.')).toBeVisible();
	await ask('Warum haben Dinosaurier Federn?');
	await ask('Wann lebten die Dinosaurier?');
	await ask('Wie weit ist der Mond?');
	await mama.reload();
	await expect(mama.getByTestId('topics')).toContainText('Dinosaurier ×2');
	await expect(mama.getByTestId('topics')).toContainText('Mond');
	await mama.getByText('Alle Fragen (3)').click();
	await mama.getByRole('button', { name: 'Frage löschen: Wie weit ist der Mond?' }).click();
	await expect(mama.getByText('Frage gelöscht.')).toBeVisible();
	await expect(mama.getByTestId('topic-question')).toHaveCount(2);
	await axe(mama);

	await mama.getByTestId('topics-toggle').click();
	await expect(mama.getByText('Ausgeschaltet – gemerkte Fragen sind gelöscht.')).toBeVisible();
	const [{ n }] = await sql<{ n: number }[]>`
		select count(*)::int as n from child_questions where member_id = ${ben.id}`;
	expect(n).toBe(0);
});
