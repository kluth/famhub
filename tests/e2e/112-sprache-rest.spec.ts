import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, gotoReady, newPage, pairTablet, TABLET } from './helpers';

/**
 * Die letzten Funktionen per Sprache: Babysitter-Modus an und aus (nur Eltern), Foto für die
 * Pinnwand (öffnet die Kamera) und Steuerbeleg am Tablet fotografieren (nur Eltern).
 */
const PAPA = {
	name: 'Papa',
	email: 'papa.sprache-rest@example.test',
	password: 'sprache-rest-112-belege',
	family: 'Familie Restposten'
};

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});

let tablet: Page;
let familyId: string;

type Reply = { say: string; navigate?: string; navigateTo?: string };

async function say(text: string): Promise<Reply> {
	const res = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(res.ok()).toBe(true);
	return (await res.json()) as Reply;
}

async function signIn(id: string | null) {
	await sql`update devices set active_member_id = ${id}, active_member_via = 'pin',
		active_member_expires_at = now() + interval '5 minutes' where family_id = ${familyId}`;
}

test('Babysitter, Pinnwand-Foto und Steuerbeleg per Sprache', async ({ browser }) => {
	test.setTimeout(150_000);
	const papa = await createFamily(browser, PAPA);
	await addChild(papa, 'Lina');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	familyId = fam.id;
	await sql`update families set voice_enabled = true, whisper_at_night = false where id = ${familyId}`;
	const people = await sql<{ id: string; display_name: string }[]>`
		select id, display_name from members where family_id = ${familyId}`;
	const id = (n: string) => people.find((p) => p.display_name === n)?.id ?? '';
	tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet);

	// Babysitter-Modus: nur Eltern
	await signIn(id('Lina'));
	expect((await say('Babysitter-Modus bis 23 Uhr')).say).toContain('Mama oder Papa');
	await signIn(id('Papa'));
	const on = await say('Babysitter-Modus bis 23 Uhr');
	expect(on.say).toContain('Babysitter-Modus ist an bis 23:00 Uhr');
	expect(on.navigate).toBe('/kiosk/health');
	const until = async () =>
		(
			await sql<
				{ b: Date | null }[]
			>`select babysitter_until as b from families where id = ${familyId}`
		)[0].b;
	expect(await until()).not.toBeNull();
	await signIn(id('Papa'));
	expect((await say('Babysitter-Modus aus')).say).toContain('Der Babysitter-Modus ist aus');
	expect(await until()).toBeNull();

	// Pinnwand-Foto: wer schreibt, muss angemeldet sein; dann öffnet das Tablet die Kamera
	await signIn(null);
	expect((await say('Mach ein Foto für die Pinnwand')).say).toContain('Wer schreibt?');
	await signIn(id('Lina'));
	const photo = await say('Mach ein Foto für die Pinnwand');
	expect(photo.navigateTo).toBe('/kiosk?notiz=foto');
	await gotoReady(tablet, '/kiosk?notiz=foto');
	await expect(tablet.getByRole('heading', { name: 'Neue Notiz von Lina' })).toBeVisible();
	await expect(tablet.getByTestId('photo-capture')).toBeVisible();
	await expect(tablet).toHaveURL(/\/kiosk$/);

	// Steuerbeleg: Kinder nicht, Eltern fotografieren ihn am Tablet in die Steuer-Mappe
	expect((await say('Beleg für die Steuer fotografieren')).say).toContain('Mama oder Papa');
	await gotoReady(tablet, '/kiosk/steuer');
	await expect(tablet.getByTestId('tax-parent-only')).toBeVisible();

	await signIn(id('Papa'));
	const tax = await say('Beleg für die Steuer fotografieren');
	expect(tax.navigateTo).toBe('/kiosk/steuer');
	await gotoReady(tablet, '/kiosk/steuer');
	await tablet.getByTestId('tax-photo').setInputFiles('tests/e2e/fixtures/foto-wald.jpg');
	await tablet.getByLabel('Art').selectOption('childcare');
	await tablet.getByLabel('Bezeichnung (optional)').fill('Kita Dezember');
	await tablet.getByRole('button', { name: 'In die Steuer-Mappe' }).click();
	await expect(tablet.getByTestId('tax-saved')).toContainText('Beleg gespeichert.');
	const docs = await sql<{ title: string; category: string; added_by: string; mime: string }[]>`
		select title, category, added_by, mime from tax_docs where family_id = ${familyId}`;
	expect(docs).toEqual([
		{ title: 'Kita Dezember', category: 'childcare', added_by: id('Papa'), mime: 'image/jpeg' }
	]);
});
