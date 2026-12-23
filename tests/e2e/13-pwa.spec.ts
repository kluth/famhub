import { expect, test, type Page } from '@playwright/test';
import { createFamily, newPage } from './helpers';

test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.pwa@example.test',
	password: 'pwa-geheim-1234',
	family: 'Familie Offline'
};

let parent: Page;

/** Wartet, bis der Service Worker die Seite kontrolliert. */
async function controlled(page: Page) {
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
		if (navigator.serviceWorker.controller) return;
		await new Promise((resolve) =>
			navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true })
		);
	});
}

async function addItem(page: Page, text: string) {
	await page.getByLabel('Artikel hinzufügen').fill(text);
	await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
	await expect(page.getByLabel('Artikel hinzufügen')).toHaveValue('');
}

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, PAPA);
});

test('Einkaufsliste funktioniert offline und wird nachgereicht', async ({ browser }) => {
	await parent.goto('/app/shopping');
	await controlled(parent);
	await addItem(parent, 'Milch');
	// Einmal unter Kontrolle des Service Workers laden, damit die Seite gespeichert ist
	await parent.reload();
	await expect(parent.getByTestId('item')).toHaveCount(1);

	await parent.context().setOffline(true);
	await expect(parent.getByTestId('offline')).toBeVisible();

	await addItem(parent, '2 Brot');
	await expect(parent.getByTestId('item-pending')).toContainText('Brot');
	await parent.getByRole('button', { name: 'Milch abhaken' }).click();
	await expect(parent.getByRole('button', { name: 'Milch wieder auf die Liste' })).toBeVisible();
	await expect(parent.getByText('2 Änderungen werden gesendet')).toBeVisible();

	// Auch nach dem Neuladen ohne Netz ist alles noch da
	await parent.reload();
	await expect(parent.getByTestId('item-pending')).toContainText('Brot');
	await expect(parent.getByRole('button', { name: 'Milch wieder auf die Liste' })).toBeVisible();

	await parent.context().setOffline(false);
	await expect(parent.getByText(/Änderungen? werden? gesendet/)).toBeHidden({ timeout: 10_000 });
	await expect(parent.getByTestId('item-pending')).toHaveCount(0);
	await expect(parent.getByRole('button', { name: /Brot 2 abhaken/ })).toBeVisible();

	// Ein anderes Gerät sieht die nachgereichten Änderungen
	const other = await newPage(browser);
	await other.context().addCookies(await parent.context().cookies());
	await other.goto('/app/shopping');
	await expect(other.getByRole('button', { name: /Brot 2 abhaken/ })).toBeVisible();
	await expect(other.getByRole('button', { name: 'Milch wieder auf die Liste' })).toBeVisible();
	await other.context().close();
});

test('Ohne Netz: Unbekannte Seiten zeigen einen Hinweis statt eines Fehlers', async () => {
	await parent.goto('/app');
	await controlled(parent);
	await parent.context().setOffline(true);
	await parent.goto('/app/waste');
	await expect(parent.getByRole('heading', { name: 'Keine Verbindung' })).toBeVisible();
	// Ist das Netz zurück, lädt die Hinweisseite die gewünschte Seite von selbst
	await parent.context().setOffline(false);
	await expect(parent.getByRole('heading', { name: 'Keine Verbindung' })).toBeHidden({
		timeout: 10_000
	});
	await expect(parent.getByRole('heading', { name: /Müll/ })).toBeVisible();
});

test('Teilen aus einer anderen App: Liste aus dem Messenger landet im Einkauf', async () => {
	const text = 'Für morgen:\n- 6 Eier\n- Butter\n- https://rezept.example/kuchen';
	await parent.goto(`/app/share?title=Kuchen&text=${encodeURIComponent(text)}`);
	const items = parent.getByRole('list', { name: 'Artikel' }).getByRole('checkbox');
	await expect(items).toHaveCount(3);
	// „Für morgen:“ ist kein Artikel – abwählen
	await parent.getByRole('checkbox', { name: 'Für morgen:' }).uncheck();
	await parent.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(parent).toHaveURL(/\/app\/shopping\/[0-9a-f-]+$/);
	await expect(parent.getByRole('button', { name: /Eier 6 abhaken/ })).toBeVisible();
	await expect(parent.getByRole('button', { name: 'Butter abhaken' })).toBeVisible();
	await expect(parent.getByRole('button', { name: /Für morgen/ })).toHaveCount(0);
});

test('Teilen aus einer anderen App: Link an die Pinnwand', async () => {
	await parent.goto('/app/share?title=Elternbrief&url=https%3A%2F%2Fschule.example%2Fbrief');
	await expect(parent.getByLabel('Nachricht')).toHaveValue(
		'Elternbrief\nhttps://schule.example/brief'
	);
	await parent.getByRole('button', { name: 'Anheften' }).click();
	await expect(parent).toHaveURL(/\/app\/board$/);
	await expect(parent.getByTestId('note').filter({ hasText: 'Elternbrief' })).toBeVisible();
});

test('Einkaufsliste weiterschicken (ohne Teilen-Menü: in die Zwischenablage)', async () => {
	await parent.context().grantPermissions(['clipboard-read', 'clipboard-write']);
	await parent.goto('/app/shopping');
	await parent.evaluate(() => {
		// Desktop-Browser ohne Teilen-Menü nachstellen
		Object.defineProperty(navigator, 'share', { value: undefined });
	});
	await parent.getByRole('button', { name: 'Liste teilen' }).click();
	await expect(parent.getByText('Liste kopiert')).toBeVisible();
	const copied = await parent.evaluate(() => navigator.clipboard.readText());
	expect(copied).toContain('🛒 Supermarkt');
	expect(copied).toContain('• Eier (6)');
	expect(copied).not.toContain('Milch'); // abgehakt
});

test('Manifest: Shortcuts, Teilen-Ziel und Screenshots sind vollständig', async () => {
	const res = await parent.request.get('/manifest.webmanifest');
	const manifest = (await res.json()) as {
		id: string;
		start_url: string;
		share_target: { action: string; method: string };
		shortcuts: { url: string; icons: { src: string }[] }[];
		screenshots: { src: string; sizes: string; form_factor: string }[];
		icons: { src: string; purpose?: string }[];
	};
	expect(manifest.share_target).toMatchObject({ action: '/app/share/receive', method: 'POST' });
	expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
	expect(manifest.screenshots.map((s) => s.form_factor).sort()).toEqual(['narrow', 'wide', 'wide']);
	const files = [
		...manifest.icons.map((i) => i.src),
		...manifest.shortcuts.flatMap((s) => s.icons.map((i) => i.src)),
		...manifest.screenshots.map((s) => s.src)
	];
	for (const src of files) {
		expect((await parent.request.get(src)).status(), src).toBe(200);
	}
	for (const { url } of manifest.shortcuts) {
		expect((await parent.request.get(url, { maxRedirects: 0 })).status(), url).toBe(200);
	}
});

test('Installieren: Hinweis mit Knopf, solange die App nicht installiert ist', async () => {
	await parent.goto('/app/more');
	await expect(parent.getByRole('region', { name: 'App installieren' })).toHaveCount(0);
	// Chrome meldet, dass die App installierbar ist – so lange, bis die Seite zuhört
	// (vor der Hydration ist noch kein Listener da)
	const card = parent.getByRole('region', { name: 'App installieren' });
	await expect(async () => {
		await parent.evaluate(() => {
			const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
				prompt: () => {
					(window as unknown as { prompted: boolean }).prompted = true;
					return Promise.resolve();
				},
				userChoice: Promise.resolve({ outcome: 'accepted' })
			});
			window.dispatchEvent(event);
		});
		await expect(card).toBeVisible({ timeout: 500 });
	}).toPass({ timeout: 10_000 });
	await card.getByRole('button', { name: 'Installieren' }).click();
	await expect(card).toHaveCount(0);
	expect(await parent.evaluate(() => (window as unknown as { prompted: boolean }).prompted)).toBe(
		true
	);
});

test('Abmelden räumt gespeicherte Seiten und die Warteschlange ab', async () => {
	await parent.goto('/app/shopping');
	await controlled(parent);
	await expect
		.poll(() =>
			parent.evaluate(async () => (await (await caches.open('famhub-pages')).keys()).length)
		)
		.toBeGreaterThan(0);
	await parent.getByRole('button', { name: 'Abmelden' }).click();
	await expect(parent).toHaveURL(/\/login/);
	await expect
		.poll(() => parent.evaluate(async () => (await caches.keys()).includes('famhub-pages')))
		.toBe(false);
});
