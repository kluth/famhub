import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, newPage, pairTablet, TABLET } from './helpers';

/**
 * Schuljahres-Akte und Termine vor- und nachbereiten (P21b): Akte mit Kosten und Notiz,
 * Fragen in der App und per Sprache, vorlesen, danach Ergebnis mit Folgefrist, Schulakte
 * und Bescheid an den Partner. Kinder sehen die Akte nicht.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.schulakte@example.test',
	password: 'schulakte-80',
	family: 'Familie Akte'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let tablet: Page;
let familyId = '';
const ids: Record<string, string> = {};
const day = (offset = 0) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offset * 86_400_000)
	);
const dm = (iso: string) => `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}.`;

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

const say = async (text: string) => {
	const r = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(r.status()).toBe(200);
	return ((await r.json()) as { say: string }).say;
};

async function addEvent(title: string, start: Date, memberIds: string[]) {
	const [cal] = await sql<{ id: string }[]>`
		select id from calendars where family_id = ${familyId} order by is_default desc limit 1`;
	const [row] = await sql<{ id: string }[]>`
		insert into events (family_id, calendar_id, title, start_at, end_at, member_ids)
		values (${familyId}, ${cal.id}, ${title}, ${start}, ${new Date(start.getTime() + 3_600_000)},
			${memberIds}) returning id`;
	return row.id;
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');
	const rows = await sql<{ id: string; display_name: string; family_id: string }[]>`
		select m.id, m.display_name, m.family_id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family}`;
	for (const r of rows) ids[r.display_name] = r.id;
	familyId = rows[0].family_id;
	await sql`update families set voice_enabled = true where id = ${familyId}`;
	// Ein zweites Elternteil bekommt das Ergebnis
	await sql`insert into members (family_id, display_name, role, avatar, color)
		values (${familyId}, 'Papa', 'parent', '🧔', '#2563eb')`;
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	await mama.goto('/app/calendar');
});

test.afterAll(async () => {
	await sql.end();
});

test('Schulakte: Klasse, Lehrkräfte, Kosten und Notiz', async () => {
	await mama.goto('/app/more');
	await mama.getByRole('link', { name: /Schulakte/ }).click();
	await expect(mama.getByRole('heading', { name: /^Schulakte \d{4}\/\d{2}$/ })).toBeVisible();
	const lina = mama.getByTestId('school-Lina');
	await lina.getByLabel('Klasse', { exact: true }).fill('3b');
	await lina.getByLabel('Lehrkräfte').fill('Frau Klein – Klassenlehrerin – 0171 2345678');
	await lina.getByLabel('Kosten').fill('Klassenkasse 20 €\nKopiergeld 7,50 €');
	await expect(lina.getByTestId('school-costs')).toHaveText('Zusammen: 27,50 Euro');
	await lina.getByRole('button', { name: 'Speichern' }).click();
	await expect(lina.getByText('Schulakte gespeichert.')).toBeVisible();
	await lina.getByLabel('Neue Notiz (z. B. nach dem Elternabend)').fill('Klassenfahrt im Mai');
	await lina.getByRole('button', { name: 'Notieren' }).click();
	await expect(lina.getByText('Notiz steht oben in der Akte.')).toBeVisible();
	await expect(lina.getByLabel('Notizen')).toHaveValue(`${dm(day())}: Klassenfahrt im Mai`);
	await expect(lina.getByLabel('Klasse', { exact: true })).toHaveValue('3b');
	await axe(mama);

	// Per Sprache – nur von Eltern
	expect(await say('Notiz für Linas Schulakte: Turnbeutel immer dienstags')).toBe(
		'Die Schulakte ist nur für Mama und Papa.'
	);
	expect(await say('Ich bin Mama. Notiz für Linas Schulakte: Turnbeutel immer dienstags')).toBe(
		'Notiert in Linas Schulakte.'
	);
	expect(await say('Ich bin Mama. Was steht in Linas Schulakte?')).toBe(
		`Lina, Klasse 3b. Lehrkraft: Frau Klein – Klassenlehrerin – 0171 2345678. Kosten bisher 27,50 Euro. Zuletzt notiert: ${dm(day())}: Turnbeutel immer dienstags`
	);
});

test('Elternabend vorbereiten: Fragen in der App und per Sprache, vorlesen', async () => {
	const start = new Date(Date.now() + 2 * 86_400_000);
	const id = await addEvent('Elternabend 3b', start, [ids.Lina]);
	await mama.goto(`/app/calendar/${id}`);
	const prep = mama.getByTestId('event-prep');
	await prep.getByLabel('Frage notieren').fill('wann ist die Klassenfahrt');
	await prep.getByRole('button', { name: 'Notieren' }).click();
	await expect(prep.getByTestId('prep-questions')).toContainText('1. Wann ist die Klassenfahrt?');
	await expect(mama.getByTestId('event-result')).toHaveCount(0);

	expect(await say('Frage für den Elternabend: Gibt es eine Hausaufgabenbetreuung')).toBe(
		`Notiert für „Elternabend 3b“ am ${dm(day(2))} – jetzt 2 Fragen.`
	);
	expect(await say('Lies die Fragen für den Elternabend vor')).toBe(
		'2 Fragen für „Elternabend 3b“: 1. Wann ist die Klassenfahrt? 2. Gibt es eine Hausaufgabenbetreuung?'
	);
	expect(await say('Frage für den Zahnarzt ob alles gut ist')).toBe(
		'Ich finde keinen anstehenden Termin „Zahnarzt“.'
	);
	await mama.reload();
	await expect(prep.getByTestId('prep-questions').getByRole('listitem')).toHaveCount(2);
	await prep.getByRole('button', { name: 'Frage 1 streichen' }).click();
	await expect(prep.getByTestId('prep-questions').getByRole('listitem')).toHaveCount(1);
	await axe(mama);
});

test('Elterngespräch nachbereiten: Ergebnis, Folgefrist, Schulakte, Bescheid an Papa', async () => {
	const id = await addEvent('Elterngespräch', new Date(Date.now() - 2 * 3_600_000), [ids.Lina]);
	await sql`insert into event_prep (event_id, family_id, questions)
		values (${id}, ${familyId}, ${sql.json(['Wie liest Lina?', 'Braucht sie Förderung?'])})`;
	await mama.goto(`/app/calendar/${id}`);
	const result = mama.getByTestId('event-result');
	await result.getByLabel('Was ist herausgekommen?').fill('Lina liest gut, Mathe üben.');
	await result.getByLabel('Was ist danach zu tun? (optional)').fill('Lesetest unterschreiben');
	await result.getByLabel('Bis wann?').fill(day(7));
	await result.getByLabel('2. Braucht sie Förderung?').check();
	await expect(result.getByLabel('Auch in die Schulakte')).toHaveValue(ids.Lina);
	await axe(mama);
	await result.getByRole('button', { name: 'Festhalten und Bescheid geben' }).click();
	await expect(
		result.getByText('Festgehalten – die anderen Eltern bekommen Bescheid.')
	).toBeVisible();
	await expect(result.getByTestId('prep-result')).toContainText('Lina liest gut, Mathe üben.');

	const [deadline] = await sql<{ title: string; due: string; member_id: string }[]>`
		select title, due, member_id from deadlines where family_id = ${familyId}`;
	expect(deadline).toEqual({ title: 'Lesetest unterschreiben', due: day(7), member_id: ids.Lina });
	const [file] = await sql<{ notes: string }[]>`
		select notes from school_files where member_id = ${ids.Lina}`;
	expect(file.notes.split('\n')[0]).toBe(
		`${dm(day())}: Elterngespräch: Lina liest gut, Mathe üben.`
	);
	await mama.goto('/app/deadlines');
	await expect(mama.getByText('Lesetest unterschreiben')).toBeVisible();
});

test('Kinder öffnen die Schulakte nicht', async ({ browser }) => {
	await mama.goto('/app/members');
	const phone = mama.getByTestId('child-phone').filter({ hasText: 'Lina' });
	await phone.getByRole('button', { name: 'QR-Code fürs Handy von Lina' }).click();
	const url = await phone.getByTestId('child-qr').getByTestId('invite-url').inputValue();
	const lina = await newPage(browser);
	await lina.goto(url);
	await expect(lina).toHaveURL(/\/app$/);
	const res = await lina.request.get('/app/schule', { maxRedirects: 0 });
	expect(res.status()).not.toBe(200);
});
