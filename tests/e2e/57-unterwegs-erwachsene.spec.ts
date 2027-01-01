import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	TABLET,
	addChild,
	createFamily,
	focusItem,
	gotoReady,
	newPage,
	pairTablet,
	isNationalHoliday
} from './helpers';

/**
 * Erwachsene unterwegs (P16): Mama trägt ihre Dienstreise ein – ihr Bringen wird offen, Papa
 * bekommt Bescheid, das Tablet zählt für die Kinder die Nächte, und „Wo ist Mama?“ hat eine
 * kindgerechte Antwort. Mit Vertretung übernimmt Papa direkt.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Koffer',
	email: 'mama.koffer@example.test',
	password: 'dienstreise-nach-hamburg-4',
	family: 'Familie Koffer'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const berlinDay = (offset = 0) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offset * 86_400_000)
	);

/** Bundesweite Feiertage eines Jahres (Ostern nach Gauß/Meeus) */
function nationalHolidays(year: number): string[] {
	const a = year % 19;
	const b = Math.floor(year / 100);
	const c = year % 100;
	const h = (19 * a + b - Math.floor(b / 4) - Math.floor((8 * b + 13) / 25) + 15) % 30;
	const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
	const m = Math.floor((a + 11 * h + 22 * l) / 451);
	const month = Math.floor((h + l - 7 * m + 114) / 31);
	const easter = Date.UTC(year, month - 1, ((h + l - 7 * m + 114) % 31) + 1);
	const shift = (days: number) => new Date(easter + days * 86_400_000).toISOString().slice(0, 10);
	const fixed = ['01-01', '05-01', '10-03', '12-25', '12-26'].map((d) => `${year}-${d}`);
	return [...fixed, ...[-2, 1, 39, 50].map(shift)];
}

let mama: Page;
let tablet: Page;
let familyId = '';
const ids: Record<string, string> = {};

async function say(text: string) {
	const res = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(res.status()).toBe(200);
	return ((await res.json()) as { say: string }).say;
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Ida');
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const rows = await sql<{ id: string; family_id: string; display_name: string }[]>`
		select m.id, m.family_id, m.display_name from members m
		join families f on f.id = m.family_id where f.name = ${MAMA.family}`;
	familyId = rows[0].family_id;
	for (const r of rows) ids[r.display_name] = r.id;
	const [papa] = await sql<{ id: string }[]>`
		insert into members (family_id, role, display_name, avatar, color)
		values (${familyId}, 'parent', 'Papa Koffer', '🧔', '#3b82f6') returning id`;
	ids['Papa Koffer'] = papa.id;
	await sql`update families set voice_enabled = true where id = ${familyId}`;
	// Mama bringt Ida jeden Tag (alle Wochentage, damit der Test an jedem Tag läuft)
	for (let weekday = 1; weekday <= 7; weekday++) {
		await sql`insert into escort_plan (family_id, member_id, weekday, kind, escort_id, time)
			values (${familyId}, ${ids.Ida}, ${weekday}, 'bring', ${ids[MAMA.name]}, '07:45')`;
	}
});

test.afterAll(async () => {
	await sql.end();
});

test('Dienstreise eintragen: Bringen wird offen, Tablet zählt die Nächte', async () => {
	await gotoReady(mama, '/app/escort');
	const box = mama.getByTestId('escort-absences');
	await box.getByLabel('Wer fällt aus?').selectOption({ label: MAMA.name });
	await box.getByLabel('Grund').selectOption({ label: '✈️ unterwegs' });
	await expect(
		box.getByLabel('Grund').locator('option', { hasText: 'Kita/Schule zu' })
	).toHaveCount(0);
	await box.getByLabel('Notiz (optional, z. B. „Dienstreise“)').fill('Dienstreise Hamburg');
	await box.getByLabel('Bis (leer: nur ein Tag)').fill(berlinDay(2));
	await box.getByRole('button', { name: 'Eintragen' }).click();
	await expect(box.getByTestId('absence')).toContainText(
		`${MAMA.name} ✈️ unterwegs (Dienstreise Hamburg)`
	);
	const open = await sql<{ day: string; status: string }[]>`
		select day, status from escort_changes where member_id = ${ids.Ida} and absence_id is not null
		order by day`;
	// An bundesweiten Feiertagen (Neujahr …) hat niemand etwas zu bringen
	const holidays = [0, 2].flatMap((i) => nationalHolidays(Number(berlinDay(i).slice(0, 4))));
	expect(open).toEqual(
		[0, 1, 2]
			.map((i) => berlinDay(i))
			.filter((day) => !holidays.includes(day))
			.map((day) => ({ day, status: 'open' }))
	);

	const result = await new AxeBuilder({ page: mama }).analyze();
	expect(result.violations.map((v) => v.id)).toEqual([]);

	await gotoReady(tablet, '/kiosk');
	await expect(focusItem(tablet, `away:${ids[MAMA.name]}`)).toContainText(
		`Noch 3-mal schlafen, dann ist ${MAMA.name} wieder da`
	);
});

test('„Wo ist Mama?“ kindgerecht', async () => {
	expect(await say('Wo ist Mama?')).toMatch(
		/^Mama ist unterwegs – Dienstreise Hamburg\. Noch 3-mal schlafen, dann ist Mama wieder da – am \w+\.$/
	);
	expect(await say('Wann kommt Papa wieder?')).toBe(
		'Papa ist heute nicht als unterwegs eingetragen.'
	);
});

test('Löschen nimmt die Lücken zurück; mit Vertretung übernimmt Papa', async () => {
	test.skip(
		isNationalHoliday(),
		'heute ist bundesweit Feiertag – kein Bringen, Abholen oder Schule'
	);
	await gotoReady(mama, '/app/escort');
	const box = mama.getByTestId('escort-absences');
	await box.getByRole('button', { name: `${MAMA.name}: Ausfall löschen` }).click();
	await expect(box.getByTestId('absence')).toHaveCount(0);
	expect((await sql`select 1 from escort_changes where member_id = ${ids.Ida}`).length).toBe(0);

	await box.getByLabel('Wer fällt aus?').selectOption({ label: MAMA.name });
	await box.getByLabel('Grund').selectOption({ label: '🤒 krank' });
	await box.getByLabel('Wer übernimmt Bringen und Abholen?').selectOption({ label: 'Papa Koffer' });
	await box.getByRole('button', { name: 'Eintragen' }).click();
	await expect(box.getByTestId('absence')).toContainText(`${MAMA.name} 🤒 krank`);
	const [taken] = await sql<{ status: string; escort_id: string }[]>`
		select status, escort_id from escort_changes where member_id = ${ids.Ida} and day = ${berlinDay(0)}`;
	expect(taken).toEqual({ status: 'taken', escort_id: ids['Papa Koffer'] });
	expect(await say('Wo ist Mama?')).toBe('Mama ist krank und ruht sich aus.');
});
