import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { TABLET, createFamily, gotoReady, newPage, pairTablet } from './helpers';

/** Einzelideen: Übernachtungsplan (DZ-19), Belastungs-Überblick (DZ-15), Anlässe Außenstehender (AS-20) */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.uebernachtung@example.test',
	password: 'besuch-107-gaestebett',
	family: 'Familie Gästebett'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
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

/** YYYY-MM-DD in n Tagen (Ortszeit Berlin) */
async function inDays(n: number) {
	const [{ d }] = await sql<{ d: string }[]>`
		select to_char((now() at time zone 'Europe/Berlin') + ${`${n} days`}::interval, 'YYYY-MM-DD') as d`;
	return d;
}

test.afterAll(async () => {
	await sql.end();
});

test('Übernachtungsplan, wer trägt was, Anlässe von anderen', async ({ browser }) => {
	test.setTimeout(150_000);
	const mama = await createFamily(browser, MAMA);
	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const [{ id: familyId }] = await sql<{ id: string }[]>`
		select id from families where name = ${MAMA.family}`;
	await sql`update families set voice_enabled = true where id = ${familyId}`;

	// Übernachtungen: Schlafplätze, Besuch, Überbelegung, „Wo schläft Oma?“
	await gotoReady(mama, '/app/uebernachtung');
	for (const [name, places] of [
		['Gästezimmer', '2'],
		['Sofa', '1']
	]) {
		await mama.getByLabel('Schlafplatz', { exact: true }).last().fill(name);
		await mama.getByLabel('Plätze', { exact: true }).fill(places);
		await mama.getByTestId('sleep-bed-add').click();
		await expect(mama.getByRole('status')).toHaveText('Schlafplatz eingetragen.');
		await expect(mama.getByTestId('sleep-bed').filter({ hasText: name })).toBeVisible();
	}
	const stay = mama.getByTestId('sleep-stay-new');
	for (const [guest, bed, from, to] of [
		['Oma', 'Gästezimmer', 2, 6],
		['Onkel Tom', 'Sofa', 3, 4],
		['Tante Eva', 'Sofa', 3, 5]
	] as const) {
		await stay.getByLabel('Wer kommt?').fill(guest);
		await stay.getByLabel('Schlafplatz').selectOption({ label: bed });
		await stay.getByLabel('Anreise').fill(await inDays(from));
		await stay.getByLabel('Abreise').fill(await inDays(to));
		await mama.getByTestId('sleep-stay-add').click();
		await expect(mama.getByRole('status')).toContainText('Besuch eingetragen');
		await expect(mama.getByTestId('sleep-stay').filter({ hasText: guest })).toBeVisible();
	}
	await expect(mama.getByTestId('sleep-plan')).toContainText(
		'Sofa: Onkel Tom, Tante Eva – nur 1 Platz!'
	);
	await axe(mama);
	const beds = await sql<{ title: string }[]>`
		select title from deadlines where family_id = ${familyId} and title like 'Bett beziehen%' order by title`;
	expect(beds.map((b) => b.title)).toContain('Bett beziehen für Oma (Gästezimmer)');
	const res = await tablet.request.post('/kiosk/voice', { data: { text: 'Wo schläft Oma?' } });
	const say = ((await res.json()) as { say: string }).say;
	expect(say).toContain('Oma schläft');
	expect(say).toContain('4 Nächte');
	expect(say).toContain('Gästezimmer');

	// Wer trägt was: Papa (ohne Konto) dazu, Mama hat sechs Fristen in dieser Woche
	await sql`insert into members (family_id, role, display_name, avatar, color)
		values (${familyId}, 'parent', 'Papa', '🦊', '#f59e0b')`;
	const [me] = await sql<{ id: string }[]>`
		select id from members where family_id = ${familyId} and display_name = 'Mama'`;
	for (let i = 0; i < 6; i++) {
		await sql`insert into deadlines (family_id, title, icon, due, member_id)
			values (${familyId}, ${`Aufgabe ${i + 1}`}, '📄', ${await inDays(i % 5)}, ${me.id})`;
	}
	await gotoReady(mama, '/app/belastung');
	await expect(mama.getByTestId('load-parent')).toHaveCount(2);
	await expect(mama.getByTestId('load-hint')).toContainText('Mama trägt gerade 100 % davon.');
	await axe(mama);

	// Anlässe: Kindergeburtstag mit Geschenk, Budget und Zusage – Absage erledigt die Erinnerungen
	await gotoReady(mama, '/app/anlaesse');
	const add = mama.getByTestId('occasion-new');
	await add.getByLabel('Für wen').fill('Mila');
	await add.getByLabel('Anlass').fill('7. Geburtstag');
	await add.getByLabel('Wann').fill(await inDays(10));
	await add.getByLabel('Geschenkidee').fill('Bastelset');
	await add.getByLabel('Budget (€)').fill('20');
	await add.getByLabel('Zusagen bis').fill(await inDays(5));
	await mama.getByTestId('occasion-add').click();
	await expect(mama.getByRole('status')).toContainText('Anlass eingetragen');
	const card = mama.getByTestId('occasion');
	await expect(card).toContainText('7. Geburtstag von Mila');
	await expect(card).toContainText('Bastelset · bis 20 €');
	await axe(mama);
	const open = () => sql<{ title: string; done: boolean }[]>`
		select title, done_at is not null as done from deadlines
		where family_id = ${familyId} and title like '%Mila' order by title`;
	expect(await open()).toEqual([
		{ title: 'Geschenk besorgen: 7. Geburtstag von Mila', done: false },
		{ title: 'Zusagen: 7. Geburtstag von Mila', done: false }
	]);
	await card.getByLabel('Antwort').selectOption('no');
	await expect(mama.getByRole('status')).toHaveText('Antwort gespeichert.');
	await expect(card.getByTestId('occasion-gift')).toHaveCount(0);
	expect((await open()).map((d) => d.done)).toEqual([true, true]);
});
