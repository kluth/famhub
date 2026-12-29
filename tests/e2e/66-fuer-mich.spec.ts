import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { TABLET, addChild, createFamily, newPage, pairTablet } from './helpers';

/**
 * „Für mich“ (P18): Lina bestimmt selbst – schwerer Tag (mit 116 111), Erkennung pausieren,
 * allein zu Hause, Punkte ausblenden. Am Tablet per Sprache: „Ich habe einen schweren Tag“ und
 * „Ich bin zu Hause“.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Selbst',
	email: 'mama.selbst@example.test',
	password: 'lina-bestimmt-selbst-7',
	family: 'Familie Selbst'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let lina: Page;
let tablet: Page;
let linaId = '';

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const [row] = await sql<{ id: string; family_id: string }[]>`
		select m.id, m.family_id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family} and m.display_name = 'Lina'`;
	linaId = row.id;
	await sql`update families set voice_enabled = true where id = ${row.family_id}`;
	await mama.goto('/app/members');
	const phone = mama.getByTestId('child-phone').filter({ hasText: 'Lina' });
	await phone.getByRole('button', { name: 'QR-Code fürs Handy von Lina' }).click();
	const url = await phone.getByTestId('child-qr').getByTestId('invite-url').inputValue();
	lina = await newPage(browser);
	await lina.goto(url);
	await expect(lina).toHaveURL(/\/app$/);
});

test.afterAll(async () => {
	await sql.end();
});

test('Lina: schwerer Tag, Erkennung, allein zu Hause, Punkte', async () => {
	await lina.goto('/app/more');
	await lina.getByRole('link', { name: /^Für mich/ }).click();
	await expect(lina).toHaveURL(/\/app\/ich$/);
	const results = await new AxeBuilder({ page: lina }).analyze();
	expect(results.violations).toEqual([]);

	await lina.getByRole('button', { name: 'Heute ist ein schwerer Tag' }).click();
	await expect(lina.getByTestId('me-saved')).toContainText('kein Necken');
	await expect(lina.getByTestId('me-hard-day')).toContainText('Mama Selbst');
	await expect(lina.getByTestId('kummer')).toContainText('116 111');
	await lina.getByRole('button', { name: 'Wieder besser' }).click();
	await expect(lina.getByRole('button', { name: 'Heute ist ein schwerer Tag' })).toBeVisible();

	await lina.getByRole('button', { name: 'Mich nicht erkennen und nicht begrüßen' }).click();
	await expect(lina.getByTestId('me-saved')).toContainText('erkennt dich jetzt nicht');
	await expect(lina.getByRole('button', { name: 'Wieder erkennen und begrüßen' })).toBeVisible();

	await lina.getByTestId('me-alone').getByRole('button', { name: 'Einschalten' }).click();
	await expect(
		lina.getByTestId('me-alone').getByRole('button', { name: 'Ausschalten' })
	).toBeVisible();
	await lina.getByRole('button', { name: 'Punkte ausblenden' }).click();
	await expect(lina.getByRole('button', { name: 'Punkte wieder zeigen' })).toBeVisible();

	const [m] = await sql<
		{ recognition_paused: boolean; alone_home: boolean; hide_points: boolean }[]
	>`
		select recognition_paused, alone_home, hide_points from members where id = ${linaId}`;
	expect(m).toEqual({ recognition_paused: true, alone_home: true, hide_points: true });
});

test('Am Tablet: „Ich habe einen schweren Tag“ und „Ich bin zu Hause“', async () => {
	const res = await tablet.request.post('/kiosk/session', { data: { memberId: linaId } });
	expect(((await res.json()) as { ok: boolean }).ok).toBe(true);
	const say = async (text: string) => {
		const r = await tablet.request.post('/kiosk/voice', { data: { text } });
		expect(r.status()).toBe(200);
		return ((await r.json()) as { say: string }).say;
	};
	const hard = await say('Ich habe einen schweren Tag');
	expect(hard).toContain('Das tut mir leid, Lina');
	expect(hard).toContain('116 111');
	const [m] = await sql<{ hard_day_until: Date | null }[]>`
		select hard_day_until from members where id = ${linaId}`;
	expect(m.hard_day_until).not.toBeNull();

	const home = await say('Ich bin zu Hause');
	expect(home).toContain('Hallo Lina, schön, dass du da bist.');
	const notices = await sql<{ key: string }[]>`
		select key from notice_log where key like ${`alone:${linaId}:%`}`;
	expect(notices).toHaveLength(1);
});
