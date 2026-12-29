import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { TABLET, addChild, createFamily, gotoReady, newPage, pairTablet } from './helpers';

/** Einzelideen: Ideen-Glas (JJ-19), Müll-Zuständigkeit (AM-03), Saison im Nachkauf (JA-20) */
test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.ideenglas@example.test',
	password: 'ideenglas-106-tonne',
	family: 'Familie Glas'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

async function say(tablet: Page, text: string) {
	const res = await tablet.request.post('/kiosk/voice', { data: { text } });
	return ((await res.json()) as { say: string }).say;
}

test.afterAll(async () => {
	await sql.end();
});

test('Ideen-Glas, wer bringt den Müll raus, Saisonartikel im Nachkauf', async ({ browser }) => {
	test.setTimeout(150_000);
	const papa = await createFamily(browser, PAPA);
	await addChild(papa, 'Leo');
	const tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet);
	await sql`update families set voice_enabled = true where name = ${PAPA.family}`;
	const [{ id: familyId }] = await sql<{ id: string }[]>`
		select id from families where name = ${PAPA.family}`;

	// Ideen-Glas: eigene Idee, mitgelieferte heraus – dann zieht „Mir ist langweilig“ genau sie
	await gotoReady(papa, '/app/ideen');
	await papa.getByLabel('Neue Idee').fill('Kissenschlacht im Wohnzimmer');
	await papa.getByLabel('Wo').selectOption('inside');
	await papa.getByTestId('idea-add').click();
	await expect(papa.getByRole('status')).toHaveText('Ab ins Glas!');
	await expect(papa.getByTestId('idea')).toContainText('Kissenschlacht im Wohnzimmer');
	await papa.getByTestId('ideas-defaults').click();
	await expect(papa.getByRole('status')).toHaveText('Nur noch eure eigenen Ideen.');
	await axe(papa);
	expect(await say(tablet, 'Mir ist langweilig')).toBe(
		'Wie wäre es damit: Kissenschlacht im Wohnzimmer'
	);

	// Müll: Leo bringt die Restmülltonne raus – steht auf der Seite und in der Sprachantwort
	await sql`insert into waste_pickups (family_id, date, type, label)
		values (${familyId}, (now() + interval '1 day')::date::text, 'rest', 'Restmüll')`;
	await gotoReady(papa, '/app/waste');
	await papa.getByLabel('Restmüll').selectOption({ label: 'Leo' });
	await expect(papa.getByRole('status')).toHaveText('Zuständigkeit gespeichert.');
	await expect(papa.getByTestId('waste-duty-next')).toContainText('Leo');
	await axe(papa);
	expect(await say(tablet, 'Wann kommt der Müll?')).toContain('Leo bringt raus.');

	// Saison: letztes Jahr gekauft, jetzt ist wieder Saison – einmal erinnern
	const month = new Date().getMonth() + 1;
	const item =
		month >= 10
			? 'Lebkuchen'
			: month >= 4
				? 'Sonnencreme'
				: month === 1
					? 'Streusalz'
					: 'Ostereier';
	await sql`insert into shopping_purchases (family_id, key, name, bought_at)
		values (${familyId}, ${item.toLowerCase()}, ${item}, now() - interval '330 days')`;
	await gotoReady(papa, '/app/shopping');
	const tip = papa.getByTestId('restock-item');
	await expect(tip).toHaveCount(1);
	await expect(tip).toContainText(item);
	await expect(tip).toContainText('-Saison');
	await papa.getByRole('button', { name: `${item}: nicht jetzt` }).click();
	await expect(papa.getByTestId('restock-item')).toHaveCount(0);
});
