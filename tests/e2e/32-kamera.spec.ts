import { chromium, expect, test, type Browser, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { MOCK_URL, TABLET, addChild, createFamily, pairTablet, gotoOpen } from './helpers';

/**
 * „Kamera bleibt an“: Das Tablet erkennt ohne Antippen, wer vorbeikommt, und begrüßt –
 * freundlich oder liebevoll frech. Die Erkennung ersetzt ein Stub (wie in 22-face):
 * `localStorage['face-who']` = Nummer der Person oder „none“ für niemanden vor der Kamera.
 */
test.describe.configure({ mode: 'serial' });

const PARENT = {
	name: 'Papa',
	email: 'papa.kamera@example.test',
	password: 'kamera-bleibt-an-1',
	family: 'Familie Kamera'
};

type Seen = { say: string | null; name: string | null; tease?: boolean; off?: boolean };

let camera: Browser;
let parent: Page;
let tablet: Page;

/** Derselbe Merkmalsvektor wie im Stub */
const vector = (who: number) => {
	const v = new Array<number>(1024).fill(0);
	v[who * 10] = 1;
	v[who * 10 + 1] = 0.15;
	return v;
};

const showFace = (who: number | 'none') =>
	tablet.evaluate((w) => localStorage.setItem('face-who', String(w)), who);

const spoken = async () =>
	(
		(await (await tablet.request.get(`${MOCK_URL}/mock/tts`)).json()) as {
			spoken: { text: string }[];
		}
	).spoken.map((s) => s.text);

const nextSeen = () =>
	tablet
		.waitForResponse((r) => r.url().endsWith('/kiosk/greeting/seen'), { timeout: 20_000 })
		.then((r) => r.json() as Promise<Seen>);

async function saveSignin(change: (form: Page) => Promise<void>) {
	await gotoOpen(parent, '/app/settings');
	await change(parent);
	await parent.locator('#anmeldung').getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Anmeldung am Tablet gespeichert.')).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
	camera = await chromium.launch({
		args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']
	});
	parent = await createFamily(browser, PARENT);
	await addChild(parent, 'Mia');
	await addChild(parent, 'Tom');
	const context = await camera.newContext({
		viewport: TABLET,
		baseURL: `http://localhost:${process.env.E2E_PORT ?? 4174}`,
		permissions: ['camera']
	});
	await context.addInitScript(() => {
		let call = 0;
		window.__famhubFace = {
			detect: () => {
				const who = localStorage.getItem('face-who') ?? 'none';
				if (who === 'none') return Promise.resolve(null);
				const v = new Array<number>(1024).fill(0);
				v[Number(who) * 10] = 1;
				v[Number(who) * 10 + 1 + (call++ % 5)] = 0.15;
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
	tablet = await context.newPage();
	await pairTablet(parent, tablet);

	// Beide Kinder am Tablet einlernen
	for (const [who, name] of [
		[0, 'Mia'],
		[1, 'Tom']
	] as const) {
		await showFace(who);
		await parent.goto('/app/members');
		await parent.getByRole('link', { name: new RegExp(name) }).click();
		await parent.getByRole('button', { name: 'Kamera am Tablet öffnen' }).click();
		await expect(tablet.getByTestId('face-status')).toContainText('Gespeichert', {
			timeout: 20_000
		});
		await expect(tablet.getByTestId('face-scan')).toBeHidden({ timeout: 10_000 });
	}
	await showFace('none');

	// Keine Nachtruhe (Test zu jeder Uhrzeit gleich), Sprache an
	await parent.goto('/app/photos');
	await parent.getByLabel('Nachtruhe ab').selectOption('0');
	await parent.getByLabel('Nachtruhe bis').selectOption('0');
	await parent
		.getByLabel('Nachtruhe bis')
		.locator('xpath=ancestor::form')
		.getByRole('button', { name: 'Speichern' })
		.click();
	await gotoOpen(parent, '/app/settings');
	const voice = parent.getByTestId('voice-enabled');
	await voice.check();
	await voice.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Sprachsteuerung eingeschaltet.', { exact: false })).toBeVisible();
});

test.afterAll(async () => {
	await camera.close();
});

test('Ohne Einschalten bleibt die Kamera aus – der Server lehnt ab', async () => {
	await expect(tablet.getByTestId('voice-mic')).toBeVisible({ timeout: 10_000 });
	await expect(tablet.getByTestId('face-watch')).toHaveCount(0);
	const res = await tablet.request.post('/kiosk/greeting/seen', { data: { face: [vector(0)] } });
	expect(((await res.json()) as Seen).off).toBe(true);
});

test('Kamera bleibt an: Mia wird frech begrüßt, ohne angemeldet zu werden', async () => {
	await saveSignin(async (p) => {
		await p.getByTestId('face-watch-on').check();
		await p.getByTestId('greet-style').selectOption('tease');
		// Tom möchte nicht veräppelt werden
		await p.getByTestId('tease-ok-Tom').uncheck();
	});
	await gotoOpen(parent, '/app/settings');
	await expect(parent.getByTestId('face-watch-on')).toBeChecked();
	await expect(parent.getByTestId('greet-style')).toHaveValue('tease');
	await expect(parent.getByTestId('tease-ok-Tom')).not.toBeChecked();
	await expect(parent.getByTestId('tease-ok-Mia')).toBeChecked();

	const watch = tablet.getByTestId('face-watch');
	await expect(watch).toHaveAttribute('data-state', 'watching', { timeout: 15_000 });
	await expect(watch).toContainText('Kamera an');
	await new AxeBuilder({ page: tablet })
		.include('[data-testid="face-watch"]')
		.analyze()
		.then((r) => expect(r.violations).toEqual([]));

	const before = (await spoken()).length;
	const seen = nextSeen();
	await showFace(0);
	const mia = await seen;
	expect(mia.name).toBe('Mia');
	expect(mia.tease).toBe(true);
	expect(mia.say).toContain('Mia');
	await expect
		.poll(async () => (await spoken()).slice(before), { timeout: 15_000 })
		.toContain(mia.say);
	// Begrüßt, aber nicht angemeldet
	await expect(tablet.getByTestId('member-Mia')).toHaveAttribute('aria-pressed', 'false');
	// Erkannt: Mias Karte mit Sternen und Aufgaben; „Noch nicht“ schließt sie
	const welcome = tablet.getByTestId('welcome');
	await expect(welcome).toBeVisible({ timeout: 15_000 });
	await expect(welcome.getByRole('heading', { name: 'Hi Mia!' })).toBeVisible();
	await expect(tablet.getByTestId('voice-overlay')).toBeHidden({ timeout: 15_000 });
	const { violations } = await new AxeBuilder({ page: tablet })
		.include('[data-testid="welcome"]')
		.analyze();
	expect(violations).toEqual([]);
	await welcome.getByRole('button', { name: 'Noch nicht' }).click();
	await expect(welcome).toBeHidden();

	// Gleich noch einmal erkannt: erkannt, aber keine zweite Begrüßung
	const again = await tablet.request.post('/kiosk/greeting/seen', {
		data: { face: [vector(0), vector(0)] }
	});
	expect(await again.json()).toEqual({ say: null, name: 'Mia' });
});

test('Tom wird freundlich begrüßt, Fremde gar nicht', async () => {
	await showFace('none');
	await expect(tablet.getByTestId('voice-overlay')).toBeHidden({ timeout: 15_000 });
	// Neu laden: sonst gönnt sich die Kamera nach Mias Begrüßung eine Minute Pause
	await tablet.reload();
	await expect(tablet.getByTestId('face-watch')).toHaveAttribute('data-state', 'watching', {
		timeout: 15_000
	});
	const seen = nextSeen();
	await showFace(1);
	const tom = await seen;
	expect(tom.name).toBe('Tom');
	expect(tom.tease).toBe(false);
	expect(tom.say).toContain('Tom');

	const stranger = await tablet.request.post('/kiosk/greeting/seen', {
		data: { face: [vector(5), vector(5)] }
	});
	expect(await stranger.json()).toEqual({ say: null, name: null });
	// Kaputte Daten
	const broken = await tablet.request.post('/kiosk/greeting/seen', { data: { face: 'x' } });
	expect(broken.status()).toBe(400);
	await showFace('none');
});

test('Anmelde-Kamera pausiert die Wache, Ausschalten nimmt sie weg', async () => {
	await expect(tablet.getByTestId('voice-overlay')).toBeHidden({ timeout: 15_000 });
	// Toms Karte vom Begrüßen wegtippen
	const welcome = tablet.getByTestId('welcome');
	if (await welcome.isVisible()) await welcome.getByRole('button', { name: 'Noch nicht' }).click();
	await tablet.getByTestId('face-login').click();
	await expect(tablet.getByTestId('face-watch')).toHaveAttribute('data-state', 'paused');
	await tablet.getByRole('button', { name: 'Schließen' }).first().click();
	await expect(tablet.getByTestId('face-watch')).not.toHaveAttribute('data-state', 'paused');

	await saveSignin(async (p) => {
		await p.getByTestId('face-watch-on').uncheck();
		await p.getByTestId('greet-style').selectOption('nice');
	});
	await expect(tablet.getByTestId('face-watch')).toHaveCount(0, { timeout: 10_000 });
});

test('Wer ist im Raum: schlechtes Bild von Mia ist nicht fremd, wirklich Fremde schon', async () => {
	const vec = (mia: number, other: number) => {
		const v = new Array<number>(1024).fill(0);
		v[0] = mia;
		v[700] = other;
		return v;
	};
	const ask = async (vectors: number[][]) => {
		const res = await tablet.request.post('/kiosk/presence', {
			data: { faces: [{ vectors, near: true }] }
		});
		expect(res.ok()).toBe(true);
		return (await res.json()) as { ids: (string | null)[]; unsure: boolean[] };
	};
	// Klar Mia (über mehrere Bilder)
	const clear = await ask([vec(1, 0.05), vec(1, 0.1), vec(1, 0)]);
	expect(clear.ids[0]).not.toBeNull();
	expect(clear.unsure[0]).toBe(false);
	// Mia im Gegenlicht: knapp unter der Schwelle – Familie, aber kein Name und nicht fremd
	const dim = await ask([vec(0.55, 0.84)]);
	expect(dim).toEqual({ ids: [null], unsure: [true] });
	// Wirklich fremd
	const stranger = await ask([vec(0, 1)]);
	expect(stranger).toEqual({ ids: [null], unsure: [false] });
});
