import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import postgres from 'postgres';
import { ANTHROPIC_KEY } from './mock-anthropic.mjs';
import {
	createFamily,
	gotoOpen,
	gotoReady,
	MOCK_URL,
	newPage,
	pairTablet,
	TABLET
} from './helpers';

/**
 * Anschaffungen: bis zu drei Modelle je Komponente mit Preisen von der Produktseite und aus
 * Prospekten, Pakete (NAS + Festplatten), Zweck und Amortisation (Faustregel und KI),
 * KI-Preissuche, Recherche der Vertragspreise, per Sprache und „Gekauft“ in die Geräte-Akte.
 */
test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.anschaffung@example.test',
	password: 'anschaffung-126-kaufen',
	family: 'Familie Anschaffung'
};

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let papa: Page;
let familyId: string;
let googleId: string;

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

async function shop(slug: string, price: number | null, kind = 'ld') {
	const res = await papa.request.post(`${MOCK_URL}/mock/shop`, { data: { slug, price, kind } });
	expect(res.ok()).toBe(true);
}

const card = (name: string) =>
	papa.getByTestId('acquisition').filter({ has: papa.getByRole('heading', { name, exact: true }) });
const model = (c: Locator, name: string) => c.getByTestId('acq-model').filter({ hasText: name });

async function addModel(c: Locator, name: string, url?: string, price?: string) {
	const add = c.getByTestId('acq-model-add').last();
	if (!(await add.evaluate((d) => (d as HTMLDetailsElement).open))) {
		await add.locator('summary').click();
	}
	await add.getByLabel('Modell', { exact: true }).fill(name);
	if (url) await add.getByLabel('Link zur Produktseite').fill(url);
	if (price) await add.getByLabel('Preis (€, optional)').fill(price);
	await add.getByRole('button', { name: 'Modell speichern' }).click();
	await expect(papa.getByText('Modell hinzugefügt')).toBeVisible();
	await expect(model(c, name)).toBeVisible();
}

async function checkPrices(c: Locator) {
	await c.getByTestId('acq-check').click();
	await expect(papa.getByText('Preise geprüft.')).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
	papa = await createFamily(browser, PAPA);
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	familyId = fam.id;
	await sql`update families set offers_zip = '50667' where id = ${familyId}`;
	const [g] = await sql<{ id: string }[]>`
		insert into contracts (family_id, name, kind, amount_cents, every_months)
		values (${familyId}, 'Google One 2 TB', 'subscription', 999, 1) returning id`;
	googleId = g.id;
	await sql`insert into contracts (family_id, name, kind, amount_cents, every_months)
		values (${familyId}, 'Dropbox Plus', 'subscription', 1199, 1)`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Waschmaschine: drei Modelle, Preise von Shopseite und Prospekt, Preisalarm, Auswahl', async () => {
	await shop('bosch-wgg', 549);
	await shop('miele-wwd', 899, 'meta');
	await shop('aeg-l7', null, 'blocked');

	// Über „Mehr“ erreichbar
	await gotoReady(papa, '/app/more');
	await papa.getByRole('link', { name: 'Anschaffungen' }).click();
	await expect(papa).toHaveURL(/\/app\/anschaffungen$/);
	await expect(papa.getByTestId('acq-empty')).toBeVisible();

	await papa.getByTestId('acq-new').click();
	const sheet = papa.getByTestId('acq-create-sheet');
	await sheet.getByLabel('Was wollt ihr anschaffen?').fill('Waschmaschine');
	await sheet.getByLabel('Wofür? (optional)').fill('Die alte ist kaputt');
	await sheet.getByTestId('acq-add').click();
	await expect(papa.getByText('Anschaffung angelegt.')).toBeVisible();

	const w = card('Waschmaschine');
	await expect(w.getByText('Die alte ist kaputt')).toBeVisible();
	await addModel(w, 'Bosch WGG14400', `${MOCK_URL}/shop/bosch-wgg`);
	await addModel(w, 'Miele WWD 120', `${MOCK_URL}/shop/miele-wwd`);
	await addModel(w, 'AEG L7FE', `${MOCK_URL}/shop/aeg-l7`, '699');
	// Mehr als drei Modelle je Komponente gibt es nicht
	await expect(w.getByTestId('acq-model-add')).toHaveCount(0);

	await checkPrices(w);
	// Prospekt (479 €) schlägt die Shopseite (549 €)
	const bosch = model(w, 'Bosch WGG14400');
	await expect(bosch.getByTestId('acq-price')).toHaveText('479,00 €');
	await expect(bosch).toContainText('Prospekt · MediaMarkt');
	await expect(bosch).toContainText('MediaMarkt: 479,00 € statt 649,00 €');
	await expect(bosch).toContainText('günstigstes');
	const miele = model(w, 'Miele WWD 120');
	await expect(miele.getByTestId('acq-price')).toHaveText('899,00 €');
	await expect(miele).toContainText('Shopseite · localhost');
	const aeg = model(w, 'AEG L7FE');
	await expect(aeg.getByTestId('acq-price')).toHaveText('699,00 €');
	await expect(aeg).toContainText('von Hand');
	await expect(aeg).toContainText('Manche Shops lassen FamHub nicht hinein');
	await expect(w.getByTestId('acq-part-offers')).toContainText(
		'Bosch Waschmaschine WAN28K40 bei Saturn für 399,00 €'
	);
	await expect(w.locator('summary').first()).toContainText('479,00 €');

	// Preisalarm: unter 850 € melden – der Preis fällt, danach steigt er wieder
	await miele.getByTestId('acq-model-edit').locator('summary').click();
	await miele.getByLabel('Melden unter (€)').fill('850');
	await miele.getByRole('button', { name: 'Speichern' }).click();
	await expect(papa.getByText('Modell gespeichert.')).toBeVisible();
	await expect(miele).toContainText('Meldung unter 850,00 €');
	await shop('miele-wwd', 829, 'meta');
	await checkPrices(w);
	await expect(miele.getByTestId('acq-price')).toHaveText('829,00 €');
	await shop('miele-wwd', 899, 'meta');
	await checkPrices(w);
	await expect(miele).toContainText('Tiefstpreis 829,00 €');

	// Entscheidung: die Miele – sie zählt dann für den Preis
	await miele.getByRole('button', { name: 'Dieses nehmen: Miele WWD 120' }).click();
	await expect(miele).toContainText('✓ gewählt');
	await expect(w.locator('summary').first()).toContainText('899,00 €');
	await axe(papa);
});

test('NAS-Paket mit Festplatten: Summe, Faustregel ohne KI, Amortisation', async () => {
	await shop('ironwolf', 200, 'meta');
	// Über das „＋“: ?neu=anschaffung öffnet das Fenster
	await gotoReady(papa, '/app/anschaffungen?neu=anschaffung');
	const sheet = papa.getByTestId('acq-create-sheet');
	await sheet.getByLabel('Was wollt ihr anschaffen?').fill('NAS');
	await sheet.getByTestId('acq-add').click();
	await expect(papa.getByText('Anschaffung angelegt.')).toBeVisible();

	const nas = card('NAS');
	await nas.locator('summary').first().click();
	await addModel(nas, 'Synology DS923+', undefined, '600');
	const part = nas.getByTestId('acq-part-add');
	await part.locator('summary').click();
	await part.getByLabel('Komponente').fill('Festplatte');
	await part.getByLabel('Stück').fill('4');
	await part.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(papa.getByText('Komponente hinzugefügt.')).toBeVisible();
	await expect(nas.getByRole('heading', { name: '4× Festplatte' })).toBeVisible();
	await addModel(nas, 'IronWolf 8TB', `${MOCK_URL}/shop/ironwolf`);
	await checkPrices(nas);
	await expect(model(nas, 'IronWolf 8TB').getByTestId('acq-price')).toHaveText('200,00 €');
	await expect(nas.locator('summary').first()).toContainText('1.400,00 €');

	// Ohne KI: Faustregel erkennt den Cloud-Ersatz und die passenden Verträge
	await nas.getByTestId('acq-purpose').click();
	await expect(papa.getByText('Nach Faustregeln eingeschätzt.')).toBeVisible();
	await expect(
		nas.getByText('Fotos, Dateien und Sicherungen zu Hause speichern statt in der Cloud')
	).toBeVisible();
	await expect(nas.getByTestId('acq-saving')).toHaveCount(2);
	await expect(
		nas.getByTestId('acq-saving').filter({ hasText: 'Google One 2 TB fällt weg' })
	).toContainText('9,99 €/Monat');
	await expect(
		nas.getByTestId('acq-saving').filter({ hasText: 'Dropbox Plus fällt weg' })
	).toContainText('Faustregel · aus den Verträgen');

	// Laufende Kosten (Strom): 21,98 € − 6,50 € = 15,48 € im Monat → 91 Monate
	const edit = nas.locator('details[data-fold]').filter({ hasText: 'Laufende Kosten (€/Monat)' });
	await edit.locator('summary').click();
	await edit.getByLabel('Laufende Kosten (€/Monat)').fill('6,50');
	await edit.getByRole('button', { name: 'Speichern' }).click();
	await expect(papa.getByText('Gespeichert.')).toBeVisible();
	await expect(nas.getByTestId('acq-amort-text')).toContainText(
		'Spart netto 15,48 € im Monat – bei 1.400,00 € bezahlt sich der Kauf nach etwa 7 Jahren und 7 Monaten.'
	);

	// Von Hand dazu: externe Festplatten fallen weg → 20,48 € → 69 Monate
	const saving = nas.locator('details[data-fold]').filter({ hasText: 'Was fällt weg?' });
	await saving.locator('summary').click();
	await saving.getByLabel('Was fällt weg?').fill('Externe Festplatten');
	await saving.getByLabel('€ im Monat').fill('5');
	await saving.getByRole('button', { name: 'Eintragen' }).click();
	await expect(nas.getByTestId('acq-amort-text')).toContainText('nach etwa 5 Jahren und 9 Monaten');
	await nas.getByRole('button', { name: 'Einsparung entfernen: Externe Festplatten' }).click();
	await expect(nas.getByTestId('acq-saving')).toHaveCount(2);
});

test('Mit KI: Zweck und Einsparung erkennen, Preise im Netz suchen', async () => {
	await gotoOpen(papa, '/app/settings');
	const section = papa.locator('#verstehen');
	await section.getByTestId('ai-key').fill(ANTHROPIC_KEY);
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(papa.getByText('Anthropic-Schlüssel geprüft und gespeichert.')).toBeVisible();

	await papa.request.delete(`${MOCK_URL}/mock/anthropic`);
	await papa.request.post(`${MOCK_URL}/mock/anthropic`, {
		data: {
			purposes: ['Fotos zu Hause statt in der Cloud'],
			savings: [
				{ label: 'Google One fällt weg', monthly_euro: 3, contract_id: googleId },
				{ label: 'Weniger Strom als der alte PC', monthly_euro: 2, contract_id: null },
				{ label: 'Erfundener Vertrag', monthly_euro: 50, contract_id: 'gibt-es-nicht' }
			],
			running_monthly_euro: 7,
			note: 'Ein NAS mit vier Platten braucht etwa 30 Watt.'
		}
	});
	await gotoReady(papa, '/app/anschaffungen');
	const nas = card('NAS');
	if (!(await nas.evaluate((d) => (d as HTMLDetailsElement).open))) {
		await nas.locator('summary').first().click();
	}
	await nas.getByTestId('acq-purpose').click();
	await expect(papa.getByText('Die KI hat den Zweck erkannt.')).toBeVisible();
	await expect(nas.getByText('Fotos zu Hause statt in der Cloud')).toBeVisible();
	await expect(nas.getByTestId('acq-ai-note')).toHaveText(
		'Ein NAS mit vier Platten braucht etwa 30 Watt.'
	);
	const savings = nas.getByTestId('acq-saving');
	// Der erfundene Vertrag zählt nicht
	await expect(savings).toHaveCount(2);
	// Vertrag mit seinem echten Betrag, nicht dem der KI
	await expect(savings.nth(0)).toContainText('Google One fällt weg');
	await expect(savings.nth(0)).toContainText('9,99 €/Monat');
	await expect(savings.nth(0)).toContainText('KI · aus den Verträgen');
	await expect(nas).toContainText('Laufende Kosten: 7,00 €/Monat');
	const asked = (await (await papa.request.get(`${MOCK_URL}/mock/anthropic`)).json()) as {
		asked: { prompt: string; format: string }[];
	};
	expect(asked.asked.at(-1)?.format).toBe('json_schema');
	expect(asked.asked.at(-1)?.prompt).toContain(`${googleId} · Google One 2 TB · 9.99`);
	expect(asked.asked.at(-1)?.prompt).toContain('4× Festplatte (Modelle: IronWolf 8TB)');

	// Preissuche im Netz (läuft im Hintergrund)
	const [syn] = await sql<{ id: string }[]>`
		select id from acquisition_models where family_id = ${familyId} and name = 'Synology DS923+'`;
	await papa.request.post(`${MOCK_URL}/mock/anthropic`, {
		data: {
			text: `Gefunden. {"prices":[{"id":"${syn.id}","euro":579,"shop":"Alternate","url":"https://www.alternate.de/synology"}]}`
		}
	});
	await nas.getByTestId('acq-search').click();
	await expect(papa.getByText('Die KI sucht Preise im Netz')).toBeVisible();
	await expect(async () => {
		await gotoReady(papa, '/app/anschaffungen');
		const c = card('NAS');
		await expect(model(c, 'Synology DS923+').getByTestId('acq-price')).toHaveText('579,00 €', {
			timeout: 1000
		});
	}).toPass({ timeout: 20_000 });
	const c = card('NAS');
	if (!(await c.evaluate((d) => (d as HTMLDetailsElement).open))) {
		await c.locator('summary').first().click();
	}
	await expect(model(c, 'Synology DS923+')).toContainText('KI-Suche · Alternate');
	await expect(c.getByTestId('acq-ai-note')).toHaveText(
		'KI-Preissuche: 1 von 2 Modellen gefunden.'
	);
	const [row] = await sql<{ url: string | null }[]>`
		select url from acquisition_models where id = ${syn.id}`;
	expect(row.url).toBe('https://www.alternate.de/synology');
});

test('Per Sprache: Preis abfragen, neue Anschaffung', async ({ browser }) => {
	const tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet);
	await sql`update families set voice_enabled = true where id = ${familyId}`;
	const say = async (text: string) => {
		const res = await tablet.request.post('/kiosk/voice', { data: { text } });
		expect(res.ok()).toBe(true);
		return ((await res.json()) as { say: string }).say;
	};
	expect(await say('Was kostet die Waschmaschine gerade?')).toContain('Mama oder Papa');
	const [p] = await sql<{ id: string }[]>`
		select id from members where family_id = ${familyId} and display_name = 'Papa'`;
	await sql`update devices set active_member_id = ${p.id}, active_member_via = 'pin',
		active_member_expires_at = now() + interval '5 minutes' where family_id = ${familyId}`;
	expect(await say('Was kostet die Waschmaschine gerade?')).toBe(
		'Waschmaschine: gewählt Miele WWD 120 für 899 Euro bei localhost.'
	);
	expect(await say('Wie teuer ist das NAS gerade?')).toMatch(
		/^NAS kostet zusammen 1\.379 Euro\. Das rechnet sich nach etwa/
	);
	expect(await say('Neue Anschaffung Trockner')).toContain('Trockner steht bei den Anschaffungen');
	const [t] = await sql<{ n: number }[]>`
		select count(*)::int as n from acquisitions where family_id = ${familyId} and name = 'Trockner'`;
	expect(t.n).toBe(1);
	await tablet.close();
});

test('Verträge: KI recherchiert aktuelle Preise, Übernehmen auf Knopfdruck', async () => {
	await papa.request.post(`${MOCK_URL}/mock/anthropic`, {
		data: {
			text: `{"results":[{"id":"${googleId}","euro":10.99,"note":"Preiserhöhung seit Januar","url":"https://one.google.com/about/plans"}]}`
		}
	});
	await gotoReady(papa, '/app/vertraege');
	await papa.getByTestId('contracts-research').click();
	await expect(papa.getByText('Die KI recherchiert')).toBeVisible();
	const google = papa.getByTestId('contract').filter({ hasText: 'Google One 2 TB' });
	await expect(async () => {
		await gotoReady(papa, '/app/vertraege');
		await expect(google.getByTestId('contract-research')).toContainText('10,99 €', {
			timeout: 1000
		});
	}).toPass({ timeout: 20_000 });
	await expect(google.getByTestId('contract-research')).toContainText('Preiserhöhung seit Januar');
	await expect(
		papa
			.getByTestId('contract')
			.filter({ hasText: 'Dropbox Plus' })
			.getByTestId('contract-research')
	).toHaveCount(0);
	await google.getByRole('button', { name: 'Übernehmen: 10,99 € für Google One 2 TB' }).click();
	await expect(papa.getByText('Neuer Beitrag übernommen.')).toBeVisible();
	await expect(papa.getByTestId('contracts-total')).toContainText('22,98 €');
	await expect(google.getByRole('button', { name: /Übernehmen/ })).toHaveCount(0);
	await expect(google.getByTestId('contract-research')).toContainText('wie gezahlt');
	await axe(papa);
});

test('Gekauft: in die Geräte-Akte, wieder öffnen', async () => {
	await gotoReady(papa, '/app/anschaffungen');
	const w = card('Waschmaschine');
	if (!(await w.evaluate((d) => (d as HTMLDetailsElement).open))) {
		await w.locator('summary').first().click();
	}
	const bought = w.getByTestId('acq-bought');
	await bought.locator('summary').click();
	await bought.getByLabel('Bezahlt (€)').fill('879');
	await bought.getByRole('button', { name: 'Als gekauft vermerken' }).click();
	await expect(papa.getByText('Als gekauft vermerkt.')).toBeVisible();
	await expect(card('Waschmaschine')).toHaveCount(0);
	const list = papa.getByTestId('acq-bought-list');
	await list.locator('summary').click();
	await expect(list).toContainText('Waschmaschine');
	await expect(list).toContainText('879,00 €');
	const [a] = await sql<{ model: string | null; note: string | null }[]>`
		select model, note from appliances where family_id = ${familyId} and name = 'Waschmaschine'`;
	expect(a).toEqual({ model: 'Miele WWD 120', note: 'Aus den Anschaffungen: Waschmaschine' });

	await list.getByRole('button', { name: 'Wieder öffnen: Waschmaschine' }).click();
	await expect(papa.getByText('Wieder offen.')).toBeVisible();
	await expect(card('Waschmaschine')).toHaveCount(1);
});
