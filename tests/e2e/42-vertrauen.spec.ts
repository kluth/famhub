import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import postgres from 'postgres';
import {
	TABLET,
	addChild,
	createFamily,
	enterPin,
	gotoReady,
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

const PAPA = {
	name: 'Papa Vertrau',
	email: 'papa.vertrauen@example.test',
	password: 'zurueck-bitte-1',
	family: 'Familie Vertrauen'
};

const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());

let papa: Page;
let tablet: Page;
let familyId = '';

type Reply = {
	say: string;
	undoId?: string;
	timer?: { id: string; seconds: number; label: string; endsAt: number };
};
async function say(text: string): Promise<Reply> {
	const res = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(res.status()).toBe(200);
	return (await res.json()) as Reply;
}

async function axe(page: Page) {
	const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
	expect(result.violations.map((v) => v.id)).toEqual([]);
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	papa = await createFamily(browser, PAPA);
	await setOwnPin(papa, PAPA.name, '1357');
	await addChild(papa, 'Lina');
	tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet, 'Flur');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	familyId = fam.id;
	await gotoOpen(papa, '/app/settings');
	const box = papa.getByTestId('voice-enabled');
	await box.check();
	await box.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	await expect(papa.getByText('Sprachsteuerung eingeschaltet.', { exact: false })).toBeVisible();
});

test.afterAll(async () => {
	await sql.end();
});

test('„Zurück!“ nimmt die letzte Sprach-Änderung zurück', async () => {
	const add = await say('Schreib Kakao auf die Einkaufsliste');
	expect(add.say).toContain('Kakao');
	expect(add.undoId).toBeTruthy();

	const back = await say('Zurück!');
	expect(back.say).toMatch(/^Okay, zurückgenommen: /);
	await papa.goto('/app/shopping');
	await expect(papa.getByTestId('item').filter({ hasText: 'Kakao' })).toHaveCount(0);

	// Nichts mehr da, was das Tablet zurücknehmen dürfte
	expect((await say('Rückgängig')).say).toContain('Änderungsprotokoll');
});

test('Änderungsprotokoll: wer, wie erkannt, und Rückgängig per Zeile', async () => {
	const tally = await say('Lina hatte ein Eis');
	expect(tally.undoId).toBeTruthy();

	await papa.goto('/app/more');
	await papa.getByRole('link', { name: /Änderungsprotokoll/ }).click();
	await expect(papa).toHaveURL(/\/app\/protokoll$/);
	const rows = papa.getByTestId('change');
	const eis = rows.filter({ hasText: 'Eis' });
	await expect(eis).toContainText('Tablet');
	// Die Kakao-Änderung ist schon zurückgenommen
	await expect(rows.filter({ hasText: 'Kakao' })).toContainText('Zurückgenommen von');
	await axe(papa);

	await eis.getByRole('button', { name: 'Rückgängig' }).click();
	await expect(papa.getByRole('status')).toContainText('Zurückgenommen');
	await expect(eis).toContainText('Zurückgenommen von Papa Vertrau');
	const [count] = await sql<{ n: number }[]>`
		select count(*)::int as n from rule_tallies where family_id = ${familyId}`;
	expect(count.n).toBe(0);
});

test('Termin gelöscht – 30 Tage im Papierkorb und wiederherstellbar', async () => {
	await papa.goto('/app/calendar/new');
	await papa.getByLabel('Was?').fill('Elternsprechtag');
	await papa.getByLabel('Datum', { exact: true }).fill(TODAY);
	await papa.getByLabel('Beginn', { exact: true }).fill('23:00');
	await papa.getByLabel('Ende', { exact: true }).fill('23:30');
	await papa.getByRole('button', { name: 'Termin speichern' }).click();
	await expect(papa).toHaveURL(/\/app\/calendar$/);

	await papa.getByRole('link', { name: /Elternsprechtag/ }).click();
	papa.once('dialog', (d) => void d.accept());
	await papa.getByRole('button', { name: 'Löschen' }).click();
	await expect(papa).toHaveURL(/\/app\/calendar$/);
	await expect(papa.getByRole('link', { name: /Elternsprechtag/ })).toHaveCount(0);

	await papa.getByRole('link', { name: 'Papierkorb' }).click();
	const trashed = papa.getByTestId('trashed-event').filter({ hasText: 'Elternsprechtag' });
	await expect(trashed).toContainText(`von ${PAPA.name}`);
	await axe(papa);
	await trashed.getByRole('button', { name: 'Wiederherstellen' }).click();
	await expect(papa.getByRole('status')).toContainText('wieder im Kalender');
	await expect(papa.getByTestId('trashed-event')).toHaveCount(0);

	await papa.goto('/app/calendar');
	await expect(papa.getByRole('link', { name: /Elternsprechtag/ })).toBeVisible();
	// Das Löschen steht im Protokoll und lässt sich auch dort zurücknehmen
	await papa.goto('/app/protokoll');
	await expect(papa.getByTestId('change').filter({ hasText: 'Elternsprechtag' })).toContainText(
		'App'
	);
});

test('Am Tablet: Rückfrage vor dem Löschen mit Titel', async () => {
	await gotoReady(tablet, '/kiosk');
	await tablet.getByTestId(`member-${PAPA.name}`).click();
	await enterPin(tablet, '1357');
	await gotoReady(tablet, '/kiosk/calendar');
	await tablet.getByTestId('event').filter({ hasText: 'Elternsprechtag' }).first().click();
	await tablet.getByRole('button', { name: 'Löschen' }).click();
	await expect(tablet.getByRole('alert')).toContainText('„Elternsprechtag“ wirklich löschen?');
	await tablet.getByRole('button', { name: 'Nein, behalten' }).click();
	await expect(tablet.getByRole('button', { name: 'Ja, löschen' })).toHaveCount(0);

	await tablet.getByRole('button', { name: 'Löschen' }).click();
	await tablet.getByRole('button', { name: 'Ja, löschen' }).click();
	await expect(tablet.getByTestId('event').filter({ hasText: 'Elternsprechtag' })).toHaveCount(0);
	const [row] = await sql<{ source: string }[]>`
		select source from event_trash where family_id = ${familyId} and title = 'Elternsprechtag'
		and restored_at is null`;
	expect(row.source).toBe('tablet');
});

test('Timer laufen auf dem Server weiter – auch nach dem Neuladen', async () => {
	const reply = await say('Stell einen Timer auf 5 Minuten für Nudeln');
	expect(reply.timer?.id).toBeTruthy();
	await gotoReady(tablet, '/kiosk');
	await expect(tablet.getByTestId('timer')).toContainText('Nudeln');

	// Abgelaufen, während das Tablet weg war: Bericht beim nächsten Start
	await sql`update kiosk_timers set ends_at = now() - interval '5 minutes'
		where id = ${reply.timer!.id}`;
	await gotoReady(tablet, '/kiosk');
	const report = tablet.getByTestId('outage-report');
	await expect(report).toContainText('Timer „Nudeln“ ist um');
	await report.getByRole('button', { name: 'Okay' }).click();
	await expect(report).toHaveCount(0);
	const [done] = await sql<{ done: boolean }[]>`
		select done_at is not null as done from kiosk_timers where id = ${reply.timer!.id}`;
	expect(done.done).toBe(true);
});

test('Verbindungswächter: gestörter Müllkalender zeigt einen Punkt am Tablet', async () => {
	await sql`update families set waste_ical_url = 'https://abfall.example.test/kalender.ics',
		waste_synced_at = now() - interval '3 days', waste_error = 'Der Kalender antwortet nicht.'
		where id = ${familyId}`;
	await gotoReady(tablet, '/kiosk');
	await expect(tablet.getByTestId('kiosk-connections')).toHaveAttribute(
		'title',
		'Verbindung gestört: Müllkalender'
	);
	await sql`update families set waste_ical_url = null, waste_synced_at = null, waste_error = null
		where id = ${familyId}`;
});
