import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
	MOCK_URL,
	TABLET,
	addChild,
	createFamily,
	newPage,
	pairTablet,
	voiceReady,
	gotoOpen
} from './helpers';

test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.morgen@example.test',
	password: 'guten-morgen-123',
	family: 'Familie Frühaufsteher'
};

const TZ = 'Europe/Berlin';
const now = new Date();
const berlin = (d: Date, opts: Intl.DateTimeFormatOptions) =>
	new Intl.DateTimeFormat('en-GB', { timeZone: TZ, ...opts }).format(d);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now);
/** Losgehen in 30 Minuten – so ist jetzt gerade „Morgen“ */
const leaveAt = berlin(new Date(now.getTime() + 30 * 60_000), {
	hour: '2-digit',
	minute: '2-digit',
	hourCycle: 'h23'
});
const minutesNow = Number(berlin(now, { hour: '2-digit', hourCycle: 'h23' })) * 60;
/** Bundesweite Feiertage (wie in src/lib/morning.ts, hier ohne App-Importe) */
function isHoliday(date: string): boolean {
	const y = Number(date.slice(0, 4));
	const a = y % 19,
		b = Math.floor(y / 100),
		c = y % 100;
	const h =
		(19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
	const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
	const m = Math.floor((a + 11 * h + 22 * l) / 451);
	const easter = Date.UTC(
		y,
		Math.floor((h + l - 7 * m + 114) / 31) - 1,
		((h + l - 7 * m + 114) % 31) + 1
	);
	const day = (offset: number) => new Date(easter + offset * 86_400_000).toISOString().slice(0, 10);
	const fixed = ['01-01', '05-01', '10-03', '12-25', '12-26'].map((md) => `${y}-${md}`);
	return [...fixed, day(-2), day(1), day(39), day(50)].includes(date);
}
const weekday = ((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;

// Kurz vor Mitternacht oder an Feiertagen gibt es keinen Morgen zum Testen
test.skip(
	minutesNow >= 23 * 60 || minutesNow < 90 || isHoliday(today),
	'Kein Schulmorgen möglich (Uhrzeit oder Feiertag)'
);

let parent: Page;

/** Barrierefreiheit wie in 14-a11y (Zoomsperre am Tablet ist dort gewollt) */
async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}
let tablet: Page;

async function spoken(): Promise<string[]> {
	const res = await tablet.request.get(`${MOCK_URL}/mock/tts`);
	return ((await res.json()) as { spoken: { text: string }[] }).spoken.map((s) => s.text);
}

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, MAMA);
	await addChild(parent, 'Lina');
	tablet = await newPage(browser, TABLET);
	await pairTablet(parent, tablet);
	await gotoOpen(parent, '/app/settings');
	const box = parent.getByTestId('voice-enabled');
	await box.check();
	await box.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Sprachsteuerung eingeschaltet.', { exact: false })).toBeVisible();
});

test('Eltern richten den Morgen ein', async () => {
	await parent.goto('/app/more');
	await parent.getByRole('link', { name: /Morgen/ }).click();
	await expect(parent).toHaveURL(/\/app\/morning$/);

	const lina = parent.getByTestId('plan-Lina');
	await expect(lina.getByTestId('plan-today')).toHaveText('Heute kein Morgen-Fahrplan.');
	for (const day of [
		'Montag',
		'Dienstag',
		'Mittwoch',
		'Donnerstag',
		'Freitag',
		'Samstag',
		'Sonntag'
	]) {
		await lina.getByLabel(`${day} losgehen um`).fill(leaveAt);
	}
	await lina.getByRole('button', { name: 'Vorschlag einfügen' }).click();
	await expect(lina.getByTestId('plan-step')).toHaveCount(7);
	// Einen Schritt entfernen, einen eigenen anhängen und nach oben schieben
	await lina.getByRole('button', { name: 'Schritt 5 entfernen' }).click();
	await lina.getByRole('button', { name: 'Schritt', exact: true }).click();
	await lina.getByLabel('Schritt 7', { exact: true }).fill('Vitamine nehmen');
	await lina.getByLabel('Bild für Schritt 7').selectOption('💊');
	await lina.getByRole('button', { name: 'Schritt 7 nach oben' }).click();
	await lina.getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Morgen gespeichert.')).toBeVisible();
	await expect(lina.getByTestId('plan-today')).toHaveText(`Heute los um ${leaveAt}`);
	await expect(lina.getByLabel('Schritt 6', { exact: true })).toHaveValue('Vitamine nehmen');

	// Mitnehmen: heute Turnbeutel, und Badesachen bei „Schwimm…“-Terminen
	await parent.getByRole('button', { name: 'Neuer Eintrag' }).click();
	await parent.getByLabel('Was mitnehmen?').fill('Turnbeutel');
	await parent.getByLabel('Für wen?').selectOption({ label: 'Lina' });
	await parent
		.getByRole('group', { name: 'Wochentage' })
		.locator(`input[value="${weekday}"]`)
		.check({ force: true });
	await parent.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(parent.getByText('Regel hinzugefügt.')).toBeVisible();

	await parent.getByRole('button', { name: 'Neuer Eintrag' }).click();
	await parent.getByLabel('Was mitnehmen?').fill('Badesachen');
	await parent.getByLabel('Bild', { exact: true }).selectOption('🩱');
	await parent.getByText('Bei Termin oder Fach').click();
	await parent.getByLabel('Termin oder Schulfach enthält').fill('Schwimm');
	await parent.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(parent.getByTestId('pack-rule')).toHaveCount(2);
	await expect(parent.getByTestId('pack-rule').nth(1)).toContainText(
		'Alle · Termin oder Fach enthält „Schwimm“'
	);
	await expect(lina.getByTestId('plan-today')).toHaveText(
		`Heute los um ${leaveAt} · mitnehmen: Turnbeutel`
	);

	// Ohne Wochentag und Stichwort geht es nicht
	await parent.getByRole('button', { name: 'Neuer Eintrag' }).click();
	await parent.getByLabel('Was mitnehmen?').fill('Mütze');
	await parent.getByText('An festen Tagen').click();
	await parent.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(parent.getByText('Bitte Wochentage wählen', { exact: false })).toBeVisible();
});

test('Erste Bewegung: das Tablet sagt den Tag an – einmal', async () => {
	await tablet.goto('/kiosk');
	await expect(tablet.getByTestId('voice-mic')).toBeVisible({ timeout: 10_000 });
	const before = (await spoken()).length;
	await tablet.evaluate(() => (window as unknown as { famhubMotion: () => void }).famhubMotion());
	await expect(tablet.getByTestId('voice-reply')).toContainText('Guten Morgen!', {
		timeout: 10_000
	});
	await expect
		.poll(async () => (await spoken()).slice(before).join(' '))
		.toContain(`Lina, los geht es um`);
	expect((await spoken()).slice(before).join(' ')).toContain('Denk an Turnbeutel.');
	// Am selben Tag nicht noch einmal
	const res = await tablet.request.post('/kiosk/morning', { data: { announce: true } });
	expect(await res.json()).toEqual({ say: null });
});

test('Am Tablet: Fahrplan abhaken, Zeit sehen, Mitbringliste', async () => {
	await tablet.goto('/kiosk');
	const card = tablet.getByTestId('morning-Lina');
	await expect(card).toBeVisible();
	await expect(card.getByTestId('morning-leave')).toContainText(leaveAt);
	await expect(card.getByTestId('morning-remaining')).toHaveText(/noch (29|30|31) Minuten/);
	await expect(card.getByTestId('morning-step')).toHaveCount(7);
	await expect(card.getByTestId('morning-step').nth(5)).toContainText('Vitamine nehmen');
	await expect(card).toContainText('Fahrplan · 0 von 7');
	await axe(tablet);

	await card.getByTestId('morning-step').first().click();
	await expect(card.getByTestId('morning-step').first()).toHaveAttribute('aria-pressed', 'true');
	await expect(card).toContainText('Fahrplan · 1 von 7');
	const pack = card.getByTestId('morning-pack');
	await expect(pack).toHaveCount(1);
	await expect(pack).toContainText('Turnbeutel');
	await expect(pack).toContainText(`Wie jeden`);
	await pack.click();
	await expect(pack).toHaveAttribute('aria-pressed', 'true');

	// Bleibt nach dem Neuladen abgehakt
	await tablet.reload();
	await expect(card.getByTestId('morning-step').first()).toHaveAttribute('aria-pressed', 'true');
	await expect(card.getByTestId('morning-pack')).toHaveAttribute('aria-pressed', 'true');

	// Alles fertig: Konfetti
	const steps = card.getByTestId('morning-step');
	for (let i = 1; i < 7; i++) await steps.nth(i).click();
	await expect(tablet.getByText('Lina ist fertig!')).toBeVisible();
	await tablet.getByRole('button', { name: 'Schließen' }).click();

	// Fremde oder unbekannte Personen lassen sich nicht abhaken
	const res = await tablet.request.post('/kiosk/morning', {
		data: { toggle: 'steps', memberId: '00000000-0000-0000-0000-000000000000', key: 'abc' }
	});
	expect(await res.json()).toEqual({ ok: false });
	expect(
		(
			await tablet.request.post('/kiosk/morning', {
				data: { toggle: 'x', memberId: 'a', key: 'b' }
			})
		).status()
	).toBe(400);

	// „Übersicht“ zeigt wieder die normale Startseite
	await tablet.getByRole('button', { name: 'Übersicht' }).click();
	await expect(card).toBeHidden();
	await expect(tablet.getByRole('heading', { name: 'Pinnwand' })).toBeVisible();
});

test('Sprach-Timer: „Zwei Minuten Zähneputzen“', async () => {
	const res = await tablet.request.post('/kiosk/voice', {
		data: { text: 'Zwei Minuten Zähneputzen' }
	});
	const reply = (await res.json()) as { say: string; timer: unknown; followUp: boolean };
	expect(reply.say).toBe("Okay! 2 Minuten Zähneputzen. Los geht's!");
	expect(reply.timer).toMatchObject({ seconds: 120, label: 'Zähneputzen' });
	expect(reply.followUp).toBe(false);

	await tablet.goto('/kiosk');
	await voiceReady(tablet);
	// Feste Ansagen kommen nach dem ersten Mal aus dem Zwischenspeicher des Servers – also auf
	// die Anfrage des Tablets achten, nicht nur auf den Sprachdienst
	const timesUp = tablet.waitForRequest(
		(r) =>
			r.url().endsWith('/kiosk/voice/speech') && (r.postData() ?? '').includes('Die Zeit ist um!'),
		{ timeout: 20_000 }
	);
	await tablet.evaluate(async () => {
		const voice = (window as unknown as { famhubVoice: { sendText(t: string): Promise<void> } })
			.famhubVoice;
		await voice.sendText('Stell einen Timer auf 6 Sekunden');
	});
	const timer = tablet.getByTestId('timer');
	await expect(timer).toBeVisible();
	await expect(timer.getByTestId('timer-left')).toHaveText(/\d s/);
	await axe(tablet);
	await expect(timer.getByTestId('timer-left')).toHaveText('Fertig! 🎉', { timeout: 12_000 });
	await timesUp;
	await expect(timer).toBeHidden({ timeout: 12_000 });
});

test('Einstellungen: Ansage aus, Morgenansicht später', async () => {
	await gotoOpen(parent, '/app/morning');
	await parent.getByLabel('Morgenansicht beginnt').selectOption('30');
	await parent.getByTestId('morning-announce').uncheck();
	await parent.getByTestId('morning-weather').uncheck();
	await parent.getByTestId('morning-settings').getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Gespeichert.', { exact: true })).toBeVisible();
	await gotoOpen(parent, '/app/morning');
	await expect(parent.getByTestId('morning-announce')).not.toBeChecked();
	await expect(parent.getByTestId('morning-weather')).not.toBeChecked();
	await expect(parent.getByLabel('Morgenansicht beginnt')).toHaveValue('30');
	const res = await tablet.request.post('/kiosk/morning', { data: { announce: true } });
	expect(await res.json()).toEqual({ say: null });

	// Plan leeren entfernt den Morgen
	const lina = parent.getByTestId('plan-Lina');
	for (const day of [
		'Montag',
		'Dienstag',
		'Mittwoch',
		'Donnerstag',
		'Freitag',
		'Samstag',
		'Sonntag'
	]) {
		await lina.getByLabel(`${day} losgehen um`).fill('');
	}
	for (let i = 7; i >= 1; i--)
		await lina.getByRole('button', { name: `Schritt ${i} entfernen` }).click();
	await lina.getByRole('button', { name: 'Speichern' }).click();
	await expect(lina.getByTestId('plan-today')).toHaveText('Heute kein Morgen-Fahrplan.');
	await tablet.goto('/kiosk');
	await expect(tablet.getByTestId('morning-Lina')).toBeHidden();
});
