import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, newPage, pairTablet, TABLET, gotoOpen } from './helpers';

/** Morgenroutine jederzeit starten (Wochenende, nachmittags): Tablet, App und Sprache */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.jederzeit@example.test',
	password: 'morgen-jederzeit-117-los',
	family: 'Familie Losgeher'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});

function berlinClock(minutes: number) {
	return new Intl.DateTimeFormat('en-GB', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).format(new Date(Date.now() + minutes * 60_000));
}
const minutesToday = () => {
	const [h, m] = berlinClock(0).split(':').map(Number);
	return h * 60 + m;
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

test('Morgenroutine ohne Schultag starten: Tablet, App und Sprache', async ({ browser }) => {
	test.setTimeout(120_000);
	// „los in 30 Minuten“ darf nicht über Mitternacht gehen
	test.skip(minutesToday() > 22 * 60 + 30 || minutesToday() < 10, 'zu nah an Mitternacht');
	const mama = await createFamily(browser, MAMA);
	await sql`update families set voice_enabled = true, whisper_at_night = false
		where name = ${MAMA.family}`;
	await addChild(mama, 'Lina');
	await addChild(mama, 'Ben');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	const rows = await sql<{ id: string; display_name: string }[]>`
		select id, display_name from members where family_id = ${fam.id}`;
	const id = (n: string) => rows.find((r) => r.display_name === n)!.id;
	// Fahrplan ohne Losgehzeiten: heute ist von selbst gar kein Morgen
	for (const kid of ['Lina', 'Ben']) {
		await sql`insert into morning_plans (member_id, family_id, steps)
			values (${id(kid)}, ${fam.id}, ${sql.json([{ id: 's', icon: '👟', label: 'Schuhe an' }])})`;
	}
	const start = async (kid: string) =>
		(
			await sql<{ morning_start: string | null }[]>`
				select morning_start from morning_progress where member_id = ${id(kid)}`
		)[0]?.morning_start ?? null;

	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const signIn = (who: string) =>
		sql`update devices set active_member_id = ${id(who)}, active_member_via = 'pin',
			active_member_expires_at = now() + interval '5 minutes' where family_id = ${fam.id}`;

	// Kinder starten nicht selbst
	await signIn('Lina');
	const denied = await tablet.request.post('/kiosk/morning', { data: { start: null } });
	expect(denied.status()).toBe(403);
	expect(await start('Lina')).toBeNull();

	await signIn('Mama');
	await tablet.goto('/kiosk');
	await expect(tablet.getByTestId('morning-Lina')).toHaveCount(0);
	if (minutesToday() >= 5 * 60 && minutesToday() < 21 * 60) {
		// Schnellzugriff: „Morgenroutine starten“ → los in 30 Min. → Lina jetzt
		await tablet.getByTestId('quick-fab').click();
		await expect(tablet.getByTestId('quick-morningStart')).toContainText('Lina und Ben');
		await tablet.getByTestId('quick-morningStart').click();
		const card = tablet.getByTestId('morning-start');
		await expect(card).toBeVisible();
		await axe(tablet);
		await card.getByRole('radio', { name: 'Los in 30 Min.' }).click();
		await expect(card.getByRole('radio', { name: 'Los in 30 Min.' })).toHaveAttribute(
			'aria-checked',
			'true'
		);
		await card.getByTestId(`morning-start-${id('Lina')}`).click();
	} else {
		const r = await tablet.request.post('/kiosk/morning', {
			data: { start: [id('Lina')], minutes: 30 }
		});
		expect(r.ok()).toBe(true);
		await tablet.goto('/kiosk?show=morning');
	}
	const lina = tablet.getByTestId('morning-Lina');
	await expect(lina).toBeVisible();
	await expect(lina.getByTestId('morning-step')).toContainText('Schuhe an');
	await expect(tablet.getByTestId('morning-Ben')).toHaveCount(0);
	expect([berlinClock(29), berlinClock(30), berlinClock(31)]).toContain(await start('Lina'));
	await expect(lina.getByTestId('morning-leave')).toContainText(`Los um ${await start('Lina')}`);

	// App: läuft für Lina; Ben mit eigener Uhrzeit dazu
	await gotoOpen(mama, '/app/morning');
	const now = mama.getByTestId('morning-now');
	await expect(now).toContainText(`Läuft: Lina los um ${await start('Lina')}`);
	const later = berlinClock(60);
	await now.getByLabel('Für').selectOption({ label: 'Ben' });
	await now.getByLabel(/Los um/).fill(later);
	await now.getByRole('button', { name: 'Morgenroutine starten' }).click();
	await expect(mama.getByText(`Die Morgenroutine läuft: los um ${later}.`)).toBeVisible();
	await expect(now).toContainText(`Ben los um ${later}`);
	expect(await start('Ben')).toBe(later);
	await axe(mama);
	// Das Tablet zeigt jetzt beide (live)
	await expect(tablet.getByTestId('morning-Ben')).toBeVisible();

	// Per Sprache beenden und wieder starten
	const say = async (text: string) =>
		(
			(await (await tablet.request.post('/kiosk/voice', { data: { text } })).json()) as {
				say: string;
			}
		).say;
	expect(await say('Morgenroutine beenden')).toBe('Okay, die Morgenroutine ist beendet.');
	expect(await start('Lina')).toBeNull();
	expect(await start('Ben')).toBeNull();
	await expect(tablet.getByTestId('morning-Lina')).toHaveCount(0);
	expect(await say('Morgenroutine beenden')).toBe(
		'Es läuft gerade keine von Hand gestartete Morgenroutine.'
	);

	const hour = Math.floor(minutesToday() / 60) + 2;
	// „los um 4 Uhr“ liest die Sprache als 16 Uhr – nur tagsüber eindeutig
	if (hour >= 8 && hour <= 23) {
		expect(await say(`Morgenroutine für Ben starten, los um ${hour} Uhr`)).toBe(
			`Okay, Morgenroutine für Ben: los um ${String(hour).padStart(2, '0')}:00.`
		);
		expect(await start('Ben')).toBe(`${String(hour).padStart(2, '0')}:00`);
	} else {
		expect(await say('Morgenroutine für Ben starten')).toMatch(
			/^Okay, Morgenroutine für Ben: los um \d\d:\d\d\.$/
		);
	}
	expect(await start('Lina')).toBeNull();
	await tablet.goto('/kiosk?show=morning');
	await expect(tablet.getByTestId('morning-Ben')).toBeVisible();
});
