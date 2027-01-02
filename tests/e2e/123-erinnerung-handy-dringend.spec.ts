import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { TABLET, addChild, createFamily, gotoReady, newPage, pairTablet } from './helpers';

/**
 * Nichts vergessen: Morgen-Erinnerungen und dringende Aufgaben kommen zur eingestellten Uhrzeit
 * aufs Handy (nachmittags nochmal, was dringend und offen ist); „jeden Montag“ per Sprache.
 */
test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.dringend@example.test',
	password: 'dringend-123-nicht-vergessen',
	family: 'Familie Dringend'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});

const TODAY = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
const ISO_DAY = new Date(`${TODAY}T12:00:00Z`).getUTCDay() || 7;
const SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

test('Erinnerung und dringende Aufgabe aufs Handy, „jeden Montag“ per Sprache', async ({
	browser
}) => {
	test.setTimeout(150_000);
	const papa = await createFamily(browser, PAPA);
	await addChild(papa, 'Ben');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	await sql`update families set voice_enabled = true, whisper_at_night = false where id = ${fam.id}`;
	const logged = async (prefix: string) =>
		(
			await sql<{ key: string }[]>`select key from notice_log
				where family_id = ${fam.id} and key like ${prefix + '%'}`
		).map((r) => r.key);

	// Uhrzeiten einstellen: Standard 06:30 / 16:00, hier „sofort“ und „nachmittags nie“
	await gotoReady(papa, '/app/morning');
	const times = papa.getByTestId('push-times');
	await expect(times.getByLabel('Erinnerungen und dringende Aufgaben um')).toHaveValue('06:30');
	await expect(times.getByLabel('Dringendes, das noch offen ist, nochmal um')).toHaveValue('16:00');
	await times.getByLabel('Erinnerungen und dringende Aufgaben um').fill('00:00');
	await times.getByLabel('Dringendes, das noch offen ist, nochmal um').fill('');
	await papa
		.getByRole('region', { name: 'Am Tablet und auf dem Handy' })
		.getByRole('button', { name: 'Speichern' })
		.click();
	await expect(papa.getByText('Gespeichert.')).toBeVisible();
	const [saved] = await sql<{ note_push_at: string | null; urgent_again_at: string | null }[]>`
		select note_push_at, urgent_again_at from families where id = ${fam.id}`;
	expect(saved).toEqual({ note_push_at: '00:00', urgent_again_at: null });
	await axe(papa);

	// Wöchentliche Erinnerung für Ben, heute dran: kommt gleich aufs Handy
	const card = papa.getByTestId('morning-notes-card');
	await expect(card).toContainText('um 00:00 Uhr als Mitteilung aufs Handy');
	await card.getByRole('button', { name: 'Neue Erinnerung' }).click();
	await card.getByLabel('Woran erinnern?').fill('Turnbeutel');
	await card.getByLabel('Erinnerung für').selectOption({ label: 'Ben' });
	await card.getByRole('button', { name: 'Jede Woche' }).click();
	await card.getByText(SHORT[ISO_DAY - 1], { exact: true }).click();
	await card.getByRole('button', { name: 'Erinnerung speichern' }).click();
	await expect(card.getByTestId('morning-note-row')).toHaveCount(1);
	const [note] = await sql<{ id: string }[]>`
		select id from morning_notes where family_id = ${fam.id} and text = 'Turnbeutel'`;
	await expect
		.poll(() => logged('note:'), { timeout: 20_000 })
		.toEqual([`note:${note.id}:${TODAY}`]);

	// Dringende Aufgabe: ganz oben, hervorgehoben, morgens aufs Handy
	for (const [title, urgent] of [
		['Zimmer aufräumen', false],
		['Anmeldung unterschreiben', true]
	] as const) {
		await gotoReady(papa, '/app/chores');
		await papa.getByRole('button', { name: 'Neue Aufgabe' }).click();
		const form = papa.locator('form[action="?/create"]');
		await form.getByLabel('Aufgabe', { exact: true }).fill(title);
		if (urgent) await form.getByText('❗ Dringend').click();
		await form.getByRole('button', { name: 'Aufgabe anlegen' }).click();
		await expect(papa.getByText('Aufgabe angelegt.')).toBeVisible();
	}
	const first = papa.locator('[data-testid^="today-"]').first();
	await expect(first).toHaveAttribute('data-testid', 'today-Anmeldung unterschreiben');
	await expect(first.getByTestId('chore-urgent')).toHaveText('❗ Dringend');
	await expect(papa.getByTestId('today-Zimmer aufräumen').getByTestId('chore-urgent')).toHaveCount(
		0
	);
	await expect(
		papa.getByRole('listitem').filter({ hasText: 'Anmeldung unterschreiben' }).last()
	).toContainText('❗ dringend');
	await axe(papa);
	const [chore] = await sql<{ id: string }[]>`
		select id from chores where family_id = ${fam.id} and title = 'Anmeldung unterschreiben'`;
	await expect
		.poll(() => logged('urgent:'), { timeout: 20_000 })
		.toEqual([`urgent:${chore.id}:${TODAY}:am`]);

	// Nachmittags nochmal – nur, weil sie noch offen ist
	await sql`update families set urgent_again_at = '00:00' where id = ${fam.id}`;
	await expect
		.poll(async () => (await logged('urgent:')).sort(), { timeout: 20_000 })
		.toEqual([`urgent:${chore.id}:${TODAY}:am`, `urgent:${chore.id}:${TODAY}:pm`]);

	// Tablet: Kachel oben mit „Dringend“
	const tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet);
	await gotoReady(tablet, '/kiosk/chores');
	const tile = tablet.getByTestId('chore-tile').first();
	await expect(tile.getByTestId('tile-urgent')).toContainText('Dringend');
	await expect(tile).toContainText('Anmeldung unterschreiben');
	await axe(tablet);

	// Sprache: „jeden Montag“ wird wöchentlich, „dringende Aufgabe“ wird dringend
	const [dad] = await sql<{ id: string }[]>`
		select id from members where family_id = ${fam.id} and display_name = 'Papa'`;
	await sql`update devices set active_member_id = ${dad.id}, active_member_via = 'pin',
		active_member_expires_at = now() + interval '5 minutes' where family_id = ${fam.id}`;
	const say = async (text: string) =>
		(
			(await (await tablet.request.post('/kiosk/voice', { data: { text } })).json()) as {
				say: string;
			}
		).say;
	expect(await say('Erinnere Ben jeden Montag früh an die Schwimmsachen')).toBe(
		'Okay – jeden Montag früh steht am Tablet groß: „Schwimmsachen“ für Ben. Um 0:00 Uhr kommt sie aufs Handy.'
	);
	const [weekly] = await sql<{ day: string | null; weekdays: number[] }[]>`
		select day, weekdays from morning_notes where family_id = ${fam.id} and text = 'Schwimmsachen'`;
	expect(weekly).toEqual({ day: null, weekdays: [1] });
	expect(await say('Neue dringende Aufgabe für Ben: Bibliotheksbuch zurückgeben')).toBe(
		'Neue dringende Aufgabe: Bibliotheksbuch zurückgeben für Ben.'
	);
	const [made] = await sql<{ urgent: boolean }[]>`
		select urgent from chores where family_id = ${fam.id} and title = 'Bibliotheksbuch zurückgeben'`;
	expect(made.urgent).toBe(true);
});
