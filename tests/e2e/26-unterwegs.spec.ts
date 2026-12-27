import postgres from 'postgres';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
	MOCK_URL,
	TABLET,
	addChild,
	createFamily,
	focusItem,
	newPage,
	pairTablet,
	openArea
} from './helpers';
import { UNTIS_LOGIN } from './mock-untis.mjs';
import { DHL_KEY, DHL_NUMBER } from './mock-transit.mjs';

test.describe.configure({ mode: 'serial' });

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

const MAMA = {
	name: 'Mama',
	email: 'mama.unterwegs@example.test',
	password: 'unterwegs-geheim-123',
	family: 'Familie Unterwegs'
};

let mama: Page;
let tablet: Page;
let familyId: string;

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
}

/** HH:MM in Berlin, um `minutes` verschoben */
function berlinClock(minutes: number) {
	return new Intl.DateTimeFormat('en-GB', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).format(new Date(Date.now() + minutes * 60_000));
}

test.beforeAll(async ({ browser }) => {
	await fetch(`${MOCK_URL}/untis/_reset`);
	await fetch(`${MOCK_URL}/transitous/_reset`);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	[{ id: familyId }] = await sql<{ id: string }[]>`
		select id from families where name = ${MAMA.family}`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Stundenplan: Schule suchen, verbinden, Kind zuordnen, Ausfälle sehen', async () => {
	await mama.goto('/app/school');
	await expect(mama.getByRole('heading', { name: 'Mit WebUntis verbinden' })).toBeVisible();

	// Zu allgemein gesucht
	await mama.getByLabel('Schule suchen').fill('Schule');
	await mama.getByRole('button', { name: 'Suchen' }).click();
	await expect(mama.getByText(/Zu viele Treffer/)).toBeVisible();

	await mama.getByLabel('Schule suchen').fill('Lindenplatz');
	await mama.getByRole('button', { name: 'Suchen' }).click();
	const found = mama.getByRole('group', { name: 'Gefundene Schulen' });
	await expect(found.getByRole('radio')).toHaveCount(1); // fremde Server fallen weg
	await expect(found).toContainText('Grundschule am Lindenplatz');

	// Falsches Passwort
	await mama.getByLabel('Benutzername').fill(UNTIS_LOGIN.user);
	await mama.getByLabel('Passwort').fill('falsch');
	await mama.getByRole('button', { name: 'Verbinden' }).click();
	await expect(mama.getByText('Benutzername oder Passwort stimmt nicht.')).toBeVisible();

	await mama.getByLabel('Benutzername').fill(UNTIS_LOGIN.user);
	await mama.getByLabel('Passwort').fill(UNTIS_LOGIN.password);
	await mama.getByRole('button', { name: 'Verbinden' }).click();
	await expect(mama.getByText(/Verbunden\. Jetzt noch festlegen/)).toBeVisible();
	const account = mama.getByTestId('untis-account');
	await expect(account).toContainText('Grundschule am Lindenplatz');

	// Passwort liegt verschlüsselt in der Datenbank
	const [row] = await sql<{ password: string; people: { id: number; name: string }[] }[]>`
		select password, people from untis_accounts where family_id = ${familyId}`;
	expect(row.password).not.toContain(UNTIS_LOGIN.password);
	expect(row.people).toEqual([{ type: 5, id: 4711, name: 'Lina Muster' }]);

	// Lina ihren Plan zuordnen: FamHub gleicht sofort ab
	await account.getByLabel(/Lina/).selectOption({ label: 'Lina Muster' });
	await account.getByRole('button', { name: 'Übernehmen' }).click();
	await expect(mama.getByText('Stundenplan zugeordnet.')).toBeVisible();
	await expect(mama.getByTestId('lesson').first()).toBeVisible();
	await expect(mama.locator('[data-testid="lesson"][data-status="cancelled"]')).toHaveCount(5);
	await expect(mama.getByTestId('school-notice').first()).toContainText(
		'Erst zur 2. Stunde (08:45).'
	);
	await expect(mama.getByTestId('school-notice').first()).toContainText('Aula statt R3');
	await axe(mama);

	const state = (await (await fetch(`${MOCK_URL}/untis/_state`)).json()) as Record<string, number>;
	expect(state.timetables).toBeGreaterThan(0);
	// jede Sitzung wird wieder beendet (die mit falschem Passwort kam gar nicht zustande)
	expect(state.logouts).toBe(state.logins - 1);

	const [{ count }] = await sql<{ count: number }[]>`
		select count(*)::int from school_lessons where family_id = ${familyId}`;
	expect(count).toBeGreaterThan(20);

	// Nächste Woche
	await mama.getByRole('link', { name: 'Nächste Woche →' }).click();
	await expect(mama).toHaveURL(/woche=1/);
	await expect(mama.getByTestId('lesson').first()).toBeVisible();

	// Tablet: neuer Bereich „Schule“ mit Wochenraster
	await tablet.goto('/kiosk');
	await openArea(tablet, /Schule/);
	await expect(tablet.getByRole('table', { name: 'Stundenplan' })).toBeVisible();
	await expect(tablet.locator('[data-testid="lesson"][data-status="cancelled"]')).toHaveCount(5);
	await axe(tablet);
});

test('Abfahrten: Haltestelle suchen, einstellen, auf dem Tablet sehen', async () => {
	await mama.goto('/app/departures');
	await mama.getByLabel('Haltestelle suchen').fill('Lindenplatz Musterstadt');
	await mama.getByRole('button', { name: 'Suchen' }).click();
	const found = mama.getByRole('group', { name: 'Gefunden' });
	await expect(found.getByRole('radio')).toHaveCount(1); // Adressen fallen weg
	await expect(found).toContainText('Musterstadt');
	await mama.getByLabel('Anzeigename (optional)').fill('Schulbus');
	await mama.getByLabel('Fußweg (Minuten)').fill('5');
	await mama.getByLabel('Nur diese Linien (optional)').fill('42');
	await mama.getByLabel('Startseite ab').fill(berlinClock(-60));
	await mama.getByLabel('bis').fill(berlinClock(60));
	await mama.getByRole('checkbox', { name: /Lina/ }).check();
	await mama.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(mama.getByText('Haltestelle hinzugefügt.')).toBeVisible();

	const board = mama.getByTestId('departure-board');
	await expect(board).toContainText('Schulbus');
	// Nur Linie 42: Bus 7 fehlt, der Ausfall steht da
	await expect(board.getByTestId('departure')).toHaveCount(3);
	await expect(board).not.toContainText('Hauptbahnhof');
	await expect(board.getByTestId('departure').first()).toContainText('+2');
	await expect(board).toContainText('fällt aus');
	await expect(mama.getByRole('link', { name: 'Datenquellen' })).toHaveAttribute(
		'href',
		'https://transitous.org/sources/'
	);
	await axe(mama);

	// Startseite: im Zeitfenster als Fokus-Karte
	await tablet.goto('/kiosk');
	const [{ id: stopId }] = await sql<{ id: string }[]>`
		select id from transit_stops where family_id = ${familyId}`;
	await expect(focusItem(tablet, `departure:${stopId}`)).toContainText('Bus 42 → Schulzentrum');

	// Bereich „Unterwegs“
	await openArea(tablet, /Unterwegs/);
	await expect(tablet.getByTestId('departure-board')).toContainText('Schulbus');
	await axe(tablet);

	// Zwischenspeicher: mehrfaches Laden fragt Transitous nicht jedes Mal
	const before = (
		(await (await fetch(`${MOCK_URL}/transitous/_state`)).json()) as { stoptimes: number }
	).stoptimes;
	await tablet.reload();
	await mama.reload();
	await expect(tablet.getByTestId('departure-board')).toBeVisible();
	const after = (
		(await (await fetch(`${MOCK_URL}/transitous/_state`)).json()) as { stoptimes: number }
	).stoptimes;
	expect(after).toBe(before);
});

test('Pakete: Nummer erkennen, DHL-Schlüssel prüfen, Zustellung sehen', async () => {
	await mama.goto('/app/parcels');
	// Kein DHL-Schlüssel: nur Link zur Sendungsverfolgung
	await mama.getByLabel('Sendungsnummer').fill('0034 0434 1612 3456 7890');
	await mama.getByLabel('Was ist drin? (optional)').fill('Winterschuhe');
	const [lina] = await sql<{ id: string }[]>`
		select id from members where family_id = ${familyId} and display_name = 'Lina'`;
	await mama.getByLabel('Für wen? (optional)').selectOption(lina.id);
	await mama.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(mama.getByText('Paket wird verfolgt.')).toBeVisible();
	const parcel = mama.getByTestId('parcel').filter({ hasText: 'Winterschuhe' });
	await expect(parcel).toContainText('DHL · 00340434161234567890');
	await expect(parcel.getByTestId('parcel-status')).toHaveText('Noch keine Info');
	await expect(parcel.getByRole('link', { name: /Sendungsverfolgung/ })).toHaveAttribute(
		'href',
		/piececode=00340434161234567890/
	);

	// Doppelt geht nicht
	await mama.getByLabel('Sendungsnummer').fill(DHL_NUMBER);
	await mama.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(mama.getByText('Dieses Paket steht schon in der Liste.')).toBeVisible();

	// Falscher Schlüssel wird abgelehnt, richtiger gespeichert und sofort genutzt
	await mama.getByLabel('API Key').fill('falsch');
	await mama.getByRole('button', { name: 'Prüfen & speichern' }).click();
	await expect(mama.getByText(/DHL lehnt diesen Schlüssel ab/)).toBeVisible();
	await mama.getByLabel('API Key').fill(DHL_KEY);
	await mama.getByRole('button', { name: 'Prüfen & speichern' }).click();
	await expect(mama.getByText('DHL-Schlüssel gespeichert.')).toBeVisible();
	await expect(parcel.getByTestId('parcel-status')).toHaveText('In Zustellung');
	await expect(parcel).toContainText('Die Sendung wurde in das Zustellfahrzeug geladen.');
	await expect(parcel).toContainText('Musterstadt');
	const [fam] = await sql<
		{ key: string }[]
	>`select dhl_api_key as key from families where id = ${familyId}`;
	expect(fam.key).not.toContain(DHL_KEY);

	// Hermes-Paket: nur Link, „Ist da“ von Hand
	await mama.getByLabel('Sendungsnummer').fill('H1001990123456789012');
	await mama.getByRole('button', { name: 'Hinzufügen' }).click();
	const hermes = mama.getByTestId('parcel').filter({ hasText: 'Paket von Hermes' });
	await expect(hermes).toContainText('Paket von Hermes');
	await axe(mama);

	// Geschenk für Lina: Inhalt bleibt geheim – am Tablet nur „Paket von Hermes“
	await mama.getByLabel('Sendungsnummer').fill('H1001990123456789099');
	await mama.getByLabel('Was ist drin? (optional)').fill('Lego Feuerwehr');
	await mama.getByLabel('Für wen? (optional)').selectOption(lina.id);
	await mama.getByLabel(/Geschenk – Inhalt geheim halten/).check();
	await mama.getByRole('button', { name: 'Hinzufügen' }).click();
	const gift = mama.getByTestId('parcel').filter({ hasText: 'Lego Feuerwehr' });
	await expect(gift).toContainText('🎁');
	await sql`update parcels set status = 'out' where number = 'H1001990123456789099'`;

	// Tablet: Fokus-Karte und Liste (ohne Haltestelle, damit nichts die Karte verdrängt)
	await sql`delete from transit_stops where family_id = ${familyId}`;
	await tablet.goto('/kiosk');
	await expect(focusItem(tablet, 'parcels')).toContainText('Winterschuhe');
	await expect(focusItem(tablet, 'parcels')).not.toContainText('Lego');
	await openArea(tablet, /Unterwegs/);
	await expect(tablet.getByTestId('kiosk-parcel').first()).toContainText('Winterschuhe');
	await expect(tablet.getByTestId('kiosk-parcel').first()).toContainText('In Zustellung');
	await expect(tablet.getByTestId('kiosk-parcel').filter({ hasText: 'Lego' })).toHaveCount(0);
	await sql`delete from parcels where number = 'H1001990123456789099'`;

	await hermes.getByRole('button', { name: 'Ist da' }).click();
	await expect(mama.getByRole('region', { name: 'Angekommen' })).toContainText('Paket von Hermes');
	await tablet.goto('/kiosk');
	await expect(focusItem(tablet, 'parcels:arrived')).toContainText('Paket von Hermes');
});

test('Mitteilungen: eigener Schalter für Schule & Pakete', async () => {
	await mama.goto('/app/notifications');
	await expect(mama.getByRole('checkbox', { name: /Schule & Pakete/ })).toBeChecked();
});
