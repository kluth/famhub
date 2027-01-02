import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { TABLET, addChild, createFamily, gotoReady, newPage, pairTablet } from './helpers';

/** Aufgaben mehrfach abhaken (5 Waschmaschinen am Tag) und die Liste „Erledigt heute“ */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.waesche@example.test',
	password: 'waesche-121-mehrfach',
	family: 'Familie Waschtag'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

test('Waschmaschine beliebig oft, Erledigt-Liste, Tablet und Sprache', async ({ browser }) => {
	test.setTimeout(150_000);
	const mama = await createFamily(browser, MAMA);
	await sql`update families set voice_enabled = true, whisper_at_night = false
		where name = ${MAMA.family}`;
	await addChild(mama, 'Ben');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	const [me] = await sql<{ id: string }[]>`
		select id from members where family_id = ${fam.id} and display_name = 'Ben'`;
	const points = async () =>
		(
			await sql<{ sum: number }[]>`
				select coalesce(sum(delta), 0)::int as sum from points_ledger where member_id = ${me.id}`
		)[0].sum;

	// Anlegen: nur Ben, 2 Punkte, auch öfter – Punkte höchstens 3 Mal
	await gotoReady(mama, '/app/chores');
	await mama.getByRole('button', { name: 'Neue Aufgabe' }).click();
	const form = mama.locator('form[action="?/create"]');
	await form.getByLabel('Aufgabe', { exact: true }).fill('Waschmaschine');
	await form.getByRole('button', { name: '⭐ 2', exact: true }).click();
	await form.getByLabel(/Auch öfter abhaken/).check();
	await form.getByLabel('Punkte höchstens für so viele Male').fill('3');
	await form.getByRole('button', { name: 'Aufgabe anlegen' }).click();
	await expect(mama.getByRole('button', { name: 'Neue Aufgabe' })).toBeVisible();
	// Zum Vergleich eine normale Aufgabe
	await mama.getByRole('button', { name: 'Neue Aufgabe' }).click();
	await form.getByRole('button', { name: '🛏️ Bett machen' }).click();
	await form.getByRole('button', { name: 'Aufgabe anlegen' }).click();

	const progress = mama.getByTestId('day-progress');
	await expect(progress).toContainText('0 von 2 erledigt');
	await mama
		.getByTestId('today-Waschmaschine')
		.getByRole('button', { name: 'Erledigt von Ben' })
		.click();
	// Fertig: wandert nach „Erledigt heute“, kann dort weiter abgehakt werden
	const done = mama.getByTestId('finished-Waschmaschine');
	await expect(done).toBeVisible();
	await expect(mama.getByTestId('today-Waschmaschine')).toHaveCount(0);
	await expect(progress).toContainText('1 von 2 erledigt');
	for (let n = 2; n <= 5; n++) {
		await done.getByRole('button', { name: 'Noch einmal erledigt von Ben' }).click();
		await expect(done.getByTestId('times-done')).toHaveText(`heute ${n}× erledigt`);
	}
	// Punkte nur für die ersten drei Mal
	expect(await points()).toBe(6);
	await axe(mama);
	// Das letzte zurücknehmen
	await done
		.getByRole('button', { name: /Ben hat es erledigt/ })
		.last()
		.click();
	await expect(done.getByTestId('times-done')).toHaveText('heute 4× erledigt');
	expect(await points()).toBe(6);

	// Normale Aufgabe: kein „Noch einmal“
	await mama
		.getByTestId('today-Bett machen')
		.getByRole('button', { name: 'Erledigt von Ben' })
		.click();
	const bed = mama.getByTestId('finished-Bett machen');
	await expect(bed).toBeVisible();
	await expect(bed.getByRole('button', { name: /Noch einmal/ })).toHaveCount(0);
	await expect(progress).toContainText('2 von 2 erledigt');
	await expect(mama.getByText('Alles geschafft für heute')).toBeVisible();

	// Tablet: Erledigt-Liste je Spalte, antippen → noch einmal
	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	await gotoReady(tablet, '/kiosk/chores');
	const col = tablet.getByRole('region', { name: 'Aufgaben von Ben' });
	await expect(col.getByTestId('column-progress')).toHaveText('2 von 2 erledigt');
	await expect(col.getByTestId('done-heading')).toContainText('Erledigt · 2');
	const tile = col.getByTestId('chore-tile').filter({ hasText: 'Waschmaschine' });
	await expect(tile.getByTestId('tile-times')).toHaveText('heute 4×');
	await axe(tablet);
	await tile.click();
	await expect(tablet.getByText('Wer war es? Tippe unten auf dein Bild')).toBeVisible();
	await tablet.getByTestId('member-Ben').click();
	const dialog = tablet.getByTestId('again-dialog');
	await expect(dialog).toContainText('heute schon 4×');
	await dialog.getByRole('button', { name: 'Noch einmal erledigt' }).click();
	await expect(tablet.getByText('Heute schon 5×.')).toBeVisible();
	await expect(tile.getByTestId('tile-times')).toHaveText('heute 5×');

	// Sprache
	const say = async (text: string) =>
		(
			(await (await tablet.request.post('/kiosk/voice', { data: { text } })).json()) as {
				say: string;
			}
		).say;
	expect(await say('Wie oft wurde heute die Waschmaschine angemacht?')).toBe(
		'„Waschmaschine“ heute 5 Mal – von Ben.'
	);
	expect(await say('Ich habe die Waschmaschine angemacht')).toBe(
		'Super, Ben! Waschmaschine ist abgehakt. Das war heute das 6. Mal.'
	);
});
