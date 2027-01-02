import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import postgres from 'postgres';
import {
	TABLET,
	addChild,
	createFamily,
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

const MAMA = {
	name: 'Mama Geheim',
	email: 'mama.geheim@example.test',
	password: 'psst-nicht-verraten-1',
	family: 'Familie Geheim'
};

const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
const ADVENT = TODAY.slice(5, 7) === '12' && Number(TODAY.slice(8)) <= 24;

let mama: Page;
let tablet: Page;
let familyId = '';
const ids: Record<string, string> = {};

async function say(text: string, pending?: unknown): Promise<{ say: string; pending?: unknown }> {
	const res = await tablet.request.post('/kiosk/voice', { data: { text, pending } });
	expect(res.status()).toBe(200);
	return (await res.json()) as { say: string; pending?: unknown };
}

/** Wer gerade am Tablet angemeldet ist (sonst per Antippen + PIN) */
async function signIn(name: string | null) {
	await sql`update devices set active_member_id = ${name ? ids[name] : null},
		active_member_expires_at = ${name ? new Date(Date.now() + 5 * 60_000) : null}
		where family_id = ${familyId}`;
}

async function axe(page: Page) {
	const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
	expect(result.violations.map((v) => v.id)).toEqual([]);
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await setOwnPin(mama, MAMA.name, '2468');
	await addChild(mama, 'Lina');
	await addChild(mama, 'Ben');
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet, 'Küche');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	familyId = fam.id;
	for (const m of await sql<{ id: string; display_name: string }[]>`
		select id, display_name from members where family_id = ${familyId}`) {
		ids[m.display_name] = m.id;
	}
	await gotoOpen(mama, '/app/settings');
	const box = mama.getByTestId('voice-enabled');
	await box.check();
	await box.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('Sprachsteuerung eingeschaltet.', { exact: false })).toBeVisible();
});

test.afterAll(async () => {
	await sql.end();
});

test('Kinderglaube je Kind: neue Kinder glauben, Eltern stellen um', async () => {
	const [lina] = await sql<
		{ beliefs: string[] }[]
	>`select beliefs from members where id = ${ids.Lina}`;
	expect(lina.beliefs).toContain('christkind');
	await mama.goto(`/app/members/${ids.Ben}`);
	const form = mama.getByTestId('beliefs');
	await expect(form).toBeVisible();
	await form.getByLabel('Christkind').uncheck();
	await form.getByLabel('Weihnachtsmann').uncheck();
	await form.getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('Kinderglaube gespeichert.')).toBeVisible();
	const [ben] = await sql<
		{ beliefs: string[] }[]
	>`select beliefs from members where id = ${ids.Ben}`;
	expect(ben.beliefs).not.toContain('christkind');
	expect(ben.beliefs).toContain('zahnfee');
});

test('Geschenk-Planer: nur Eltern, „Was fehlt noch?“ nur angemeldet', async () => {
	await mama.goto('/app/ueberraschungen');
	const planner = mama.getByTestId('gift-planner');
	await planner.getByLabel('Für').selectOption({ label: 'Lina' });
	await planner.getByLabel('Geschenk').fill('Roller');
	await planner.getByLabel('Anlass').fill('Weihnachten');
	await planner.getByLabel('Budget (€)').fill('80');
	await planner.getByRole('button', { name: 'Notieren' }).click();
	await expect(planner.getByTestId('gift')).toContainText('Roller');

	await planner.getByLabel('Für').selectOption({ label: 'Jemand anderes …' });
	await planner.getByLabel('Name').fill('Oma Hilde');
	await planner.getByLabel('Geschenk').fill('Fotobuch');
	await planner.getByRole('button', { name: 'Notieren' }).click();
	const book = planner.getByTestId('gift').filter({ hasText: 'Fotobuch' });
	await expect(book).toContainText('für Oma Hilde');
	await book.getByLabel('Stand').selectOption('versteckt');
	await book.getByLabel('Versteck', { exact: true }).fill('Kleiderschrank oben');
	await book.getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('Gespeichert.')).toBeVisible();
	await axe(mama);

	await signIn(null);
	expect((await say('Was fehlt noch an Geschenken?')).say).toBe(
		'Das verrate ich nur angemeldeten Eltern.'
	);
	await signIn('Lina');
	expect((await say('Was fehlt noch an Geschenken?')).say).not.toContain('Roller');
	await signIn(MAMA.name);
	const missing = await say('Was fehlt noch an Geschenken?');
	expect(missing.say).toContain('für Lina: Roller');
	expect(missing.say).not.toContain('Fotobuch');
});

test('Wunschzettel-Link: Oma reserviert ohne Konto, Lina sieht nichts davon', async ({
	browser
}) => {
	await sql`insert into wishes (family_id, member_id, title) values (${familyId}, ${ids.Lina}, 'Pferdebuch')`;
	await mama.goto('/app/ueberraschungen');
	const row = mama.getByTestId('wish-link').filter({ hasText: 'Lina' });
	await row.getByRole('button', { name: 'Link erstellen' }).click();
	const link = row.getByRole('textbox', { name: 'Link für Lina' });
	await expect(link).toHaveValue(/\/wunsch\//);
	const url = await link.inputValue();

	const oma = await newPage(browser);
	const res = await oma.goto(url);
	expect(res?.headers()['x-robots-tag']).toBe('noindex');
	await expect(oma.getByRole('heading', { name: /Wunschzettel von Lina/ })).toBeVisible();
	await axe(oma);
	await oma.getByLabel('Dein Name').fill('Oma Hilde');
	const wish = oma.getByTestId('public-wish').filter({ hasText: 'Pferdebuch' });
	await wish.getByRole('button', { name: 'Ich schenke das' }).click();
	await expect(oma.getByText('Reserviert – danke!')).toBeVisible();
	await expect(wish).toContainText('schon reserviert');

	await mama.goto('/app/wishes');
	await mama.getByRole('tab', { name: 'Lina' }).click();
	await expect(mama.getByTestId('reserved')).toContainText('Oma Hilde');

	// Link neu erzeugen: der alte gilt nicht mehr
	await mama.goto('/app/ueberraschungen');
	await row.getByRole('button', { name: 'Neuer Link' }).click();
	await expect(link).not.toHaveValue(url);
	expect((await oma.goto(url))?.status()).toBe(404);
	await oma.close();
});

test('Wichteln: jede Person sieht nur ihr eigenes Los', async () => {
	await mama.goto('/app/ueberraschungen');
	await mama.getByRole('button', { name: 'Losen' }).click();
	await expect(mama.getByText('Gelost!', { exact: false })).toBeVisible();
	await expect(mama.getByTestId('my-wichtel')).toContainText('Du beschenkst');

	await signIn(null);
	expect((await say('Wen habe ich beim Wichteln?')).say).toContain('geheim');
	await signIn('Ben');
	const ben = await say('Wen habe ich beim Wichteln?');
	expect(ben.say).toMatch(/^Psst, Ben: Du beschenkst (Lina|Mama Geheim)\.$/);
});

test('Schatzsuche: Hinweis vorlesen, Lösungswort öffnet den nächsten', async () => {
	await mama.goto('/app/ueberraschungen');
	await mama.getByLabel('Hinweis 1', { exact: true }).fill('Wo es kalt ist und die Milch wohnt');
	await mama.getByLabel('Lösungswort 1', { exact: true }).fill('Pinguin');
	await mama.getByLabel('Hinweis 2', { exact: true }).fill('Unter dem Bett von Ben');
	await mama.getByRole('button', { name: 'Schatzsuche anlegen' }).click();
	await mama.getByTestId('hunt').getByRole('button', { name: 'Starten' }).click();
	await expect(mama.getByTestId('hunt')).toContainText('läuft');

	await signIn(null);
	const first = await say('Schatzsuche');
	expect(first.say).toBe('Hinweis 1: Wo es kalt ist und die Milch wohnt');
	expect(first.pending).toEqual({ need: 'hunt' });
	const wrong = await say('Elefant', first.pending);
	expect(wrong.say).toContain('noch nicht');
	const right = await say('Pinguin!', wrong.pending);
	expect(right.say).toBe('Richtig! Nächster Hinweis: Unter dem Bett von Ben');
});

test('Adventskalender: Türchen füllen, Kind öffnet am Tablet', async () => {
	await mama.goto('/app/ueberraschungen');
	const lina = mama.getByTestId('advent-Lina');
	const day = ADVENT ? String(Number(TODAY.slice(8))) : '1';
	await lina.getByLabel('Tag').selectOption(day);
	await lina.getByLabel('Inhalt').fill('Schau unter dein Kopfkissen!');
	await lina.getByRole('button', { name: 'Türchen füllen' }).click();
	await expect(lina).toContainText('1 von 24 gefüllt');

	await signIn('Lina');
	const open = await say('Türchen öffnen');
	if (ADVENT) {
		expect(open.say).toBe(`Türchen ${day} für Lina: Schau unter dein Kopfkissen!`);
		await mama.reload();
		await expect(mama.getByTestId('advent-Lina')).toContainText('1 geöffnet');
	} else {
		expect(open.say).toMatch(/Adventskalender (geht erst|ist für dieses Jahr vorbei)/);
	}
});

test('Zeitversetzte Nachricht: erst zur Zeit für alle sichtbar', async () => {
	await mama.goto('/app/board');
	await mama.getByLabel('Nachricht').fill('Alles Gute zum Geburtstag, Lina!');
	await mama.getByText('Später zeigen (Überraschung)').click();
	const tomorrow = new Date(Date.now() + 36 * 3600_000).toISOString().slice(0, 10);
	await mama.getByLabel('Am', { exact: true }).fill(tomorrow);
	await mama.getByRole('button', { name: 'An die Pinnwand' }).click();
	await expect(mama.getByTestId('note-scheduled')).toContainText('erscheint am');

	await tablet.goto('/kiosk');
	await expect(tablet.getByText('Alles Gute zum Geburtstag, Lina!')).toHaveCount(0);

	// Zeit vorspulen: die Nachricht wird fällig und beim nächsten Durchlauf freigegeben
	await sql`update posts set show_at = now() - interval '1 minute'
		where family_id = ${familyId} and show_at is not null`;
	await tablet.reload();
	await expect(tablet.getByText('Alles Gute zum Geburtstag, Lina!')).toBeVisible();
});

test('Babysitter sieht, woran die Kinder glauben', async () => {
	await mama.goto('/app/health/babysitter');
	const until = new Intl.DateTimeFormat('en-GB', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).format(new Date(Date.now() + 120 * 60_000));
	await mama.getByLabel('Bis wann?').fill(until);
	await mama.getByRole('button', { name: 'Babysitter-Modus starten' }).click();
	await expect(mama.getByTestId('babysitter-on')).toBeVisible();
	await tablet.goto('/kiosk');
	const board = tablet.getByTestId('babysitter');
	await expect(board).toBeVisible();
	const belief = board.getByTestId('sitter-belief');
	await expect(belief.first()).toContainText('bitte nicht verraten');
	await expect(board).toContainText('Christkind');
});
