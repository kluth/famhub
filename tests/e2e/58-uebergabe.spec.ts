import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, newPage } from './helpers';

/**
 * Übergabe & Haussitter (P16): Mama erstellt für Oma ein Briefing aus den vorhandenen Daten
 * (Allergie, Medizin, Kinderglaube, Schlafenszeit) und für die Nachbarin einen Haussitter-Link,
 * der nur die heutigen Aufgaben zeigt – die Tonne nach dem Müllkalender. Abgehakt mit Foto
 * landet bei den Eltern. Fremde sehen weder Briefing noch Foto.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Staffel',
	email: 'mama.staffel@example.test',
	password: 'uebergabe-an-oma-gisela-7',
	family: 'Familie Staffel'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const berlinDay = (offset = 0) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offset * 86_400_000)
	);
/** Kleinstes gültiges PNG (1×1 Pixel) */
const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
	'base64'
);

let mama: Page;
let guest: Page;
let familyId = '';
let briefing = '';
let sitter = '';

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Pia');
	guest = await newPage(browser, { width: 390, height: 844 });
	const [pia] = await sql<{ id: string; family_id: string }[]>`
		select m.id, m.family_id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family} and m.display_name = 'Pia'`;
	familyId = pia.family_id;
	await sql`update members set health_notes = 'Nussallergie – Notfallset im Rucksack',
		bedtime = '19:30', beliefs = ${['christkind', 'zahnfee']} where id = ${pia.id}`;
	await sql`insert into medications (family_id, member_id, name, dose, times, start_on)
		values (${familyId}, ${pia.id}, 'Fiebersaft', '5 ml', ${['08:00', '20:00']}, ${berlinDay(-1)})`;
	await sql`insert into health_contacts (family_id, kind, name, phone)
		values (${familyId}, 'doctor', 'Dr. Linde', '0221 123456')`;
	await sql`insert into waste_pickups (family_id, date, type, label)
		values (${familyId}, ${berlinDay(1)}, 'rest', 'Restmüll')`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Mama erstellt ein Übergabe-Briefing für Oma', async () => {
	await mama.goto('/app/more');
	await mama.getByRole('link', { name: /Übergabe & Haussitter/ }).click();
	await expect(mama.getByRole('heading', { name: 'Übergabe & Haussitter' })).toBeVisible();
	const form = mama.locator('form[action="?/handover"]');
	await form.getByLabel('An wen').fill('Oma Gisela');
	await form.getByLabel('Bis').fill(berlinDay(1));
	await form.getByLabel('Hinweis (optional)').fill('Schlüssel liegt beim Nachbarn.');
	await form.getByRole('button', { name: 'Briefing-Link erstellen' }).click();
	await expect(mama.getByRole('status')).toContainText('Link erstellt.');
	briefing = (await mama.getByTestId('new-link').getAttribute('href')) ?? '';
	expect(briefing).toMatch(/^\/uebergabe\/[A-Za-z0-9_-]{20,40}$/);
	expect((await new AxeBuilder({ page: mama }).analyze()).violations).toEqual([]);
});

test('Oma sieht ohne Konto alles Wichtige – Tag für Tag', async () => {
	await guest.goto(briefing);
	await expect(guest.getByRole('heading', { name: 'Hallo Oma Gisela!' })).toBeVisible();
	await expect(guest.getByTestId('handover-note')).toHaveText('Schlüssel liegt beim Nachbarn.');
	const child = guest.getByTestId('handover-child');
	await expect(child).toContainText('Nussallergie – Notfallset im Rucksack');
	await expect(child).toContainText('Fiebersaft · 5 ml – 8:00, 20:00');
	await expect(guest.getByTestId('handover-beliefs')).toHaveText(
		'✨ Glaubt noch an Christkind, Zahnfee – bitte nicht verraten.'
	);
	await expect(guest.getByText('Dr. Linde')).toBeVisible();
	const days = guest.getByTestId('handover-day');
	await expect(days).toHaveCount(2);
	await expect(days.first()).toContainText('19:30Pia geht ins Bett');
	await expect(days.first()).toContainText('Tonne raus: Restmüll');
	expect((await new AxeBuilder({ page: guest }).analyze()).violations).toEqual([]);
});

test('Haussitter-Link: nur heute, Tonne nach Müllkalender, Abhaken mit Foto', async () => {
	const form = mama.locator('form[action="?/sitter"]');
	await form.getByLabel('An wen').fill('Frau Berg');
	await form.getByLabel('Bis').fill(berlinDay(3));
	await form.getByLabel('🌱 Blumen gießen').check();
	await form.getByLabel(/Tonnen raus/).check();
	await form.getByLabel('Eigene Aufgaben (eine je Zeile, optional)').fill('Rollläden hoch');
	await form.getByRole('button', { name: 'Haussitter-Link erstellen' }).click();
	await expect(mama.getByTestId('new-link')).toHaveAttribute('href', /^\/haus\//);
	sitter = (await mama.getByTestId('new-link').getAttribute('href')) ?? '';

	await guest.goto(sitter);
	await expect(guest.getByRole('heading', { name: 'Hallo Frau Berg!' })).toBeVisible();
	const todos = guest.getByTestId('sitter-todo');
	await expect(todos).toHaveCount(3);
	await expect(todos.nth(0)).toContainText('Blumen gießen');
	await expect(todos.nth(1)).toContainText('Tonne heute Abend rausstellen: Restmüll');
	await expect(todos.nth(2)).toContainText('Rollläden hoch');
	expect((await new AxeBuilder({ page: guest }).analyze()).violations).toEqual([]);

	const water = todos.nth(0);
	await water.locator('input[type=file]').setInputFiles({
		name: 'blumen.png',
		mimeType: 'image/png',
		buffer: PNG
	});
	await water.getByRole('button', { name: 'Erledigt' }).click();
	await expect(guest.getByRole('status')).toHaveText('Danke! Die Familie weiß Bescheid.');
	await expect(todos.nth(0)).toContainText('Erledigt (mit Foto)');

	// Kein Foto, sondern etwas anderes: abgelehnt
	await todos
		.nth(1)
		.locator('input[type=file]')
		.setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('<svg/>') });
	await todos.nth(1).getByRole('button', { name: 'Erledigt' }).click();
	await expect(guest.getByRole('alert')).toContainText('Bitte ein Foto');
});

test('Eltern sehen das Foto, Fremde nicht; beendete Links sind tot', async () => {
	await mama.goto('/app/uebergabe');
	const log = mama.getByTestId('sitter-log');
	await expect(log).toContainText('Blumen gießen');
	const img = log.getByRole('img', { name: /Foto: Blumen gießen/ });
	await expect(img).toBeVisible();
	const src = (await img.getAttribute('src')) ?? '';
	const own = await mama.request.get(src);
	expect(own.status()).toBe(200);
	expect(own.headers()['content-type']).toBe('image/png');
	const stranger = await guest.request.get(src, { maxRedirects: 0 });
	expect(stranger.status()).not.toBe(200);

	expect((await guest.request.get('/uebergabe/nicht-echt-aber-lang-genug-xyz')).status()).toBe(404);
	const links = mama.getByTestId('handover-link');
	await expect(links).toHaveCount(2);
	await links
		.filter({ hasText: 'Oma Gisela' })
		.getByRole('button', { name: 'Link für Oma Gisela beenden' })
		.click();
	await expect(links).toHaveCount(1);
	expect((await guest.request.get(briefing)).status()).toBe(404);
});
