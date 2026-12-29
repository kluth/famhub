import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { TABLET, addChild, createFamily, newPage, pairTablet } from './helpers';

/** P14: Geräteprofile – zweites Tablet im Kinderzimmer, „ersetzt Tablet X“ */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.zweittablet@example.test',
	password: 'geraeteprofil-102-zimmer',
	family: 'Familie Zweitgerät'
};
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

/** Jetzt in Berlin ± Minuten als HH:MM */
function berlin(offsetMin: number) {
	return new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).format(new Date(Date.now() + offsetMin * 60_000));
}

test('Geräteprofil: Bereiche, Personen, Nachtruhe und Ersatz-Tablet', async ({ browser }) => {
	test.setTimeout(150_000);
	const mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');
	await sql`update families set voice_enabled = true where name = ${MAMA.family}`;
	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet, 'Kinderzimmer');
	await expect(tablet.getByTestId('member-Mama')).toBeVisible();
	// Ohne Profil: alles da (Einkauf auf Seite 2)
	await expect(tablet.getByTestId('tile-pager')).toBeVisible();
	await tablet.getByTestId('tile-pager').click();
	await expect(tablet.getByTestId('tile-shopping')).toBeVisible();

	// Profil: nur Aufgaben und Garten, nur Lina, Nachtruhe jetzt
	await mama.goto('/app/devices');
	const profile = mama.getByTestId('device-profile-Kinderzimmer');
	await profile.locator('summary').click();
	await profile.getByLabel('Raum').fill('Kinderzimmer oben');
	await profile.getByRole('checkbox', { name: 'Aufgaben' }).check();
	await profile.getByRole('checkbox', { name: 'Garten' }).check();
	await profile.getByRole('checkbox', { name: 'Lina' }).check();
	await profile.getByLabel('Von').fill(berlin(-60));
	await profile.getByLabel('Bis').fill(berlin(60));
	await profile.getByTestId('profile-save').click();
	await expect(mama.getByRole('status')).toContainText('Profil gespeichert.');
	await expect(mama.getByText('· Kinderzimmer oben')).toBeVisible();
	await axe(mama);

	await tablet.reload();
	await expect(tablet.getByTestId('tile-chores')).toBeVisible();
	// Nur noch eine Seite: Fokus, Aufgaben, Garten
	await expect(tablet.getByTestId('tile-pager')).toHaveCount(0);
	await expect(tablet.getByTestId('tile-shopping')).toHaveCount(0);
	await expect(tablet.getByTestId('member-Lina')).toBeVisible();
	await expect(tablet.getByTestId('member-Mama')).toHaveCount(0);
	// Mama meldet sich hier nicht an, die Sprache schweigt nachts
	const mamaId = (
		await sql<{ id: string }[]>`select m.id from members m join families f on f.id = m.family_id
			where f.name = ${MAMA.family} and m.display_name = 'Mama'`
	)[0].id;
	const signIn = await tablet.request.post('/kiosk/session', {
		data: { memberId: mamaId, pin: '1234' }
	});
	expect(signIn.status()).toBe(403);
	const voice = await tablet.request.post('/kiosk/voice', { data: { text: 'Wie spät ist es?' } });
	expect(voice.status()).toBe(403);

	// Neues Tablet ersetzt das alte: Profil kommt mit, das alte ist abgemeldet
	const fresh = await newPage(browser, TABLET);
	await fresh.goto('/kiosk');
	await expect(fresh).toHaveURL(/\/kiosk\/pair$/);
	const code = (await fresh.getByTestId('pairing-code').textContent())!.replace(/\s/g, '');
	await mama.goto('/app/devices');
	await mama.getByLabel('Code vom Tablet').fill(code);
	await mama.getByLabel('Ersetzt').selectOption({ label: 'Kinderzimmer' });
	await mama.getByRole('button', { name: 'Koppeln', exact: true }).click();
	await expect(mama.getByText('„Kinderzimmer“ wurde gekoppelt.')).toBeVisible();
	await expect(fresh).toHaveURL(/\/kiosk$/, { timeout: 10_000 });
	await expect(fresh.getByTestId('tile-shopping')).toHaveCount(0);
	await expect(fresh.getByTestId('member-Lina')).toBeVisible();
	await mama.reload();
	await expect(mama.getByTestId('device-profile-Kinderzimmer')).toHaveCount(1);
	await tablet.goto('/kiosk');
	await expect(tablet).toHaveURL(/\/kiosk\/pair$/);
});
