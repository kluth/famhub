import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, newPage, pairTablet, TABLET, gotoOpen } from './helpers';

/** Abendroutine früher starten, wenn die Kinder schon müde sind: App, Sprache, Tablet */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.muede@example.test',
	password: 'abend-frueher-96-gute-nacht',
	family: 'Familie Sandmann'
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

test('Schon müde: in der App, per Sprache und am Tablet früher anfangen', async ({ browser }) => {
	test.setTimeout(120_000);
	// Abendfenster (Schlafenszeit in 2 Stunden + 30 Min.) darf nicht über Mitternacht gehen
	test.skip(minutesToday() > 21 * 60 || minutesToday() < 30, 'zu spät am Abend');
	const mama = await createFamily(browser, MAMA);
	await sql`update families set voice_enabled = true where name = ${MAMA.family}`;
	await addChild(mama, 'Lina');
	await addChild(mama, 'Ben');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	const rows = await sql<{ id: string; display_name: string }[]>`
		select id, display_name from members where family_id = ${fam.id}`;
	const id = (n: string) => rows.find((r) => r.display_name === n)!.id;
	const bedtime = berlinClock(120);
	for (const kid of ['Lina', 'Ben']) {
		await sql`update members set bedtime = ${bedtime} where id = ${id(kid)}`;
		await sql`insert into evening_plans (member_id, family_id, steps, lead_minutes)
			values (${id(kid)}, ${fam.id}, ${sql.json([{ id: 'z', icon: '🪥', label: 'Zähne putzen' }])}, 45)`;
	}
	const early = async (kid: string) =>
		(
			await sql<{ evening_early: string | null }[]>`
				select evening_early from morning_progress where member_id = ${id(kid)}`
		)[0]?.evening_early ?? null;

	// App: Ben jetzt starten
	await gotoOpen(mama, '/app/evening');
	const tonight = mama.getByTestId('evening-tonight');
	await expect(tonight).toContainText('Ben: beginnt um');
	await tonight.getByRole('button', { name: 'Ben jetzt starten' }).click();
	await expect(mama.getByText('Die Abendroutine läuft jetzt')).toBeVisible();
	await expect(tonight).toContainText('Ben: läuft seit');
	expect(await early('Ben')).toMatch(/^\d{2}:\d{2}$/);
	await axe(mama);

	// Tablet: Kinder dürfen nicht selbst früher anfangen (sonst gibt es nachmittags Punkte)
	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const signIn = (who: string) =>
		sql`update devices set active_member_id = ${id(who)}, active_member_via = 'pin',
			active_member_expires_at = now() + interval '5 minutes' where family_id = ${fam.id}`;
	await signIn('Lina');
	const denied = await tablet.request.post('/kiosk/evening', { data: { start: [id('Lina')] } });
	expect(denied.status()).toBe(403);
	expect(await early('Lina')).toBeNull();

	// Ben läuft schon: das Tablet zeigt seine Abendroutine von selbst
	await tablet.goto('/kiosk');
	await expect(tablet.getByTestId('evening-Ben')).toBeVisible();
	await expect(tablet.getByTestId('evening-Lina')).toHaveCount(0);

	await signIn('Mama');
	if (minutesToday() >= 12 * 60) {
		// Schnellzugriff: „Lina schon müde?“ → Lina jetzt
		await tablet.getByRole('button', { name: 'Übersicht' }).click();
		await tablet.getByTestId('quick-fab').click();
		await expect(tablet.getByTestId('quick-eveningEarly')).toContainText('Lina schon müde?');
		await tablet.getByTestId('quick-eveningEarly').click();
		const card = tablet.getByTestId('evening-early');
		await expect(card).toBeVisible();
		await axe(tablet);
		await card.getByTestId(`early-${id('Lina')}`).click();
		await expect(tablet.getByTestId('evening-Lina')).toBeVisible();
	} else {
		const r = await tablet.request.post('/kiosk/voice', {
			data: { text: 'Lina ist müde, Abendroutine starten' }
		});
		// Gesprochene Antworten kommen ohne Emoji zurück (die Sprachausgabe würde es vorlesen)
		expect(((await r.json()) as { say: string }).say).toBe(
			'Okay, die Abendroutine für Lina geht jetzt los.'
		);
	}
	expect(await early('Lina')).toMatch(/^\d{2}:\d{2}$/);

	// Per Sprache: läuft schon für beide
	const r = await tablet.request.post('/kiosk/voice', { data: { text: 'Abendroutine starten' } });
	expect(((await r.json()) as { say: string }).say).toMatch(
		/^Die Abendroutine läuft schon für (Lina und Ben|Ben und Lina)\.$/
	);
	// Abhaken klappt jetzt schon
	const tick = await tablet.request.post('/kiosk/evening', {
		data: { memberId: id('Lina'), stepId: 'z' }
	});
	expect(tick.ok()).toBe(true);
});
