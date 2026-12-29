import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { createPushClient } from '../helpers/push-client';
import {
	MOCK_URL,
	TABLET,
	addChild,
	createFamily,
	focusItem,
	newPage,
	pairTablet
} from './helpers';

/** P14: Leise-/Call-Modus – Tablet still, Kinder schicken stille Nachrichten, leise rufen */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.leise@example.test',
	password: 'leise-bitte-97-im-call',
	family: 'Familie Pssst'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});
const phone = createPushClient();
type Payload = { title: string; body: string; url: string };

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

test('Leise-Modus: App, Tablet, stille Nachrichten und Sprache', async ({ browser }) => {
	test.setTimeout(120_000);
	const mama = await createFamily(browser, MAMA);
	await sql`update families set voice_enabled = true where name = ${MAMA.family}`;
	await addChild(mama, 'Lina');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	const rows = await sql<{ id: string; display_name: string }[]>`
		select id, display_name from members where family_id = ${fam.id}`;
	const id = (n: string) => rows.find((r) => r.display_name === n)!.id;
	const sub = await mama.request.post('/app/notifications/subscription', {
		headers: { 'content-type': 'application/json' },
		data: { endpoint: `${MOCK_URL}/mock/push/mama-leise`, keys: phone.keys }
	});
	expect(sub.ok()).toBe(true);
	const titles = async () => {
		const res = await mama.request.get(`${MOCK_URL}/mock/push`);
		return ((await res.json()) as { id: string; body: string }[])
			.filter((r) => r.id === 'mama-leise')
			.map((r) => (JSON.parse(phone.decrypt(Buffer.from(r.body, 'base64'))) as Payload).title);
	};
	const quietUntil = async () =>
		(
			await sql<
				{ quiet_until: Date | null }[]
			>`select quiet_until from families where id = ${fam.id}`
		)[0].quiet_until;

	// App: eine Stunde leise
	await mama.goto('/app/ich');
	const card = mama.getByTestId('me-quiet');
	await card.getByRole('button', { name: '1 Std.' }).click();
	await expect(mama.getByTestId('me-saved')).toContainText('Leise-Modus ist an');
	await expect(card).toContainText('An bis');
	await axe(mama);
	expect(await quietUntil()).not.toBeNull();

	// Tablet: Lina sieht die Karte und schickt eine stille Frage
	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const signIn = (who: string) =>
		sql`update devices set active_member_id = ${id(who)}, active_member_via = 'pin',
			active_member_expires_at = now() + interval '5 minutes' where family_id = ${fam.id}`;
	await signIn('Lina');
	await tablet.goto('/kiosk');
	await expect(focusItem(tablet, 'quiet')).toContainText('Mama telefoniert bis');
	await tablet.goto('/kiosk/leise');
	const page = tablet.getByTestId('quiet-page');
	await expect(page).toContainText('Nicht rufen');
	await expect(tablet.getByTestId('quiet-stop')).toHaveCount(0);
	await axe(tablet);
	await tablet.getByTestId('ping-question').click();
	await expect(tablet.getByTestId('ping-sent')).toContainText('Kurze Frage');
	await expect.poll(titles).toContain('🙋 Lina hat eine kurze Frage');
	// Gleich noch eine? Erst in einer Minute
	await tablet.getByTestId('ping-hungry').click();
	await expect(tablet.getByText('Gerade ist schon eine Nachricht unterwegs')).toBeVisible();

	// Sprache antwortet nur auf dem Bildschirm
	const say = async (text: string) => {
		const r = await tablet.request.post('/kiosk/voice', { data: { text } });
		expect(r.ok()).toBe(true);
		return (await r.json()) as { say: string; quiet?: boolean };
	};
	expect((await say('Wie spät ist es?')).quiet).toBe(true);
	// Leise rufen
	expect((await say('Mama, kannst du kommen?')).say).toMatch(/^Ich sage Mama leise Bescheid\./);
	await expect.poll(titles).toContain('🌙 Lina ruft dich');
	// Kinder schalten den Leise-Modus nicht ein
	await sql`update families set quiet_until = null where id = ${fam.id}`;
	expect((await say('Ich bin für 45 Minuten im Meeting')).say).toBe(
		'Den Leise-Modus schalten Mama oder Papa ein.'
	);
	expect(await quietUntil()).toBeNull();

	// Mama per Sprache: 45 Minuten im Meeting, dann vorbei
	await signIn('Mama');
	const on = await say('Ich bin für 45 Minuten im Meeting');
	expect(on.say).toMatch(/^Okay, ich bin leise bis \d{2}:\d{2}\./);
	const until = await quietUntil();
	expect(until).not.toBeNull();
	const minutes = (until!.getTime() - Date.now()) / 60_000;
	expect(minutes).toBeGreaterThan(43);
	expect(minutes).toBeLessThan(46);
	expect((await say('Der Call ist vorbei')).say).toBe('Okay, ich spreche wieder laut.');
	expect(await quietUntil()).toBeNull();

	// Am Tablet beenden (nur Erwachsene)
	await sql`update families set quiet_until = now() + interval '30 minutes', quiet_member_id = ${id('Mama')} where id = ${fam.id}`;
	await tablet.goto('/kiosk/leise');
	await tablet.getByTestId('quiet-stop').click();
	await expect(page).toContainText('nicht im Leise-Modus');
	expect(await quietUntil()).toBeNull();
});
