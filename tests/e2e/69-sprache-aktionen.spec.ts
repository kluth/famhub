import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	MOCK_URL,
	TABLET,
	addChild,
	createFamily,
	gotoReady,
	newPage,
	pairTablet,
	setOwnPin
} from './helpers';
import { PICNIC_LOGIN } from './mock-picnic.mjs';

/**
 * Aktionen per Sprache (P2): „Sag Papa …“, Termin anlegen (Kinder fragen, andere Erwachsene
 * entscheiden selbst), Wochenbriefing mit Band und den Picnic-Korb mit Daumen-Bestätigung.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Sprich',
	email: 'mama.sprich@example.test',
	password: 'sag-es-dem-tablet-7',
	family: 'Familie Sprich'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let tablet: Page;
const ids: Record<string, string> = {};
let familyId = '';

const send = async (text: string, pending?: unknown) => {
	const r = await tablet.request.post('/kiosk/voice', { data: { text, pending } });
	expect(r.status()).toBe(200);
	return (await r.json()) as { say: string; week?: { label: string; items: string[] }[] };
};
const say = async (text: string, pending?: unknown) => (await send(text, pending)).say;
const login = async (memberId: string, pin?: string) => {
	const r = await tablet.request.post('/kiosk/session', { data: { memberId, pin } });
	expect(r.status()).toBe(200);
};

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	await fetch(`${MOCK_URL}/picnic/_reset`, { method: 'POST' });
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');
	await setOwnPin(mama, MAMA.name, '2580');
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const rows = await sql<{ id: string; display_name: string; family_id: string }[]>`
		select m.id, m.display_name, m.family_id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family}`;
	for (const r of rows) ids[r.display_name] = r.id;
	familyId = rows[0].family_id;
	const [papa] = await sql<{ id: string }[]>`
		insert into members (family_id, role, display_name, avatar, color)
		values (${familyId}, 'parent', 'Thomas', '🐻', '#ea580c') returning id`;
	ids.Thomas = papa.id;
	await sql`update families set voice_enabled = true where id = ${familyId}`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Rufname in den Einstellungen, dann „Sag Papa …“ vom Kind', async () => {
	await gotoReady(mama, `/app/members/${ids.Thomas}`);
	await mama.getByLabel('So nennen die Kinder diese Person (optional)').fill('Papa');
	await mama.getByRole('button', { name: 'Speichern' }).first().click();
	await expect(mama.getByText('Profil gespeichert.')).toBeVisible();

	await login(ids.Lina);
	expect(await say('Sag Papa, ich habe eine Eins in Mathe')).toBe(
		'Okay, ich schicke Papa: „Ich habe eine Eins in Mathe“'
	);
	const [msg] = await sql<{ text: string; to_member_id: string; duration_ms: number }[]>`
		select text, to_member_id, duration_ms from voice_messages where family_id = ${familyId}`;
	expect(msg).toEqual({
		text: 'Ich habe eine Eins in Mathe',
		to_member_id: ids.Thomas,
		duration_ms: 0
	});
});

test('Kinder wünschen sich Termine – die Eltern tragen ein', async () => {
	await login(ids.Lina);
	expect(await say('Trag Samstag Kindergeburtstag bei Jonas ein')).toMatch(
		/^Ich frage eure Eltern, ob Kindergeburtstag bei Jonas (am Samstag|heute|morgen|übermorgen) eingetragen wird\.$/
	);
	await gotoReady(mama, '/app/calendar');
	const req = mama.getByTestId('event-request');
	await expect(req).toContainText('Kindergeburtstag bei Jonas');
	await expect(req).toContainText('von Lina');
	await req.getByRole('button', { name: 'Eintragen' }).click();
	await expect(mama.getByTestId('event-requests')).toHaveCount(0);
	const ev =
		await sql`select 1 from events where family_id = ${familyId} and title = 'Kindergeburtstag bei Jonas' and all_day`;
	expect(ev).toHaveLength(1);
});

test('Eltern: Rückfrage mit Konfliktprüfung, Termin für Papa wird eine Anfrage', async () => {
	await login(ids[MAMA.name], '2580');
	const first = await say('Trag morgen um 15 Uhr Zahnarzt für Lina ein');
	expect(first).toBe('Morgen um 15 Uhr: Zahnarzt für Lina. Soll ich das eintragen?');
	expect(await say('Ja', { need: 'confirm', action: 'event' })).toBe('Eingetragen: Zahnarzt.');
	const second = await say('Neuer Termin morgen um halb vier Logopädie für Lina');
	expect(second).toBe(
		'Morgen um 15 Uhr 30: Logopädie für Lina. Achtung, da ist schon Zahnarzt um 15 Uhr. Soll ich das eintragen?'
	);
	expect(await say('Nein', { need: 'confirm', action: 'event' })).toBe(
		'Okay, dann trage ich nichts ein.'
	);
	expect(await say('Trag Freitag um 19 Uhr Stammtisch für Papa ein')).toMatch(
		/^Das betrifft Thomas – ich frage nach, ob Stammtisch .* um 19 Uhr passt\.$/
	);
	const [r] = await sql<{ to_member_id: string; status: string }[]>`
		select to_member_id, status from event_requests where family_id = ${familyId} and title = 'Stammtisch'`;
	expect(r).toEqual({ to_member_id: ids.Thomas, status: 'asked' });
	const events = await sql<
		{ title: string }[]
	>`select title from events where family_id = ${familyId} order by title`;
	expect(events.map((e) => e.title)).toEqual(['Kindergeburtstag bei Jonas', 'Zahnarzt']);
});

test('Wochenbriefing mit Band', async () => {
	const res = await send('Was steht diese Woche an?');
	expect(res.say).toMatch(/^Deine Woche\. /);
	expect(res.say).toContain('Morgen: Zahnarzt (Lina) um 15 Uhr');
	expect(res.week?.length).toBeGreaterThan(0);
	expect(res.week?.some((d) => d.items.includes('15:00 Zahnarzt (Lina)'))).toBe(true);
});

test('Picnic-Korb per Sprache: Zusammenfassung, Daumen hoch, abgehakt', async () => {
	// Picnic verbinden (Mock mit SMS-Code)
	await gotoReady(mama, '/app/shopping/picnic');
	await mama.getByLabel('E-Mail bei Picnic').fill(PICNIC_LOGIN.email);
	await mama.getByLabel('Passwort bei Picnic').fill(PICNIC_LOGIN.password);
	await mama.getByRole('button', { name: 'Verbinden' }).click();
	await mama.getByRole('textbox', { name: 'Code aus der SMS' }).fill(PICNIC_LOGIN.otp);
	await mama.getByRole('button', { name: 'Bestätigen' }).click();
	await expect(mama.getByRole('heading', { name: 'Code aus der SMS' })).toHaveCount(0);

	const [list] = await sql<{ id: string }[]>`
		select id from shopping_lists where family_id = ${familyId} order by position, created_at limit 1`;
	for (const [name, quantity] of [
		['Milch', null],
		['Bananen', '2'],
		['Zahnseide', null]
	]) {
		await sql`insert into shopping_items (family_id, list_id, name, quantity, category)
			values (${familyId}, ${list.id}, ${name}, ${quantity}, 'sonstiges')`;
	}
	await login(ids[MAMA.name], '2580');
	const offer = await say('Füll den Picnic-Korb');
	expect(offer).toBe(
		'Für 2 von 3 Sachen habe ich etwas bei Picnic gefunden, zusammen etwa 4,77 Euro. Nicht gefunden: Zahnseide. Soll ich das in den Korb legen? Daumen hoch reicht.'
	);
	const done = await say('Ja', { need: 'confirm', action: 'picnic' });
	expect(done).toMatch(/^2 Sachen liegen im Picnic-Korb und sind von der Liste abgehakt\./);
	const state = (await (await fetch(`${MOCK_URL}/picnic/_state`)).json()) as {
		cart: { id: string; count: number }[];
	};
	expect(state.cart).toEqual([
		{ id: 's1001', count: 1 },
		{ id: 's2001', count: 2 }
	]);
	const open = await sql<
		{ name: string }[]
	>`select name from shopping_items where list_id = ${list.id} and not checked`;
	expect(open.map((o) => o.name)).toEqual(['Zahnseide']);
});
