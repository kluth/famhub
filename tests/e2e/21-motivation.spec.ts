import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import postgres from 'postgres';
import { createPushClient } from '../helpers/push-client';
import {
	MOCK_URL,
	TABLET,
	addChild,
	createFamily,
	focusItem,
	newPage,
	pairTablet,
	gotoReady,
	openArea,
	showTile
} from './helpers';

test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.motivation@example.test',
	password: 'motivation-geheim-123',
	family: 'Familie Fleißbiene'
};

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
function plus(n: number) {
	const d = new Date(`${today}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

type Payload = { title: string; body: string; url: string };

let mama: Page;
let papa: Page;
let tablet: Page;
const papaPhone = createPushClient();

async function notice(match: (p: Payload) => boolean): Promise<Payload> {
	let found: Payload | undefined;
	await expect
		.poll(
			async () => {
				const res = await papa.request.get(`${MOCK_URL}/mock/push`);
				const all = ((await res.json()) as { id: string; body: string }[])
					.filter((r) => r.id === 'papa-motivation')
					.map((r) => JSON.parse(papaPhone.decrypt(Buffer.from(r.body, 'base64'))) as Payload);
				return (found = all.find(match)) !== undefined;
			},
			{ timeout: 15_000 }
		)
		.toBe(true);
	return found!;
}

/** Sprachfrage wie aus der Browser-Spracherkennung (Sprache nur dafür kurz eingeschaltet) */
async function say(text: string): Promise<string> {
	await sql`update families set voice_enabled = true where name = ${MAMA.family}`;
	try {
		const res = await tablet.request.post('/kiosk/voice', { data: { text } });
		expect(res.status()).toBe(200);
		return ((await res.json()) as { say: string }).say;
	} finally {
		await sql`update families set voice_enabled = false where name = ${MAMA.family}`;
	}
}

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

async function completeOnTablet(child: string) {
	await gotoReady(tablet, '/kiosk/chores');
	// erst anmelden (Bild antippen), dann abhaken
	await tablet.getByTestId(`member-${child}`).click();
	// Gruß je nach Tageszeit („Guten Morgen, …“ … „Gute Nacht, …“)
	await expect(tablet.getByRole('heading', { name: new RegExp(`, ${child}!$`) })).toBeVisible();
	await tablet
		.getByRole('region', { name: `Aufgaben von ${child}` })
		.getByRole('button', { name: /^Zähne putzen/ })
		.click();
}

test.beforeAll(async ({ browser }) => {
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');
	await addChild(mama, 'Tom');

	await mama.goto('/app/members');
	await mama.getByLabel('Für wen? (optional)').fill('Papa');
	await mama.getByRole('button', { name: 'Einladungslink erstellen' }).click();
	const invite = await mama.getByTestId('invite-url').inputValue();
	papa = await newPage(browser);
	await papa.goto(invite);
	await papa.getByLabel('Dein Name').fill('Papa');
	await papa.getByLabel('E-Mail').fill('papa.motivation@example.test');
	await papa.getByLabel(/^Passwort/).fill('motivation-geheim-456');
	await papa.getByRole('button', { name: /Konto/ }).click();
	await expect(papa).toHaveURL(/\/app$/);
	const sub = await papa.request.post('/app/notifications/subscription', {
		headers: { 'content-type': 'application/json' },
		data: { endpoint: `${MOCK_URL}/mock/push/papa-motivation`, keys: papaPhone.keys }
	});
	expect(sub.ok()).toBe(true);

	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
});

test.afterAll(async () => {
	await sql.end();
});

test('Gewohnheits-Garten: Zähneputzen wächst, blüht nach sechs Wochen und gibt dann keine Punkte', async () => {
	await gotoReady(mama, '/app/chores');
	await mama.getByRole('button', { name: 'Neue Aufgabe' }).click();
	const form = mama.locator('form[action="?/create"]');
	await form.getByRole('button', { name: '🪥 Zähne putzen' }).click();
	await form.getByRole('button', { name: '⭐ 5', exact: true }).click();
	await form.getByTestId('chore-habit').check();
	// „Wer zuerst kommt“ geht nicht als Gewohnheit – das Häkchen verschwindet
	await form.getByText('Wer zuerst kommt').click();
	await expect(form.getByTestId('chore-habit')).toBeHidden();
	await form.getByText('Jeder für sich').click();
	await expect(form.getByTestId('chore-habit')).toBeChecked();
	await form.getByRole('button', { name: 'Aufgabe anlegen' }).click();
	await expect(mama.getByRole('button', { name: 'Neue Aufgabe' })).toBeVisible();

	const garden = mama.getByRole('region', { name: 'Gewohnheits-Garten' });
	await expect(garden.getByTestId('plant')).toHaveCount(2);
	await expect(garden.getByTestId('plant-status').first()).toContainText('frisch gesät · 0 von 36');
	await expect(mama.getByText('🌱 Gewohnheit')).toBeVisible();

	// Fünfeinhalb Wochen geschafft: Lina hat jeden Abend geputzt (rückdatiert)
	const [chore] = await sql<{ id: string; family_id: string }[]>`
		update chores set habit_since = ${plus(-40)}
		where title = 'Zähne putzen' and family_id = (select id from families where name = ${MAMA.family})
		returning id, family_id`;
	const [lina] = await sql<{ id: string }[]>`
		select id from members where family_id = ${chore.family_id} and display_name = 'Lina'`;
	for (let i = -35; i <= -1; i++) {
		const day = plus(i);
		await sql`
			insert into chore_completions (family_id, chore_id, period_key, slot, member_id, done_on, points)
			values (${chore.family_id}, ${chore.id}, ${day}, ${lina.id}, ${lina.id}, ${day}, 0)`;
	}

	// Kiosk: Garten zeigt die fast fertige Pflanze, heute noch zu gießen
	await tablet.goto('/kiosk');
	await openArea(tablet, /Garten/);
	await expect(tablet).toHaveURL(/\/kiosk\/garden$/);
	const linaBed = tablet.getByRole('region', { name: 'Garten von Lina' });
	await expect(
		linaBed.getByRole('img', { name: /hat eine Knospe, 35 von 36, heute noch gießen/ })
	).toBeVisible();
	await expect(tablet.getByTestId('garden-bed')).toHaveCount(2);
	await axe(tablet);

	// Heute zum 36. Mal: die Pflanze blüht – mit Feier, Mitteilung und noch einmal Punkten
	await completeOnTablet('Lina');
	await expect(
		tablet.getByText('Lina, deine Pflanze blüht! „Zähne putzen“ ist jetzt Gewohnheit.')
	).toBeVisible();
	await tablet.getByRole('button', { name: 'Schließen' }).click();
	const bloom = await notice((p) => p.title.includes('Linas „Zähne putzen“ blüht!'));
	expect(bloom.body).toBe('6 Wochen geschafft – das ist jetzt Gewohnheit. Ab sofort ohne Punkte.');
	await expect(tablet.getByTestId('footer-points-Lina')).toHaveText('★ 5');

	// Kachel zeigt jetzt Gewohnheit statt Punkten
	await expect(
		tablet
			.getByRole('region', { name: 'Aufgaben von Lina' })
			.getByRole('button', { name: /^Zähne putzen, Gewohnheit, erledigt von Lina$/ })
	).toBeVisible();
	await expect(
		tablet
			.getByRole('region', { name: 'Aufgaben von Tom' })
			.getByRole('button', { name: /^Zähne putzen, 5 Punkte$/ })
	).toBeVisible();

	await tablet.goto('/kiosk/garden');
	await expect(linaBed.getByTestId('garden-plant')).toContainText('blüht! 🎉');

	// App: Garten zeigt die Blüte, „Neu pflanzen“ setzt nur Lina zurück
	await mama.goto('/app/chores');
	const linaPlant = garden.getByTestId('plant').filter({ hasText: 'Lina' });
	await expect(linaPlant.getByTestId('plant-status')).toContainText('blüht – Gewohnheit geschafft');
	await linaPlant.getByRole('button', { name: 'Neu pflanzen' }).click();
	await expect(linaPlant.getByTestId('plant-status')).toContainText('keimt · 1 von 36');
	await expect(
		garden.getByTestId('plant').filter({ hasText: 'Tom' }).getByTestId('plant-status')
	).toContainText('frisch gesät · 0 von 36');
	await axe(mama);
});

test('Familien-Glas: gemeinsames Ziel, Bonus, voll mit Feier und Mitteilung', async () => {
	await mama.goto('/app/chores/rewards');
	const jar = mama.getByRole('region', { name: 'Familien-Glas' });
	await jar.getByLabel('Wofür sammelt ihr?').fill('Pizzaabend');
	await jar.getByLabel('Ziel (Punkte)').fill('20');
	await jar.getByRole('button', { name: 'Glas aufstellen' }).click();
	await expect(jar.getByTestId('jar-text')).toHaveText('0 / 20 · noch 20 Punkte');

	await jar.getByRole('button', { name: '+10' }).click();
	await expect(jar.getByTestId('jar-text')).toHaveText('10 / 20 · noch 10 Punkte');
	await jar.getByRole('button', { name: '+5', exact: true }).click();
	await expect(jar.getByTestId('jar-text')).toHaveText('15 / 20 · noch 5 Punkte');

	await tablet.goto('/kiosk/rewards');
	await expect(tablet.getByRole('img', { name: 'Familien-Glas: 15 von 20 Punkten' })).toBeVisible();
	expect(await say('Wie voll ist das Glas?')).toBe(
		'Im Familien-Glas sind 15 von 20 Punkten. Noch 5 bis Pizzaabend.'
	);

	// Toms Zähneputzen (5 Punkte) füllt das Glas
	await completeOnTablet('Tom');
	await expect(
		tablet.getByText('Das Familien-Glas ist voll! Ihr habt es geschafft!')
	).toBeVisible();
	await tablet.getByRole('button', { name: 'Schließen' }).click();
	const full = await notice((p) => p.title === '🍕 Das Familien-Glas ist voll!');
	expect(full.body).toBe('Ihr habt es zusammen geschafft: Pizzaabend. Viel Spaß!');
	expect(full.url).toBe('/app/chores/rewards');
	await expect(tablet.getByTestId('footer-points-Tom')).toHaveText('★ 5');

	await tablet.goto('/kiosk');
	await expect(focusItem(tablet, 'jar')).toContainText('Familien-Glas voll!');
	await expect(focusItem(tablet, 'jar')).toContainText('Pizzaabend');

	// Eingelöst: neues Glas, das alte steht in der Liste
	await mama.reload();
	await expect(jar.getByTestId('jar-text')).toHaveText('20 / 20 · Voll!');
	await jar.getByRole('button', { name: 'Eingelöst – neues Glas beginnen' }).click();
	await expect(jar.getByRole('button', { name: 'Glas aufstellen' })).toBeVisible();
	await jar.getByText('Frühere Gläser (1)').click();
	await expect(jar.getByTestId('past-jar')).toContainText('Pizzaabend');
	await expect(jar.getByTestId('past-jar')).toContainText('20 / 20 ✓');
	expect(await say('Wie voll ist das Familienglas?')).toContain('Gerade steht kein Familien-Glas');
	await axe(mama);
});

test('Wer ist dran: Reihenfolge anlegen, am Tablet weiterreichen und zurücknehmen', async () => {
	await mama.goto('/app/more');
	await mama.getByRole('link', { name: /^Wer ist dran\?/ }).click();
	await expect(mama).toHaveURL(/\/app\/turns$/);
	await expect(mama.getByText('Noch keine Reihenfolge angelegt.')).toBeVisible();

	await mama.getByRole('button', { name: 'Neue Reihenfolge' }).click();
	await mama.getByRole('button', { name: '🚗 Vorne sitzen' }).click();
	await expect(mama.getByLabel('Wobei?')).toHaveValue('Vorne sitzen');
	// Vorausgewählt sind die Kinder; Tom nach vorn
	await mama.getByRole('button', { name: 'Tom nach vorn' }).click();
	await mama.getByRole('button', { name: 'Anlegen' }).click();
	await expect(mama.getByTestId('turn-card')).toHaveCount(1);
	await expect(mama.getByTestId('turn-who')).toContainText('Tom ist dran');
	await expect(mama.getByTestId('turn-who')).toContainText('danach Lina');
	await axe(mama);

	// Kiosk-Startseite: Tom ist dran → weiter → Lina
	await tablet.goto('/kiosk');
	const signOut = tablet.getByRole('button', { name: 'Abmelden' });
	if (await signOut.isVisible()) await signOut.click();
	await expect(signOut).toBeHidden();
	const turns = await showTile(tablet, tablet.getByTestId('turns'));
	await expect(turns.getByTestId('turn-current')).toHaveText('Tom');
	// Weiterreichen nur nach Anmeldung – und nicht durch die Geschwister
	await turns.getByRole('button', { name: 'Vorne sitzen: weiter zu Lina' }).click();
	await expect(tablet.getByText('Tom, tippe unten auf dein Bild 👇')).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	await expect(tablet.getByText(/Weiterreichen darf nur, wer gerade dran ist/)).toBeVisible();
	await expect(turns.getByTestId('turn-current')).toHaveText('Tom');
	await tablet.getByTestId('member-Tom').click();
	await expect(tablet.getByTestId('member-Tom')).toHaveAttribute('aria-pressed', 'true');
	await turns.getByRole('button', { name: 'Vorne sitzen: weiter zu Lina' }).click();
	await expect(turns.getByTestId('turn-current')).toHaveText('Lina');
	await expect(mama.getByTestId('turn-who')).toContainText('Lina ist dran', { timeout: 10_000 });

	// Zweimal schnell getippt (veralteter Stand) zählt nur einmal
	const id = await turns.locator('input[name="id"]').first().inputValue();
	const stale = await tablet.request.post('/kiosk?/turn', {
		form: { id, expect: 'ffffffff-ffff-4fff-8fff-ffffffffffff' },
		headers: {
			origin: `http://localhost:${process.env.E2E_PORT ?? 4174}`,
			'x-sveltekit-action': 'true'
		}
	});
	expect(stale.ok()).toBe(true);
	await tablet.reload();
	await showTile(tablet, turns);
	await expect(turns.getByTestId('turn-current')).toHaveText('Lina');

	// Versehen: Tom nimmt es zurück
	await tablet.getByTestId('member-Tom').click();
	await turns.getByRole('button', { name: 'Vorne sitzen: zurücknehmen' }).click();
	await expect(turns.getByTestId('turn-current')).toHaveText('Tom');
	await axe(tablet);
	await tablet.getByRole('button', { name: /Abmelden/ }).click();

	expect(await say('Wer darf heute vorne sitzen?')).toBe(
		'Bei „Vorne sitzen“ ist Tom dran, danach Lina.'
	);

	// In der App: jemand anderes einsetzen und Reihenfolge löschen
	await mama.reload();
	await mama.getByText('Ändern', { exact: true }).click();
	await mama.getByLabel('Jetzt dran').selectOption({ label: 'Lina' });
	await mama.getByRole('button', { name: 'Setzen' }).click();
	await expect(mama.getByTestId('turn-who')).toContainText('Lina ist dran');

	// Übersicht der App: wer dran ist, weiterreichen geht auch hier
	await gotoReady(mama, '/app');
	const overview = mama.getByTestId('app-turns');
	await expect(overview.getByTestId('app-turn')).toHaveCount(1);
	await expect(overview.getByTestId('app-turn-current')).toHaveText('Lina');
	await expect(overview).toContainText('danach Tom');
	await overview.getByRole('button', { name: 'Vorne sitzen: weiter zu Tom' }).click();
	await expect(overview.getByTestId('app-turn-current')).toHaveText('Tom');
	// Nach dem Abmelden steht das Tablet wieder auf der ersten Kachelseite
	await expect(async () => {
		await showTile(tablet, tablet.getByTestId('turns'));
		await expect(tablet.getByTestId('turns').getByTestId('turn-current')).toHaveText('Tom', {
			timeout: 1000
		});
	}).toPass({ timeout: 15_000 });
	await overview.getByRole('link', { name: 'Alle' }).click();
	await expect(mama).toHaveURL(/\/app\/turns$/);

	await mama.getByText('Ändern', { exact: true }).click();
	mama.once('dialog', (d) => void d.accept());
	await mama.getByRole('button', { name: 'Löschen' }).click();
	await expect(mama.getByText('Noch keine Reihenfolge angelegt.')).toBeVisible();
	await tablet.reload();
	await expect(tablet.getByTestId('turns')).toHaveCount(0);
	await mama.goto('/app');
	await expect(mama.getByTestId('app-turns')).toContainText('Noch keine Reihenfolge');
});
