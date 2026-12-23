import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { TABLET, addChild, createFamily, gotoReady, newPage, pairTablet } from './helpers';

test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.fotos@example.test',
	password: 'foto-geheim-123',
	family: 'Familie Fotonachricht'
};
const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url).pathname;

let mama: Page;
let tablet: Page;

/** Kamera des Tablets: farbige Fläche aus einem Canvas, je Kamera eine andere Farbe */
async function fakeCamera(page: Page) {
	await page.addInitScript(() => {
		const requests: string[] = [];
		(window as unknown as { __cameraRequests: string[] }).__cameraRequests = requests;
		const stream = (facing: string) => {
			const c = document.createElement('canvas');
			c.width = 640;
			c.height = 480;
			const ctx = c.getContext('2d')!;
			let t = 0;
			const draw = () => {
				ctx.fillStyle = facing === 'user' ? '#e07a5f' : '#3d85c6';
				ctx.fillRect(0, 0, 640, 480);
				ctx.fillStyle = '#ffffff';
				ctx.fillRect(40 + (t++ % 400), 200, 80, 80);
			};
			draw();
			setInterval(draw, 50);
			return c.captureStream(20);
		};
		navigator.mediaDevices.getUserMedia = (constraints?: MediaStreamConstraints) => {
			const video = constraints?.video;
			const facing =
				typeof video === 'object' && typeof video.facingMode === 'string'
					? video.facingMode
					: 'user';
			requests.push(facing);
			return Promise.resolve(stream(facing));
		};
		navigator.mediaDevices.enumerateDevices = () =>
			Promise.resolve([
				{ kind: 'videoinput', deviceId: 'vorne' },
				{ kind: 'videoinput', deviceId: 'hinten' }
			] as MediaDeviceInfo[]);
	});
}

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

/** Bild ist geladen; gibt die echten Maße zurück */
async function loaded(img: ReturnType<Page['locator']>) {
	await expect(img).toBeVisible();
	await expect
		.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth))
		.toBeGreaterThan(0);
	return img.evaluate((el: HTMLImageElement) => ({ w: el.naturalWidth, h: el.naturalHeight }));
}

test.beforeAll(async ({ browser }) => {
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');
	tablet = await newPage(browser, TABLET);
	await fakeCamera(tablet);
	await pairTablet(mama, tablet);
});

test('Mama schickt vom Handy ein Foto mit Botschaft – es erscheint live am Tablet', async () => {
	await gotoReady(mama, '/app/board');
	await mama.getByLabel('Nachricht').fill('Schaut mal, der Strand 🏖️');
	await mama.getByTestId('note-photo-input').setInputFiles(fixture('foto-strand.jpg'));
	await expect(mama.getByTestId('note-photo')).toBeVisible();
	await mama.getByRole('button', { name: 'An die Pinnwand' }).click();

	const note = mama.getByTestId('note').filter({ hasText: 'Schaut mal, der Strand' });
	await expect(note).toBeVisible();
	await expect(mama.getByTestId('note-photo')).toBeHidden();
	await expect(mama.getByLabel('Nachricht')).toHaveValue('');
	const full = await loaded(
		note.getByRole('img', { name: 'Foto von Mama: Schaut mal, der Strand 🏖️' })
	);
	// im Browser verkleinert
	expect(Math.max(full.w, full.h)).toBeLessThanOrEqual(1280);

	// Tablet: kleines Vorschaubild auf der Pinnwand, groß nach dem Antippen
	const onTablet = tablet.getByTestId('note').filter({ hasText: 'Schaut mal, der Strand' });
	await expect(onTablet).toBeVisible({ timeout: 5000 });
	const thumb = await loaded(onTablet.getByTestId('note-image'));
	expect(thumb.w).toBe(thumb.h);
	await onTablet.click();
	const dialog = tablet.getByRole('dialog', { name: 'Notiz' });
	const big = await loaded(dialog.getByTestId('note-image'));
	expect(big.w).toBe(full.w);
	await dialog.getByRole('button', { name: 'Schließen' }).click();
});

test('Fotos gibt es nur für die eigene Familie', async ({ browser }) => {
	const postId = await mama.getByTestId('note').first().getAttribute('data-post-id');
	const res = await mama.request.get(`/media/post/${postId}`);
	expect(res.status()).toBe(200);
	expect(res.headers()['content-type']).toBe('image/jpeg');
	expect(res.headers()['cache-control']).toContain('private');

	const stranger = await browser.newContext();
	expect((await stranger.request.get(`/media/post/${postId}`)).status()).toBe(401);
	await stranger.close();

	const other = await createFamily(browser, {
		name: 'Opa',
		email: 'opa.fotos@example.test',
		password: 'opa-geheim-123',
		family: 'Familie Fremd'
	});
	expect((await other.request.get(`/media/post/${postId}`)).status()).toBe(404);
	expect((await other.request.get(`/media/post/${postId}?thumb`)).status()).toBe(404);
	expect((await other.request.get('/media/post/kein-uuid')).status()).toBe(404);
	await other.context().close();
});

test('Lina macht am Tablet ein Foto – ganz ohne Text', async () => {
	await gotoReady(tablet, '/kiosk');
	await tablet.getByRole('button', { name: 'Neue Notiz' }).click();
	await tablet.getByTestId('member-Lina').click();
	const composer = tablet.getByRole('dialog', { name: 'Neue Notiz' });
	await expect(composer).toBeVisible();
	await composer.getByRole('button', { name: 'Foto', exact: true }).click();

	const camera = tablet.getByRole('dialog', { name: 'Foto machen' });
	await expect(camera).toBeVisible();
	const snap = camera.getByRole('button', { name: 'Foto machen' });
	await expect(snap).toBeEnabled();
	await axe(tablet);

	// Kamera wechseln (Tablet hat vorne und hinten eine)
	await camera.getByRole('button', { name: 'Andere Kamera' }).click();
	await expect
		.poll(() =>
			tablet.evaluate(() => (window as unknown as { __cameraRequests: string[] }).__cameraRequests)
		)
		.toEqual(['user', 'environment']);
	await expect(snap).toBeEnabled();

	// Countdown, Vorschau, nochmal
	await snap.click();
	await expect(camera.getByText('Gleich … 3')).toBeVisible();
	const review = tablet.getByRole('dialog', { name: 'Gefällt dir das Foto?' });
	await expect(review.getByTestId('photo-preview')).toBeVisible({ timeout: 6000 });
	await review.getByRole('button', { name: 'Nochmal' }).click();
	await expect(snap).toBeEnabled();
	await snap.click();
	await review.getByRole('button', { name: 'Nehmen' }).click();
	await expect(review).toBeHidden();

	await expect(composer.getByTestId('note-photo')).toBeVisible();
	await expect(composer.getByLabel('Nachricht')).not.toHaveAttribute('required');
	await composer.getByRole('button', { name: 'Anheften' }).click();
	await expect(composer).toBeHidden();

	const note = tablet.getByTestId('note').filter({ has: tablet.getByAltText('Foto von Lina') });
	await expect(note).toBeVisible();
	await loaded(note.getByTestId('note-image'));
	await expect(note).toContainText('Lina');

	// live in der App, mit Foto in voller Größe (hintere Kamera: 640×480, nicht gespiegelt)
	await expect(mama.getByRole('img', { name: 'Foto von Lina', exact: true })).toBeVisible();
	const size = await loaded(mama.getByRole('img', { name: 'Foto von Lina', exact: true }));
	expect(size).toEqual({ w: 640, h: 480 });
});

test('Foto entfernen macht den Text wieder zur Pflicht', async () => {
	await gotoReady(mama, '/app/board');
	await mama.getByTestId('note-photo-input').setInputFiles(fixture('foto-wald.jpg'));
	await expect(mama.getByTestId('note-photo')).toBeVisible();
	await expect(mama.getByLabel('Nachricht')).not.toHaveAttribute('required');
	await mama.getByRole('button', { name: 'Foto entfernen' }).click();
	await expect(mama.getByTestId('note-photo')).toBeHidden();
	await expect(mama.getByLabel('Nachricht')).toHaveAttribute('required');
});

test('Server prüft Fotos selbst', async () => {
	const post = (
		multipart: Record<string, string | { name: string; mimeType: string; buffer: Buffer }>
	) =>
		mama.request
			.post('/app/board?/create', {
				multipart,
				headers: {
					origin: `http://localhost:${process.env.E2E_PORT ?? 4174}`,
					'x-sveltekit-action': 'true'
				}
			})
			.then((r) => r.json() as Promise<{ type: string; data: string }>);

	const fake = { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<svg></svg>') };
	let body = await post({
		text: '',
		photo: fake,
		thumb: fake,
		photoWidth: '10',
		photoHeight: '10'
	});
	expect(body.type).toBe('failure');
	expect(body.data).toContain('kein Foto');

	body = await post({ text: '', color: 'yellow', expiry: 'none' });
	expect(body.type).toBe('failure');
	expect(body.data).toContain('Nachricht fehlt');

	const jpeg = {
		name: 'foto.jpg',
		mimeType: 'image/jpeg',
		buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0])
	};
	body = await post({ text: '', photo: jpeg, thumb: jpeg, photoWidth: '0', photoHeight: '10' });
	expect(body.data).toContain('Ungültige Bildgröße');
	body = await post({ text: 'ohne Vorschau', photo: jpeg, photoWidth: '10', photoHeight: '10' });
	expect(body.data).toContain('Vorschaubild fehlt');
});

test('Mit der Nachricht verschwindet auch das Foto', async () => {
	const note = mama.getByTestId('note').filter({ hasText: 'Schaut mal, der Strand' });
	const postId = await note.getAttribute('data-post-id');
	// Löschen fragt nach
	mama.once('dialog', (d) => void d.accept());
	await note.getByRole('button', { name: 'Löschen' }).click();
	await expect(note).toBeHidden();
	expect((await mama.request.get(`/media/post/${postId}`)).status()).toBe(404);
	await expect(
		tablet.getByTestId('note').filter({ hasText: 'Schaut mal, der Strand' })
	).toBeHidden();
});
