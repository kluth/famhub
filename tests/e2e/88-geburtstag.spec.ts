import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, gotoReady, newPage, pairTablet, TABLET } from './helpers';

/** P11 Geburtstag: Wünsche bekommen, Danke-Liste, Glückwünsche (App und Link), Tablet-Szene */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.geburtstag@example.test',
	password: 'geburtstag-88',
	family: 'Familie Kerze'
};
const TOKEN = 'kerzen-link-1234567890ab';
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

let mama: Page;
let benId = '';

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Ben');
	const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
	const birthday = `${Number(today.slice(0, 4)) - 8}${today.slice(4)}`;
	const [ben] = await sql<{ id: string }[]>`
		update members set birthday = ${birthday}, wish_token = ${TOKEN}
		where display_name = 'Ben'
			and family_id = (select id from families where name = ${MAMA.family})
		returning id`;
	benId = ben.id;
	await sql`update families set voice_enabled = true where name = ${MAMA.family}`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Wunsch bekommen, Danke-Liste als Aufgabe, Glückwünsche', async ({ browser }) => {
	await gotoReady(mama, `/app/wishes?fuer=${benId}`);
	await mama.getByLabel('Ben wünscht sich').fill('Lego-Feuerwehr');
	await mama.getByRole('button', { name: 'Auf den Zettel' }).click();
	const wish = mama.getByTestId('wish').filter({ hasText: 'Lego-Feuerwehr' });
	await expect(wish).toBeVisible();

	await wish.getByText('Bekommen?').click();
	await wish.getByLabel('Von wem? (optional)').fill('Oma Hilde');
	await wish.getByRole('button', { name: 'Als bekommen markieren' }).click();
	await expect(mama.getByTestId('wish')).toHaveCount(0);
	const gift = mama.getByTestId('gift').filter({ hasText: 'Lego-Feuerwehr' });
	await expect(gift.getByTestId('gift-from')).toContainText('bekommen ✓ von Oma Hilde');
	await expect(mama.getByTestId('thanks-list')).toContainText('Noch Danke sagen: Oma Hilde');

	await mama.getByRole('button', { name: '💌 Danke-Liste als Aufgabe für Ben' }).click();
	await expect(mama.getByRole('status')).toContainText(
		'Aufgabe angelegt: Danke sagen: Oma Hilde (Lego-Feuerwehr)'
	);
	const chores = await sql<{ title: string; recurrence: string }[]>`
		select title, recurrence from chores
		where family_id = (select id from families where name = ${MAMA.family})`;
	expect(chores).toEqual([
		{ title: 'Danke sagen: Oma Hilde (Lego-Feuerwehr)', recurrence: 'once' }
	]);
	await gift.getByRole('button', { name: 'Bedankt?' }).click();
	await expect(gift.getByRole('button', { name: '💌 bedankt' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(mama.getByTestId('thanks-list')).toHaveCount(0);

	await mama.getByLabel('Dein Glückwunsch').fill('Alles Liebe, mein Großer!');
	await mama.getByRole('button', { name: 'Glückwunsch speichern' }).click();
	await expect(mama.getByTestId('greeting')).toContainText('Alles Liebe, mein Großer!');
	await axe(mama);

	// Verwandte ohne Konto: Glückwunsch über den Wunschzettel-Link; Bekommenes steht nicht mehr drauf
	const oma = await newPage(browser);
	await gotoReady(oma, `/wunsch/${TOKEN}`);
	await expect(oma.getByTestId('public-wish')).toHaveCount(0);
	await oma.getByLabel('Dein Name (für die Eltern)').fill('Opa Karl');
	await oma.getByLabel('Dein Glückwunsch').fill('Happy Birthday vom Opa!');
	await oma.getByRole('button', { name: 'Glückwunsch schicken' }).click();
	await expect(oma.getByRole('status')).toContainText('Dein Glückwunsch wartet');
	await axe(oma);
	await oma.close();
});

test('Tablet: Geburtstagsseite mit Ständchen und Glückwünschen, per Sprache', async ({
	browser
}) => {
	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	await gotoReady(tablet, '/kiosk/geburtstag');
	await expect(tablet.getByTestId('birthday-title')).toContainText('Ben wird heute 8!');
	await expect(tablet.getByTestId('birthday-greeting')).toHaveText([
		'„Alles Liebe, mein Großer!“ – Mama',
		'„Happy Birthday vom Opa!“ – Opa Karl'
	]);
	await axe(tablet);
	await tablet.getByTestId('sing').click();
	await expect(tablet.getByRole('button', { name: '⏹ Leise' })).toBeVisible();
	await tablet.getByRole('button', { name: '⏹ Leise' }).click();
	await expect(tablet.getByTestId('sing')).toBeVisible();

	const r = await tablet.request.post('/kiosk/voice', { data: { text: 'Sing ein Ständchen' } });
	const body = (await r.json()) as { say: string; navigate?: string };
	expect(body.say).toBe('Alles Gute zum 8. Geburtstag, Ben! 2 Glückwünsche warten auf dich.');
	expect(body.navigate).toBe('/kiosk/geburtstag');
	await tablet.close();
});
