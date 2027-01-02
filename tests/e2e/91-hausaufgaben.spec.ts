import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { ANTHROPIC_KEY } from './mock-anthropic.mjs';
import {
	addChild,
	createFamily,
	gotoReady,
	MOCK_URL,
	newPage,
	pairTablet,
	TABLET,
	gotoOpen
} from './helpers';

/** P13b Hausaufgaben und Klassenarbeiten: Countdown, Lernplan, Wochenplan-Foto, Sprache */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.hausaufgaben@example.test',
	password: 'hausaufgaben-91',
	family: 'Familie Ranzen'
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

const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
const inDays = (n: number) => {
	const d = new Date(`${today}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
};

let mama: Page;

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await sql`update families set voice_enabled = true where name = ${MAMA.family}`;
	await addChild(mama, 'Ben');
});

test.afterAll(async () => {
	await sql.end();
});

test('Hausaufgabe und Klassenarbeit mit Lernplan, am Tablet und per Sprache', async ({
	browser
}) => {
	await gotoReady(mama, '/app/more');
	await mama.getByRole('link', { name: /Hausaufgaben & Arbeiten/ }).click();
	await expect(mama.getByRole('heading', { name: '📝 Hausaufgaben & Arbeiten' })).toBeVisible();

	await mama.getByLabel('Fach', { exact: true }).fill('Mathe');
	await mama.getByLabel('Aufgabe', { exact: true }).fill('AH S. 34');
	await mama.getByLabel('Bis', { exact: true }).fill(inDays(1));
	await mama.getByRole('button', { name: 'Eintragen' }).click();
	await expect(mama.getByTestId('work').filter({ hasText: 'Mathe – AH S. 34' })).toContainText(
		'morgen'
	);

	await mama.getByLabel('📝 Klassenarbeit').check();
	await mama.getByLabel('Fach', { exact: true }).fill('Deutsch');
	await mama.getByLabel('Thema (optional)').fill('Diktat');
	await mama.getByLabel('Am', { exact: true }).fill(inDays(3));
	await mama.getByRole('button', { name: 'Eintragen' }).click();
	const exam = mama.getByTestId('work').filter({ hasText: 'Deutsch-Arbeit (Diktat)' });
	await expect(exam.getByTestId('plan').getByRole('listitem')).toHaveCount(3);
	await expect(exam.getByTestId('plan')).toContainText('Schwieriges nochmal üben');
	await axe(mama);

	// Lernschritt von heute abhaken
	await exam.getByRole('button', { name: /heute.*Schwieriges nochmal üben/ }).click();
	await expect(mama.getByRole('status')).toContainText('Lernschritt geschafft!');

	// Am Tablet und per Sprache
	const tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const say = async (text: string) => {
		const r = await tablet.request.post('/kiosk/voice', { data: { text } });
		return (await r.json()) as { say: string; navigate?: string };
	};
	let r = await say('Was hat Ben auf?');
	expect(r.say).toBe('Ben hat auf: Mathe – AH S. 34 bis morgen.');
	expect(r.navigate).toBe('/kiosk/ueben');
	r = await say('Wann ist die nächste Klassenarbeit?');
	expect(r.say).toMatch(
		/^Bens Deutsch-Arbeit \(Diktat\) ist am \w+\. Der Lernschritt für heute ist geschafft\.$/
	);

	await gotoReady(tablet, '/kiosk/ueben');
	const work = tablet.getByTestId('kiosk-work');
	await expect(work).toContainText('Mathe – AH S. 34');
	await expect(work).toContainText('Heute: Schwieriges nochmal üben');
	await axe(tablet);

	r = await say('Ben, Mathe-Hausaufgabe fertig');
	expect(r.say).toBe('Super, Mathe – AH S. 34 ist abgehakt.');
	await expect(work).not.toContainText('Mathe – AH S. 34');
	r = await say('Was hat Ben auf?');
	expect(r.say).toBe('Ben hat gerade keine Hausaufgaben eingetragen.');
	await tablet.close();

	// In der App unter „Zuletzt erledigt“ wieder öffnen
	await gotoReady(mama, '/app/hausaufgaben');
	await mama.getByText('Zuletzt erledigt').click();
	await mama.getByRole('button', { name: 'Mathe – AH S. 34 wieder öffnen' }).click();
	await expect(mama.getByTestId('work').filter({ hasText: 'Mathe – AH S. 34' })).toBeVisible();
});

test('Wochenplan abfotografieren, prüfen und übernehmen', async ({ browser }) => {
	const mock = (await browser.newContext()).request;
	await mock.delete(`${MOCK_URL}/mock/anthropic`);
	await gotoOpen(mama, '/app/settings');
	const section = mama.locator('#verstehen');
	await section.getByTestId('ai-key').fill(ANTHROPIC_KEY);
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(
		mama.getByText('Anthropic-Schlüssel geprüft und gespeichert.', { exact: false })
	).toBeVisible();

	await mock.post(`${MOCK_URL}/mock/anthropic`, {
		data: {
			items: [
				{ kind: 'homework', subject: 'Englisch', title: 'Vokabeln Unit 4', dueOn: inDays(2) },
				{ kind: 'exam', subject: 'Sachunterricht', title: 'Wald', dueOn: inDays(8) },
				{ kind: 'homework', subject: 'Mathe', title: 'AH S. 34', dueOn: inDays(1) },
				{ kind: 'homework', subject: 'Alt', title: 'x', dueOn: inDays(-3) }
			]
		}
	});
	await gotoReady(mama, '/app/hausaufgaben');
	await mama.getByTestId('weekplan-photo').setInputFiles('tests/e2e/fixtures/foto-wald.jpg');
	const proposals = mama.getByTestId('proposal');
	await expect(proposals).toHaveCount(3);
	const asked = (await (await mock.get(`${MOCK_URL}/mock/anthropic`)).json()) as {
		asked: { prompt: string }[];
	};
	expect(asked.asked.at(-1)?.prompt).toContain(`der ${today}`);
	await axe(mama);
	await mama.getByRole('button', { name: 'Ausgewählte übernehmen' }).click();
	// Mathe gab es schon – nicht doppelt
	await expect(mama.getByRole('status')).toContainText('2 Einträge übernommen.');
	await expect(mama.getByTestId('work').filter({ hasText: 'Mathe – AH S. 34' })).toHaveCount(1);
	const sach = mama.getByTestId('work').filter({ hasText: 'Sachunterricht-Arbeit (Wald)' });
	await expect(sach.getByTestId('plan').getByRole('listitem')).toHaveCount(5);
	await expect(
		mama.getByTestId('work').filter({ hasText: 'Englisch – Vokabeln Unit 4' })
	).toBeVisible();
});
