import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, gotoReady } from './helpers';

/**
 * Pendel-Hinweis (P8): An der Haltestelle wird „meine Verbindung“ beobachtet. Fällt sie aus,
 * kommt einmal eine Mitteilung (Transitous-Ersatz: die Fahrt in 30 Minuten fällt aus).
 */
test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa Pendler',
	email: 'papa.pendler@example.test',
	password: 'bus-zweiundvierzig-faellt-aus-3',
	family: 'Familie Pendel'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
/**
 * Die Familie bekommt eine Zeitzone, in der gerade Werktag und Tag ist – sonst ließe sich der
 * Hinweis nachts oder am Wochenende nicht prüfen.
 */
const ZONES = [
	'Europe/Berlin',
	'Asia/Tokyo',
	'America/New_York',
	'Asia/Kolkata',
	'Pacific/Auckland',
	'America/Los_Angeles'
];
const parts = (tz: string, minutes = 0) => {
	const at = new Date(Date.now() + minutes * 60_000);
	const clock = new Intl.DateTimeFormat('de-DE', {
		timeZone: tz,
		hour: '2-digit',
		minute: '2-digit'
	}).format(at);
	const day = new Intl.DateTimeFormat('sv-SE', { timeZone: tz }).format(at);
	return { clock, day, weekday: new Date(`${day}T12:00:00Z`).getUTCDay() };
};
const TZ = ZONES.find((tz) => {
	const now = parts(tz);
	const hour = Number(now.clock.slice(0, 2));
	return now.weekday >= 1 && now.weekday <= 5 && hour >= 6 && hour < 22;
});
const zoneClock = (minutes: number) => parts(TZ ?? 'Europe/Berlin', minutes).clock;
const zoneDay = () => parts(TZ ?? 'Europe/Berlin').day;

let papa: Page;
let familyId = '';

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	papa = await createFamily(browser, PAPA);
	await addChild(papa, 'Ben');
	const [row] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	familyId = row.id;
	if (TZ) await sql`update families set timezone = ${TZ} where id = ${familyId}`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Meine Verbindung beobachten: Ausfall gibt genau eine Mitteilung', async () => {
	test.skip(!TZ, 'Gerade ist nirgends Werktag und Tag');
	await gotoReady(papa, '/app/departures');
	await papa.getByLabel('Haltestelle suchen').fill('Lindenplatz Musterstadt');
	await papa.getByRole('button', { name: 'Suchen' }).click();
	await expect(papa.getByRole('group', { name: 'Gefunden' }).getByRole('radio')).toHaveCount(1);
	await papa.getByLabel('Anzeigename (optional)').fill('Schulbus');
	await papa.getByLabel('Nur diese Linien (optional)').fill('42');
	await papa.getByLabel('Meine Verbindung um (optional)').fill(zoneClock(30));
	await papa.getByLabel('Fahrzeit zur Schule (Minuten, optional)').fill('12');
	await papa.getByRole('checkbox', { name: /Ben/ }).check();
	await papa.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(papa.getByText('Haltestelle hinzugefügt.')).toBeVisible();
	await papa.reload();
	await expect(papa.getByLabel('Meine Verbindung um (optional)').first()).toHaveValue(
		zoneClock(30)
	);
	const result = await new AxeBuilder({ page: papa }).analyze();
	expect(result.violations.map((v) => v.id)).toEqual([]);

	const [{ id: stopId }] = await sql<{ id: string }[]>`
		select id from transit_stops where family_id = ${familyId}`;
	const sent = async () =>
		(
			await sql`select key from notice_log where family_id = ${familyId}
				and key like ${`commute:${stopId}:%`}`
		).map((r) => r.key as string);
	await expect
		.poll(sent, { timeout: 20_000 })
		.toEqual([`commute:${stopId}:${zoneDay()}:cancelled`]);
	await papa.waitForTimeout(4_000);
	expect(await sent()).toHaveLength(1);
});

test('Ungültige Fahrzeit wird abgelehnt', async () => {
	await gotoReady(papa, '/app/departures');
	await papa.getByLabel('Haltestelle suchen').fill('Lindenplatz Musterstadt');
	await papa.getByRole('button', { name: 'Suchen' }).click();
	await expect(papa.getByRole('group', { name: 'Gefunden' }).getByRole('radio')).toHaveCount(1);
	const form = papa.getByRole('group', { name: 'Gefunden' }).locator('xpath=ancestor::form');
	await form.getByLabel('Fahrzeit zur Schule (Minuten, optional)').evaluate((el) => {
		(el as HTMLInputElement).removeAttribute('max');
		(el as HTMLInputElement).value = '999';
	});
	await form.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(papa.getByText(/Fahrzeit bitte in Minuten/)).toBeVisible();
});
