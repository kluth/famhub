import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { ANTHROPIC_KEY } from './mock-anthropic.mjs';
import {
	addChild,
	createFamily,
	gotoReady,
	MOCK_URL,
	newPage,
	pairTablet,
	TABLET,
	gotoOpen,
	unfold
} from './helpers';

/**
 * Sprache überall: Befehle aus dem Register (mit Nachfrage), eigene Wörter in der App,
 * Befehle abschalten, KI-Alternativwörter und Befehle, die die KI auswählt.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.sprache@example.test',
	password: 'sprachbefehle-95-alles',
	family: 'Familie Sprachrohr'
};

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});

let mama: Page;
let tablet: Page;
let familyId: string;
let mamaId: string;

/** Wie das Tablet: eine Rückfrage geht mit dem nächsten Satz zurück */
let pending: unknown = null;
async function say(text: string) {
	const res = await tablet.request.post('/kiosk/voice', { data: { text, pending } });
	expect(res.ok()).toBe(true);
	const body = (await res.json()) as { say: string; pending?: unknown };
	pending = body.pending ?? null;
	return body.say;
}

async function signIn(id: string | null) {
	await sql`update devices set active_member_id = ${id}, active_member_via = 'pin',
		active_member_expires_at = now() + interval '5 minutes' where family_id = ${familyId}`;
}

test('Befehle per Sprache: Frist mit Nachfrage, Wunschzettel, Punkte', async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await sql`update families set voice_enabled = true where name = ${MAMA.family}`;
	await addChild(mama, 'Lina');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	familyId = fam.id;
	const [m] = await sql<{ id: string }[]>`
		select id from members where family_id = ${familyId} and display_name = 'Mama'`;
	mamaId = m.id;
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);

	// Fristen nur für Eltern
	await signIn(null);
	expect(await say('Neue Frist: Reisepass verlängern')).toContain('Mama oder Papa');
	await signIn(mamaId);
	// Ohne Datum fragt das Tablet nach – die Antwort ergänzt den Befehl
	expect(await say('Neue Frist: Reisepass verlängern')).toBe('Bis wann?');
	expect(await say('Am 15. März')).toContain('Reisepass verlängern');
	const deadlines = await sql<{ title: string; due: string }[]>`
		select title, due from deadlines where family_id = ${familyId}`;
	expect(deadlines).toHaveLength(1);
	expect(deadlines[0].title).toBe('Reisepass verlängern');
	expect(deadlines[0].due).toMatch(/-03-15$/);

	// Wunschzettel für ein Kind
	expect(await say('Schreib ein Fahrrad auf Linas Wunschzettel')).toContain('Fahrrad');
	const wishes = await sql<{ title: string; name: string }[]>`
		select w.title, m.display_name as name from wishes w join members m on m.id = w.member_id
		where w.family_id = ${familyId}`;
	expect(wishes).toEqual([{ title: 'Fahrrad', name: 'Lina' }]);
});

test('App: Befehle ansehen, eigene Wörter und abschalten', async () => {
	await gotoReady(mama, '/app/more');
	await mama.getByRole('link', { name: /Sprachbefehle/ }).click();
	await expect(mama.getByRole('heading', { name: /Sprachbefehle/ })).toBeVisible();
	// Die Bereiche sind zugeklappt
	await expect(mama.getByTestId('command-wish.add')).toBeHidden();
	await unfold(mama);
	const wish = mama.getByTestId('command-wish.add');
	await expect(wish).toContainText('Schreib ein Fahrrad auf meinen Wunschzettel');

	// Eigenes Wort: „Christkind-Liste“
	await wish.getByText(/^Wörter/).click();
	await wish.getByTestId('own-wish.add').fill('christkind liste');
	await wish.getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('1 eigene Wörter gespeichert.')).toBeVisible();
	expect(await say('Puppe auf die Christkind Liste von Lina')).toContain('Puppe');

	// Suche
	await mama.getByLabel('Befehl suchen').fill('frist');
	await expect(mama.getByTestId('command-deadline.add')).toBeVisible();
	await expect(wish).toHaveCount(0);
	await mama.getByLabel('Befehl suchen').fill('');
	await unfold(mama);

	// Abschalten: der Befehl wird am Tablet nicht mehr erkannt
	await wish.getByRole('button', { name: 'Ausschalten' }).click();
	await expect(mama.getByText('Befehl abgeschaltet.')).toBeVisible();
	expect(await say('Schreib einen Roller auf Linas Wunschzettel')).not.toContain('Roller');
	await wish.getByRole('button', { name: 'Einschalten' }).click();
	await expect(mama.getByText('Befehl eingeschaltet.')).toBeVisible();

	const { violations } = await new AxeBuilder({ page: mama })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
});

test('KI: Alternativwörter erzeugen und Befehle auswählen', async () => {
	const mock = mama.request;
	await mock.delete(`${MOCK_URL}/mock/anthropic`);
	await gotoOpen(mama, '/app/settings');
	const section = mama.locator('#verstehen');
	await section.getByTestId('ai-key').fill(ANTHROPIC_KEY);
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(
		mama.getByText('Anthropic-Schlüssel geprüft und gespeichert.', { exact: false })
	).toBeVisible();

	// Jede Gruppe von Befehlen fragt einmal; die Antwort passt nur zu ihrer Gruppe
	const alt = {
		commands: [{ id: 'wish.add', phrases: ['wünsch dir was', 'Geschenkidee 2!'] }]
	};
	for (let i = 0; i < 10; i++) await mock.post(`${MOCK_URL}/mock/anthropic`, { data: alt });
	await gotoOpen(mama, '/app/sprachbefehle');
	await mama.getByTestId('commands-fill').click();
	await expect(mama.getByText(/Die KI hat für 1 Befehle Alternativwörter ergänzt/)).toBeVisible();
	await mock.delete(`${MOCK_URL}/mock/anthropic`);
	const [row] = await sql<{ ai_phrases: string[] }[]>`
		select ai_phrases from voice_command_settings
		where family_id = ${familyId} and command_id = 'wish.add'`;
	// Zahlen und Satzzeichen fliegen raus
	expect(row.ai_phrases).toEqual(['wünsch dir was']);
	expect(await say('Wünsch dir was: Lego für Lina')).toContain('Lego');

	// Ein Satz, den die Regeln nicht kennen: die KI wählt den Befehl, die Angaben prüft FamHub
	await mock.post(`${MOCK_URL}/mock/anthropic`, {
		data: {
			intent: 'command',
			speaker: null,
			member: null,
			day: null,
			page: null,
			meal_slot: null,
			waste_type: null,
			countdown: null,
			countdown_ref: null,
			chore_ids: [],
			items: [],
			list_id: null,
			turn_id: null,
			command_id: 'deadline.add',
			command_args: [
				{ name: 'text', value: 'Kfz-Versicherung kündigen' },
				{ name: 'day', value: 'am 30. November' }
			]
		}
	});
	expect(await say('Die Karre muss bis Ende November weg vom Versicherer')).toContain(
		'Kfz-Versicherung kündigen'
	);
	const due = await sql<{ due: string }[]>`
		select due from deadlines where family_id = ${familyId} and title = 'Kfz-Versicherung kündigen'`;
	expect(due).toHaveLength(1);
	expect(due[0].due).toMatch(/-11-30$/);
});
