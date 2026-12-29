import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, gotoReady, newPage, pairTablet, TABLET } from './helpers';

/**
 * Eigene Routinen: aus Bausteinen zusammenbauen und mit einem Satz auslösen.
 * „Wir haben verschlafen!“ zeigt die Schnell-fertig-Liste, schaut, wer fahren kann,
 * warnt vor Terminkonflikten, schreibt den Eltern – und jeder Sprachbefehl kann Baustein sein.
 */
const PAPA = {
	name: 'Papa',
	email: 'papa.routinen@example.test',
	password: 'routinen-111-bausteine',
	family: 'Familie Routine'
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

type Reply = { say: string; navigateTo?: string };

async function say(text: string): Promise<Reply> {
	const res = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(res.ok()).toBe(true);
	return (await res.json()) as Reply;
}

async function signIn(id: string | null) {
	await sql`update devices set active_member_id = ${id}, active_member_via = 'pin',
		active_member_expires_at = now() + interval '5 minutes' where family_id = ${familyId}`;
}

test('Routine aus Vorlage bauen und per Sprache und Knopf auslösen', async ({ browser }) => {
	test.setTimeout(150_000);
	const papa = await createFamily(browser, PAPA);
	await addChild(papa, 'Lina');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	familyId = fam.id;
	await sql`update families set voice_enabled = true, whisper_at_night = false where id = ${familyId}`;
	const people = await sql<{ id: string; display_name: string }[]>`
		select id, display_name from members where family_id = ${familyId}`;
	const id = (n: string) => people.find((p) => p.display_name === n)?.id ?? '';

	// Termine: Papa ist gleich beim Zahnarzt, Lina hat zwei Termine zugleich
	await papa.goto('/app/calendar');
	const [cal] = await sql<{ id: string }[]>`
		select id from calendars where family_id = ${familyId} limit 1`;
	await sql`insert into events (family_id, calendar_id, title, start_at, end_at, member_ids)
		values (${familyId}, ${cal.id}, 'Zahnarzt', now() + interval '10 minutes', now() + interval '50 minutes', ${[id('Papa')]}::uuid[]),
			(${familyId}, ${cal.id}, 'Kita-Fest', now() + interval '20 minutes', now() + interval '80 minutes', ${[id('Lina')]}::uuid[]),
			(${familyId}, ${cal.id}, 'Turnen', now() + interval '30 minutes', now() + interval '90 minutes', ${[id('Lina')]}::uuid[])`;

	// In der App: Vorlage übernehmen, einen Sprachbefehl als Baustein anhängen, nur für Eltern
	await gotoReady(papa, '/app/more');
	await papa.getByRole('link', { name: /Eigene Routinen/ }).click();
	await expect(papa).toHaveURL(/\/app\/routinen$/);
	await papa.locator('html[data-hydrated]').waitFor({ state: 'attached' });
	await papa.getByRole('button', { name: 'Vorlage: ⏰ Wir haben verschlafen' }).click();
	await expect(papa.getByRole('status')).toHaveText('Vorlage übernommen.');
	const routine = papa.getByTestId('routine');
	await expect(routine.getByTestId('routine-step')).toHaveCount(5);
	// Die Vorlage prüft Fahren, Konflikte und Push gleichzeitig
	const together = routine.getByTestId('routine-step').filter({
		hasText: 'gleichzeitig mit dem davor'
	});
	await expect(together).toHaveCount(2);

	await routine.getByText('➕ Baustein hinzufügen').click();
	const add = routine.getByTestId('routine-add-step');
	await add.getByRole('combobox', { name: /^Baustein/ }).selectOption('voice');
	await add.getByLabel(/^Text/).fill('Setz Kaffee auf die Liste');
	await add.getByRole('button', { name: 'Baustein hinzufügen' }).click();
	await expect(papa.getByRole('status')).toHaveText('Baustein hinzugefügt.');
	await expect(routine.getByTestId('routine-step')).toHaveCount(6);
	await expect(routine.getByTestId('routine-step').last()).toContainText(
		'Setz Kaffee auf die Liste'
	);

	// Reihenfolge: der Sprachbefehl rückt eins nach oben
	await routine.getByRole('button', { name: 'Baustein 6 nach oben' }).click();
	await expect(papa.getByRole('status')).toHaveText('Reihenfolge geändert.');
	await expect(routine.getByTestId('routine-step').nth(4)).toContainText('Setz Kaffee');

	// Der Sprachbefehl läuft gleichzeitig mit den Konflikten davor
	await expect(routine.getByRole('button', { name: 'Baustein 1 ⇉ gleichzeitig' })).toHaveCount(0);
	const toggle = routine.getByRole('button', { name: 'Baustein 5 ⇉ gleichzeitig' });
	await expect(toggle).toHaveAttribute('aria-pressed', 'false');
	await toggle.click();
	await expect(papa.getByRole('status')).toHaveText(
		'Läuft jetzt gleichzeitig mit dem Baustein davor.'
	);
	await expect(toggle).toHaveAttribute('aria-pressed', 'true');
	await expect(together).toHaveCount(3);

	await routine.getByText('⚙️ Einstellungen').click();
	await routine.getByLabel('Nur Erwachsene dürfen auslösen').check();
	await routine.getByRole('button', { name: 'Speichern' }).click();
	await expect(papa.getByRole('status')).toHaveText('Routine gespeichert.');

	tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet);

	// Niemand angemeldet: nur Eltern dürfen
	expect((await say('Hilfe, wir haben verschlafen!')).say).toContain(
		'starten bitte Mama oder Papa'
	);

	await signIn(id('Papa'));
	const r = await say('Hilfe, wir haben verschlafen!');
	expect(r.say).toContain('Keine Panik');
	expect(r.say).toContain('Die Checkliste „Schnell fertig“ ist am Tablet.');
	expect(r.say).toContain('Achtung: Gerade kann niemand fahren! Papa hat um');
	expect(r.say).toContain('Zahnarzt');
	expect(r.say).toContain('Konflikt');
	expect(r.say).toContain('Lina');
	expect(r.say).toContain('Kaffee');
	expect(r.say).toContain('Die Eltern haben eine Nachricht bekommen.');
	// Gleichzeitig ausgeführt, aber vorgelesen in der Reihenfolge der Liste
	const order = [
		'Keine Panik',
		'Schnell fertig',
		'Papa hat um',
		'Konflikt',
		'Kaffee',
		'Die Eltern'
	];
	const pos = order.map((t) => r.say.indexOf(t));
	expect(pos).toEqual([...pos].sort((x, y) => x - y));
	expect(r.navigateTo).toMatch(/^\/kiosk\/shopping\/[0-9a-f-]{36}$/);

	const items = async () =>
		sql<
			{ name: string }[]
		>`select i.name from shopping_items i join shopping_lists l on l.id = i.list_id
			where l.family_id = ${familyId} and l.name = 'Schnell fertig' order by i.name`;
	expect((await items()).map((i) => i.name)).toEqual([
		'Anziehen',
		'Frühstück auf die Hand',
		'Ranzen und Turnbeutel',
		'Trinkflasche',
		'Zähne putzen'
	]);
	const [coffee] = await sql<{ n: number }[]>`
		select count(*)::int as n from shopping_items where family_id = ${familyId} and name = 'Kaffee'`;
	expect(coffee.n).toBe(1);

	expect((await say('Welche Routinen gibt es?')).say).toContain('„Wir haben verschlafen“');

	// Am Tablet als Knopf im Schnellzugriff: noch einmal – die Liste wird neu gefüllt, nicht verdoppelt
	await signIn(id('Papa'));
	await gotoReady(tablet, '/kiosk');
	await tablet.getByTestId('quick-fab').click();
	await tablet.getByTestId('quick-routine').filter({ hasText: 'Wir haben verschlafen' }).click();
	await expect(tablet).toHaveURL(/\/kiosk\/shopping\/[0-9a-f-]{36}$/, { timeout: 15_000 });
	await expect(tablet.getByText('Zähne putzen')).toBeVisible();
	expect(await items()).toHaveLength(5);

	const [run] = await sql<{ last_run_at: Date | null }[]>`
		select last_run_at from routines where family_id = ${familyId}`;
	expect(run.last_run_at).not.toBeNull();
});
