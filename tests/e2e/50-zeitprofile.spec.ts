import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	TABLET,
	addChild,
	createFamily,
	gotoReady,
	newPage,
	pairTablet,
	gotoOpen
} from './helpers';

/**
 * Zeitprofile (P8): In den Ferien gilt die Ferien-Aufstehzeit, Ausnahmen per Sprache (Eltern
 * sofort, Kinder mit 👍 der Eltern), die Schulstart-Liste kommt kurz vor Ferienende als Aufgaben,
 * und die Weihnachtsbaum-Abholung bringt „Baum abschmücken“.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Langschlaf',
	email: 'mama.zeit@example.test',
	password: 'ausschlafen-bis-neun-3',
	family: 'Familie Siebenschläfer'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const berlinDay = (offset = 0) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offset * 86_400_000)
	);
/** Saarland – kein anderer Test nutzt es */
const HOLIDAY = 'Testferien SL';

let mama: Page;
let tablet: Page;
let familyId = '';
const ids: Record<string, string> = {};

async function axe(page: Page) {
	const result = await new AxeBuilder({ page }).analyze();
	expect(result.violations.map((v) => v.id)).toEqual([]);
}

async function ampelData() {
	const res = await tablet.request.get('/kiosk/ampel/__data.json');
	return await res.text();
}

async function as(name: string) {
	await sql`update devices set active_member_id = ${ids[name]}, active_member_via = 'pin',
		active_member_expires_at = now() + interval '5 minutes' where family_id = ${familyId}`;
}

async function say(text: string) {
	const res = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(res.status()).toBe(200);
	return ((await res.json()) as { say: string }).say;
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Ben');
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const rows = await sql<{ id: string; family_id: string; display_name: string }[]>`
		select m.id, m.family_id, m.display_name from members m
		join families f on f.id = m.family_id where f.name = ${MAMA.family}`;
	familyId = rows[0].family_id;
	for (const r of rows) ids[r.display_name] = r.id;
	await sql`delete from school_holidays where name = ${HOLIDAY}`;
	// Als frisch geladen markieren – sonst ersetzt der stündliche Abgleich die Testferien
	await sql`insert into server_settings (key, value) values ('school-holidays:DE-SL', ${new Date().toISOString()})
		on conflict (key) do update set value = excluded.value`;
	// Ferien seit fünf Tagen, noch lange (Schulstart-Liste erst später im Test)
	await sql`update families set state = 'DE-SL', voice_enabled = true where id = ${familyId}`;
	await sql`insert into school_holidays (state, name, start, "end")
		values ('DE-SL', ${HOLIDAY}, ${berlinDay(-5)}, ${berlinDay(20)})`;
});

test.afterAll(async () => {
	await sql`delete from school_holidays where name = ${HOLIDAY}`;
});

test('Ferien-Aufstehzeit gilt in den Ferien für die Ampel', async () => {
	await gotoOpen(mama, '/app/evening');
	await expect(mama.getByLabel('Aufstehen in den Ferien')).toBeVisible();
	await mama.getByLabel('Aufstehen in den Ferien').fill('09:10');
	await mama.getByLabel('Schlafenszeit vor freien Tagen').fill('20:40');
	await mama.getByLabel('Eingewöhnung vor Schulstart (Tage)').fill('3');
	await mama.getByRole('button', { name: 'Speichern', exact: true }).first().click();
	await expect(mama.getByText('Abendroutine gespeichert.')).toBeVisible();
	const [plan] = await sql<{ holiday_wake: string; holiday_bedtime: string; ease_days: number }[]>`
		select holiday_wake, holiday_bedtime, ease_days from evening_plans where member_id = ${ids.Ben}`;
	expect(plan).toEqual({ holiday_wake: '09:10', holiday_bedtime: '20:40', ease_days: 3 });
	// Ohne Schul-Aufstehzeiten: jeder Ferientag der nächsten Woche 9:10
	await expect.poll(ampelData).toContain('09:10');
	await axe(mama);
});

test('Ausnahme per Sprache: Eltern sofort, Kind fragt und Eltern sagen „Passt“', async () => {
	await as(MAMA.name);
	expect(await say('Ben darf morgen bis halb zehn schlafen')).toBe(
		'Eingetragen: Ben darf morgen bis 9:30 Uhr schlafen. Die Ampel wird erst dann grün.'
	);
	await expect.poll(ampelData).toContain('09:30');

	await as('Ben');
	expect(await say('Darf ich heute bis 21 Uhr aufbleiben?')).toBe(
		'Ich frage Mama und Papa, ob du heute um 21:00 Uhr ins Bett darfst. Mit Daumen hoch gilt es.'
	);
	// Kein anderes Kind für Ben entscheiden
	await gotoOpen(mama, '/app/evening');
	const list = mama.getByTestId('time-exceptions');
	const pending = list.getByTestId('time-exception').filter({ hasText: 'wartet auf 👍' });
	await expect(pending).toContainText('ins Bett um 21:00');
	await pending.getByRole('button', { name: '👍 Passt' }).click();
	await expect(mama.getByText('Passt – gilt jetzt.')).toBeVisible();
	await expect(list.getByText('wartet auf 👍')).toHaveCount(0);
	const rows = await sql<{ which: string; time: string; approved_by: string | null }[]>`
		select which, time, approved_by from time_exceptions where member_id = ${ids.Ben} order by which`;
	expect(rows.map((r) => [r.which, r.time, !!r.approved_by])).toEqual([
		['bed', '21:00', true],
		['wake', '09:30', true]
	]);

	// Eintragen und löschen in der App
	await list.getByLabel('Tag').fill(berlinDay(2));
	await list.getByLabel('Was').selectOption('wake');
	await list.getByLabel('Uhrzeit').fill('08:45');
	await list.getByRole('button', { name: 'Ausnahme eintragen' }).click();
	await expect(mama.getByText('Ausnahme gilt.')).toBeVisible();
	const added = list.getByTestId('time-exception').filter({ hasText: 'aufstehen ab 08:45' });
	await added.getByRole('button', { name: /löschen/ }).click();
	await expect(mama.getByText('Ausnahme gelöscht.')).toBeVisible();
	await expect(added).toHaveCount(0);
	await axe(mama);
});

test('Schulstart-Liste kommt drei Tage vor Ferienende als Aufgaben', async () => {
	await gotoOpen(mama, '/app/settings');
	const box = mama.getByLabel('Schulstart-Liste');
	await expect(box).toHaveValue(/Ranzen packen/);
	await box.fill('🎒 Ranzen packen\n🖍️ Stifte spitzen');
	await mama.locator('form[action="?/family"]').getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText(/Familieneinstellungen gespeichert/)).toBeVisible();
	// Ferien enden morgen: übermorgen ist wieder Schule
	await sql`update school_holidays set "end" = ${berlinDay(1)} where name = ${HOLIDAY}`;
	await expect
		.poll(
			async () =>
				(
					await sql<{ title: string; icon: string }[]>`
						select title, icon from chores where family_id = ${familyId} and recurrence = 'once'
						order by title`
				).map((c) => `${c.icon} ${c.title}`),
			{ timeout: 15_000 }
		)
		.toEqual(['🎒 Ranzen packen', '🖍️ Stifte spitzen']);
});

test('Weihnachtsbaum-Abholung: einmalig, mit Name, und „Baum abschmücken“', async () => {
	await gotoReady(mama, '/app/waste');
	const form = mama.locator('form[action="?/addRule"]');
	await form.getByLabel('Müllart').selectOption({ index: 0 });
	await form.getByLabel('Nächster Abholtag').fill(berlinDay(4));
	await form.getByLabel('Rhythmus').selectOption('0');
	await form.getByLabel('Name (optional)').fill('Weihnachtsbaum');
	await form.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(mama.getByText('Rhythmus gespeichert.')).toBeVisible();
	await expect(mama.getByTestId('waste-rule')).toContainText('Weihnachtsbaum');
	await expect(mama.getByTestId('waste-rule')).toContainText('einmalig am');
	await expect
		.poll(
			async () =>
				(
					await sql<{ title: string }[]>`
						select title from chores where family_id = ${familyId} and icon = '🎄'`
				).map((c) => c.title),
			{ timeout: 15_000 }
		)
		.toEqual(['Baum abschmücken']);

	// Feiertage verschieben feste Rhythmen – abschaltbar
	const shift = mama.getByTestId('waste-shift');
	await expect(shift).toBeChecked();
	await shift.uncheck();
	await shift.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	// „Rhythmus gespeichert.“ von oben steht noch da – daher exakt
	await expect(mama.getByText('Gespeichert.', { exact: true })).toBeVisible();
	await expect
		.poll(
			async () =>
				(
					await sql<{ waste_shift: boolean }[]>`
						select waste_shift from families where id = ${familyId}`
				)[0].waste_shift
		)
		.toBe(false);
	await axe(mama);
});
