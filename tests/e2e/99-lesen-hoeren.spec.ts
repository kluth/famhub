import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { TABLET, addChild, createFamily, newPage, pairTablet, voiceReady } from './helpers';

/** P14: Barrierefreiheitsprofil je Person – größere Schrift, langsamer und lauter sprechen */
test.describe.configure({ mode: 'serial' });

const OPA = {
	name: 'Opa',
	email: 'opa.lesen@example.test',
	password: 'lesen-hoeren-99-brille',
	family: 'Familie Brille'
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

test('Profil: große Schrift in der App, langsam und groß am Tablet', async ({ browser }) => {
	test.setTimeout(120_000);
	const opa = await createFamily(browser, OPA);
	await sql`update families set voice_enabled = true where name = ${OPA.family}`;
	await addChild(opa, 'Lina');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${OPA.family}`;
	const rows = await sql<{ id: string; display_name: string }[]>`
		select id, display_name from members where family_id = ${fam.id}`;
	const id = (n: string) => rows.find((r) => r.display_name === n)!.id;

	// Opa stellt sich „sehr groß“ und „langsamer“ ein
	await opa.goto('/app/ich');
	const card = opa.getByTestId('me-a11y');
	await card.getByRole('radio', { name: 'Sehr groß' }).check();
	await card.getByRole('checkbox', { name: /Langsamer sprechen/ }).check();
	await card.getByTestId('a11y-save').click();
	await expect(opa.getByTestId('me-saved')).toContainText('Gespeichert');
	await expect.poll(() => opa.evaluate(() => document.documentElement.style.fontSize)).toBe('150%');
	await axe(opa);

	// Für Lina stellt Opa als Elternteil „lauter“ ein
	await opa.goto(`/app/members/${id('Lina')}`);
	await opa.getByText('👓 Lesen und Hören').click();
	await opa.getByRole('checkbox', { name: /Lauter sprechen/ }).check();
	await opa.getByRole('button', { name: 'Speichern' }).first().click();
	await expect(opa.getByRole('status')).toContainText('Profil gespeichert');
	const [lina] = await sql<{ loud_speech: boolean; text_scale: number }[]>`
		select loud_speech, text_scale from members where id = ${id('Lina')}`;
	expect(lina).toEqual({ loud_speech: true, text_scale: 100 });

	// Am Tablet ist Opa erkannt: Antwort groß, Ansage langsam
	const tablet = await newPage(browser, TABLET);
	await pairTablet(opa, tablet);
	// Nachts antwortet das Tablet nur leise auf dem Bildschirm – der Test soll zu jeder Uhrzeit laufen
	await sql`update families set whisper_at_night = false where id = ${fam.id}`;
	await sql`update devices set active_member_id = ${id('Opa')}, active_member_via = 'pin',
		active_member_expires_at = now() + interval '5 minutes' where family_id = ${fam.id}`;
	await tablet.goto('/kiosk');
	await voiceReady(tablet);
	const slow = tablet.waitForRequest(
		(r) => r.url().endsWith('/kiosk/voice/speech') && (r.postData() ?? '').includes('"slow":true'),
		{ timeout: 20_000 }
	);
	await tablet.evaluate(async () => {
		const voice = (window as unknown as { famhubVoice: { sendText(t: string): Promise<void> } })
			.famhubVoice;
		await voice.sendText('Wie spät ist es?');
	});
	await slow;
	await expect(tablet.getByTestId('voice-reply')).toHaveAttribute('data-big', '');
	// Langsame Ansage geht auch mit der Server-Stimme
	const res = await tablet.request.post('/kiosk/voice/speech', {
		data: { text: 'Ich habe nichts gehört.', slow: true }
	});
	expect(res.status()).toBe(200);
});
