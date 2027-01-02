import { expect, test, type Page } from '@playwright/test';
import {
	MOCK_URL,
	TABLET,
	addChild,
	createFamily,
	newPage,
	pairTablet,
	voiceReady,
	gotoOpen
} from './helpers';
import { ANTHROPIC_KEY } from './mock-anthropic.mjs';

test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.verstehen@example.test',
	password: 'versteh-mich-123',
	family: 'Familie Kontext'
};

type Reply = {
	transcript: string;
	say: string;
	understood: boolean;
	pending?: unknown;
	followUp?: boolean;
	silent?: boolean;
};
type Asked = {
	model: string;
	effort: string;
	format: string;
	fallbacks: unknown;
	beta: string;
	prompt: string;
};

let parent: Page;
let tablet: Page;

async function say(text: string, followUp = false): Promise<Reply> {
	const res = await tablet.request.post('/kiosk/voice', { data: { text, followUp } });
	expect(res.status()).toBe(200);
	return (await res.json()) as Reply;
}

/** Was Claude als Nächstes „antwortet“ */
async function claudeSays(answer: Record<string, unknown>) {
	await tablet.request.post(`${MOCK_URL}/mock/anthropic`, {
		data: {
			speaker: null,
			member: null,
			day: null,
			page: null,
			meal_slot: null,
			waste_type: null,
			countdown: null,
			countdown_ref: null,
			chore_ids: [],
			items: [],
			list_id: null,
			...answer
		}
	});
}

async function asked(): Promise<Asked[]> {
	const res = await tablet.request.get(`${MOCK_URL}/mock/anthropic`);
	return ((await res.json()) as { asked: Asked[] }).asked;
}

async function saveUnderstanding(opts: { key?: string; model?: string; followUp?: boolean }) {
	await gotoOpen(parent, '/app/settings');
	const section = parent.locator('#verstehen');
	if (opts.key !== undefined) await section.getByTestId('ai-key').fill(opts.key);
	if (opts.model) await section.getByTestId('ai-model').selectOption(opts.model);
	if (opts.followUp === false) await section.getByTestId('voice-follow-up').uncheck();
	if (opts.followUp === true) await section.getByTestId('voice-follow-up').check();
	await section.getByRole('button', { name: 'Speichern' }).click();
}

test.beforeAll(async ({ browser }) => {
	await (await browser.newContext()).request.delete(`${MOCK_URL}/mock/anthropic`);
	parent = await createFamily(browser, PAPA);
	await addChild(parent, 'Mila');
	tablet = await newPage(browser, TABLET);
	await pairTablet(parent, tablet);
	await gotoOpen(parent, '/app/settings');
	const box = parent.getByTestId('voice-enabled');
	await box.check();
	await box.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Sprachsteuerung eingeschaltet.', { exact: false })).toBeVisible();
});

test('Nachfragen ohne KI: „Und morgen?“, „Und Brot“, „Wie bitte?“', async () => {
	const meal = await say('Was gibt es heute zu essen?');
	expect(meal.say).toBe('Für heute ist kein Essen mehr geplant.');
	expect(meal.followUp).toBe(true);
	expect((await say('Und morgen?')).say).toBe('Für morgen ist noch nichts geplant.');
	expect((await say('Und abends?')).say).toBe('Für morgen Abend ist noch nichts geplant.');

	expect((await say('Schreib Milch auf die Einkaufsliste')).say).toContain(
		'Milch steht jetzt auf der Liste'
	);
	expect((await say('Und Brot')).say).toContain('Brot steht jetzt auf der Liste');
	// Nachhören: Zustimmung davor und mitgehörtes Ende der eigenen Antwort stören nicht
	const pasta = await say('Hallo Tablet! Wir brauchen Nudeln');
	expect(pasta.say).toContain('Nudeln steht jetzt auf der Liste');
	const tail = pasta.say.split(' ').slice(-3).join(' ');
	expect((await say(`${tail} Und Toast.`, true)).say).toContain('Toast steht jetzt auf der Liste');
	expect((await say('Ja, und Käse.', true)).say).toContain('Käse steht jetzt auf der Liste');
	expect((await say('Wir haben keine Butter mehr')).say).toContain('Butter steht jetzt');
	expect((await say('Wie bitte?')).say).toContain('Butter steht jetzt');

	// Danke beendet das Gespräch – kein Nachhören
	const thanks = await say('Danke');
	expect(thanks.say).toBe('Gern geschehen!');
	expect(thanks.followUp).toBe(false);
});

test('Am Tablet: nach der Antwort kurz weiter zuhören, dann still schließen', async () => {
	await voiceReady(tablet);
	const spoken = async () =>
		(
			(await (await tablet.request.get(`${MOCK_URL}/mock/tts`)).json()) as {
				spoken: { text: string }[];
			}
		).spoken.map((s) => s.text);
	const before = (await spoken()).length;
	await tablet.evaluate(async () => {
		const voice = (window as unknown as { famhubVoice: { sendText(t: string): Promise<void> } })
			.famhubVoice;
		await voice.sendText('Was gibt es heute zu essen?');
	});
	await expect(tablet.getByTestId('voice-reply')).toContainText('kein Essen mehr geplant');
	// Hört ohne Aktivierungswort weiter zu …
	await expect(tablet.getByTestId('voice-mic')).toHaveAttribute('data-status', 'recording');
	expect(
		await tablet.evaluate(
			() => (window as unknown as { famhubVoice: { followUp: boolean } }).famhubVoice.followUp
		)
	).toBe(true);
	// … und schließt ohne „Ich habe nichts gehört“
	await expect(tablet.getByTestId('voice-overlay')).toBeHidden({ timeout: 12_000 });
	expect((await spoken()).slice(before)).not.toContain('Ich habe nichts gehört.');
});

test('Beim Nachhören bleibt das Tablet bei Geräuschen still', async () => {
	const noise = await say('Der Fernseher ist so laut heute Abend im Wohnzimmer', true);
	expect(noise).toMatchObject({ say: '', silent: true, understood: false });
	expect((await say('', true)).silent).toBe(true);
	// Ohne Nachhören gibt es wie bisher eine Antwort
	expect((await say('Der Fernseher ist so laut heute Abend im Wohnzimmer')).understood).toBe(false);

	await saveUnderstanding({ followUp: false });
	await expect(parent.getByText('Gespeichert.', { exact: true })).toBeVisible();
	expect((await say('Wie spät ist es?')).followUp).toBe(false);
	await saveUnderstanding({ followUp: true });
	await expect(parent.getByText('Gespeichert.', { exact: true })).toBeVisible();
});

test('Eltern tragen einen Anthropic-Schlüssel ein – falsche werden abgelehnt', async () => {
	await gotoOpen(parent, '/app/settings');
	await expect(parent.getByTestId('ai-status')).toContainText('Kein Schlüssel');
	await saveUnderstanding({ key: 'sk-ant-falsch-0000000000000000' });
	await expect(parent.getByText('Anthropic nimmt diesen Schlüssel nicht an.')).toBeVisible();
	await saveUnderstanding({ key: 'zu-kurz' });
	await expect(parent.getByText('Der API-Schlüssel sieht nicht vollständig aus.')).toBeVisible();

	await saveUnderstanding({ key: ANTHROPIC_KEY, model: 'claude-haiku-5-5' });
	await expect(
		parent.getByText('Anthropic-Schlüssel geprüft und gespeichert.', { exact: false })
	).toBeVisible();
	await expect(parent.getByTestId('ai-key')).toHaveValue('');
	await parent.reload();
	await expect(parent.getByTestId('ai-status')).toContainText('Claude ist eingerichtet.');
	await expect(parent.getByTestId('ai-model')).toHaveValue('claude-haiku-5-5');
	// Der Schlüssel steht nirgends auf der Seite
	expect(await parent.content()).not.toContain(ANTHROPIC_KEY);
});

test('Mit Claude: freie Sätze verstehen, Antworten prüfen, bei Fehlern Regeln', async () => {
	await claudeSays({ intent: 'shopping.add', items: ['Kaffee', '2 Gurken'] });
	const shop = await say('Kaffee ist leider alle und Gurken brauchen wir auch noch, so zwei Stück');
	expect(shop.say).toContain('Kaffee und Gurken stehen jetzt auf der Liste');

	let log = await asked();
	let last = log.at(-1)!;
	expect(last.model).toBe('claude-haiku-5-5');
	expect(last.effort).toBe('low');
	expect(last.format).toBe('json_schema');
	expect(last.fallbacks).toBeUndefined();
	expect(last.prompt).toContain('"name":"Mila","rolle":"Kind"');
	expect(last.prompt).toContain('Erkannter Satz: "Kaffee ist leider alle');

	// Verlauf geht mit: Nachfrage mit Kontext
	await claudeSays({ intent: 'meal', day: 1, meal_slot: 'dinner' });
	expect((await say('Hab Hunger, was gibt’s morgen Abend so?')).say).toBe(
		'Für morgen Abend ist noch nichts geplant.'
	);
	last = (await asked()).at(-1)!;
	expect(last.prompt).toContain('Person: Kaffee ist leider alle');
	expect(last.prompt).toContain('Tablet: Okay. Kaffee und Gurken');

	// Unbekannte Aufgabe von Claude → Rückfrage statt falscher Aktion
	await claudeSays({ intent: 'chores.done', speaker: 'unbekannt', chore_ids: ['erfunden'] });
	expect((await say('Bin fertig mit dem Dings')).say).toBe(
		'Ich habe keine passende Aufgabe gefunden.'
	);

	// Claude fällt aus → die Regeln verstehen trotzdem
	await tablet.request.post(`${MOCK_URL}/mock/anthropic`, { data: { status: 500 } });
	expect((await say('Was gibt es heute zu essen?')).say).toBe(
		'Für heute ist kein Essen mehr geplant.'
	);
	// Abgelehnt oder Schema verfehlt → ebenfalls Regeln
	await claudeSays({ intent: 'help', stop_reason: 'schema_enforcement_failed' });
	expect((await say('Was gibt es morgen zu essen?')).say).toBe(
		'Für morgen ist noch nichts geplant.'
	);

	// Eindeutiges braucht Claude nicht
	const before = (await asked()).length;
	await say('Wie spät ist es?');
	await say('Danke');
	expect((await asked()).length).toBe(before);

	// Opus mit Ausweichmodell bei Ablehnungen
	await saveUnderstanding({ model: 'claude-opus-5-6' });
	await expect(parent.getByText('Gespeichert.', { exact: true })).toBeVisible();
	await claudeSays({ intent: 'help' });
	expect((await say('Was kannst du eigentlich alles?')).say).toContain(
		'Sprich einfach ganz normal'
	);
	log = await asked();
	last = log.at(-1)!;
	expect(last.model).toBe('claude-opus-5-6');
	expect(last.fallbacks).toBe('default');
	expect(last.beta).toContain('server-side-fallback-2026-07-01');
});

test('Schlüssel löschen: zurück zu den Regeln', async () => {
	await gotoOpen(parent, '/app/settings');
	await parent.getByTestId('ai-forget').click();
	await expect(parent.getByText('Anthropic-Schlüssel gelöscht.', { exact: false })).toBeVisible();
	await expect(parent.getByTestId('ai-status')).toContainText('Kein Schlüssel');
	const before = (await asked()).length;
	expect((await say('Was gibt es heute zu essen?')).say).toBe(
		'Für heute ist kein Essen mehr geplant.'
	);
	expect((await asked()).length).toBe(before);
});
