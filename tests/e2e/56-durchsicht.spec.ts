import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, gotoReady, gotoOpen } from './helpers';

/**
 * Durchsicht (P15): Alters-Check zum Geburtstag, Aufräum-Assistent, Zeitumstellung vorbereiten,
 * Mitbringregel mit „gültig ab“.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Kehraus',
	email: 'mama.kehraus@example.test',
	password: 'alles-hat-seine-zeit-8',
	family: 'Familie Kehraus'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const berlinDay = (offset: number) =>
	new Date(Date.now() + offset * 86_400_000).toLocaleDateString('sv-SE', {
		timeZone: 'Europe/Berlin'
	});

let mama: Page;
let familyId = '';
const ids: Record<string, string> = {};

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');
	const rows = await sql<{ id: string; family_id: string; display_name: string }[]>`
		select m.id, m.family_id, m.display_name from members m
		join families f on f.id = m.family_id where f.name = ${MAMA.family}`;
	familyId = rows[0].family_id;
	for (const r of rows) ids[r.display_name] = r.id;
	// Lina wird in drei Tagen 8 und geht noch um 19:30 ins Bett
	const soon = berlinDay(3);
	const birthday = `${Number(soon.slice(0, 4)) - 8}${soon.slice(4)}`;
	await sql`update members set birthday = ${birthday}, bedtime = '19:30' where id = ${ids.Lina}`;
	// Eine Aufgabe und eine Belohnung, seit Monaten ungenutzt
	await sql`insert into chores (family_id, title, icon, points, recurrence, assignment, created_at)
		values (${familyId}, 'Aquarium putzen', '🐟', 5, 'weekly', 'anyone', now() - interval '90 days')`;
	await sql`insert into rewards (family_id, title, icon, cost, created_at)
		values (${familyId}, 'Kinoabend', '🎬', 100, now() - interval '90 days')`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Alters-Check: neue Schlafenszeit übernehmen, dann erledigt', async () => {
	await gotoReady(mama, '/app/durchsicht');
	const ages = mama.getByTestId('age-checks');
	await expect(ages).toContainText('Lina wird 8');
	await expect(ages).toContainText('Schlafenszeit 19:30 – üblich mit 8 sind etwa 20:00 Uhr.');
	await ages.getByRole('button', { name: '20:00 übernehmen' }).click();
	await expect(mama.getByText('Übernommen.')).toBeVisible();
	const [lina] = await sql<
		{ bedtime: string }[]
	>`select bedtime from members where id = ${ids.Lina}`;
	expect(lina.bedtime).toBe('20:00');
	await expect(ages).not.toContainText('Schlafenszeit 19:30');
	await ages.getByRole('button', { name: 'Passt so – für Lina erledigt' }).click();
	await expect(ages).not.toContainText('Lina wird 8');

	const result = await new AxeBuilder({ page: mama }).analyze();
	expect(result.violations.map((v) => v.id)).toEqual([]);
});

test('Aufräumen: behalten oder archivieren', async () => {
	await gotoReady(mama, '/app/durchsicht');
	const stale = mama.getByTestId('stale-items');
	await expect(stale).toContainText('Aquarium putzen');
	await expect(stale).toContainText('Aufgabe · noch nie erledigt');
	await expect(stale).toContainText('Belohnung · noch nie eingelöst');
	await stale.getByRole('button', { name: 'Aquarium putzen behalten' }).click();
	await expect(mama.getByText('Bleibt – FamHub fragt in acht Wochen wieder.')).toBeVisible();
	await expect(stale).not.toContainText('Aquarium putzen');
	await stale.getByRole('button', { name: 'Kinoabend archivieren' }).click();
	await expect(mama.getByText('Archiviert.')).toBeVisible();
	await expect(stale).toContainText('Alles greift.');
	const [reward] = await sql<{ archived: boolean }[]>`select archived_at is not null as archived
		from rewards where family_id = ${familyId} and title = 'Kinoabend'`;
	expect(reward.archived).toBe(true);
});

test('Zeitumstellung vorbereiten lässt sich je Kind einschalten', async () => {
	await gotoOpen(mama, '/app/evening');
	await mama.getByText('Zeitumstellung vorbereiten').click();
	await mama.getByRole('button', { name: 'Speichern', exact: true }).first().click();
	await expect(mama.getByText('Abendroutine gespeichert.')).toBeVisible();
	const [plan] = await sql<{ dst_ease: boolean }[]>`
		select dst_ease from evening_plans where member_id = ${ids.Lina}`;
	expect(plan.dst_ease).toBe(true);
});

test('Mitbringregel mit „gültig ab“ zeigt den Zeitraum', async () => {
	await gotoOpen(mama, '/app/morning');
	const from = berlinDay(30);
	await mama.getByRole('button', { name: 'Neuer Eintrag' }).click();
	await mama.getByLabel('Was mitnehmen?').fill('Schwimmsachen');
	await mama.getByRole('group', { name: 'Wochentage' }).getByText('Di', { exact: true }).click();
	await mama.getByLabel('Gültig ab (optional)').fill(from);
	await mama.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(
		mama.getByText(`ab ${Number(from.slice(8))}.${Number(from.slice(5, 7))}.${from.slice(0, 4)}`)
	).toBeVisible();
	const [rule] = await sql<{ valid_from: string }[]>`
		select valid_from from pack_rules where family_id = ${familyId}`;
	expect(rule.valid_from).toBe(from);
});
