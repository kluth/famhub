import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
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
	name: 'Mama Gast',
	email: 'mama.gast@example.test',
	password: 'oma-kommt-zu-besuch-1',
	family: 'Familie Gast'
};

const inDays = (n: number) =>
	new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + n * 86_400_000)
	);

let mama: Page;
let tablet: Page;
let oma: Page;
let familyId = '';
let mamaId = '';
let omaId = '';

async function axe(page: Page) {
	const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
	expect(result.violations.map((v) => v.id)).toEqual([]);
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await setOwnPin(mama, MAMA.name, '2468');
	await addChild(mama, 'Lina');
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet, 'Flur');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	familyId = fam.id;
	const [m] = await sql<{ id: string }[]>`
		select id from members where family_id = ${familyId} and role = 'parent'`;
	mamaId = m.id;
	await gotoOpen(mama, '/app/settings');
	const box = mama.getByTestId('voice-enabled');
	await box.check();
	await box.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('Sprachsteuerung eingeschaltet.', { exact: false })).toBeVisible();
});

test.afterAll(async () => {
	await sql.end();
});

test('Gast anlegen und per QR aufs Handy holen', async ({ browser }) => {
	await mama.goto('/app/members');
	const guests = mama.getByTestId('guests');
	await guests.getByLabel('Name des Gastes').fill('Oma Hilde');
	await guests.getByLabel('Bis wann?').fill(inDays(3));
	await guests.getByRole('button', { name: 'Gast anlegen' }).click();
	const row = guests.getByTestId('guest').filter({ hasText: 'Oma Hilde' });
	await expect(row).toContainText('bis');
	const [g] = await sql<{ id: string }[]>`
		select id from members where family_id = ${familyId} and role = 'guest'`;
	omaId = g.id;

	// Mehr als 90 Tage geht nicht
	await row.getByLabel('Bis').fill(inDays(120));
	await row.getByRole('button', { name: 'Ändern' }).click();
	await expect(mama.getByText('Höchstens 90 Tage am Stück.')).toBeVisible();

	await row.getByRole('button', { name: 'QR-Code fürs Handy' }).click();
	const qr = row.getByTestId('guest-qr');
	await expect(qr.locator('svg')).toBeVisible();
	await axe(mama);
	const url = await qr.getByTestId('invite-url').inputValue();
	expect(url).toContain('/gast/');

	oma = await newPage(browser);
	await oma.goto(url);
	await expect(oma).toHaveURL(/\/app$/);
	// Einkauf geht, Einstellungen und Mitglieder nicht
	await oma.goto('/app/shopping');
	await expect(oma).toHaveURL(/\/app\/shopping/);
	await gotoOpen(oma, '/app/settings');
	await expect(oma).toHaveURL(/\/app$/);
	await oma.goto('/app/members');
	await expect(oma).toHaveURL(/\/app$/);
	// Der Link gilt nur einmal
	const second = await newPage(browser);
	expect((await second.goto(url))?.status()).toBe(404);
	await second.close();

	await mama.reload();
	await expect(row).toContainText('mit Handy');
});

test('Gast am Tablet: antippen genügt, Medizin darf er abhaken', async () => {
	await tablet.goto('/kiosk');
	await expect(tablet.getByTestId('member-Oma Hilde')).toBeVisible();
	const res = await tablet.request.post('/kiosk/session', {
		data: { memberId: omaId }
	});
	expect((await res.json()) as { ok: boolean }).toEqual({ ok: true });
	const [device] = await sql<{ via: string; member: string }[]>`
		select active_member_via as via, active_member_id as member from devices
		where family_id = ${familyId}`;
	expect(device).toEqual({ via: 'tap', member: omaId });
});

test('Eltern nur am Gesicht erkannt: keine Elternaktion', async () => {
	await sql`update devices set active_member_id = ${mamaId}, active_member_via = 'face',
		active_member_expires_at = now() + interval '5 minutes' where family_id = ${familyId}`;
	const face = await tablet.request.post('/kiosk/voice', {
		data: { text: 'Was fehlt noch an Geschenken?' }
	});
	expect(((await face.json()) as { say: string }).say).toBe(
		'Das verrate ich nur angemeldeten Eltern.'
	);
	await sql`update devices set active_member_via = 'pin' where family_id = ${familyId}`;
	const pin = await tablet.request.post('/kiosk/voice', {
		data: { text: 'Was fehlt noch an Geschenken?' }
	});
	expect(((await pin.json()) as { say: string }).say).toBe('Alle Geschenke sind besorgt.');
});

test('Gast beenden: Handy, Gesicht und Stimme sind weg', async () => {
	await sql`insert into biometric_samples (family_id, member_id, kind, vector, model)
		values (${familyId}, ${omaId}, 'voice', '{0.1,0.2,0.3}'::real[], 'test')`;
	await mama.goto('/app/members');
	const row = mama.getByTestId('guest').filter({ hasText: 'Oma Hilde' });
	await row.getByRole('button', { name: 'Jetzt beenden' }).click();
	await expect(mama.getByText('Gastzugang beendet', { exact: false })).toBeVisible();
	await expect(row).toContainText('beendet');

	const samples = await sql`select id from biometric_samples where member_id = ${omaId}`;
	expect(samples).toHaveLength(0);
	const [member] = await sql<{ user_id: string | null }[]>`
		select user_id from members where id = ${omaId}`;
	expect(member.user_id).toBeNull();

	await oma.goto('/app/shopping');
	await expect(oma).toHaveURL(/\/login/);
	await tablet.goto('/kiosk');
	await expect(tablet.getByTestId('member-Lina')).toBeVisible();
	await expect(tablet.getByTestId('member-Oma Hilde')).toHaveCount(0);
	// Mitgliederliste zeigt sie nicht mehr als Mitglied
	await mama.goto('/app/members');
	await expect(mama.getByRole('link', { name: /Oma Hilde/ })).toHaveCount(0);
});
