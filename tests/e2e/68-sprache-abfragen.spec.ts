import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	TABLET,
	addChild,
	createFamily,
	newPage,
	pairTablet,
	setOwnPin,
	isNationalHoliday
} from './helpers';

/**
 * Abfragen per Sprache (P2): Wer holt ab, „Ich kann nicht abholen“, Fristen, Medizin zuletzt,
 * Stundenplan und „Was hab ich verpasst?“.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Frage',
	email: 'mama.frage@example.test',
	password: 'frag-das-tablet-einfach-9',
	family: 'Familie Frage'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let tablet: Page;
const ids: Record<string, string> = {};
let familyId = '';

const say = async (text: string) => {
	const r = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(r.status()).toBe(200);
	return ((await r.json()) as { say: string }).say;
};

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');
	await setOwnPin(mama, MAMA.name, '4711');
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const rows = await sql<{ id: string; display_name: string; family_id: string }[]>`
		select m.id, m.display_name, m.family_id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family}`;
	for (const r of rows) ids[r.display_name] = r.id;
	familyId = rows[0].family_id;
	await sql`update families set voice_enabled = true where id = ${familyId}`;
	// Heute holt Mama Lina um 15 Uhr ab
	await sql`insert into escort_plan (member_id, family_id, weekday, kind, escort_id, time)
		values (${ids.Lina}, ${familyId}, extract(isodow from (now() at time zone 'Europe/Berlin'))::int,
			'pick', ${ids['Mama Frage']}, '15:00')`;
	await sql`insert into deadlines (family_id, title, icon, due)
		values (${familyId}, 'Anmeldung Schwimmkurs', '🏊', to_char((now() at time zone 'Europe/Berlin') + interval '1 day', 'YYYY-MM-DD'))`;
	const [med] = await sql<{ id: string }[]>`
		insert into medications (family_id, member_id, name, times, start_on, as_needed)
		values (${familyId}, ${ids.Lina}, 'Ibuprofen', '{}', '2026-01-01', true) returning id`;
	await sql`insert into medication_doses (family_id, medication_id, day, time, given_at)
		values (${familyId}, ${med.id}, '2026-01-01', '08:00', now() - interval '2 hours')`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Wer holt ab, Fristen, Medizin, Stundenplan', async () => {
	test.skip(
		isNationalHoliday(),
		'heute ist bundesweit Feiertag – kein Bringen, Abholen oder Schule'
	);
	expect(await say('Wer holt Lina heute ab?')).toBe('Heute holt Mama Frage Lina um 15 Uhr ab.');
	expect(await say('Welche Fristen sind offen?')).toContain('Anmeldung Schwimmkurs bis morgen');
	expect(await say('Wann hatte Lina zuletzt Ibuprofen?')).toMatch(
		/^Lina hat Ibuprofen zuletzt (heute|gestern) um .* bekommen – vor 2 Stunden\.$/
	);
	expect(await say('Was hat Lina morgen für Fächer?')).toBe(
		'Für Lina ist morgen kein Unterricht eingetragen.'
	);
});

test('„Ich kann heute nicht abholen“ macht den Dienst offen', async () => {
	test.skip(
		isNationalHoliday(),
		'heute ist bundesweit Feiertag – kein Bringen, Abholen oder Schule'
	);
	const res = await tablet.request.post('/kiosk/session', {
		data: { memberId: ids['Mama Frage'], pin: '4711' }
	});
	expect(res.status()).toBe(200);
	const answer = await say('Ich kann heute nicht abholen');
	expect(answer).toBe(
		'Okay, Lina abholen um 15 Uhr ist heute jetzt offen. Ich frage die anderen Erwachsenen.'
	);
	const [change] = await sql<{ status: string }[]>`
		select status from escort_changes where member_id = ${ids.Lina} and kind = 'pick'`;
	expect(change.status).toBe('open');
	expect(await say('Wer holt Lina heute ab?')).toBe(
		'Lina abholen um 15 Uhr: noch offen – wer kann?'
	);
	expect(await say('Was hab ich verpasst?')).toContain('Mama Frage, du hast nichts verpasst');
});
