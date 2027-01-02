import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TABLET, addChild, createFamily, newPage, pairTablet, gotoOpen } from './helpers';

test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.abo@example.test',
	password: 'abo-statt-schluessel-1',
	family: 'Familie Abo'
};
const STATE = join('tests', 'e2e', 'fake-cli', '.state');
const TOKEN = `sk-ant-oat01-${'a1B2'.repeat(20)}`;

type Call = {
	bin: string;
	args: string[];
	envKeys: string[];
	cwdFiles: string[];
	homeFiles: string[];
	prompt?: string;
	tokenEnd?: string;
	refresh?: string | null;
	system?: string | null;
	settings?: { tools?: { core?: string[] } } | null;
};

let parent: Page;
let tablet: Page;

function calls(bin?: string): Call[] {
	const file = join(STATE, 'calls.jsonl');
	if (!existsSync(file)) return [];
	return readFileSync(file, 'utf8')
		.trim()
		.split('\n')
		.filter(Boolean)
		.map((line) => JSON.parse(line) as Call)
		.filter((c) => !bin || c.bin === bin);
}

/** Was das nachgebaute Programm beim nächsten Aufruf antwortet */
function next(bin: string, answer: { text?: string; structured?: unknown; error?: string }) {
	mkdirSync(STATE, { recursive: true });
	writeFileSync(join(STATE, `next-${bin}.json`), JSON.stringify(answer));
}

async function say(text: string) {
	const res = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(res.status()).toBe(200);
	return ((await res.json()) as { say: string }).say;
}

const UNDERSTOOD = {
	speaker: null,
	member: null,
	page: null,
	waste_type: null,
	countdown: null,
	countdown_ref: null,
	chore_ids: [],
	items: [],
	list_id: null
};

async function chooseProvider(value: string) {
	await gotoOpen(parent, '/app/settings');
	const section = parent.locator('#ki-abo');
	await section.getByTestId('ai-provider').selectOption(value);
	await section.getByRole('button', { name: 'Speichern' }).first().click();
	await expect(section.getByRole('status').first()).toContainText('Gespeichert');
}

test.beforeAll(async ({ browser }) => {
	rmSync(STATE, { recursive: true, force: true });
	parent = await createFamily(browser, MAMA);
	await addChild(parent, 'Juna');
	tablet = await newPage(browser, TABLET);
	await pairTablet(parent, tablet);
	await gotoOpen(parent, '/app/settings');
	const box = parent.getByTestId('voice-enabled');
	await box.check();
	await box.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Sprachsteuerung eingeschaltet.', { exact: false })).toBeVisible();
});

test.afterAll(() => rmSync(STATE, { recursive: true, force: true }));

test('Ohne KI: eingebaute Witze, Fragen und Geschichten nur mit KI', async () => {
	const joke = await say('Erzähl mir einen Witz');
	expect(joke).toMatch(/[!?.]$/);
	expect(joke).not.toContain('nicht verstanden');
	expect(await say('Kennst du noch einen Witz?')).not.toBe(joke);
	expect(await say('Warum ist der Himmel blau?')).toContain('nur mit KI');
	expect(await say('Erzähl mir eine Gute-Nacht-Geschichte')).toContain('nur mit KI');
	expect(calls()).toHaveLength(0);
});

test('Claude-Abo: Token prüfen, dann versteht das Tablet über Claude Code', async () => {
	await gotoOpen(parent, '/app/settings');
	const card = parent.getByTestId('ai-sub-claude');
	await expect(card.getByTestId('ai-program-claude')).toContainText('installiert (Test)');
	await expect(card.getByTestId('ai-sub-status-claude')).toHaveText('Nicht angemeldet');
	await expect(parent.locator('#ki-abo')).toContainText('Bedingungen des Anbieters');

	// Kein Token aus setup-token → gleich abgelehnt, ohne das Programm zu starten
	await card.getByTestId('ai-credential-claude').fill('sk-ant-api03-falsch');
	await card.getByTestId('ai-login-claude').click();
	await expect(card).toContainText('beginnt mit sk-ant-oat');
	expect(calls('claude')).toHaveLength(0);

	// Abgelaufenes Token → das Programm sagt 401, nichts wird gespeichert
	await card.getByTestId('ai-credential-claude').fill(`sk-ant-oat01-ABGELAUFEN${'x'.repeat(40)}`);
	await card.getByTestId('ai-login-claude').click();
	await expect(card).toContainText('Die Anmeldung gilt nicht mehr');
	await expect(card.getByTestId('ai-sub-status-claude')).toHaveText('Nicht angemeldet');

	await card.getByTestId('ai-credential-claude').fill(TOKEN);
	await card.getByTestId('ai-login-claude').click();
	await expect(card).toContainText('Angemeldet. Claude Code antwortet: „OK“');
	await expect(card.getByTestId('ai-sub-status-claude')).toHaveText('✓ Angemeldet');

	// Noch gilt der API-Weg (ohne Schlüssel: Regeln) – erst nach der Wahl fragt FamHub das Abo
	const before = calls('claude').length;
	await say('Hab Hunger, was gibt’s morgen Abend so?');
	expect(calls('claude')).toHaveLength(before);

	await chooseProvider('claude');
	next('claude', {
		structured: { ...UNDERSTOOD, intent: 'meal', day: 1, meal_slot: 'dinner' }
	});
	expect(await say('Hab Hunger, was gibt’s morgen Abend so?')).toBe(
		'Für morgen Abend ist noch nichts geplant.'
	);
	const call = calls('claude').at(-1)!;
	// Werkzeuge aus, keine MCP-Server, nichts gespeichert, Frage über stdin
	expect(call.args[call.args.indexOf('--tools') + 1]).toBe('');
	expect(call.args).toContain('--strict-mcp-config');
	expect(call.args).toContain('--no-session-persistence');
	expect(call.args).toContain('--json-schema');
	expect(call.args.join(' ')).not.toContain('Hab Hunger');
	expect(call.prompt).toContain('Erkannter Satz: "Hab Hunger');
	expect(call.prompt).toContain('"name":"Juna","rolle":"Kind"');
	expect(call.tokenEnd).toBe(TOKEN.slice(-6));
	// Keine Geheimnisse des Servers in der Umgebung, leerer Arbeitsordner
	expect(call.envKeys).not.toContain('DATABASE_URL');
	expect(call.envKeys).not.toContain('SETUP_TOKEN');
	expect(call.envKeys).toContain('CLAUDE_CODE_OAUTH_TOKEN');
	expect(call.cwdFiles).toEqual([]);

	// Wissensfrage: direkt beantwortet (ohne Umweg übers Verstehen), kindgerecht
	const asks = calls('claude').length;
	next('claude', {
		text: '**Weil** das Sonnenlicht in der Luft gestreut wird – vor allem das blaue! 🌈'
	});
	expect(await say('Warum ist der Himmel blau?')).toBe(
		'Weil das Sonnenlicht in der Luft gestreut wird – vor allem das blaue!'
	);
	expect(calls('claude')).toHaveLength(asks + 1);
	const ask = calls('claude').at(-1)!;
	expect(ask.prompt).toContain('<frage>\nWarum ist der Himmel blau?\n</frage>');
	expect(ask.args[ask.args.indexOf('--system-prompt') + 1]).toContain('Gefährliches');
	expect(ask.args).not.toContain('--json-schema');

	// Witz von der KI, die letzten gehen mit
	next('claude', { text: 'Was ist grün und hüpft? Ein Frosch!' });
	expect(await say('Erzähl mir einen Witz')).toBe('Was ist grün und hüpft? Ein Frosch!');
	expect(calls('claude').at(-1)?.prompt).toContain('Schon erzählt');

	// Gute-Nacht-Geschichte mit Thema – lang, aber am Satzende gekürzt
	const story = `Es war einmal ein kleiner Drache. ${'Er flog über die Wiese. '.repeat(100)}`;
	next('claude', { text: story });
	const told = await say('Erzähl mir eine Geschichte über einen Drachen, der nicht fliegen kann');
	expect(told.startsWith('Es war einmal ein kleiner Drache.')).toBe(true);
	expect(told.length).toBeLessThanOrEqual(1800);
	expect(told.endsWith('.')).toBe(true);
	expect(calls('claude').at(-1)?.prompt).toContain(
		'<thema>\neinen Drachen der nicht fliegen kann\n</thema>'
	);

	// Programm streikt → die Regeln verstehen trotzdem
	next('claude', { error: 'Overloaded' });
	expect(await say('Was gibt es heute zu essen?')).toBe('Für heute ist kein Essen mehr geplant.');
});

test('ChatGPT-Abo: Anmelden mit Link und Code, erneuerte Anmeldung wird gespeichert', async () => {
	await gotoOpen(parent, '/app/settings');
	const card = parent.getByTestId('ai-sub-chatgpt');
	await card.getByTestId('ai-login-chatgpt').click();
	await expect(card.getByTestId('chatgpt-url')).toHaveAttribute(
		'href',
		'https://auth.openai.com/codex/device'
	);
	await expect(card.getByTestId('chatgpt-code')).toHaveText('TEST-12345');
	// Die Seite fragt selbst nach, bis die Anmeldung im Browser fertig ist
	await expect(card.getByTestId('ai-sub-status-chatgpt')).toHaveText('✓ Angemeldet', {
		timeout: 15_000
	});
	await expect(card.getByTestId('chatgpt-device')).toHaveCount(0);

	await card.getByTestId('ai-check-chatgpt').click();
	await expect(card).toContainText('Codex antwortet: „OK“');
	expect(calls('codex').at(-1)?.refresh).toBe('erneuern-1');
	// Beim Prüfen hat Codex den Zugang erneuert – der nächste Aufruf bekommt den neuen
	await card.getByTestId('ai-check-chatgpt').click();
	await expect(card).toContainText('Codex antwortet');
	await expect.poll(() => calls('codex').at(-1)?.refresh).toBe('erneuern-2');

	await chooseProvider('chatgpt');
	next('codex', { structured: { ...UNDERSTOOD, intent: 'meal', day: 1, meal_slot: 'dinner' } });
	expect(await say('Hab Hunger, was gibt’s morgen Abend so?')).toBe(
		'Für morgen Abend ist noch nichts geplant.'
	);
	const call = calls('codex').at(-1)!;
	expect(call.args.slice(0, 2)).toEqual(['exec', '--skip-git-repo-check']);
	expect(call.args[call.args.indexOf('--sandbox') + 1]).toBe('read-only');
	expect(call.args).toEqual(expect.arrayContaining(['shell_tool', 'unified_exec']));
	expect(call.args[call.args.indexOf('--web-search') + 1]).toBe('disabled');
	expect(call.envKeys).not.toContain('DATABASE_URL');
	expect(call.cwdFiles).toEqual(['schema.json']);
	expect(call.prompt).toContain('Sprachverständnis');
});

test('Gemini: Anmeldedatei einfügen, alle Werkzeuge aus', async () => {
	await gotoOpen(parent, '/app/settings');
	const card = parent.getByTestId('ai-sub-gemini');
	await card.getByTestId('ai-credential-gemini').fill('{"access_token":"nur-zugang"}');
	await card.getByTestId('ai-login-gemini').click();
	await expect(card).toContainText('mit refresh_token');

	await card.getByTestId('ai-credential-gemini').fill(
		JSON.stringify({
			access_token: 'ya29.test',
			refresh_token: '1//erneuern-test',
			scope: 'openid',
			token_type: 'Bearer',
			expiry_date: 1
		})
	);
	await card.getByTestId('ai-login-gemini').click();
	await expect(card).toContainText('Gemini CLI antwortet: „OK“');
	const call = calls('gemini').at(-1)!;
	expect(call.settings?.tools?.core).toEqual(['famhub_ohne_werkzeuge']);
	expect(call.system).toContain('Verbindung');
	expect(call.args[call.args.indexOf('--approval-mode') + 1]).toBe('plan');
	expect(call.envKeys).not.toContain('DATABASE_URL');

	await expect(parent.locator('#ki-abo')).toBeVisible();
	const axe = await new AxeBuilder({ page: parent }).include('#ki-abo').analyze();
	expect(axe.violations).toEqual([]);
});

test('Abmelden löscht die Anmeldung, danach wieder Regeln', async () => {
	await chooseProvider('gemini');
	await gotoOpen(parent, '/app/settings');
	for (const provider of ['claude', 'chatgpt', 'gemini']) {
		const card = parent.getByTestId(`ai-sub-${provider}`);
		await card.getByTestId(`ai-logout-${provider}`).click();
		await expect(card.getByTestId(`ai-sub-status-${provider}`)).toHaveText('Nicht angemeldet');
	}
	// Ohne Anmeldung: wieder Regeln, kein Programmaufruf
	const before = calls().length;
	expect(await say('Was gibt es heute zu essen?')).toBe('Für heute ist kein Essen mehr geplant.');
	expect(calls()).toHaveLength(before);
});
