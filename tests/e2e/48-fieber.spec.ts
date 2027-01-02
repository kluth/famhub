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

/**
 * Krank zu Hause (P7): Bedarfsmedizin mit Mindestabstand und Höchstmenge, Fieber per Sprache
 * notieren und vorlesen, Verlauf für die Kinderärztin – und nachts nur leise antworten.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Wickel',
	email: 'mama.fieber@example.test',
	password: 'waermflasche-und-tee-1',
	family: 'Familie Wadenwickel'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let tablet: Page;
let familyId = '';
const ids: Record<string, string> = {};

type Say = { say: string; quiet?: boolean };
async function speak(text: string): Promise<Say> {
	const res = await tablet.request.post('/kiosk/voice', { data: { text } });
	return (await res.json()) as Say;
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await setOwnPin(mama, MAMA.name, '3690');
	await addChild(mama, 'Lina');
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const rows = await sql<{ id: string; family_id: string; display_name: string }[]>`
		select m.id, m.family_id, m.display_name from members m
		join families f on f.id = m.family_id where f.name = ${MAMA.family}`;
	familyId = rows[0].family_id;
	for (const r of rows) ids[r.display_name] = r.id;
	// Keine Nachtzeit, damit das Tablet laut antwortet – egal, wann der Test läuft
	await sql`update families set voice_enabled = true, night_start = 0, night_end = 0
		where id = ${familyId}`;
	await sql`update devices set active_member_id = ${ids[MAMA.name]}, active_member_via = 'pin',
		active_member_expires_at = now() + interval '30 minutes' where family_id = ${familyId}`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Bedarfsmedizin: Mindestabstand warnt, Eltern tragen trotzdem ein', async () => {
	await gotoReady(mama, '/app/health');
	// Ohne Medikamente ist „Medikament eintragen“ schon aufgeklappt
	await mama.getByLabel('Für wen?').selectOption(ids.Lina);
	await mama.getByLabel('Medikament', { exact: true }).fill('Ibuprofen');
	await mama.getByLabel('Menge (optional)').fill('5 ml');
	// Umschalten auf „Bei Bedarf“ behält, was schon eingetippt ist
	await mama.getByText('Bei Bedarf (keine festen Zeiten').click();
	await mama.getByLabel('Mindestabstand (Stunden)').fill('6');
	await mama.getByLabel('Höchstens so oft in 24 Std.').fill('3');
	await mama.getByRole('button', { name: 'Eintragen', exact: true }).click();
	await expect(mama.getByText('Medikament eingetragen.')).toBeVisible();

	const today = mama.getByTestId('doses-today');
	await today.getByRole('button', { name: 'Ibuprofen: jetzt gegeben' }).click();
	await expect(today.getByTestId('prn-status')).toContainText('1 von 3 in 24 Std.');
	await expect(today.getByTestId('prn-status')).toContainText('wieder ab');

	// Die erste Gabe war vor zwei Stunden (zweimal in derselben Minute zählt als Doppeltipp)
	await sql`update medication_doses set given_at = given_at - interval '2 hours',
		time = to_char((given_at - interval '2 hours') at time zone 'Europe/Berlin', 'HH24:MI')
		where family_id = ${familyId}`;
	await today.getByRole('button', { name: 'Ibuprofen: jetzt gegeben' }).click();
	const warning = today.getByTestId('prn-warning');
	await expect(warning).toContainText('Ibuprofen: Mindestabstand 6 Std. – erst wieder ab');
	await warning.getByRole('button', { name: 'Trotzdem eintragen' }).click();
	await expect(today.getByTestId('prn-status')).toContainText('2 von 3 in 24 Std.');
});

test('Per Sprache: Fieber notieren, Medizin zu früh, Verlauf vorlesen', async () => {
	const fever = await speak('Lina hat 38,5 Fieber');
	expect(fever.say).toMatch(/^Notiert: Lina, 38,5 Grad, um \d\d:\d\d\. Wenn Lina morgen/);

	const dose = await speak('Lina hat Ibuprofen bekommen');
	expect(dose.say).toMatch(/^Achtung: Ibuprofen: .* Ich habe nichts eingetragen\.$/);
	const [{ count }] = await sql<{ count: number }[]>`
		select count(*)::int as count from medication_doses where family_id = ${familyId}`;
	expect(count).toBe(2);

	const history = await speak('Wie war das Fieber von Lina?');
	expect(history.say).toMatch(/^Lina: um \d\d:\d\d 38,5 Grad\. zuletzt Ibuprofen \(5 ml\) um/);
});

test('Verlauf für die Kinderärztin in der App', async () => {
	await gotoOpen(mama, '/app/health');
	const box = mama.getByTestId('symptoms');
	await box.getByLabel('Wer', { exact: true }).selectOption(ids.Lina);
	await box.getByLabel('Temperatur').fill('39,1');
	await box.getByLabel('Beschwerden').fill('Husten');
	await box.getByRole('button', { name: 'Notieren' }).click();
	await expect(mama.getByText('Notiert.')).toBeVisible();

	const person = box.getByTestId('symptom-person');
	await expect(person.getByTestId('symptom-entry').first()).toContainText('39,1 °C · Husten');
	await person.getByText('Für die Kinderärztin').click();
	const text = person.getByTestId('doctor-text');
	await expect(text).toHaveValue(/^Verlauf Lina:\n/);
	await expect(text).toHaveValue(/💊 Ibuprofen \(5 ml\)[\s\S]*38,5 °C[\s\S]*39,1 °C · Husten$/);

	await box.getByLabel('Temperatur').fill('45');
	await box.getByRole('button', { name: 'Notieren' }).click();
	await expect(mama.getByRole('alert')).toContainText('Temperatur bitte wie „38,5“');
});

test('Nachts antwortet das Tablet nur auf dem Bildschirm', async () => {
	const hour = Number(
		new Intl.DateTimeFormat('en-GB', {
			timeZone: 'Europe/Berlin',
			hour: 'numeric',
			hourCycle: 'h23'
		}).format(new Date())
	);
	await sql`update families set night_start = ${hour}, night_end = ${(hour + 1) % 24}
		where id = ${familyId}`;
	expect((await speak('Wie spät ist es?')).quiet).toBe(true);

	await gotoOpen(mama, '/app/settings');
	const box = mama.getByTestId('whisper-at-night');
	await expect(box).toBeChecked();
	await box.uncheck();
	await box.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	await expect
		.poll(async () => {
			const [f] = await sql<{ whisper_at_night: boolean }[]>`
				select whisper_at_night from families where id = ${familyId}`;
			return f.whisper_at_night;
		})
		.toBe(false);
	expect((await speak('Wie spät ist es?')).quiet).toBeUndefined();
});
