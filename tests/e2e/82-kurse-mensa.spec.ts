import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	addChild,
	createFamily,
	gotoReady,
	isNationalHoliday,
	newPage,
	pairTablet,
	TABLET,
	gotoOpen
} from './helpers';

/**
 * P21c (Teil 2): Verkehrsmittel je Tag (Helm auf der Liste), Kurse mit Block-Ende,
 * Anmeldefrist und neuen Zeiten, Mensa mit Guthaben und Hinweis im Essensplan.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.kurse@example.test',
	password: 'kurse-mensa-82',
	family: 'Familie Kurs'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

let mama: Page;
let tablet: Page;
let familyId = '';
const ids: Record<string, string> = {};
const berlinDay = (offset = 0) =>
	new Date(Date.now() + offset * 86_400_000).toLocaleDateString('sv-SE', {
		timeZone: 'Europe/Berlin'
	});
const weekdayOf = (day: string) => ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
const today = berlinDay();
const todayName = LONG[weekdayOf(today) - 1];

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Ben');
	const rows = await sql<{ id: string; display_name: string; family_id: string }[]>`
		select m.id, m.display_name, m.family_id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family}`;
	for (const r of rows) ids[r.display_name] = r.id;
	familyId = rows[0].family_id;
	await sql`update families set voice_enabled = true where id = ${familyId}`;
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
});

test.afterAll(async () => {
	await sql.end();
});

test('Mit dem Rad: Helm auf der Liste, Kurs bringt Badesachen mit', async () => {
	await gotoReady(mama, '/app/more');
	await mama.getByRole('link', { name: /Kurse & Mensa/ }).click();
	await expect(mama.getByRole('heading', { name: 'Kurse & Mensa', level: 1 })).toBeVisible();

	const form = mama.getByTestId('course-new');
	await form.getByLabel('Kurs').fill('Schwimmkurs');
	await form.getByLabel('Bild').selectOption('🏊');
	await form.getByLabel('Wochentag').selectOption({ label: todayName });
	await form.getByLabel('Von').fill('15:00');
	await form.getByLabel('Bis', { exact: true }).fill('16:00');
	await form.getByLabel('Ort (optional)').fill('Hallenbad');
	await form.getByLabel('Mitbringen (mit Komma trennen)').fill('Badesachen, Handtuch');
	await form.getByLabel('Block endet am (optional)').fill(berlinDay(10));
	await form.getByLabel('Anmeldung bis (optional)').fill(berlinDay(5));
	await form.getByRole('button', { name: 'Kurs speichern' }).click();
	await expect(form.getByText('Kurs gespeichert.')).toBeVisible();
	const course = mama.getByTestId('course');
	await expect(course).toHaveCount(1);
	await expect(course).toContainText('15:00–16:00 · Hallenbad');
	// Block endet in 10 Tagen → Nachfrage, Anmeldefrist im Fristenwächter
	await expect(course.getByTestId('course-ending')).toContainText('10 Tagen');
	const [deadline] = await sql<{ title: string; due: string }[]>`
		select title, due from deadlines where family_id = ${familyId}`;
	expect(deadline).toEqual({ title: 'Anmeldung Schwimmkurs (Ben)', due: berlinDay(5) });
	await axe(mama);

	// Morgenplan: heute mit dem Rad
	await gotoOpen(mama, '/app/morning');
	const ben = mama.getByTestId('plan-Ben');
	for (const day of LONG) await ben.getByLabel(`${day} losgehen um`).fill('07:30');
	await ben.getByLabel(`${todayName} unterwegs mit`).selectOption('bike');
	await ben.getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('Morgen gespeichert.')).toBeVisible();
	// An Feiertagen ist heute frei – dann gibt es keine Mitbringliste
	if (!isNationalHoliday()) {
		await expect(ben.getByTestId('plan-today')).toContainText('Helm');
		await expect(ben.getByTestId('plan-today')).toContainText('Badesachen, Handtuch');
	}
	await expect(ben.getByLabel(`${todayName} unterwegs mit`)).toHaveValue('bike');

	// Am Tablet
	const r = await tablet.request.post('/kiosk/voice', { data: { text: 'Welche Kurse hat Ben?' } });
	expect(((await r.json()) as { say: string }).say).toContain('Ben: Schwimmkurs');
});

test('Neue Zeiten ab einem Tag teilen den Kurs', async () => {
	await gotoReady(mama, '/app/kurse');
	const course = mama.getByTestId('course').first();
	await course.getByText('Neue Zeiten ab …').click();
	await course.getByLabel('Ab', { exact: true }).fill(berlinDay(7));
	await course.getByLabel('Von', { exact: true }).fill('16:00');
	await course.getByLabel('Bis', { exact: true }).fill('17:00');
	await course.getByRole('button', { name: 'Übernehmen' }).click();
	await expect(mama.getByTestId('course')).toHaveCount(2);
	await expect(mama.getByTestId('course').nth(0)).toContainText(
		`bis ${Number(berlinDay(6).slice(8))}.`
	);
	await expect(mama.getByTestId('course').nth(1)).toContainText('16:00–17:00');
});

test('Mensa: Tage, Guthaben, Hinweis im Essensplan', async () => {
	await gotoReady(mama, '/app/kurse');
	const mensa = mama.getByTestId('mensa-Ben');
	for (const day of LONG.slice(0, 5)) await mensa.getByLabel(day, { exact: true }).check();
	await mensa.getByLabel('Preis pro Essen (€)').fill('4,50');
	await mensa.getByRole('button', { name: 'Mensa speichern' }).click();
	await expect(mensa.getByText('Mensa gespeichert.')).toBeVisible();
	await mensa.getByLabel('Guthaben jetzt (€)').fill('9,00');
	await mensa.getByRole('button', { name: 'Aufgeladen' }).click();
	await expect(mensa.getByTestId('mensa-balance')).toContainText('reicht für 2 Essen');
	await expect(mensa.getByTestId('mensa-balance')).toHaveClass(/alert-warn/);
	await axe(mama);

	// Im Essensplan steht an einem Werktag der Mensa-Hinweis – vergangene Tage sind zugeklappt,
	// also ohne Werktag im Rest der Woche (Freitag als Feiertag, Wochenende) die nächste Woche
	const rest = Array.from({ length: 8 - weekdayOf(today) }, (_, i) => berlinDay(i));
	const workday = rest.some((d) => weekdayOf(d) <= 5 && !isNationalHoliday(d));
	await gotoReady(mama, workday ? '/app/meals' : `/app/meals/${berlinDay(8 - weekdayOf(today))}`);
	await expect(mama.getByTestId('meal-mensa').first()).toContainText(
		'Ben isst mittags in der Mensa'
	);
});
