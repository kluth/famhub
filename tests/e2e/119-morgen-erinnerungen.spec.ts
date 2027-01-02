import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, newPage, pairTablet, TABLET, gotoOpen } from './helpers';

/** Morgen-Erinnerungen: in der App anlegen, am Tablet groß sehen und abhaken, per Sprache */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.erinnerung@example.test',
	password: 'morgen-erinnerung-119-los',
	family: 'Familie Nichtvergessen'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});

const berlin = (part: 'date' | 'min') => {
	const now = new Date();
	if (part === 'date') return now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
	const [h, m] = new Intl.DateTimeFormat('en-GB', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	})
		.format(now)
		.split(':')
		.map(Number);
	return String(h * 60 + m);
};

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

test('Erinnerungen: App, Tablet-Morgen, Abhaken und Sprache', async ({ browser }) => {
	test.setTimeout(120_000);
	const mins = Number(berlin('min'));
	test.skip(mins > 22 * 60 + 30 || mins < 10, 'zu nah an Mitternacht');
	const today = berlin('date');
	const mama = await createFamily(browser, MAMA);
	await sql`update families set voice_enabled = true, whisper_at_night = false
		where name = ${MAMA.family}`;
	await addChild(mama, 'Lina');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	const rows = await sql<{ id: string; display_name: string }[]>`
		select id, display_name from members where family_id = ${fam.id}`;
	const id = (n: string) => rows.find((r) => r.display_name === n)!.id;
	await sql`insert into morning_plans (member_id, family_id, steps)
		values (${id('Lina')}, ${fam.id}, ${sql.json([{ id: 's', icon: '👟', label: 'Schuhe an' }])})`;

	// App: eine für Mama heute, eine wöchentliche für alle
	await gotoOpen(mama, '/app/morning');
	const card = mama.getByTestId('morning-notes-card');
	await expect(card.getByTestId('notes-empty')).toBeVisible();
	await card.getByRole('button', { name: 'Neue Erinnerung' }).click();
	await card.getByLabel('Woran erinnern?').fill('Arzt anrufen');
	await card.getByLabel('Erinnerung für').selectOption({ label: 'Mama' });
	await card.getByLabel('Am Morgen vom').fill(today);
	await card.getByRole('button', { name: 'Erinnerung speichern' }).click();
	await expect(mama.getByText('Erinnerung gespeichert')).toBeVisible();
	await card.getByRole('button', { name: 'Neue Erinnerung' }).click();
	await card.getByLabel('Woran erinnern?').fill('Sportbeutel für alle');
	await card.getByRole('button', { name: 'Jede Woche' }).click();
	// ohne Wochentag: Fehler
	await card.getByRole('button', { name: 'Erinnerung speichern' }).click();
	await expect(card.getByText('Bitte mindestens einen Wochentag wählen.')).toBeVisible();
	for (const d of ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']) {
		await card.getByText(d, { exact: true }).click();
	}
	await card.getByRole('button', { name: 'Erinnerung speichern' }).click();
	await expect(card.getByTestId('morning-note-row')).toHaveCount(2);
	await expect(card).toContainText('Mama · Heute');
	await expect(card).toContainText('Alle · Mo, Di, Mi, Do, Fr, Sa, So');
	await axe(mama);

	// Tablet: Morgenroutine läuft, oben groß „Nicht vergessen“
	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	await sql`update devices set active_member_id = ${id('Mama')}, active_member_via = 'pin',
		active_member_expires_at = now() + interval '5 minutes' where family_id = ${fam.id}`;
	const r = await tablet.request.post('/kiosk/morning', {
		data: { start: [id('Lina')], minutes: 30 }
	});
	expect(r.ok()).toBe(true);
	await tablet.goto('/kiosk?show=morning');
	const strip = tablet.getByTestId('morning-notes');
	await expect(strip).toBeVisible();
	await expect(strip).toContainText('Nicht vergessen');
	const notes = strip.getByTestId('morning-note');
	await expect(notes).toHaveCount(2);
	await expect(notes.filter({ hasText: 'Arzt anrufen' })).toContainText('Mama');
	await expect(notes.filter({ hasText: 'Sportbeutel für alle' })).toContainText('Für alle');
	await axe(tablet);

	// Abhaken per Antippen (nur für heute)
	const arzt = notes.filter({ hasText: 'Arzt anrufen' });
	await arzt.click();
	await expect(arzt).toHaveAttribute('aria-pressed', 'true');
	await expect
		.poll(
			async () =>
				(
					await sql<{ done_day: string | null }[]>`
					select done_day from morning_notes where text = 'Arzt anrufen'`
				)[0].done_day
		)
		.toBe(today);

	// Sprache: vorlesen, abhaken, neu anlegen
	const say = async (text: string) =>
		(
			(await (await tablet.request.post('/kiosk/voice', { data: { text } })).json()) as {
				say: string;
			}
		).say;
	expect(await say('Was soll ich heute nicht vergessen?')).toBe(
		'Nicht vergessen: Sportbeutel für alle.'
	);
	expect(await say('Erinnerung Sportbeutel erledigt')).toBe('Abgehakt: Sportbeutel für alle.');
	expect(await say('Was soll ich heute nicht vergessen?')).toBe(
		'Für heute ist keine Erinnerung offen.'
	);
	expect(await say('Erinnere Lina morgen früh an die Turnschuhe')).toMatch(
		/^Okay – morgen früh steht am Tablet groß: „Turnschuhe“ für Lina\. Um 6:30 Uhr kommt sie aufs Handy\.$/
	);
	const [added] = await sql<{ member_id: string; day: string }[]>`
		select member_id, day from morning_notes where text = 'Turnschuhe'`;
	expect(added.member_id).toBe(id('Lina'));
	expect(added.day > today).toBe(true);

	// App zeigt den Status und löscht
	await gotoOpen(mama, '/app/morning');
	await expect(card).toContainText('heute erledigt ✓');
	await expect(card.getByTestId('morning-note-row')).toHaveCount(3);
	await card.getByRole('button', { name: 'Turnschuhe löschen' }).click();
	await expect(card.getByTestId('morning-note-row')).toHaveCount(2);
});
