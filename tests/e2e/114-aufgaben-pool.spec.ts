import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	addChild,
	createFamily,
	gotoReady,
	newPage,
	openArea,
	pairTablet,
	TABLET
} from './helpers';

/**
 * Aufgaben-Pool und Runden: Niemand ist eingeteilt, man nimmt sich etwas („Nehm ich“) – in
 * der App, am Tablet und per Sprache. Aufgaben fallen mehrmals an, fest („2× am Tag“) oder
 * nach Personenzahl („1 Runde je Person“), jede Runde wird für sich abgehakt.
 */
const PAPA = {
	name: 'Papa',
	email: 'papa.pool@example.test',
	password: 'pool-114-waesche-berg',
	family: 'Familie Wäscheberg'
};
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});

async function audit(page: Page, label: string) {
	await page.waitForLoadState('networkidle').catch(() => {});
	let axe = new AxeBuilder({ page }).withTags(TAGS);
	if (new URL(page.url()).pathname.startsWith('/kiosk')) axe = axe.disableRules(['meta-viewport']);
	const { violations } = await axe.analyze();
	const report = violations.map(
		(v) => `${label}: ${v.id} – ${v.help} ${v.nodes[0]?.target.join(' ') ?? ''}`
	);
	expect.soft(report, report.join('\n')).toEqual([]);
}

test('Aufgaben-Pool mit Runden je Person – App, Tablet, Sprache', async ({ browser }) => {
	test.setTimeout(180_000);
	const papa = await createFamily(browser, PAPA);
	await addChild(papa, 'Lina');
	await addChild(papa, 'Tom');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	await sql`update families set voice_enabled = true, whisper_at_night = false
		where id = ${fam.id}`;

	// Papa legt die Wäsche nach dem Urlaub in den Pool: eine Runde je Person (3 Personen)
	await gotoReady(papa, '/app/chores');
	await papa.getByRole('button', { name: 'Neue Aufgabe' }).click();
	const form = papa.locator('form[action="?/create"]');
	await form.getByLabel('Aufgabe', { exact: true }).fill('Wäsche waschen');
	await form.getByText('Einmalig', { exact: true }).click();
	await form.getByText('Je nach Personenzahl').click();
	await form.getByLabel('Personen je Runde').fill('1');
	await form.getByText('Aufgaben-Pool', { exact: true }).click();
	await form.getByRole('button', { name: 'Aufgabe anlegen' }).click();
	await expect(papa.getByRole('button', { name: 'Neue Aufgabe' })).toBeVisible();

	// Fest: Spülmaschine 2× am Tag, wer zuerst kommt
	await sql`insert into chores (family_id, title, icon, points, recurrence, assignment, rounds)
		values (${fam.id}, 'Spülmaschine ausräumen', '🍽️', 2, 'daily', 'anyone', 2)`;
	await papa.reload();

	const pool = papa.getByTestId('pool-Wäsche waschen');
	await expect(pool).toContainText('0 von 3 erledigt');
	await expect(pool.getByTestId('pool-free')).toHaveText('noch 3× frei');
	await expect(papa.getByTestId('today-Spülmaschine ausräumen')).toContainText('2×');
	await expect(
		papa.getByTestId('today-Spülmaschine ausräumen').getByTestId('rounds-left')
	).toHaveText('noch 2×');
	const list = papa.getByRole('listitem').filter({ hasText: 'Wäsche waschen' }).last();
	await expect(list).toContainText('Einmalig · 1× je Person · Aufgaben-Pool');
	await audit(papa, 'App mit Pool');

	// „Nehm ich“: Papa reserviert sich eine Runde, die anderen bleiben frei
	await pool.getByRole('button', { name: 'Nehm ich: Wäsche waschen' }).click();
	await expect(pool.getByTestId('pool-claimed')).toContainText('Papa macht das');
	await expect(pool.getByTestId('pool-free')).toHaveText('noch 2× frei');
	await expect(pool.getByRole('button', { name: /Nehm ich/ })).toHaveCount(0);

	// Am Tablet: freie Runden im Pool, Papas Runde in seiner Spalte
	const tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet);
	await openArea(tablet, /Aufgaben/);
	const kioskPool = tablet.getByTestId('kiosk-pool');
	const free = kioskPool.getByRole('button', { name: /^Wäsche waschen/ });
	await expect(free).toContainText('0 von 2 Runden');
	await expect(
		tablet
			.getByRole('region', { name: 'Aufgaben von Papa' })
			.getByRole('button', { name: /Wäsche waschen.*genommen von Papa/ })
	).toBeVisible();
	await audit(tablet, 'Tablet mit Pool');

	// Lina nimmt sich eine Runde und hakt sie ab
	await free.click();
	await expect(tablet.getByText('Wer nimmt sich das?')).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	await expect(tablet.getByText('Lina macht „Wäsche waschen“.')).toBeVisible();
	const linaTile = tablet
		.getByRole('region', { name: 'Aufgaben von Lina' })
		.getByRole('button', { name: /Wäsche waschen.*genommen von Lina/ });
	await linaTile.click();
	await expect(tablet.getByText('Lina, tippe unten auf dein Bild')).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	const dialog = tablet.getByTestId('claim-dialog');
	await expect(dialog).toContainText('Lina hat es sich genommen');
	await audit(tablet, 'Dialog genommene Aufgabe');
	await dialog.getByRole('button', { name: 'Erledigt' }).click();
	await expect(tablet.getByText(/Super, Lina!/)).toBeVisible();
	await tablet.getByRole('button', { name: 'Schließen' }).click();

	// Per Sprache: Tom nimmt die letzte Runde, gibt sie zurück, der Pool sagt, was frei ist
	const say = async (text: string) => {
		const r = await tablet.request.post('/kiosk/voice', { data: { text } });
		return ((await r.json()) as { say: string }).say;
	};
	expect(await say('Tom übernimmt die Wäsche')).toBe(
		'Super, Tom! „Wäsche waschen“ ist für dich reserviert.'
	);
	expect(await say('Was ist im Aufgaben-Pool?')).toBe(
		'Der Pool ist leer – alles ist genommen oder erledigt. Danke!'
	);
	expect(await say('Tom, die Wäsche mache ich doch nicht')).toBe(
		'Okay, „Wäsche waschen“ ist wieder für alle frei.'
	);
	expect(await say('Was ist im Aufgaben-Pool?')).toBe(
		'Im Pool: Wäsche waschen. Sag zum Beispiel „Ich übernehme Wäsche waschen“.'
	);

	// App: Papa gibt seine Runde ab und erledigt dann eine freie direkt
	await gotoReady(papa, '/app/chores');
	await expect(pool).toContainText('1 von 3 erledigt');
	await pool.getByRole('button', { name: 'Doch nicht' }).click();
	await expect(pool.getByTestId('pool-claimed')).toHaveCount(0);
	await expect(pool.getByTestId('pool-free')).toHaveText('noch 2× frei');
	await pool.getByRole('button', { name: 'Nehm ich: Wäsche waschen' }).click();
	await pool.getByRole('button', { name: 'Erledigt von Papa' }).click();
	await expect(pool).toContainText('2 von 3 erledigt');

	// Runden am Tablet: Spülmaschine zweimal, dann ist die Kachel fertig
	await tablet.reload();
	const shared = tablet.getByRole('region', { name: 'Aufgaben für alle' });
	const dish = shared.getByRole('button', { name: /^Spülmaschine ausräumen/ });
	await expect(dish).toContainText('0 von 2 Runden');
	for (const who of ['Lina', 'Tom']) {
		await dish.click();
		await expect(tablet.getByText('Wer hat es gemacht? Tippe unten auf dein Bild')).toBeVisible();
		await tablet.getByTestId(`member-${who}`).click();
		await expect(tablet.getByText(`+2 ⭐ Super, ${who}!`)).toBeVisible();
		await tablet.getByRole('button', { name: 'Schließen' }).click();
	}
	await expect(dish).toHaveAccessibleName(
		'Spülmaschine ausräumen, 2 von 2 Runden, 2 Punkte, erledigt von Tom'
	);
	const [{ n }] = await sql<{ n: number }[]>`
		select count(*)::int as n from chore_completions c join chores ch on ch.id = c.chore_id
		where ch.family_id = ${fam.id} and ch.title = 'Spülmaschine ausräumen'`;
	expect(n).toBe(2);
});
