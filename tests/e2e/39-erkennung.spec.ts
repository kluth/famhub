import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	TABLET,
	addChild,
	createFamily,
	gotoReady,
	newPage,
	pairTablet,
	setOwnPin,
	gotoOpen
} from './helpers';

test.describe.configure({ mode: 'serial' });

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

const PAPA = {
	name: 'Papa Erkennung',
	email: 'papa.erkennung@example.test',
	password: 'erkennung-geheim-1',
	family: 'Familie Erkennung'
};

let papa: Page;
let tablet: Page;
let familyId = '';
let linaId = '';

/** Gesichtsmerkmale wie aus der Kamera: Person `who`, leicht verrauscht */
function face(who: number, noise = 0) {
	const v = new Array<number>(1024).fill(0);
	v[who * 10] = 1;
	v[who * 10 + 1 + (noise % 5)] = 0.15;
	return v;
}

test.beforeAll(async ({ browser }) => {
	// Familie, Mitglieder und Tablet anlegen dauert im vollen Lauf länger
	test.setTimeout(90_000);
	papa = await createFamily(browser, PAPA);
	await setOwnPin(papa, PAPA.name, '2468');
	await addChild(papa, 'Lina');
	tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet, 'Diele');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	familyId = fam.id;
	const [lina] = await sql<
		{ id: string }[]
	>`select id from members where family_id = ${familyId} and display_name = 'Lina'`;
	linaId = lina.id;
	// Linas Gesicht wurde vor zehn Tagen eingelernt
	for (let i = 0; i < 5; i++) {
		await sql`insert into biometric_samples (family_id, member_id, kind, vector, model, created_at)
			values (${familyId}, ${linaId}, 'face', ${face(0, i)}, 'human-faceres-3', now() - interval '10 days')`;
	}
});

test.afterAll(async () => {
	await sql.end();
});

test('Erkennung lernt dazu, zeigt sich in den Einstellungen und warnt bei knappen Treffern', async () => {
	const res = await tablet.request.post('/kiosk/session', {
		data: { face: [face(0), face(0, 1)] }
	});
	expect(res.status()).toBe(200);
	expect(await res.json()).toMatchObject({ ok: true, name: 'Lina' });
	// Sehr sicher erkannt und die Aufnahmen sind älter als eine Woche: ein Bild kommt dazu
	const [{ n }] = await sql<
		{ n: number }[]
	>`select count(*)::int as n from biometric_samples where member_id = ${linaId}`;
	expect(n).toBe(6);

	await gotoOpen(papa, '/app/settings');
	const box = papa.getByTestId('recognition');
	await expect(box.getByTestId('recognition-table')).toContainText('Lina · Gesicht');
	await expect(box.getByTestId('recognition-table').locator('tbody tr')).toHaveText(
		/Lina · Gesicht\s*1\s*1\s*1/
	);
	await expect(box.getByTestId('recognition-note')).toHaveCount(0);

	// Fünfmal nur knapp erkannt → Hinweis mit Link zum Neu-Einlernen
	for (let i = 0; i < 5; i++) {
		await sql`insert into recognition_log (family_id, member_id, kind, source, outcome, score, learned)
			values (${familyId}, ${linaId}, 'face', 'login', 'ok', 0.2, false)`;
	}
	await papa.reload();
	const note = box.getByTestId('recognition-note');
	await expect(note).toContainText('Lina: Gesicht wird nur noch knapp erkannt');
	await note.getByRole('link', { name: 'Neu einlernen' }).click();
	await expect(papa).toHaveURL(new RegExp(`/app/members/${linaId}#face-heading$`));
	await expect(papa.getByTestId('face-fresh')).toBeVisible();
	await expect(papa.getByTestId('face-fresh')).not.toBeChecked();
});

test('Verkleidungstag: Gesicht meldet niemanden an, danach wieder', async () => {
	await gotoOpen(papa, '/app/settings');
	const box = papa.getByTestId('recognition');
	await box.getByRole('button', { name: 'Heute ist Verkleidungstag' }).click();
	await expect(box.getByTestId('disguise-on')).toBeVisible();

	const res = await tablet.request.post('/kiosk/session', { data: { face: [face(0)] } });
	expect(res.status()).toBe(400);
	expect(await res.json()).toMatchObject({ reason: 'disguise' });
	const seen = await tablet.request.post('/kiosk/greeting/seen', { data: { face: [face(0)] } });
	expect(await seen.json()).toMatchObject({ off: true });

	await box.getByRole('button', { name: 'Verkleidungstag beenden' }).click();
	await expect(box.getByTestId('disguise-on')).toHaveCount(0);
	const again = await tablet.request.post('/kiosk/session', { data: { face: [face(0)] } });
	expect(again.status()).toBe(200);
});

test('Krank oder mit Maske: am Handy bestätigen statt PIN', async () => {
	await tablet.goto('/kiosk');
	const signOut = tablet.getByRole('button', { name: 'Abmelden' });
	if (await signOut.isVisible()) await signOut.click();
	await tablet.getByTestId(`member-${PAPA.name}`).click();
	const pin = tablet.getByRole('dialog', { name: 'PIN eingeben' });
	await pin.getByRole('button', { name: 'Am Handy' }).click();
	const waiting = tablet.getByTestId('phone-confirm');
	await expect(waiting).toBeVisible();

	let id = '';
	await expect(async () => {
		const rows = await sql<
			{ id: string }[]
		>`select id from sign_in_requests where family_id = ${familyId} and approved_at is null order by created_at desc limit 1`;
		id = rows[0]?.id ?? '';
		expect(id).not.toBe('');
	}).toPass();

	await papa.goto(`/app/bestaetigen/${id}`);
	const confirm = papa.getByTestId('sign-in-confirm');
	await expect(confirm).toContainText('Diele');
	await confirm.getByRole('button', { name: 'Ja, das bin ich' }).click();
	await expect(papa.getByText('Du bist jetzt am Tablet angemeldet.')).toBeVisible();

	await expect(waiting).toBeHidden({ timeout: 10_000 });
	await expect(tablet.getByTestId(`member-${PAPA.name}`)).toHaveAttribute('aria-pressed', 'true');

	// Ein zweites Mal geht dieselbe Anfrage nicht
	await papa.goto(`/app/bestaetigen/${id}`);
	await expect(papa.getByRole('button', { name: 'Ja, das bin ich' })).toHaveCount(0);
});

test('Tablet meldet Akku und Selbsttest, die Eltern sehen Warnungen', async () => {
	const res = await tablet.request.post('/kiosk/status', {
		data: {
			battery: { level: 12, charging: false },
			checks: { secure: true, camera: true, microphone: false },
			fully: true,
			agent: 'Fully 1.56'
		}
	});
	expect(res.status()).toBe(200);
	expect((await tablet.request.post('/kiosk/status', { data: 'kaputt' })).status()).toBe(400);

	await papa.goto('/app/devices');
	await expect(papa.getByTestId('device-health')).toContainText('Akku 12 %');
	await expect(papa.getByTestId('device-health')).toContainText('Mikrofon erlaubt');
	const warnings = papa.getByTestId('device-warning');
	await expect(warnings.filter({ hasText: 'Akku bei 12 %' })).toBeVisible();
	await expect(warnings.filter({ hasText: 'Mikrofon erlaubt fehlt' })).toBeVisible();
});

test('Putz-Modus: eine Minute lang nimmt der Bildschirm nichts an', async () => {
	await tablet.clock.install();
	// Erst nach dem Hydrieren laufen die Zeitgeber und Klicks
	await gotoReady(tablet, '/kiosk');
	await tablet.getByTestId('clean-button').click();
	const overlay = tablet.getByTestId('clean-mode');
	await expect(overlay).toBeVisible();
	await expect(overlay).toContainText('noch 60 Sekunden');
	await tablet.mouse.click(640, 400);
	await expect(tablet).toHaveURL(/\/kiosk$/);
	await tablet.clock.fastForward(61_000);
	await expect(overlay).toBeHidden();
});
