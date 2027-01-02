import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import {
	MOCK_URL,
	TABLET,
	createFamily,
	loginAdmin,
	newPage,
	pairTablet,
	gotoOpen
} from './helpers';
import { ANTHROPIC_KEY } from './mock-anthropic.mjs';
import { NEWS } from '../../src/lib/news';

test.describe.configure({ mode: 'serial' });

const PORT = Number(process.env.E2E_PORT ?? 4174);
const DIR = join(tmpdir(), `famhub-e2e-backups-${PORT}`);
const UPDATE_DIR = join(DIR, 'vor-updates');
const DAILY_DIR = join(DIR, 'taeglich');
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

const PAPA = {
	name: 'Papa Betrieb',
	email: 'papa.betrieb@example.test',
	password: 'betrieb-geheim-123',
	family: 'Familie Betrieb'
};

let admin: Page;
let papa: Page;
let tablet: Page;

async function axe(page: Page) {
	const result = await new AxeBuilder({ page }).analyze();
	expect(result.violations.map((v) => v.id)).toEqual([]);
}

test.beforeAll(async ({ browser }) => {
	papa = await createFamily(browser, PAPA);
	admin = await newPage(browser);
	await loginAdmin(admin);
	tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet, 'Flur');
});

test.afterAll(async () => {
	await sql.end();
});

test('Betrieb: Sicherungen sehen, herunterladen und Warnungen', async () => {
	// Tägliche Sicherung fehlt → rot
	await mkdir(DAILY_DIR, { recursive: true });
	await admin.goto('/admin');
	const ops = admin.getByTestId('ops');
	await expect(ops).toHaveAttribute('data-level', 'bad');
	await expect(
		ops.getByTestId('ops-item').filter({ hasText: 'Keine tägliche Sicherung' })
	).toBeVisible();
	await expect(ops.getByTestId('ops-daily')).toHaveText('keine gefunden');

	// Alte Sicherung → zu alt; frische → in Ordnung
	const daily = join(DAILY_DIR, 'famhub-2026-01-01_0300.sql.gz');
	await writeFile(daily, 'x');
	const old = new Date(Date.now() - 3 * 24 * 3600_000);
	await utimes(daily, old, old);
	await admin.reload();
	await expect(ops.getByTestId('ops-item').filter({ hasText: 'zu alt' })).toContainText('3 Tage');
	await utimes(daily, new Date(), new Date());
	await admin.reload();
	await expect(ops.getByTestId('ops-item').filter({ hasText: /tägliche Sicherung/i })).toHaveCount(
		0
	);
	await expect(ops.getByTestId('ops-daily')).toContainText('zuletzt');

	// Update mit gescheiterter Sicherung
	await sql`insert into server_settings (key, value) values ('update.last', ${JSON.stringify({
		at: '2026-12-27T10:00:00.000Z',
		from: '1.3.0',
		to: '1.4.0',
		migrations: ['0035_betrieb'],
		backup: null,
		backupError: 'pg_dump ist nicht installiert'
	})}) on conflict (key) do update set value = excluded.value`;
	await admin.reload();
	await expect(
		ops.getByTestId('ops-item').filter({ hasText: 'Sicherung vor dem letzten Update' })
	).toContainText('pg_dump ist nicht installiert');
	await expect(ops.getByTestId('ops-update')).toContainText('1.3.0 → 1.4.0');
	await expect(ops.getByTestId('ops-update')).toContainText('ohne Sicherung');

	// Sicherung vor einem Update: Liste, Download nur für Admins
	await mkdir(UPDATE_DIR, { recursive: true });
	const name = 'famhub-vor-1.4.0-20261227-1000.sql.gz';
	await writeFile(join(UPDATE_DIR, name), 'sicherung');
	await admin.reload();
	await ops.getByText(/Sicherungen vor Updates/).click();
	await expect(ops.getByTestId('update-backups')).toContainText(name);
	await expect(ops.getByTestId('rollback-command')).toContainText(name);
	const download = await admin.request.get(`/admin/sicherung/${name}`);
	expect(download.status()).toBe(200);
	expect(await download.text()).toBe('sicherung');
	expect((await papa.request.get(`/admin/sicherung/${name}`)).status()).toBe(403);
	expect((await admin.request.get('/admin/sicherung/..%2F..%2Fetc%2Fpasswd')).status()).toBe(404);
	expect((await admin.request.get('/admin/sicherung/famhub-vor-x-1.sql.gz')).status()).toBe(404);
	await axe(admin);
	await sql`delete from server_settings where key = 'update.last'`;
});

test('Zweiter Admin: ernennen, der letzte bleibt', async () => {
	await admin.goto('/admin');
	const ops = admin.getByTestId('ops');
	await expect(
		ops.getByTestId('ops-item').filter({ hasText: 'Nur ein Server-Admin' })
	).toBeVisible();
	const row = admin.getByTestId('admin-row').filter({ hasText: PAPA.email });
	await row.getByRole('button', { name: 'Zum Admin machen' }).click();
	await expect(admin.getByText(`${PAPA.name} ist jetzt Server-Admin.`)).toBeVisible();
	await expect(ops.getByTestId('ops-item').filter({ hasText: 'Nur ein Server-Admin' })).toHaveCount(
		0
	);

	// Papa sieht jetzt die Admin-Seite und gibt die Rechte wieder ab
	await papa.goto('/admin');
	await expect(papa.getByRole('heading', { name: 'Server-Administration' })).toBeVisible();
	await papa
		.getByTestId('admin-row')
		.filter({ hasText: PAPA.email })
		.getByRole('button', { name: 'Admin-Rechte entziehen' })
		.click();
	await expect(papa).toHaveURL(/\/app$/);
	expect((await papa.request.get('/admin')).status()).toBe(403);

	// Der letzte Admin kann sich nicht selbst entfernen
	await admin.reload();
	await admin
		.getByTestId('admin-row')
		.first()
		.getByRole('button', { name: 'Admin-Rechte entziehen' })
		.click();
	await expect(admin.getByText('Der letzte Admin bleibt Admin.')).toBeVisible();
});

test('Notfall-Handbuch aus dem Ist-Stand', async () => {
	await admin.goto('/admin');
	await admin.getByRole('link', { name: 'Notfall-Handbuch' }).click();
	await expect(admin).toHaveURL(/\/admin\/handbuch$/);
	await expect(admin.getByTestId('handbook-access')).toContainText(`http://localhost:${PORT}`);
	await expect(admin.getByTestId('handbook-access')).toContainText('bitte einen zweiten Admin');
	const fam = admin.getByTestId('handbook-families');
	await expect(fam).toContainText(PAPA.family);
	await expect(fam).toContainText(PAPA.name);
	await expect(fam).toContainText('Flur');
	await axe(admin);
	expect((await papa.request.get('/admin/handbuch')).status()).toBe(403);
});

test('KI-Status: Nutzung zählen, Ausweichmodell, Monatsgrenze', async () => {
	await papa.request.delete(`${MOCK_URL}/mock/anthropic`);
	await gotoOpen(papa, '/app/settings');
	await expect(papa.getByTestId('ai-usage')).toHaveCount(0);
	const box = papa.getByTestId('voice-enabled');
	await box.check();
	await box.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	await expect(papa.getByText('Sprachsteuerung eingeschaltet.', { exact: false })).toBeVisible();
	const section = papa.locator('#verstehen');
	await section.getByTestId('ai-key').fill(ANTHROPIC_KEY);
	await section.getByTestId('ai-model').selectOption('claude-opus-5-6');
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(papa.getByText(/Anthropic-Schlüssel geprüft und gespeichert/)).toBeVisible();

	const say = async (text: string) => {
		const res = await tablet.request.post('/kiosk/voice', { data: { text } });
		expect(res.status()).toBe(200);
		return (await res.json()) as { say: string };
	};
	const asked = async () =>
		(
			(await (await papa.request.get(`${MOCK_URL}/mock/anthropic`)).json()) as {
				asked: { model: string }[];
			}
		).asked;

	// Das gewählte Modell gibt es nicht mehr: einmal mit dem Ausweichmodell, Hinweis in den Einstellungen
	await papa.request.post(`${MOCK_URL}/mock/anthropic`, { data: { status: 404 } });
	await say('Kannst du mir bitte irgendwas Schönes über Pinguine erzählen');
	const models = (await asked()).map((a) => a.model);
	expect(models.slice(0, 2)).toEqual(['claude-opus-5-6', 'claude-sonnet-5-6']);

	await papa.goto('/app/settings#ki-status');
	await gotoOpen(papa, '/app/settings');
	const status = papa.getByTestId('ai-usage');
	await expect(status).toContainText('Anthropic-Schlüssel');
	await expect(status.getByTestId('ai-model-problem')).toContainText('Claude Opus 5.6');
	await expect(status.getByTestId('ai-model-problem')).toContainText('Claude Sonnet 5.6');
	await expect(status.getByTestId('ai-calls')).toHaveText(/^[1-9]\d*$/);
	await expect(status.getByTestId('ai-cost')).toHaveText('unter 0,01 $');
	await axe(papa);

	// Grenze: falsche Eingabe, dann 5 $ – mit 6 $ Kosten ist sie erreicht und die KI bleibt still
	await status.getByLabel('Höchstens im Monat (Dollar)').fill('0');
	await status.getByRole('button', { name: 'Grenze speichern' }).click();
	await expect(papa.getByText(/zwischen 1 und 1000 Dollar/)).toBeVisible();
	await status.getByLabel('Höchstens im Monat (Dollar)').fill('5');
	await status.getByRole('button', { name: 'Grenze speichern' }).click();
	await expect(papa.getByText('Grenze gespeichert: höchstens 5 $ im Monat.')).toBeVisible();
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	await sql`update ai_usage set cost_micros = 6000000 where family_id = ${fam.id}`;
	await gotoOpen(papa, '/app/settings');
	await expect(status.getByTestId('ai-cap-reached')).toBeVisible();
	await expect(status.getByTestId('ai-cost')).toHaveText('6,00 $');
	const before = (await asked()).length;
	await say('Kannst du mir bitte irgendwas Schönes über Wale erzählen');
	expect((await asked()).length).toBe(before);

	// Neues Modell gewählt: Hinweis weg
	await section.getByTestId('ai-model').selectOption('claude-sonnet-5-6');
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(papa.getByText('Gespeichert.', { exact: true })).toBeVisible();
	await gotoOpen(papa, '/app/settings');
	await expect(status.getByTestId('ai-model-problem')).toHaveCount(0);
});

test('Was ist neu? – nach dem Lesen weg', async () => {
	// Neue Konten sehen nichts; ältere Konten (vor dem Update) die Hinweise
	await papa.goto('/app');
	await expect(papa.getByTestId('news')).toHaveCount(0);
	await sql`update users set news_seen_at = '2026-12-01T00:00:00Z' where email = ${PAPA.email}`;
	await papa.reload();
	const news = papa.getByTestId('news');
	await expect(news).toContainText('Was ist neu?');
	// Der neueste Eintrag steht oben (ältere rutschen nach drei Einträgen heraus)
	await expect(news).toContainText(NEWS[0].title);
	await axe(papa);
	await news.getByRole('button', { name: 'Gelesen' }).click();
	await expect(news).toHaveCount(0);
	await papa.reload();
	await expect(papa.getByTestId('news')).toHaveCount(0);
});
