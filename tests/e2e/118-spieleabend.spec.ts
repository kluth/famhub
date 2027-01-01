import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { createFamily, gotoReady, newPage, pairTablet, TABLET } from './helpers';

/** Spieleabend: Tablet/Fernseher zeigt das Spiel, Handys treten per Code/QR bei und spielen mit */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.spieleabend@example.test',
	password: 'spieleabend-118-wuerfel',
	family: 'Familie Spielfreude'
};
const PHONE = { width: 390, height: 844 };
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

async function say(res: { json: () => Promise<unknown> }) {
	return ((await res.json()) as { say: string }).say;
}

async function joinAs(page: Page, name: string) {
	await page.getByLabel('Dein Name').fill(name);
	await page.getByRole('button', { name: 'Los geht’s!' }).click();
	await expect(page.getByTestId('party-me')).toHaveText(name);
}

/** Für axe: ohne Animationen (Einblenden verfälscht sonst die Kontrastmessung) */
async function calm(...pages: Page[]) {
	for (const p of pages) await p.emulateMedia({ reducedMotion: 'reduce' });
}

test('Spieleabend mit Tablet und zwei Handys, auch per Sprache', async ({ browser }) => {
	test.setTimeout(150_000);
	const mama = await createFamily(browser, MAMA);
	await sql`update families set voice_enabled = true, whisper_at_night = false
		where name = ${MAMA.family}`;
	const tablet = await newPage(browser, TABLET);
	await calm(tablet);
	await pairTablet(mama, tablet);

	// Einstieg über die Familienseite
	await gotoReady(tablet, '/kiosk/family');
	await tablet.getByTestId('party-open').click();
	await expect(tablet).toHaveURL(/\/kiosk\/spiele$/);
	const code = (await tablet.getByTestId('party-code').textContent())!.trim();
	expect(code).toMatch(/^[A-HJ-NP-Z]{4}$/);
	await expect(tablet.getByText('Noch niemand')).toBeVisible();
	await expect(tablet.getByRole('button', { name: 'Spiel starten' })).toBeDisabled();
	await axe(tablet);

	// Neu laden verliert den Raum nicht
	await gotoReady(tablet, '/kiosk/spiele');
	await expect(tablet.getByTestId('party-code')).toHaveText(code);

	// Lina: Code von Hand eintippen
	const lina = await newPage(browser, PHONE);
	await calm(lina);
	await gotoReady(lina, '/spiel?code=zz');
	await expect(lina.getByRole('alert')).toContainText('vier Buchstaben');
	await axe(lina);
	await lina.getByLabel('Code vom Fernseher').fill(code.toLowerCase());
	await lina.getByRole('button', { name: 'Beitreten' }).click();
	await expect(lina).toHaveURL(new RegExp(`/spiel/${code}$`));
	await lina.locator('html[data-hydrated]').waitFor({ state: 'attached' });
	await axe(lina);
	await joinAs(lina, 'Lina');
	await expect(lina.getByTestId('party-leader')).toBeVisible();

	// Ben: wie per QR-Code, klein geschrieben
	const ben = await newPage(browser, PHONE);
	await calm(ben);
	await gotoReady(ben, `/spiel/${code.toLowerCase()}`);
	await expect(ben).toHaveURL(new RegExp(`/spiel/${code}$`));
	await joinAs(ben, 'Ben');
	await expect(ben.getByText('Lina sucht das Spiel aus.')).toBeVisible();
	await axe(ben);

	await expect(tablet.getByTestId('party-players')).toContainText('Lina');
	await expect(tablet.getByTestId('party-players')).toContainText('Ben');

	// Fremde und Mitspieler ohne Spielleitung dürfen nicht steuern
	const stranger = await newPage(browser, PHONE);
	expect(
		(await stranger.request.post(`/spiel/${code}/aktion`, { data: { type: 'next' } })).status()
	).toBe(403);
	expect((await stranger.request.get(`/spiel/${code}/stream?once=1`)).status()).toBe(403);
	expect((await stranger.request.get('/spiel/QQQQ/stream?once=1')).status()).toBe(404);
	const benStart = await ben.request.post(`/spiel/${code}/aktion`, {
		data: { type: 'start', game: 'quiz', rounds: 3 }
	});
	expect(benStart.status()).toBe(403);
	expect(
		(
			await ben.request.post(`/spiel/${code}/aktion`, { data: { type: 'kick', playerId: 'x' } })
		).status()
	).toBe(403);

	// Lina startet das Blitz-Quiz vom Handy aus
	await lina.getByText('Blitz-Quiz').click();
	await lina.getByText('3', { exact: true }).click();
	await lina.getByRole('button', { name: 'Spiel starten' }).click();
	// Vorspann: Frage groß, noch ohne Uhr
	await expect(tablet.getByTestId('party-question')).toBeVisible();
	await expect(tablet.getByText('Frage 1 von 3')).toBeVisible();
	await expect(tablet.getByText('Runde 1 von 3')).toBeVisible();
	await axe(tablet);
	await expect(tablet.getByRole('timer')).toBeVisible({ timeout: 10_000 });
	await axe(tablet);

	// Beide antworten: sofort die Auflösung
	await expect(lina.getByTestId('party-option').first()).toBeVisible();
	await axe(lina);
	await lina.getByTestId('party-option').first().click();
	await expect(lina.getByTestId('party-answered')).toBeVisible();
	await expect(tablet.getByText('1 von 2 haben geantwortet')).toBeVisible();
	await ben.getByTestId('party-option').nth(1).click();
	await expect(tablet.getByTestId('party-scores')).toBeVisible();
	await expect(tablet.locator('[data-correct="ja"]')).toHaveCount(1);
	await expect(lina.getByTestId('party-result')).toBeVisible();
	await expect(ben.getByTestId('party-result')).toBeVisible();
	await axe(tablet);

	// Weiter: Lina am Handy, dann das Tablet (für Fernseher ohne Handy der Spielleitung)
	await lina.getByRole('button', { name: 'Nächste Frage' }).click();
	await expect(tablet.getByText('Frage 2 von 3')).toBeVisible();
	// Vorspann überspringen
	await tablet.getByRole('button', { name: 'Los!' }).click();
	await tablet.getByRole('button', { name: 'Auflösen' }).click();
	await expect(ben.getByText('Diesmal nicht geantwortet')).toBeVisible();

	// Per Sprache weiter und Spielstand
	let res = await tablet.request.post('/kiosk/voice', { data: { text: 'Nächste Frage' } });
	expect(await say(res)).toContain('Weiter');
	await expect(tablet.getByText('Frage 3 von 3')).toBeVisible();
	res = await tablet.request.post('/kiosk/voice', { data: { text: 'Wer führt?' } });
	expect(await say(res)).toMatch(/führt mit|Gleichstand/);

	await tablet.getByRole('button', { name: 'Los!' }).click();
	await tablet.getByRole('button', { name: 'Auflösen' }).click();
	// Emoji-Reaktionen fliegen über den Fernseher
	await calm(tablet);
	await tablet.emulateMedia({ reducedMotion: 'no-preference' });
	await ben.getByRole('button', { name: 'Reaktion 😂' }).click();
	await expect(tablet.getByTestId('party-flyer')).toHaveCount(1);
	await calm(tablet);
	await tablet.getByRole('button', { name: 'Zur Siegerehrung' }).click();
	await expect(tablet.getByTestId('party-podium')).toBeVisible();
	await expect(lina.getByTestId('party-podium')).toBeVisible();
	await expect(ben.getByTestId('party-podium')).toBeVisible();
	await axe(tablet);

	// Nochmal: Schätzmeister vom Tablet aus
	await tablet.getByRole('button', { name: 'Nochmal spielen' }).click();
	await tablet.getByRole('radio', { name: /Schätzmeister/ }).click();
	await tablet.getByRole('button', { name: 'Spiel starten' }).click();
	await tablet.getByRole('button', { name: 'Los!' }).click();
	await expect(tablet.getByText('Schätzt am Handy!')).toBeVisible();
	await lina.getByLabel(/Wie|Was|Bei/).fill('1.000');
	await lina.getByRole('button', { name: 'Schätzung abgeben' }).click();
	await ben.getByLabel(/Wie|Was|Bei/).fill('abc');
	await ben.getByRole('button', { name: 'Schätzung abgeben' }).click();
	await expect(ben.getByRole('alert')).toContainText('Zahl');
	await ben.getByLabel(/Wie|Was|Bei/).fill('5');
	await ben.getByRole('button', { name: 'Schätzung abgeben' }).click();
	await expect(tablet.getByTestId('party-reveal')).toContainText('Richtig');

	// Kritzel-Duell: wer malt, sieht das Wort; wer rät, tippt – falsche Tipps landen am Fernseher
	await tablet.getByRole('button', { name: 'Nächste Frage' }).click();
	await tablet.getByRole('button', { name: 'Los!' }).click();
	await tablet.getByRole('button', { name: 'Auflösen' }).click();
	await tablet.getByRole('button', { name: 'Los!' }).click();
	await tablet.getByRole('button', { name: 'Auflösen' }).click();
	await tablet.getByRole('button', { name: 'Zur Siegerehrung' }).click();
	await tablet.getByRole('button', { name: 'Nochmal spielen' }).click();
	await expect(tablet.getByRole('button', { name: 'Spiel starten' })).toBeVisible();
	// Spiel per Sprache wählen und starten
	const kritzel = await tablet.request.post('/kiosk/voice', {
		data: { text: 'Kritzel-Duell spielen' }
	});
	expect(await say(kritzel)).toContain('Kritzel-Duell');
	await expect(tablet.getByText(/malt!$/)).toBeVisible();
	const linaDraws = await lina.getByTestId('party-word').isVisible();
	const [painter, guesser] = linaDraws ? [lina, ben] : [ben, lina];
	const word = (await painter.getByTestId('party-word').textContent())!.trim();
	await axe(painter);
	await tablet.getByRole('button', { name: 'Los!' }).click();
	const pad = painter.getByTestId('party-drawpad');
	await expect(pad).toBeVisible();
	const box = (await pad.boundingBox())!;
	await painter.mouse.move(box.x + 40, box.y + 40);
	await painter.mouse.down();
	await painter.mouse.move(box.x + 200, box.y + 80, { steps: 8 });
	await painter.mouse.move(box.x + 120, box.y + 250, { steps: 8 });
	await painter.mouse.up();
	await expect(tablet.getByTestId('party-sketch').locator('path')).toHaveCount(1);
	await expect(guesser.getByTestId('party-hint')).toHaveText(/^[_ ]+$/);
	await axe(guesser);
	await guesser.getByLabel('Dein Tipp').fill('Zitronenfalter-Quatsch');
	await guesser.getByRole('button', { name: 'Raten' }).click();
	await expect(guesser.getByText('ist es nicht')).toBeVisible();
	await expect(tablet.getByText('„Zitronenfalter-Quatsch“')).toBeVisible();
	await axe(tablet);
	await guesser.getByLabel('Dein Tipp').fill(word.toLowerCase());
	await guesser.getByRole('button', { name: 'Raten' }).click();
	await expect(tablet.getByTestId('party-reveal')).toHaveText(word);
	await expect(guesser.getByTestId('party-result')).toContainText('Richtig');
	await expect(painter.getByTestId('party-result')).toContainText('Erkannt');

	// Ben steigt aus, dann beendet die Sprache den Abend
	await ben.getByRole('button', { name: 'Aussteigen' }).click();
	await expect(ben.getByTestId('party-gone')).toBeVisible();
	res = await tablet.request.post('/kiosk/voice', { data: { text: 'Spieleabend beenden' } });
	expect(await say(res)).toContain('beendet');
	await expect(lina.getByTestId('party-gone')).toBeVisible();
	await expect(tablet).toHaveURL(/\/kiosk$/);
	await gotoReady(lina, `/spiel/${code}`);
	await expect(lina.getByText('Diesen Spieleabend gibt es nicht')).toBeVisible();

	// Per Sprache öffnen
	res = await tablet.request.post('/kiosk/voice', { data: { text: 'Spieleabend starten' } });
	expect(await say(res)).toContain('QR-Code');
});
