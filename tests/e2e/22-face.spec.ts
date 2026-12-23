import { chromium, expect, test, type Browser, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { TABLET, addChild, createFamily, pairTablet, setOwnPin } from './helpers';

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
					height: 480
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
	await parent.goto('/app/settings');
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

test('Ausschalten und Löschen', async () => {
	await parent.goto('/app/settings');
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
