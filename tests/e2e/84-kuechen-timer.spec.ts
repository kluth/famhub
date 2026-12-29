import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { createFamily, gotoReady, newPage, pairTablet, TABLET, voiceReady } from './helpers';

/**
 * P10 Küche (Teil 1): mehrere benannte Timer zugleich, bis 4 Stunden, Restzeit und Stopp
 * per Sprache, und nach dem Neuladen sind alle wieder da.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.kueche@example.test',
	password: 'kuechen-timer-84',
	family: 'Familie Küche'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let tablet: Page;

async function speak(text: string) {
	return tablet.evaluate(async (t) => {
		const voice = (window as unknown as { famhubVoice: { sendText(t: string): Promise<void> } })
			.famhubVoice;
		await voice.sendText(t);
	}, text);
}
async function ask(text: string) {
	const r = await tablet.request.post('/kiosk/voice', { data: { text } });
	return ((await r.json()) as { say: string }).say;
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await sql`update families set voice_enabled = true where name = ${MAMA.family}`;
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
});

test.afterAll(async () => {
	await sql.end();
});

test('Kuchen und Nudeln zugleich, Restzeit, Stopp', async () => {
	await gotoReady(tablet, '/kiosk');
	await voiceReady(tablet);
	await speak('Stell einen Timer auf 40 Minuten Kuchen');
	const disc = tablet.getByTestId('timer');
	await expect(disc).toHaveAttribute('aria-label', 'Timer Kuchen');
	await speak('8 Sekunden Nudeln');
	await expect(disc).toHaveAttribute('aria-label', 'Timer Nudeln');

	// Der wartende Kuchen steht im Schnellzugriff
	await disc.getByRole('button', { name: 'Timer verkleinern' }).click();
	await tablet.getByTestId('quick-fab').click();
	await expect(tablet.getByTestId('quick-timer')).toContainText('Kuchen');
	await tablet.getByTestId('quick-fab').click();

	expect(await ask('Wie lange noch Kuchen?')).toMatch(/^Kuchen: noch (39|40) Minuten\.$/);
	const both = await ask('Wie lange laufen die Timer noch?');
	expect(both).toMatch(/^Nudeln: noch \d+ Sekunden\. Kuchen: noch (39|40) Minuten\.$/);

	// Nudeln klingeln groß, danach rückt der Kuchen nach
	await expect(disc).toHaveAttribute('aria-label', 'Timer Nudeln');
	await expect(disc.getByTestId('timer-left')).toHaveText('Fertig! 🎉', { timeout: 15_000 });
	await expect(disc).toBeHidden({ timeout: 15_000 });
	await tablet.getByTestId('quick-fab').click();
	await expect(tablet.getByTestId('quick-timer')).toContainText('Timer: Kuchen');
	await tablet.getByTestId('quick-fab').click();

	// Lange Timer bis 4 Stunden; nach dem Neuladen sind beide wieder da
	await speak('Zwei Stunden Schmorbraten');
	await expect(disc).toHaveAttribute('aria-label', 'Timer Schmorbraten');
	const res = await tablet.request.get('/kiosk/timer');
	const body = (await res.json()) as { timers: { label: string }[] };
	expect(body.timers.map((t) => t.label)).toEqual(['Kuchen', 'Schmorbraten']);
	await gotoReady(tablet, '/kiosk');
	await expect(tablet.getByTestId('timer')).toHaveAttribute('aria-label', 'Timer Kuchen');

	await voiceReady(tablet);
	await speak('Stopp den Kuchen-Timer');
	await expect(tablet.getByTestId('voice-reply')).toContainText('Timer Kuchen gestoppt.');
	await expect(tablet.getByTestId('timer')).toBeHidden();
	expect(await ask('Wie lange noch?')).not.toContain('Kuchen');
	expect(await ask('Wie lange läuft der Timer noch?')).toBe('Schmorbraten: noch 2 Stunden.');
	expect(await ask('Timer aus')).toBe('Timer Schmorbraten gestoppt.');
	expect(await ask('Wie lange läuft der Timer noch?')).toBe('Gerade läuft kein Timer.');
});
