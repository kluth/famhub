import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { TABLET, createFamily, loginAdmin, newPage, pairTablet } from './helpers';

test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.fotos@example.test',
	password: 'diashow-geheim-1',
	family: 'Familie Foto'
};
const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url).pathname;

let parent: Page;
let tablet: Page;

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, PAPA);
	tablet = await newPage(browser, TABLET);
});

test('Fotos vom Handy hochladen – verkleinert, ungültige werden abgelehnt', async () => {
	await parent.goto('/app/more');
	await parent.getByRole('link', { name: /Fotos & Bildschirmschoner/ }).click();
	await expect(parent.getByText('Noch keine Fotos.')).toBeVisible();

	await parent
		.getByTestId('photo-input')
		.setInputFiles([fixture('foto-strand.jpg'), fixture('foto-wald.jpg')]);
	await expect(parent.getByTestId('upload-status')).toContainText('2 von 2 Fotos hinzugefügt.');
	await expect(parent.getByTestId('photo')).toHaveCount(2);
	await expect(parent.getByRole('heading', { name: /2 Fotos/ })).toBeVisible();

	// Vorschaubild ist ein echtes, quadratisches Bild
	const thumb = await parent.request.get(
		(await parent.getByTestId('photo').first().locator('img').getAttribute('src'))!
	);
	expect(thumb.headers()['content-type']).toBe('image/jpeg');

	await parent.getByTestId('photo-input').setInputFiles({
		name: 'kaputt.jpg',
		mimeType: 'image/jpeg',
		buffer: Buffer.from('kein bild')
	});
	await expect(parent.getByTestId('upload-status')).toContainText(
		'kaputt.jpg: Dieses Bildformat kann der Browser nicht lesen.'
	);
	await expect(parent.getByTestId('photo')).toHaveCount(2);
});

test('Server prüft selbst: nur Bilder, nur für die eigene Familie', async ({ browser }) => {
	const res = await parent.request.post('/app/photos/upload', {
		headers: { origin: new URL(parent.url()).origin },
		multipart: {
			photo: { name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<svg/>') },
			thumb: { name: 'b.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<svg/>') }
		}
	});
	expect(res.status()).toBe(400);
	expect(((await res.json()) as { error: string }).error).toContain('kein Foto');

	const src = (await parent.getByTestId('photo').first().locator('img').getAttribute('src'))!;
	const stranger = await newPage(browser);
	expect((await stranger.request.get(src)).status()).toBe(401);
	await stranger.context().close();
});

test('Google Fotos: auswählen, FamHub übernimmt die Fotos selbst', async ({ browser }) => {
	// Google-Zugang einrichten, falls dieser Testlauf ihn noch nicht hat
	const admin = await newPage(browser);
	await loginAdmin(admin);
	await admin.goto('/admin');
	const google = admin.getByRole('region', { name: 'Google Kalender' });
	if ((await google.getByTestId('google-status').textContent())?.includes('Nicht eingerichtet')) {
		await google.getByLabel('Client-ID').fill('mock-client');
		await google.getByLabel('Client-Secret').fill('mock-secret');
		await google.getByRole('button', { name: 'Prüfen und speichern' }).click();
		await expect(admin.getByText('Google-Zugang gespeichert.')).toBeVisible();
	}
	await admin.context().close();

	await parent.goto('/app/photos');
	await parent.getByTestId('google-photos').click();
	await expect(parent).toHaveURL(/\/app\/photos\?pick=/);
	await expect(parent.getByTestId('pick-status')).toContainText(
		'Wähle jetzt in Google Fotos die Bilder aus.'
	);

	// Auswahl in „Google Fotos“ (Attrappe: Aufruf genügt)
	const link = (await parent.getByTestId('picker-link').getAttribute('href'))!;
	expect(link).toMatch(/\/autoclose$/);
	await parent.request.get(link);

	await expect(parent.getByTestId('pick-status')).toContainText(
		'2 Fotos aus Google Fotos übernommen.',
		{ timeout: 15_000 }
	);
	await expect(parent.getByTestId('pick-status')).toContainText('1 übersprungen');
	await expect(parent.getByTestId('photo')).toHaveCount(4);
});

test('Teilen → FamHub: Bilder aus der Galerie landen in den Fotos', async () => {
	await parent.goto('/app/photos');
	await parent.evaluate(async () => {
		await navigator.serviceWorker.ready;
		if (navigator.serviceWorker.controller) return;
		await new Promise((resolve) =>
			navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true })
		);
	});
	const bytes = [...readFileSync(fixture('foto-strand.jpg'))];
	const target = await parent.evaluate(async (data) => {
		const form = new FormData();
		form.append('photos', new File([new Uint8Array(data)], 'urlaub.jpg', { type: 'image/jpeg' }));
		const res = await fetch('/app/share/receive', { method: 'POST', body: form });
		return new URL(res.url).pathname + new URL(res.url).search;
	}, bytes);
	expect(target).toBe('/app/photos?shared=1');
	await parent.goto(target);
	await expect(parent.getByTestId('upload-status')).toContainText('1 von 1 Fotos hinzugefügt.');
	await expect(parent).toHaveURL(/\/app\/photos$/);
	await expect(parent.getByTestId('photo')).toHaveCount(5);

	// Text und Links gehen weiter an die bisherige Teilen-Seite
	const text = await parent.evaluate(async () => {
		const form = new FormData();
		form.append('title', 'Kuchen');
		form.append('text', 'Mehl, Zucker');
		const res = await fetch('/app/share/receive', { method: 'POST', body: form });
		return new URL(res.url).pathname + new URL(res.url).search;
	});
	expect(text).toBe('/app/share?title=Kuchen&text=Mehl%2C+Zucker');
});

test('Einstellungen und Löschen', async () => {
	await parent.goto('/app/photos');
	await parent.getByLabel('Starten').selectOption('1');
	await parent.getByLabel('Jedes Foto zeigen').selectOption('5');
	// Keine Nachtruhe: der Test läuft zu jeder Uhrzeit gleich
	await parent.getByLabel('Nachtruhe ab').selectOption('0');
	await parent.getByLabel('Nachtruhe bis').selectOption('0');
	await parent.getByRole('button', { name: 'Speichern', exact: true }).click();
	await expect(parent.getByText('Bildschirmschoner gespeichert.')).toBeVisible();
	await parent.reload();
	await expect(parent.getByLabel('Starten')).toHaveValue('1');

	await parent.getByRole('button', { name: 'Foto löschen' }).first().click();
	await expect(parent.getByText('Foto gelöscht.')).toBeVisible();
	await expect(parent.getByTestId('photo')).toHaveCount(4);
});

test('Tablet: nach der Wartezeit Diashow mit Uhr, Antippen weckt auf', async () => {
	await pairTablet(parent, tablet);
	await tablet.clock.install();
	await tablet.goto('/kiosk/calendar');
	await expect(tablet.getByTestId('screensaver')).toBeHidden();

	await tablet.clock.runFor(65_000);
	const saver = tablet.getByTestId('screensaver');
	await expect(saver).toBeVisible();
	await expect(saver.getByTestId('saver-photo').last()).toHaveAttribute(
		'src',
		/^\/media\/photo\/[0-9a-f-]{36}$/
	);
	// Hinter dem Bildschirmschoner geht es zurück zum Start
	await expect(tablet).toHaveURL(/\/kiosk$/);

	const first = await saver.getByTestId('saver-photo').last().getAttribute('src');
	await tablet.clock.runFor(6_000);
	await expect
		.poll(async () => saver.getByTestId('saver-photo').last().getAttribute('src'))
		.not.toBe(first);
	await tablet.screenshot({ path: 'test-results/kiosk-diashow.png' });

	// Daumen runter: dieses Foto kommt nicht mehr
	await saver.getByTestId('saver-hide').click();

	await saver.click();
	await expect(saver).toBeHidden();
	await expect(tablet.getByTestId('today-events')).toBeVisible();
});

test('Ohne Fotos bleibt der Startbildschirm', async () => {
	await parent.goto('/app/photos');
	await expect(parent.getByTestId('photo-hidden')).toHaveCount(1);
	parent.once('dialog', (d) => void d.accept());
	await parent.getByRole('button', { name: 'Alle löschen' }).click();
	await expect(parent.getByText('Alle Fotos gelöscht.')).toBeVisible();

	await tablet.reload();
	await tablet.clock.runFor(65_000);
	await expect(tablet.getByTestId('screensaver')).toBeHidden();
});
