import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { createFamily, gotoReady, newPage } from './helpers';

/**
 * Urlaubsgerät: Der Fernseher in der Ferienwohnung wird „nur auf Zeit“ gekoppelt und ist nach
 * dem letzten Tag wieder ab. Ohne Touch, Kamera und Mikro steuert man ihn mit den Tasten der
 * Fernbedienung oder mit dem Handy – Pfeile, Bereiche und „Sag es dem Fernseher“.
 */
const PAPA = {
	name: 'Papa',
	email: 'papa.tv@example.test',
	password: 'tv-115-ferienwohnung',
	family: 'Familie Ferienhaus'
};
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
/** Fernseher im Browser: 1280×720 */
const TV = { width: 1280, height: 720 };

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});

async function audit(page: Page, label: string) {
	await page.waitForLoadState('networkidle').catch(() => {});
	let axe = new AxeBuilder({ page }).withTags(TAGS);
	if (new URL(page.url()).pathname.startsWith('/kiosk')) axe = axe.disableRules(['meta-viewport']);
	const { violations } = await axe.analyze();
	const report = violations.map(
		(v) => `${label}: ${v.id} – ${v.help} ${v.nodes[0]?.target.join(' ') ?? ''}`
	);
	expect.soft(report, report.join('\n')).toEqual([]);
}

const berlinDay = (offset: number) =>
	new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offset * 86_400_000)
	);

test('Fernseher im Urlaub: auf Zeit koppeln, mit Tasten und Handy steuern, Ablauf', async ({
	browser
}) => {
	test.setTimeout(180_000);
	const papa = await createFamily(browser, PAPA);
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	await sql`update families set voice_enabled = true, whisper_at_night = false
		where id = ${fam.id}`;

	// Fernseher zeigt den Kopplungscode, Papa koppelt ihn als Fernseher bis in 10 Tagen
	const tv = await newPage(browser, TV);
	await tv.goto('/kiosk');
	await expect(tv).toHaveURL(/\/kiosk\/pair$/);
	const code = (await tv.getByTestId('pairing-code').textContent())!.replace(/\s/g, '');
	await gotoReady(papa, '/app/devices');
	await expect(papa.getByRole('heading', { name: 'Tablets & Fernseher', level: 1 })).toBeVisible();
	await papa.getByLabel('Code vom Tablet oder Fernseher').fill(code);
	await papa.getByLabel('Name (optional)').fill('Ferienwohnung');
	await papa.getByLabel('Gerät', { exact: true }).selectOption('tv');
	await papa.getByLabel('Nur auf Zeit (Urlaub)').check();
	await papa.getByLabel('Letzter Tag').fill(berlinDay(10));
	await audit(papa, 'Koppeln');
	await papa.getByRole('button', { name: 'Koppeln', exact: true }).click();
	await expect(papa.getByText('„Ferienwohnung“ wurde gekoppelt.')).toBeVisible();
	await expect(tv).toHaveURL(/\/kiosk$/, { timeout: 10_000 });

	const [dev] = await sql<
		{
			id: string;
			last_day: string;
			expires_at: Date;
			profile: { kind: string; camera: boolean; mic: boolean };
		}[]
	>`select id, last_day, expires_at, profile from devices where family_id = ${fam.id}`;
	expect(dev.last_day).toBe(berlinDay(10));
	expect(dev.expires_at.getTime()).toBeGreaterThan(Date.now() + 9 * 86_400_000);
	expect(dev.profile).toMatchObject({ kind: 'tv', camera: false, mic: false });

	await gotoReady(papa, '/app/devices');
	await expect(papa.getByTestId('device-stay')).toContainText('noch 10 Tage');
	await expect(papa.getByTestId('device-stay')).toContainText('automatisch gelöscht');

	// Am Fernseher erklärt eine Hilfe die Tasten und zeigt den QR-Code fürs Handy
	const help = tv.getByTestId('tv-help-dialog');
	await expect(help).toBeVisible();
	await expect(help).toContainText('Pfeiltasten');
	await expect(help.locator('svg')).toBeVisible();
	await expect(tv.getByTestId('tv-stay')).toContainText('noch 10 Tage');
	await audit(tv, 'Fernseher Hilfe');
	// Zurück-Taste schließt die Hilfe
	await tv.keyboard.press('Escape');
	await expect(help).toBeHidden();

	// Pfeiltaste: ein Bedienelement bekommt den Fokus, OK (Enter) öffnet es
	await tv.keyboard.press('ArrowDown');
	const focused = await tv.evaluate(() => document.activeElement?.closest('main') !== null);
	expect(focused).toBe(true);
	await tv.keyboard.press('ArrowRight');
	expect(await tv.evaluate(() => document.activeElement?.tagName)).toMatch(/^(A|BUTTON)$/);

	// Farbtasten: grün = Termine, Zurück-Taste (Samsung 10009) wieder zum Start
	await tv.evaluate(() =>
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ColorF1Green', bubbles: true }))
	);
	await expect(tv).toHaveURL(/\/kiosk\/calendar/);
	await tv.evaluate(() =>
		window.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Unidentified', keyCode: 10009, bubbles: true })
		)
	);
	await expect(tv).toHaveURL(/\/kiosk$/);

	// Handy als Fernbedienung: Bereich öffnen, zurück zum Start
	await gotoReady(papa, `/app/fernbedienung?d=${dev.id}`);
	await expect(papa.getByRole('heading', { name: 'Steuern: Ferienwohnung' })).toBeVisible();
	await audit(papa, 'Fernbedienung');
	await papa.getByTestId('remote-areas').getByRole('button', { name: 'Aufgaben' }).click();
	await expect(tv).toHaveURL(/\/kiosk\/chores/, { timeout: 10_000 });
	await papa.getByRole('button', { name: 'Start', exact: true }).click();
	await expect(tv).toHaveURL(/\/kiosk$/, { timeout: 10_000 });

	// Pfeile vom Handy bewegen den Fokus am Fernseher
	await papa.getByRole('button', { name: 'Runter' }).click();
	await expect
		.poll(() => tv.evaluate(() => document.activeElement?.tagName ?? ''), { timeout: 10_000 })
		.toMatch(/^(A|BUTTON)$/);

	// „Sag es dem Fernseher“: kein Mikro am Fernseher – die Antwort erscheint groß
	await papa.getByLabel('Befehl').fill('Wie spät ist es?');
	await papa.getByTestId('remote-say').click();
	await expect(papa.getByText('An „Ferienwohnung“: „Wie spät ist es?“')).toBeVisible();
	const reply = tv.getByTestId('remote-reply');
	await expect(reply).toContainText('Papa: „Wie spät ist es?“', { timeout: 10_000 });
	await expect(reply).not.toContainText('Moment');
	await expect(reply).toContainText(/\d{1,2}/);
	await audit(tv, 'Antwort vom Handy');
	await tv.keyboard.press('Escape');
	await expect(reply).toBeHidden();

	// Per Sprache (hier vom Handy getippt): bis wann gekoppelt?
	await papa.getByLabel('Befehl').fill('Bis wann ist der Fernseher gekoppelt?');
	await papa.getByTestId('remote-say').click();
	await expect(reply).toContainText('auf Zeit gekoppelt', { timeout: 10_000 });

	// Kopplung verlängern und wieder dauerhaft machen
	await gotoReady(papa, '/app/devices');
	await papa.getByTestId('device-stay-edit').locator('summary').click();
	await papa.getByLabel('Letzter Tag').fill(berlinDay(14));
	await papa.getByRole('button', { name: 'Bis dahin koppeln' }).click();
	await expect(papa.getByText('bleibt bis zum')).toBeVisible();
	await expect(papa.getByTestId('device-stay')).toContainText('noch 14 Tage');

	// Urlaub vorbei: nach dem letzten Tag gilt der Schlüssel nicht mehr
	await sql`update devices set expires_at = now() - interval '1 minute' where id = ${dev.id}`;
	await tv.goto('/kiosk');
	await expect(tv).toHaveURL(/\/kiosk\/pair$/);
	await gotoReady(papa, '/app/devices');
	await expect(papa.getByTestId('device-stay')).toHaveCount(0);
	await tv.close();
});
