import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	TABLET,
	addChild,
	createFamily,
	enterPin,
	gotoReady,
	newPage,
	pairTablet,
	setOwnPin,
	gotoOpen
} from './helpers';

/**
 * Fällt aus am Tablet und per Sprache: Kind antippen oder „Ben ist heute krank“ sagen –
 * eintragen dürfen nur Eltern, per Sprache erst nach einem „Ja“.
 */
test.describe.configure({ mode: 'serial' });

const PARENT = {
	name: 'Mama',
	email: 'mama.ausfall@example.test',
	password: 'gute-besserung-123',
	family: 'Familie Schnupfen'
};
const PIN = '2580';
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let parent: Page;
let tablet: Page;
let familyId: string;
const ids: Record<string, string> = {};
const berlinDay = (offset = 0) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offset * 86_400_000)
	);

async function absences(name: string) {
	return sql<{ from_day: string; to_day: string; reason: string }[]>`
		select from_day, to_day, reason from absences
		where family_id = ${familyId} and member_id = ${ids[name]} order by from_day`;
}

type Reply = { say: string; pending?: unknown; understood: boolean };
async function say(text: string, pending?: unknown): Promise<Reply> {
	const res = await tablet.request.post('/kiosk/voice', { data: { text, pending } });
	expect(res.status()).toBe(200);
	return (await res.json()) as Reply;
}

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, PARENT);
	await setOwnPin(parent, 'Mama', PIN);
	await addChild(parent, 'Lina');
	await addChild(parent, 'Ben');
	tablet = await newPage(browser, TABLET);
	await pairTablet(parent, tablet);
	const rows = await sql<{ id: string; family_id: string; display_name: string }[]>`
		select m.id, m.family_id, m.display_name from members m
		join families f on f.id = m.family_id where f.name = ${PARENT.family}`;
	familyId = rows[0].family_id;
	for (const r of rows) ids[r.display_name] = r.id;
});

test.afterAll(async () => {
	await sql.end();
});

test('Am Tablet: Kind krank melden – nur Eltern, „Wieder da“ hebt es auf', async () => {
	await gotoReady(tablet, '/kiosk/family?tab=away');
	const lina = tablet.getByTestId('kiosk-away').getByRole('listitem').filter({ hasText: 'Lina' });
	const ask = tablet.getByText('Mama oder Papa: tippt unten auf euer Bild 👇');

	// Ein Kind darf das nicht selbst eintragen
	await lina.getByRole('button', { name: '🤒 krank' }).click();
	await tablet
		.getByRole('dialog', { name: 'Wie lange?' })
		.getByRole('button', { name: 'Heute und morgen' })
		.click();
	await expect(ask).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	await expect(tablet.getByText('Das tragen Mama oder Papa ein.')).toBeVisible();
	expect(await absences('Lina')).toEqual([]);

	// Mama: mit PIN
	await lina.getByRole('button', { name: '🤒 krank' }).click();
	await tablet
		.getByRole('dialog', { name: 'Wie lange?' })
		.getByRole('button', { name: 'Heute und morgen' })
		.click();
	await expect(ask).toBeVisible();
	await tablet.getByTestId('member-Mama').click();
	await enterPin(tablet, PIN);
	await expect(lina.getByTestId('away-status')).toContainText('🤒 krank · bis');
	expect(await absences('Lina')).toEqual([
		{ from_day: berlinDay(), to_day: berlinDay(1), reason: 'sick' }
	]);

	// In der App steht es auch
	await parent.goto('/app/escort');
	await expect(parent.getByTestId('absence')).toContainText('Lina 🤒 krank');

	// Wieder gesund
	await lina.getByRole('button', { name: 'Wieder da' }).click();
	await expect(ask).toBeVisible();
	await tablet.getByTestId('member-Mama').click();
	await enterPin(tablet, PIN);
	await expect(lina.getByTestId('away-status')).toBeHidden();
	await expect(lina.getByRole('button', { name: '🤒 krank' })).toBeVisible();
	expect(await absences('Lina')).toEqual([]);
});

test('Per Sprache: „Ben ist heute krank“ – Rückfrage, dann eingetragen; „wieder gesund“', async () => {
	// Sprachsteuerung an
	await gotoOpen(parent, '/app/settings');
	const box = parent.getByTestId('voice-enabled');
	await box.check();
	await box.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText(/Sprachsteuerung eingeschaltet/)).toBeVisible();

	// Niemand angemeldet: freundlich ablehnen
	await tablet.getByRole('button', { name: /Abmelden/ }).click();
	await expect(tablet.getByText('Wer bist du?')).toBeVisible();
	const child = await say('Ben ist heute krank');
	expect(child.say).toContain('gute Besserung, Ben!');
	expect(child.say).toContain('Mama oder Papa');
	expect(child.pending).toBeUndefined();

	// Mama angemeldet: Rückfrage, „Nein“ trägt nichts ein
	await gotoReady(tablet, '/kiosk');
	await tablet.getByTestId('member-Mama').click();
	await enterPin(tablet, PIN);
	const ask = await say('Ben ist heute krank');
	expect(ask.say).toBe(
		'Soll ich eintragen: Ben ist heute krank? Dann muss niemand bringen oder abholen. Gute Besserung!'
	);
	expect(ask.pending).toEqual({ need: 'confirm', action: 'absence' });
	expect((await say('Nein', ask.pending)).say).toBe('Okay, dann trage ich nichts ein.');
	expect(await absences('Ben')).toEqual([]);

	const again = await say('Ben ist heute krank');
	const done = await say('Ja', again.pending);
	expect(done.say).toBe('Eingetragen. Ben muss heute niemand bringen oder abholen.');
	expect(await absences('Ben')).toEqual([
		{ from_day: berlinDay(), to_day: berlinDay(), reason: 'sick' }
	]);

	const back = await say('Ben ist wieder gesund');
	expect(back.say).toBe(
		'Schön! Ab heute gilt für Ben wieder der Wochenplan fürs Bringen und Abholen.'
	);
	expect(await absences('Ben')).toEqual([]);
});
