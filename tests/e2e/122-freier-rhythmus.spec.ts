import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { TABLET, addChild, createFamily, gotoReady, newPage, pairTablet } from './helpers';

/**
 * Freier Rhythmus: „alle N Wochen – irgendwann in der Woche“ statt an einem festen Tag,
 * überfällig statt verschwunden, und bei Regen oder Sturm ein Tipp für einen besseren Tag.
 */
test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.stall@example.test',
	password: 'kaninchen-122-rhythmus',
	family: 'Familie Stallhausen'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});

const berlinDay = (offset = 0) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offset * 86_400_000)
	);
const TODAY = berlinDay();
const WEEKDAY = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
/** 1 = Montag … 7 = Sonntag */
const iso = (date: string) => weekday(date) || 7;

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

test('Kaninchenstall alle 2 Wochen, irgendwann in der Woche – mit Wetter-Tipp', async ({
	browser
}) => {
	test.setTimeout(150_000);
	const papa = await createFamily(browser, PAPA);
	await addChild(papa, 'Ben');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	// Stallhausen: heute Sturm und Regen, morgen Regen, übermorgen trocken
	await sql`update families set location_name = 'Stallhausen', latitude = 51.2, longitude = 9.5,
		voice_enabled = true, whisper_at_night = false where id = ${fam.id}`;

	const newChore = async (title: string, weeks: string, anchor: string, outdoor: boolean) => {
		await gotoReady(papa, '/app/chores');
		await papa.getByRole('button', { name: 'Neue Aufgabe' }).click();
		const form = papa.locator('form[action="?/create"]');
		await form.getByLabel('Aufgabe', { exact: true }).fill(title);
		await form.getByText('Alle N Wochen', { exact: true }).click();
		await expect(form.getByTestId('weeks-hint')).toContainText('Irgendwann in der Woche');
		await form.getByLabel('Alle … Wochen').fill(weeks);
		await form.getByLabel('Erste Woche (ein Tag darin)').fill(anchor);
		if (outdoor) {
			await form.getByText('Saison, Zeitraum, Wetter, Projekt').click();
			await form.getByText('Nicht bei Regen oder Sturm').click();
		}
		await form.getByRole('button', { name: 'Aufgabe anlegen' }).click();
		await expect(papa.getByText('Aufgabe angelegt.')).toBeVisible();
	};

	// Alle 2 Wochen ab dieser Woche: diese Woche fällig, egal an welchem Tag
	await newChore('Fahrrad ölen', '2', TODAY, false);
	const left = 8 - iso(TODAY);
	await expect(papa.getByTestId('today-Fahrrad ölen').getByTestId('chore-window')).toHaveText(
		left === 1 ? 'heute letzter Tag' : `diese Woche · noch ${left} Tage`
	);
	await expect(papa.getByRole('listitem').filter({ hasText: 'Fahrrad ölen' }).last()).toContainText(
		'Alle 2 Wochen, irgendwann in der Woche'
	);

	// Alle 3 Wochen, die Woche war letzte: überfällig – und heute stürmt es
	await newChore('Kaninchenstall sauber machen', '3', berlinDay(-7), true);
	const stall = papa.getByTestId('today-Kaninchenstall sauber machen');
	await expect(stall).toBeVisible();
	await expect(stall.getByTestId('chore-window')).toContainText('überfällig – war bis So.');
	await expect(stall.getByTestId('chore-weather')).toHaveText(
		`🌧️ Heute Sturm – besser am ${WEEKDAY[weekday(berlinDay(2))]}`
	);
	// Überfälliges steht oben
	await expect(papa.locator('[data-testid^="today-"]').first()).toHaveAttribute(
		'data-testid',
		'today-Kaninchenstall sauber machen'
	);
	await axe(papa);

	// Tablet: dieselben Hinweise auf der Kachel
	const tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet);
	await gotoReady(tablet, '/kiosk/chores');
	const tile = tablet.getByTestId('chore-tile').filter({ hasText: 'Kaninchenstall' });
	await expect(tile.getByTestId('tile-window')).toContainText('überfällig');
	await expect(tile.getByTestId('tile-weather')).toContainText('Heute Sturm – besser am');
	await axe(tablet);

	// Erledigt: heute in „Erledigt heute“, morgen nicht mehr auf der Liste
	await gotoReady(papa, '/app/chores');
	await stall
		.getByRole('button', { name: /^Erledigt von/ })
		.first()
		.click();
	await expect(papa.getByTestId('finished-Kaninchenstall sauber machen')).toBeVisible();
	await sql`update chore_completions set done_on = ${berlinDay(-1)}
		where family_id = ${fam.id}`;
	await papa.reload();
	await expect(papa.getByTestId('finished-Kaninchenstall sauber machen')).toHaveCount(0);
	await expect(papa.getByTestId('today-Kaninchenstall sauber machen')).toHaveCount(0);

	// Per Sprache mit Rhythmus anlegen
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
	// Vorlesen: Überfälliges zuerst, mit der verbleibenden Zeit
	const [ben] = await sql<{ id: string }[]>`
		select id from members where family_id = ${fam.id} and display_name = 'Ben'`;
	await sql`update devices set active_member_id = ${ben.id}, active_member_via = 'tap'
		where family_id = ${fam.id}`;
	expect(await say('Welche Aufgaben habe ich heute?')).toBe(
		`Ben, heute ist noch offen: ${left === 1 ? 'Fahrrad ölen, heute letzter Tag' : 'Fahrrad ölen, Zeit bis Sonntag'}.`
	);
	await sql`update devices set active_member_id = ${dad.id}, active_member_via = 'pin'
		where family_id = ${fam.id}`;
	expect(await say('Neue Aufgabe für Ben: Hasenstall ausmisten alle zwei Wochen, 5 Punkte')).toBe(
		'Neue Aufgabe: Hasenstall ausmisten für Ben, alle 2 Wochen, irgendwann in der Woche.'
	);
	const [made] = await sql<{ recurrence: string; every_weeks: number; points: number }[]>`
		select recurrence, every_weeks, points from chores
		where family_id = ${fam.id} and title = 'Hasenstall ausmisten'`;
	expect(made).toEqual({ recurrence: 'weeks', every_weeks: 2, points: 5 });
});
