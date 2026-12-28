import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import postgres from 'postgres';
import { createPushClient } from '../helpers/push-client';
import {
	MOCK_URL,
	TABLET,
	addChild,
	enterPin,
	setOwnPin,
	createFamily,
	focusItem,
	newPage,
	pairTablet,
	openArea
} from './helpers';
import { POLLEN_REGION } from './mock-dwd.mjs';

test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.gesundheit@example.test',
	password: 'gesundheit-geheim-123',
	family: 'Familie Gesund'
};

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

type Payload = {
	title: string;
	body: string;
	url: string;
	actions?: { action: string; title: string; post: string; fields: Record<string, string> }[];
};

let mama: Page;
let tablet: Page;
let familyId: string;
let linaId: string;
const phone = createPushClient();

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
function plusMonths(day: string, n: number) {
	const d = new Date(`${day}T12:00:00Z`);
	d.setUTCMonth(d.getUTCMonth() + n);
	return d.toISOString().slice(0, 10);
}

/** HH:MM in Berlin, um `minutes` verschoben */
const PIN = '2580';
const ORIGIN = `http://localhost:${process.env.E2E_PORT ?? 4174}`;

function berlinClock(minutes: number) {
	return new Intl.DateTimeFormat('en-GB', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).format(new Date(Date.now() + minutes * 60_000));
}
const minutesToday = () => {
	const [h, m] = berlinClock(0).split(':').map(Number);
	return h * 60 + m;
};

async function messages(): Promise<Payload[]> {
	const res = await mama.request.get(`${MOCK_URL}/mock/push`);
	return ((await res.json()) as { id: string; body: string }[])
		.filter((r) => r.id === 'mama-gesundheit')
		.map((r) => JSON.parse(phone.decrypt(Buffer.from(r.body, 'base64'))) as Payload);
}

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
}

test.beforeAll(async ({ browser }) => {
	mama = await createFamily(browser, MAMA);
	await setOwnPin(mama, 'Mama', PIN);
	await addChild(mama, 'Lina');
	[{ id: familyId }] = await sql<{ id: string }[]>`
		select id from families where name = ${MAMA.family}`;
	[{ id: linaId }] = await sql<{ id: string }[]>`
		select id from members where family_id = ${familyId} and display_name = 'Lina'`;
	// Lina ist 3 Monate alt (im 4. Lebensmonat): die U4 ist dran
	await sql`update members set birthday = ${plusMonths(today, -3)} where id = ${linaId}`;
	await sql`update families set state = 'DE-HE' where id = ${familyId}`;
	const sub = await mama.request.post('/app/notifications/subscription', {
		headers: { 'content-type': 'application/json' },
		data: { endpoint: `${MOCK_URL}/mock/push/mama-gesundheit`, keys: phone.keys }
	});
	expect(sub.ok()).toBe(true);
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
});

test.afterAll(async () => {
	await sql.end();
});

test('Medikament: eintragen, Erinnerung mit „Gegeben“, am Tablet abhaken', async () => {
	await mama.goto('/app/more');
	await mama.getByRole('link', { name: /Gesundheit/ }).click();
	await expect(mama).toHaveURL(/\/app\/health$/);
	await expect(mama.getByText('Heute ist kein Medikament dran.')).toBeVisible();

	// Unklare Uhrzeit
	await mama.getByLabel('Für wen?').selectOption(linaId);
	await mama.getByLabel('Medikament', { exact: true }).fill('Amoxicillin');
	await mama.getByLabel('Uhrzeiten').fill('morgens');
	await mama.getByRole('button', { name: 'Eintragen' }).click();
	await expect(mama.getByRole('alert')).toContainText('Uhrzeit');

	// Eine Dosis ist seit 30 Minuten überfällig (kurz nach Mitternacht: eine um 00:00)
	const late = minutesToday() >= 40 ? berlinClock(-30) : '00:00';
	const soon = minutesToday() < 23 * 60 + 30 ? berlinClock(10) : '23:59';
	await mama.getByLabel('Für wen?').selectOption(linaId);
	await mama.getByLabel('Medikament', { exact: true }).fill('Amoxicillin');
	await mama.getByLabel('Menge (optional)').fill('5 ml');
	await mama.getByLabel('Uhrzeiten').fill(`${soon} und ${late}`);
	await mama.getByLabel('…oder so viele Tage').fill('7');
	await mama.getByLabel('Hinweis (optional)').first().fill('nach dem Essen');
	await mama.getByRole('button', { name: 'Eintragen' }).click();
	await expect(mama.getByText('Medikament eingetragen.')).toBeVisible();
	const med = mama.getByTestId('medication');
	await expect(med).toContainText('Amoxicillin · 5 ml');
	await expect(med).toContainText(`Lina · ${[late, soon].sort().join(', ')} · bis`);
	await expect(mama.getByTestId('dose')).toHaveCount(2);

	// Erinnerung an die vergessene Dosis – „Gegeben“ direkt aus der Mitteilung
	if (minutesToday() >= 40) {
		let reminder: Payload | undefined;
		await expect
			.poll(async () => (reminder = (await messages()).find((m) => m.title.includes(late))), {
				timeout: 15_000
			})
			.toBeDefined();
		expect(reminder!.title).toBe(`💊 Lina: Amoxicillin (${late})`);
		expect(reminder!.body).toBe('5 ml – noch nicht abgehakt. Schon gegeben?');
		const action = reminder!.actions![0];
		expect(action.title).toBe('Gegeben');
		const res = await mama.request.post(action.post, {
			form: action.fields,
			headers: {
				origin: `http://localhost:${process.env.E2E_PORT ?? 4174}`,
				'x-sveltekit-action': 'true'
			}
		});
		expect(((await res.json()) as { type: string }).type).toBe('success');
		await mama.reload();
		await expect(mama.getByTestId('dose').filter({ hasText: late })).toContainText('Gegeben');
		// nur einmal erinnert
		await mama.waitForTimeout(3_000);
		expect((await messages()).filter((m) => m.title.includes(late))).toHaveLength(1);
	}

	// Tablet: Fokus-Karte „Gleich Medizin“ und Bereich „Gesundheit“
	await tablet.goto('/kiosk');
	const [{ id: medId }] = await sql<{ id: string }[]>`
		select id from medications where family_id = ${familyId}`;
	// Ohne Anmeldung: nur „Medizin um …“ – kein Mittel, keine Person (es könnte Besuch da sein)
	const doseFocus = focusItem(tablet, `dose:${medId}:${soon}`);
	await expect(doseFocus).toContainText(`Medizin`);
	// Kurz nach Mitternacht stehen zwei Dosen in einer Zeile („um 00:00, 00:21“)
	await expect(doseFocus).toContainText(soon);
	await expect(doseFocus).not.toContainText('Amoxicillin');
	await expect(doseFocus).not.toContainText('Lina');
	// Auch im Schnellzugriff unten rechts – ein Tipp führt zu Gesundheit
	await tablet.getByTestId('quick-fab').click();
	const quick = tablet.getByTestId('quick-doses');
	await expect(quick).toContainText(soon);
	await expect(quick).not.toContainText('Amoxicillin');
	await quick.click();
	await expect(tablet).toHaveURL(/\/kiosk\/health$/);
	await expect(tablet.getByTestId('dose-hidden')).toBeVisible();
	await expect(tablet.getByTestId('kiosk-dose')).toHaveCount(0);
	// Lina angemeldet: sieht ihre Medizin
	await tablet.getByTestId('member-Lina').click();
	await expect(tablet.getByTestId('member-Lina')).toHaveAttribute('aria-pressed', 'true');
	await tablet.goto('/kiosk');
	await expect(focusItem(tablet, `dose:${medId}:${soon}`)).toContainText('Amoxicillin · 5 ml');
	await tablet.getByRole('button', { name: /Abmelden/ }).click();
	await expect(tablet.getByTestId('start')).toHaveAttribute('data-view', 'family');
	await openArea(tablet, /Gesundheit/);
	await tablet.getByRole('button', { name: 'Anzeigen' }).click();
	await tablet.getByTestId('member-Lina').click();
	const dose = tablet.getByTestId('kiosk-dose').filter({ hasText: soon });
	// Medizin hakt nur ein Elternteil ab: Lina angemeldet → abgelehnt, Mama angemeldet → klappt
	const give = dose.getByRole('button', { name: `Amoxicillin ${soon}: gegeben` });
	await give.click();
	await expect(tablet.getByText('Medizin hakt nur Mama oder Papa ab.')).toBeVisible();
	await expect(give).toBeVisible();
	// Auch am Server: als Kind angemeldet wird nichts eingetragen
	const childTry = await tablet.request.post('/kiosk/health?/give', {
		form: { medicationId: medId, time: soon },
		headers: { origin: ORIGIN, 'x-sveltekit-action': 'true' }
	});
	expect(await childTry.text()).toContain('"type":"failure"');
	await tablet.getByTestId('member-Mama').click();
	await enterPin(tablet, PIN);
	await expect(tablet.getByTestId('member-Mama')).toHaveAttribute('aria-pressed', 'true');
	await give.click();
	await expect(
		dose.getByRole('button', { name: `Amoxicillin ${soon}: zurücknehmen` })
	).toBeVisible();
	await axe(tablet);
	// Wer abgehakt hat, steht dabei
	const rows = await sql<{ time: string; given_by: string | null }[]>`
		select time, given_by from medication_doses where medication_id = ${medId} order by time`;
	expect(rows.find((r) => r.time === soon)?.given_by).not.toBeNull();
	await tablet.getByRole('button', { name: /Abmelden/ }).click();

	// Rückgängig am Handy
	await mama.reload();
	await mama.getByRole('button', { name: `Amoxicillin ${soon}: wieder öffnen` }).click();
	await expect(mama.getByText('Wieder offen.')).toBeVisible();
	await expect(mama.getByRole('button', { name: `Amoxicillin ${soon}: gegeben` })).toBeVisible();
	await axe(mama);
});

test('Pollen: Gebiet wählen, Allergie eintragen, Warnung am Tablet', async () => {
	await mama.goto('/app/health');
	const pollen = mama.getByTestId('pollen');
	// Vorschläge aus dem Bundesland zuerst
	await expect(pollen.locator('optgroup[label="In eurem Bundesland"] option')).toHaveCount(2);
	await pollen.getByLabel('Gebiet').selectOption(String(POLLEN_REGION));
	await pollen.getByRole('button', { name: 'Speichern' }).first().click();
	await expect(mama.getByText('Gebiet gespeichert.')).toBeVisible();
	const table = pollen.getByRole('table');
	await expect(table.getByRole('row', { name: /Birke/ })).toContainText('stark');
	await expect(pollen).toContainText(`Stand ${today} 11:00 Uhr`);

	const lina = pollen.getByRole('group', { name: /Lina/ });
	await lina.getByRole('checkbox', { name: 'Birke' }).check();
	await lina.getByRole('checkbox', { name: 'Gräser' }).check();
	await lina.locator('xpath=..').getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('Pollen gespeichert.')).toBeVisible();
	await expect(lina.getByRole('checkbox', { name: 'Birke' })).toBeChecked();
	await axe(mama);

	await tablet.goto('/kiosk');
	await expect(focusItem(tablet, 'pollen')).toContainText('Birke');
	await openArea(tablet, /Gesundheit/);
	await expect(tablet.getByTestId('pollen-person')).toContainText('Birke stark');
	await axe(tablet);
});

test('Vorsorge und Impfungen: U4 dran, abhaken, Impfung planen', async () => {
	await mama.goto('/app/health');
	await mama.getByRole('link', { name: /Lina/ }).click();
	await expect(mama.getByRole('heading', { name: 'Lina' })).toBeVisible();
	const u4 = mama.getByTestId('checkup-U4');
	await expect(u4.getByTestId('state')).toHaveText('jetzt dran');
	await expect(mama.getByTestId('checkup-U7').getByTestId('state')).toHaveText('kommt noch');

	await tablet.goto('/kiosk');
	await expect(focusItem(tablet, `checkup:${linaId}`)).toContainText('U4');

	await u4.getByLabel('U4 am').fill(today);
	await u4.getByRole('button', { name: 'Erledigt: U4' }).click();
	await expect(u4.getByTestId('state')).toContainText('am');

	// Impfung: geimpft + nächste fällig
	const v = mama.getByTestId('vaccinations');
	await v.getByLabel('Impfung').fill('6-fach (DTaP-IPV-Hib-HepB)');
	await v.getByLabel('Geimpft am').fill(today);
	await v.getByLabel('Nächste fällig am').fill(plusMonths(today, 2));
	await v.getByLabel('Hinweis (optional)').fill('2. Dosis');
	await v.getByRole('button', { name: 'Eintragen' }).click();
	await expect(mama.getByText('Impfung eingetragen.')).toBeVisible();
	await expect(v.getByTestId('vaccination-due')).toContainText('6-fach');
	await expect(v.getByTestId('vaccination-due')).toContainText('2. Dosis');
	await axe(mama);

	await v.getByRole('button', { name: 'Geimpft' }).click();
	await expect(mama.getByText('Als geimpft eingetragen.')).toBeVisible();
	await expect(v.getByTestId('vaccination')).toContainText('6-fach');
	await expect(v.getByTestId('vaccination-due')).toHaveCount(0);
});

test('Babysitter: Nummern und Hinweise eintragen, Tablet zeigt alles Wichtige', async () => {
	await mama.goto('/app/health/babysitter');
	// Hessen: Giftnotruf Mainz vorgeschlagen
	await expect(mama.getByLabel('Giftnotruf')).toContainText('Automatisch: Giftnotruf Mainz');
	await mama.getByLabel('Allgemeine Hinweise').fill('Pflaster im Bad, oberste Schublade');
	await mama
		.getByRole('region', { name: 'Notfallnummern und Hinweise' })
		.getByRole('button', { name: 'Speichern' })
		.click();
	await expect(mama.getByText('Gespeichert.')).toBeVisible();

	const contacts = mama.getByTestId('contacts');
	await contacts.getByLabel('Name').fill('Mama');
	await contacts.getByLabel('Telefon').fill('abc');
	await contacts.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(mama.getByRole('alert')).toContainText('Telefon');
	await contacts.getByLabel('Name').fill('Mama');
	await contacts.getByLabel('Telefon').fill('0151 2345678');
	await contacts.getByLabel('Hinweis (optional)').fill('im Restaurant');
	await contacts.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(mama.getByText('Nummer gespeichert.')).toBeVisible();
	await expect(contacts.getByRole('link', { name: '0151 2345678' })).toHaveAttribute(
		'href',
		'tel:01512345678'
	);

	await mama.getByLabel('Allergien, Unverträglichkeiten, Wichtiges').fill('Erdnussallergie');
	await mama.getByLabel('Schlafenszeit').fill('19:30');
	await mama
		.getByRole('form', { name: 'Hinweise zu Lina' })
		.getByRole('button', { name: 'Speichern' })
		.click();
	await expect(mama.getByLabel('Schlafenszeit')).toHaveValue('19:30');
	await axe(mama);

	const until = berlinClock(120);
	await mama.getByLabel('Bis wann?').fill(until);
	await mama.getByRole('button', { name: 'Babysitter-Modus starten' }).click();
	await expect(mama.getByTestId('babysitter-on')).toHaveText(`Läuft bis ${until} Uhr.`);

	await tablet.goto('/kiosk');
	const board = tablet.getByTestId('babysitter');
	await expect(board).toContainText(`Babysitter-Modus bis ${until}`);
	await expect(board).toContainText('112');
	await expect(board.getByTestId('poison')).toContainText('06131 19240');
	await expect(board.getByTestId('sitter-contacts')).toContainText('0151 2345678');
	const child = board.getByTestId('sitter-child');
	await expect(child).toContainText('Lina');
	await expect(child).toContainText('19:30');
	await expect(child).toContainText('Erdnussallergie');
	await expect(board).toContainText('Pflaster im Bad');
	// heutige Medizin auch hier zum Abhaken
	await expect(board.getByTestId('kiosk-dose').first()).toContainText('Amoxicillin');
	await axe(tablet);

	await mama.getByRole('button', { name: 'Jetzt beenden' }).click();
	await expect(mama.getByText('Babysitter-Modus beendet.')).toBeVisible();
	await tablet.reload();
	await expect(tablet.getByTestId('babysitter')).toHaveCount(0);
	await expect(tablet.getByTestId('start')).toBeVisible();
});
