import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	addChild,
	createFamily,
	enterPin,
	gotoReady,
	newPage,
	pairTablet,
	setOwnPin,
	TABLET,
	voiceReady
} from './helpers';

/**
 * P10 Küche (Teil 2): Kochassistent am Tablet – Schritt für Schritt per Knopf und Sprache,
 * Mengen für die gewählten Portionen, Timer je Schritt, Kinder-Kochmodus mit Erwachsenem.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.kochen@example.test',
	password: 'kochassistent-85',
	family: 'Familie Kochlöffel'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let tablet: Page;
let dishId = '';

async function ask(text: string) {
	const r = await tablet.request.post('/kiosk/voice', { data: { text } });
	return ((await r.json()) as { say: string }).say;
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Ben');
	await setOwnPin(mama, MAMA.name, '1357');
	const [f] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	await sql`update families set voice_enabled = true where id = ${f.id}`;
	const [d] = await sql<{ id: string }[]>`
		insert into dishes (family_id, name, icon, ingredients, servings, steps)
		values (${f.id}, 'Apfelkuchen', '🍎',
			${['500 g Mehl', '4 Äpfel', '200 g Butter']}, 4,
			${['Mehl und Butter verkneten.', 'Äpfel schälen und in Spalten schneiden.', 'Im Backofen bei 180 °C 40 Minuten backen.']})
		returning id`;
	dishId = d.id;
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
});

test.afterAll(async () => {
	await sql.end();
});

test('Schritt für Schritt mit Sprache, Mengen und Timer', async () => {
	await gotoReady(tablet, `/kiosk/meals/rezept/${dishId}`);
	await tablet.getByRole('button', { name: 'Eine Portion mehr' }).click();
	await tablet.getByRole('button', { name: 'Eine Portion mehr' }).click();
	await expect(tablet.getByTestId('kiosk-portions')).toHaveText('6 Port.');
	await tablet.getByTestId('cook-start').click();
	await expect(tablet.getByTestId('cook-progress')).toHaveText('Schritt 1 von 3');
	await expect(tablet.getByTestId('cook-step')).toContainText('Mehl und Butter verkneten.');

	expect(await ask('Wie viel Mehl?')).toBe('Für 6 Portionen: 750 g Mehl.');
	expect(await ask('Weiter')).toBe('Schritt 2 von 3: Äpfel schälen und in Spalten schneiden.');
	await expect(tablet.getByTestId('cook-progress')).toHaveText('Schritt 2 von 3');
	await expect(tablet.getByTestId('cook-step')).toContainText('scharfes Messer');
	expect(await ask('Zurück')).toBe('Schritt 1 von 3: Mehl und Butter verkneten.');

	await tablet.getByTestId('cook-next').click();
	await tablet.getByTestId('cook-next').click();
	await expect(tablet.getByTestId('cook-progress')).toHaveText('Schritt 3 von 3');
	await voiceReady(tablet);
	await tablet.getByTestId('cook-timer').click();
	await expect(tablet.getByTestId('timer')).toHaveAttribute('aria-label', 'Timer Apfelkuchen');
	expect(await ask('Weiter')).toContain('Das war der letzte Schritt');
	expect(await ask('Kochen beenden')).toBe('Kochen beendet. Guten Appetit!');
	await expect(tablet.getByTestId('cook')).toBeHidden();
	expect(await ask('Weiter')).toContain('Gerade wird nicht gekocht');
});

test('Kinder-Kochmodus: Messer und Ofen nur mit Erwachsenem', async () => {
	await gotoReady(tablet, `/kiosk/meals/rezept/${dishId}`);
	await tablet.getByLabel('Kinder-Kochmodus').check();
	await tablet.getByTestId('cook-start').click();
	await expect(tablet.getByTestId('cook-progress')).toHaveText(
		'Schritt 1 von 3 · Kinder-Kochmodus'
	);
	expect(await ask('Nächster Schritt')).toContain('hol bitte einen Erwachsenen');
	await expect(tablet.getByTestId('cook-locked')).toBeVisible();
	await expect(tablet.getByTestId('cook-step')).toHaveCount(0);
	// Am gesperrten Schritt geht es nicht weiter
	expect(await ask('Weiter')).toContain('Schritt 2 von 3: Hier ist ein scharfes Messer');
	// Ein Kind kann nicht freigeben
	expect(await ask('Ich bin Ben, ich helfe')).toContain('bestätigt bitte ein Erwachsener');
	expect(await ask('Ich bin Mama, ich helfe')).toBe(
		'Danke, Mama! Schritt 2 von 3: Äpfel schälen und in Spalten schneiden.'
	);
	await expect(tablet.getByTestId('cook-step')).toContainText('Äpfel schälen');

	// Ofen: per Knopf freigeben, nur mit angemeldetem Elternteil
	await tablet.getByTestId('cook-next').click();
	await expect(tablet.getByTestId('cook-locked')).toContainText('Backofen');
	await tablet.getByTestId('member-Mama').click();
	await enterPin(tablet, '1357');
	await expect(tablet.getByTestId('member-Mama')).toHaveAttribute('aria-pressed', 'true');
	await tablet.getByRole('button', { name: 'Erwachsener ist dabei' }).click();
	await expect(tablet.getByTestId('cook-step')).toContainText('40 Minuten backen');
	await tablet.getByRole('button', { name: 'Kochen beenden' }).click();
	await expect(tablet.getByTestId('cook-start')).toBeVisible();
});
