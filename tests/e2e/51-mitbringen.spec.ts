import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { TABLET, addChild, createFamily, newPage, pairTablet } from './helpers';

/**
 * Morgen mit Stundenplan (P8): Fällt die erste Stunde aus, geht es später los; der Turnbeutel
 * hängt am Fach „Sport“ – fällt Sport aus, bleibt er zu Hause. Abends zeigt das Tablet die
 * Tasche für morgen, und es kommt einmal die Mitteilung „Für morgen packen“.
 */
test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa Packesel',
	email: 'papa.packen@example.test',
	password: 'turnbeutel-nicht-vergessen-5',
	family: 'Familie Turnbeutel'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const berlinDay = (offset = 0) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offset * 86_400_000)
	);
const berlinClock = (minutes: number) =>
	new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		minute: '2-digit'
	}).format(new Date(Date.now() + minutes * 60_000));
const minutesToday = () => {
	const [h, m] = berlinClock(0).split(':').map(Number);
	return h * 60 + m;
};
const TOMORROW = berlinDay(1);
const AFTER = berlinDay(2);
/** Bundesweite Feiertage mit festem Datum – an denen wäre schulfrei */
const FIXED_HOLIDAYS = ['01-01', '05-01', '10-03', '12-25', '12-26'];
const holiday = [TOMORROW, AFTER].some((d) => FIXED_HOLIDAYS.includes(d.slice(5)));

let papa: Page;
let tablet: Page;
let familyId = '';
const ids: Record<string, string> = {};

async function axe(page: Page) {
	// Das Tablet zoomt absichtlich nicht (Kiosk)
	const result = await new AxeBuilder({ page }).disableRules(['meta-viewport']).analyze();
	expect(result.violations.map((v) => v.id)).toEqual([]);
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

async function lesson(day: string, key: string, start: string, subject: string, status: string) {
	await sql`insert into school_lessons (member_id, family_id, day, key, start, "end", period, subject, subject_long, status)
		values (${ids.Ben}, ${familyId}, ${day}, ${key}, ${start}, ${start.replace(/:\d\d$/, ':45')},
			${start === '08:00' ? 1 : 3}, ${subject.slice(0, 2).toUpperCase()}, ${subject}, ${status})`;
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	papa = await createFamily(browser, PAPA);
	await addChild(papa, 'Ben');
	tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet);
	const rows = await sql<{ id: string; family_id: string; display_name: string }[]>`
		select m.id, m.family_id, m.display_name from members m
		join families f on f.id = m.family_id where f.name = ${PAPA.family}`;
	familyId = rows[0].family_id;
	for (const r of rows) ids[r.display_name] = r.id;
	await sql`update families set voice_enabled = true where id = ${familyId}`;
	// Jeden Tag um 7:30 los
	await sql`insert into morning_plans (member_id, family_id, leave_times, travel_minutes)
		values (${ids.Ben}, ${familyId}, ${['07:30', '07:30', '07:30', '07:30', '07:30', '07:30', '07:30']}, 15)`;
	// Morgen: 1. Stunde fällt aus, Sport findet statt. Übermorgen: Sport fällt aus.
	await lesson(TOMORROW, 'd', '08:00', 'Deutsch', 'cancelled');
	await lesson(TOMORROW, 's', '09:45', 'Sport', 'normal');
	await lesson(AFTER, 'm', '08:00', 'Mathe', 'normal');
	await lesson(AFTER, 's', '09:45', 'Sport', 'cancelled');
});

test.afterAll(async () => {
	await sql.end();
});

test('Mitbring-Regel am Fach und Wetterpuffer einstellen', async () => {
	await papa.goto('/app/morning');
	await papa.getByRole('button', { name: 'Neuer Eintrag' }).click();
	await papa.getByLabel('Was mitnehmen?').fill('Turnbeutel');
	await papa.getByLabel('Für wen?').selectOption({ label: 'Ben' });
	await papa.getByText('Bei Termin oder Fach').click();
	await papa.getByLabel('Termin oder Schulfach enthält').fill('Sport');
	await papa.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(papa.getByTestId('pack-rule')).toContainText('Termin oder Fach enthält „Sport“');

	await papa.getByTestId('morning-buffer-setting').selectOption('10');
	await papa
		.getByRole('region', { name: 'Am Tablet' })
		.getByRole('button', { name: 'Speichern' })
		.click();
	await expect(papa.getByText('Gespeichert.')).toBeVisible();
	await papa.reload();
	await expect(papa.getByTestId('morning-buffer-setting')).toHaveValue('10');
	await axe(papa);
	// Für die Zeiten unten ohne Wetter rechnen
	await sql`update families set morning_weather_buffer = 0 where id = ${familyId}`;
});

test('Sprache: Was muss ich morgen mitnehmen?', async () => {
	test.skip(holiday, 'morgen oder übermorgen ist ein Feiertag');
	await as('Ben');
	const tomorrow = await say('Was muss ich morgen mitnehmen?');
	expect(tomorrow).toContain('Morgen – Du: ');
	expect(tomorrow).toContain('Turnbeutel');
	// Erste Stunde fällt aus: 1 Stunde 45 später los
	expect(tomorrow).toContain('Los um 9:15 Uhr.');

	const after = await say('Was muss Ben übermorgen mitnehmen?');
	expect(after).toContain('Ben: nichts Besonderes. Los um 7:30 Uhr.');
	expect(after).not.toContain('Turnbeutel');
});

test('Abends: Tasche für morgen am Tablet und einmal als Mitteilung', async () => {
	test.skip(holiday, 'morgen ist ein Feiertag');
	test.skip(minutesToday() > 23 * 60 + 10 || minutesToday() < 50, 'kurz vor oder nach Mitternacht');
	await sql`update members set bedtime = ${berlinClock(20)} where id = ${ids.Ben}`;
	await sql`insert into evening_plans (member_id, family_id, steps, lead_minutes)
		values (${ids.Ben}, ${familyId}, ${sql.json([{ id: 'z', icon: '🪥', label: 'Zähne putzen' }])}, 45)`;
	// Morgens hat der Morgen-Fahrplan Vorrang – den Abend über den Schnellzugriff öffnen
	await tablet.goto('/kiosk?show=evening');
	const pack = tablet.getByTestId('evening-Ben').getByTestId('evening-pack');
	await expect(pack).toContainText('Morgen los um 09:15');
	await expect(pack).toContainText('Turnbeutel');
	await axe(tablet);

	// Die Mitteilung geht einmal raus (Zeichen: der Eintrag im Mitteilungs-Protokoll)
	await expect
		.poll(
			async () =>
				(
					await sql`select 1 from notice_log where family_id = ${familyId}
					and key = ${`pack:${ids.Ben}:${TOMORROW}`}`
				).length,
			{ timeout: 15_000 }
		)
		.toBe(1);
});
