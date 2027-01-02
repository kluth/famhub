import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	TABLET,
	addChild,
	createFamily,
	newPage,
	pairTablet,
	setOwnPin,
	gotoOpen
} from './helpers';

test.describe.configure({ mode: 'serial' });

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

const MAMA = {
	name: 'Mama Raum',
	email: 'mama.raum@example.test',
	password: 'wer-ist-im-raum-1',
	family: 'Familie Raum'
};

const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());

let mama: Page;
let tablet: Page;
let familyId = '';
let mamaId = '';
let linaId = '';

async function say(text: string) {
	const res = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(res.ok()).toBe(true);
	return ((await res.json()) as { say: string }).say;
}

/** Was die Kamera gerade sieht (wie das Tablet es nach dem Beruhigen meldet) */
async function room(ids: string[], strangers = false) {
	const res = await tablet.request.post('/kiosk/presence', {
		data: { state: { ids, strangers } }
	});
	expect(res.ok()).toBe(true);
}

async function signIn(via: 'pin' | 'face' | null) {
	if (!via) {
		await sql`update devices set active_member_id = null where family_id = ${familyId}`;
		return;
	}
	await sql`update devices set active_member_id = ${mamaId}, active_member_via = ${via},
		active_member_expires_at = now() + interval '5 minutes' where family_id = ${familyId}`;
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await setOwnPin(mama, MAMA.name, '2468');
	await addChild(mama, 'Lina');
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet, 'Esstisch');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	familyId = fam.id;
	const rows = await sql<{ id: string; role: string }[]>`
		select id, role from members where family_id = ${familyId}`;
	mamaId = rows.find((r) => r.role === 'parent')!.id;
	linaId = rows.find((r) => r.role === 'child')!.id;
	await gotoOpen(mama, '/app/settings');
	const box = mama.getByTestId('voice-enabled');
	await box.check();
	await box.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('Sprachsteuerung eingeschaltet.', { exact: false })).toBeVisible();
});

test.afterAll(async () => {
	await sql.end();
});

test('Termin „Geheim vor Lina“: am Tablet nur, wenn nur Berechtigte da sind', async () => {
	await mama.goto('/app/calendar/new');
	await mama.getByLabel('Was?').fill('Fahrrad abholen');
	await mama.getByLabel('Datum', { exact: true }).fill(TODAY);
	await mama.getByLabel('Beginn', { exact: true }).fill('23:00');
	await mama.getByLabel('Ende', { exact: true }).fill('23:30');
	const secret = mama.locator('details').filter({ hasText: 'Geheim vor' });
	await secret.locator('summary').click();
	await secret.getByText('Lina', { exact: true }).click();
	await mama.getByRole('button', { name: 'Termin speichern' }).click();
	await expect(mama).toHaveURL(/\/app\/calendar$/);
	const [ev] = await sql<{ hidden_from: string[] }[]>`
		select hidden_from from events where family_id = ${familyId} and title = 'Fahrrad abholen'`;
	expect(ev.hidden_from).toEqual([linaId]);

	// Niemand angemeldet: Geheimes bleibt verborgen
	await signIn(null);
	expect(await say('Was steht heute an?')).not.toContain('Fahrrad');
	// Mama angemeldet und allein im Raum
	await signIn('pin');
	await room([mamaId]);
	expect(await say('Was steht heute an?')).toContain('Fahrrad abholen');
	// Lina kommt dazu
	await room([mamaId, linaId]);
	expect(await say('Was steht heute an?')).not.toContain('Fahrrad');
	// Unbekannte im Raum
	await room([mamaId], true);
	expect(await say('Was steht heute an?')).not.toContain('Fahrrad');
	await room([]);
});

test('Private Notiz: nur für Mama, nie am Tablet ohne sie', async () => {
	await sql`insert into posts (family_id, author_member_id, text, private_to)
		values (${familyId}, ${mamaId}, 'Arzttermin nur für mich', ${mamaId})`;
	await mama.goto('/app/board');
	await expect(mama.getByText('Arzttermin nur für mich')).toBeVisible();
	await expect(mama.getByTestId('note-secret').first()).toContainText('Nur für dich');
	await signIn(null);
	await tablet.goto('/kiosk');
	await expect(tablet.locator('#board-heading')).toBeVisible();
	await expect(tablet.getByText('Arzttermin nur für mich')).toHaveCount(0);
});

test('Besuch: Privates verschwindet vom Tablet, Kinder können ihn nicht beenden', async () => {
	await signIn(null);
	expect(await say('Wir haben Besuch')).toMatch(/^Okay, Besuchsmodus bis/);
	await tablet.goto('/kiosk');
	await expect(tablet.getByTestId('kiosk-company')).toHaveAttribute('data-mode', 'visitors');
	await expect(tablet.locator('#board-heading')).toHaveCount(0);
	expect(await say('Wie viele Punkte habe ich?')).toContain('Gerade ist Besuch da');
	// Ohne angemeldete Eltern bleibt der Besuchsmodus an
	expect(await say('Der Besuch ist weg')).toBe('Besuch beenden können nur Mama oder Papa.');
	await signIn('pin');
	expect(await say('Der Besuch ist weg')).toContain('Ich zeige wieder alles');
	await tablet.reload();
	await expect(tablet.locator('#board-heading')).toBeVisible();
	await expect(tablet.getByTestId('kiosk-company')).toHaveCount(0);
});

test('Party aus den Einstellungen: nur Uhr, Timer, Ablauf und Witze', async () => {
	await gotoOpen(mama, '/app/settings');
	const box = mama.getByTestId('company-settings');
	await box.getByTestId('company-mode').selectOption('party');
	await box.getByLabel(/Bis/).fill('23:45');
	await box.getByRole('button', { name: 'Starten' }).click();
	await expect(box.getByTestId('company-on')).toHaveText('Party bis 23:45.');
	await tablet.goto('/kiosk');
	await expect(tablet.getByTestId('party')).toBeVisible();
	await expect(tablet.getByTestId('kiosk-company')).toHaveAttribute('data-mode', 'party');
	await expect(tablet.getByTestId('tiles')).toHaveCount(0);
	await box.getByTestId('company-end').click();
	await expect(box.getByTestId('company-on')).toHaveCount(0);
	await tablet.reload();
	await expect(tablet.getByTestId('party')).toHaveCount(0);
});

test('„Was speicherst du?“ und Kamera aus', async () => {
	expect(await say('Was speicherst du?')).toContain('keine Fotos, keine Videos');
	expect(await say('Kamera aus')).toContain('eine Stunde aus');
	const [dev] = await sql<{ camera_off_until: Date | null }[]>`
		select camera_off_until from devices where family_id = ${familyId}`;
	expect(dev.camera_off_until!.getTime()).toBeGreaterThan(Date.now() + 50 * 60_000);
	await tablet.goto('/kiosk');
	// Ohne Kamera und Mikro: kein Mikrofonknopf, dafür „wieder an“
	await expect(tablet.getByTestId('camera-on')).toBeVisible();
	await expect(tablet.getByTestId('voice-mic')).toHaveCount(0);
	await tablet.getByTestId('camera-on').click();
	await expect(tablet.getByTestId('camera-on')).toHaveCount(0);
	await expect(tablet.getByTestId('voice-mic')).toBeVisible();
});
