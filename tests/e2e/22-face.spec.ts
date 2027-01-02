import { chromium, expect, test, type Browser, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
	MOCK_URL,
	TABLET,
	addChild,
	createFamily,
	pairTablet,
	setOwnPin,
	gotoOpen
} from './helpers';
import { ANTHROPIC_KEY } from './mock-anthropic.mjs';

/**
 * Anmeldung per Gesicht. Die eigentliche Erkennung (Human/WebGL) ersetzt hier ein Stub:
 * Er liefert je nach `localStorage['face-who']` den Merkmalsvektor einer Person – so lassen
 * sich Einlernen, Erkennen und Abweisen ohne echte Gesichter prüfen.
 */
test.describe.configure({ mode: 'serial' });

const PARENT = {
	name: 'Mama',
	email: 'mama.gesicht@example.test',
	password: 'gesicht-geheim-123',
	family: 'Familie Gesicht'
};

let camera: Browser;
let parent: Page;
let tablet: Page;

async function cameraPage(storageState?: Awaited<ReturnType<Page['context']>>['storageState']) {
	const context = await camera.newContext({
		viewport: TABLET,
		baseURL: `http://localhost:${process.env.E2E_PORT ?? 4174}`,
		permissions: ['camera'],
		storageState: storageState ? await storageState() : undefined
	});
	await context.addInitScript(() => {
		let call = 0;
		window.__famhubFace = {
			detect: () => {
				const who = Number(localStorage.getItem('face-who') ?? '0');
				const v = new Array<number>(1024).fill(0);
				v[who * 10] = 1;
				// leicht verrauscht wie echte Aufnahmen
				v[who * 10 + 1 + (call++ % 5)] = 0.15;
				return Promise.resolve({
					embedding: v,
					box: [220, 120, 200, 240],
					score: 0.99,
					width: 640,
					height: 480,
					// „Foto vors Tablet gehalten“: Fälschungserkennung schlägt an
					real: localStorage.getItem('face-photo') ? 0.1 : 0.95,
					live: 0.95
				});
			}
		};
	});
	return context.newPage();
}

const showFace = (page: Page, who: number) =>
	page.evaluate((w) => localStorage.setItem('face-who', String(w)), who);

test.beforeAll(async ({ browser }) => {
	camera = await chromium.launch({
		args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']
	});
	parent = await createFamily(browser, PARENT);
	await addChild(parent, 'Lina', '1234');
	await addChild(parent, 'Ben', '5678');
	await setOwnPin(parent, 'Mama', '4321');
	tablet = await cameraPage();
	await pairTablet(parent, tablet);
});

test.afterAll(async () => {
	await camera.close();
});

test('Einstellungen: Gesicht und Stimme lassen sich einzeln einstellen', async () => {
	await gotoOpen(parent, '/app/settings');
	await expect(parent.getByLabel('Gesicht erkennen')).toHaveValue('normal');
	await expect(parent.getByLabel('Stimme erkennen')).toHaveValue('normal');
	await parent.goto('/app/members');
	await parent.getByRole('link', { name: /Lina/ }).click();
	await expect(parent.getByTestId('face-count')).toContainText('Noch nicht eingelernt');
	// Am Tablet gibt es noch keinen Gesichts-Knopf
	await expect(tablet.getByTestId('face-login')).toHaveCount(0);
});

test('Lina wird am Tablet eingelernt – angestoßen vom Handy', async () => {
	await showFace(tablet, 0);
	await parent.getByRole('button', { name: 'Kamera am Tablet öffnen' }).click();
	await expect(parent.getByText('Am Tablet „Küche“ geht jetzt die Kamera auf')).toBeVisible();
	const scan = tablet.getByTestId('face-scan');
	await expect(scan.getByRole('heading', { name: 'Lina: Gesicht einlernen' })).toBeVisible();
	await expect(tablet.getByTestId('face-status')).toContainText('Gespeichert', { timeout: 20_000 });
	await new AxeBuilder({ page: tablet })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
		.disableRules(['meta-viewport'])
		.analyze()
		.then((r) => expect(r.violations).toEqual([]));
	await expect(scan).toBeHidden({ timeout: 10_000 });
	await expect(parent.getByTestId('face-count')).toContainText('Eingelernt (5 Aufnahmen)');
	await expect(tablet.getByTestId('face-login')).toBeVisible();
});

test('Ben wird mit der Kamera des Handys eingelernt', async () => {
	const phone = await cameraPage(() => parent.context().storageState());
	await phone.goto('/app/members');
	await showFace(phone, 1);
	await phone.getByRole('link', { name: /Ben/ }).click();
	await phone.getByRole('button', { name: 'Mit dieser Kamera' }).click();
	await expect(phone.getByTestId('face-status')).toContainText('Gespeichert', { timeout: 20_000 });
	await phone.getByRole('button', { name: 'Schließen' }).last().click();
	await expect(phone.getByTestId('face-count')).toContainText('Eingelernt (5 Aufnahmen)');
	await phone.context().close();
});

test('Gesicht zeigen meldet an – Fremde werden abgewiesen', async () => {
	await showFace(tablet, 0);
	await tablet.getByTestId('face-login').click();
	await expect(tablet.getByRole('heading', { name: 'Wer bist du?' })).toBeVisible();
	await expect(tablet.getByTestId('face-status')).toContainText('Hallo Lina');
	await expect(tablet.getByTestId('face-scan')).toBeHidden();
	await expect(tablet.getByTestId('member-Lina')).toHaveAttribute('aria-pressed', 'true');
	await tablet.getByRole('button', { name: 'Abmelden' }).click();

	// Linas Foto auf dem Handy vors Tablet gehalten: zählt nicht
	await tablet.evaluate(() => localStorage.setItem('face-photo', '1'));
	await tablet.getByTestId('face-login').click();
	await expect(tablet.getByTestId('face-status')).toHaveText(
		'Bitte selbst in die Kamera schauen – Fotos zählen nicht'
	);
	await expect(tablet.getByTestId('member-Lina')).toHaveAttribute('aria-pressed', 'false');
	await tablet.getByRole('button', { name: 'Abbrechen' }).click();
	await tablet.evaluate(() => localStorage.removeItem('face-photo'));

	await showFace(tablet, 5);
	await tablet.getByTestId('face-login').click();
	await expect(tablet.getByTestId('face-status')).toHaveText(
		'Ich erkenne dein Gesicht nicht. Tippe auf dein Bild.',
		{ timeout: 20_000 }
	);
	await tablet.getByRole('button', { name: 'Abbrechen' }).click();
	await expect(tablet.getByText('Wer bist du?').first()).toBeVisible();
});

test('Antippen des eigenen Bilds prüft nur diese Person, PIN bleibt als Ausweg', async () => {
	// Lina tippt auf Ben
	await showFace(tablet, 0);
	await tablet.getByTestId('member-Ben').click();
	await expect(tablet.getByRole('heading', { name: 'Bist du Ben?' })).toBeVisible();
	await expect(tablet.getByTestId('face-status')).toHaveText(
		'Ich bin mir nicht sicher, ob du Ben bist.',
		{ timeout: 20_000 }
	);
	await tablet.getByRole('button', { name: 'Mit PIN' }).click();
	await expect(tablet.getByTestId('face-scan')).toBeHidden();
	await expect(tablet.getByText('PIN')).not.toHaveCount(0);
	await tablet.keyboard.press('Escape');
	await tablet.goto('/kiosk');

	// Ben tippt auf Ben
	await showFace(tablet, 1);
	await tablet.getByTestId('member-Ben').click();
	await expect(tablet.getByTestId('face-status')).toContainText('Hallo Ben');
	await expect(tablet.getByTestId('member-Ben')).toHaveAttribute('aria-pressed', 'true');
	await tablet.getByRole('button', { name: 'Abmelden' }).click();
});

test('Server prüft selbst: kaputte Daten und fremde Familien', async () => {
	const res = await tablet.request.post('/kiosk/session', {
		data: { face: [[1, 2, 3]] }
	});
	expect(res.status()).toBe(400);
	expect((await res.json()) as { error: string }).toMatchObject({
		error: 'Ich sehe kein Gesicht.'
	});
	const enroll = await tablet.request.post('/kiosk/enroll', {
		data: { token: 'erfunden', vectors: [] }
	});
	expect(enroll.status()).toBe(410);
});

test('Erkannt am Gesicht: persönliche Begrüßung – jedes Mal neu, nur einmal', async () => {
	const spoken = async () =>
		(
			(await (await tablet.request.get(`${MOCK_URL}/mock/tts`)).json()) as {
				spoken: { text: string }[];
			}
		).spoken.map((s) => s.text);
	const greeting = async () =>
		(
			(await (await tablet.request.post('/kiosk/greeting', { data: {} })).json()) as {
				say: string | null;
			}
		).say;

	// Keine Nachtruhe, damit der Test zu jeder Uhrzeit gleich läuft; Sprache an
	await parent.goto('/app/photos');
	await parent.getByLabel('Nachtruhe ab').selectOption('0');
	await parent.getByLabel('Nachtruhe bis').selectOption('0');
	await parent
		.getByLabel('Nachtruhe bis')
		.locator('xpath=ancestor::form')
		.getByRole('button', { name: 'Speichern' })
		.click();
	await gotoOpen(parent, '/app/settings');
	await expect(parent.getByTestId('greet-on-face')).toBeChecked();
	await expect(parent.getByTestId('greet-hint')).toContainText(
		'Sprachsteuerung eingeschaltet sein'
	);
	const voice = parent.getByTestId('voice-enabled');
	await voice.check();
	await voice.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Sprachsteuerung eingeschaltet.', { exact: false })).toBeVisible();
	await expect(tablet.getByTestId('voice-mic')).toBeVisible({ timeout: 10_000 });

	// Ohne Erkennen gibt es nichts vorzulesen
	expect(await greeting()).toBeNull();

	// Ben schaut in die Kamera: Vorlage (ohne Claude), vorgelesen über die Sprachausgabe
	const before = (await spoken()).length;
	await showFace(tablet, 1);
	await tablet.getByTestId('face-login').click();
	await expect(tablet.getByTestId('face-status')).toContainText('Hallo Ben');
	await expect
		.poll(async () => (await spoken()).slice(before).join(' '), { timeout: 15_000 })
		.toContain('Ben');
	await expect(tablet.getByTestId('voice-reply')).toContainText('Ben');
	// Dieselbe Erkennung lässt sich nicht noch einmal abholen
	expect(await greeting()).toBeNull();
	await expect(tablet.getByTestId('voice-overlay')).toBeHidden({ timeout: 10_000 });
	await tablet.getByRole('button', { name: 'Abmelden' }).click();

	// Mit Anthropic-Schlüssel schreibt Claude die Begrüßung – Emojis und Anführungszeichen fliegen raus
	await parent.locator('#verstehen').getByTestId('ai-key').fill(ANTHROPIC_KEY);
	await parent.locator('#verstehen').getByRole('button', { name: 'Speichern' }).click();
	await expect(
		parent.getByText('Anthropic-Schlüssel geprüft und gespeichert.', { exact: false })
	).toBeVisible();
	await tablet.request.delete(`${MOCK_URL}/mock/anthropic`);
	await tablet.request.post(`${MOCK_URL}/mock/anthropic`, {
		data: { text: '„Hey Lina, schön, dass du da bist! 🎉“' }
	});
	await showFace(tablet, 0);
	await tablet.getByTestId('face-login').click();
	await expect(tablet.getByTestId('face-status')).toContainText('Hallo Lina');
	await expect
		.poll(async () => (await spoken()).at(-1), { timeout: 15_000 })
		.toBe('Hey Lina, schön, dass du da bist!');
	const asked = (
		(await (await tablet.request.get(`${MOCK_URL}/mock/anthropic`)).json()) as {
			asked: { prompt: string; effort: unknown }[];
		}
	).asked;
	expect(asked.at(-1)?.prompt).toContain('Name: Lina');
	expect(asked.at(-1)?.prompt).toContain('Rolle: Kind');
	expect(asked.at(-1)?.effort).toBe('low');
	await expect(tablet.getByTestId('voice-overlay')).toBeHidden({ timeout: 10_000 });
	await tablet.getByRole('button', { name: 'Abmelden' }).click();

	// Aufräumen
	await gotoOpen(parent, '/app/settings');
	await parent.getByTestId('ai-forget').click();
	await expect(parent.getByText('Anthropic-Schlüssel gelöscht.', { exact: false })).toBeVisible();
	await parent.getByTestId('voice-enabled').uncheck();
	await parent
		.getByTestId('voice-enabled')
		.locator('xpath=ancestor::form')
		.getByRole('button', { name: 'Speichern' })
		.click();
	await expect(tablet.getByTestId('voice-mic')).toHaveCount(0, { timeout: 10_000 });
});

test('Ausschalten und Löschen', async () => {
	await gotoOpen(parent, '/app/settings');
	await parent.getByLabel('Gesicht erkennen').selectOption('off');
	await parent.locator('#anmeldung').getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Anmeldung am Tablet gespeichert.')).toBeVisible();
	await expect(tablet.getByTestId('face-login')).toHaveCount(0);
	// Ohne Gesicht: Antippen fragt wieder nach der PIN
	await tablet.getByTestId('member-Lina').click();
	await expect(tablet.getByTestId('face-scan')).toHaveCount(0);
	await tablet.keyboard.press('Escape');

	await parent.getByLabel('Gesicht erkennen').selectOption('normal');
	await parent.locator('#anmeldung').getByRole('button', { name: 'Speichern' }).click();
	await expect(tablet.getByTestId('face-login')).toBeVisible();

	await parent.goto('/app/members');
	await parent.getByRole('link', { name: /Lina/ }).click();
	parent.once('dialog', (d) => void d.accept());
	await parent.getByTestId('face-card').getByRole('button', { name: 'Löschen' }).click();
	await expect(parent.getByText('Gesicht gelöscht.')).toBeVisible();
	await expect(parent.getByTestId('face-count')).toContainText('Noch nicht eingelernt');
});
