import { describe, expect, it } from 'vitest';
import {
	cliPlan,
	geminiSettings,
	isClaudeToken,
	isCodexAuth,
	isSubscription,
	parseCliOutput,
	parseDeviceCode,
	parseGeminiCreds,
	structuredFrom
} from './ai-access';

const req = { system: 'Sei nett.', prompt: 'Hallo Lina' };
const schema = { type: 'object', properties: { intent: { type: 'string' } } };

describe('cliPlan', () => {
	it('Claude: ohne Werkzeuge, ohne MCP, Frage über stdin', () => {
		const plan = cliPlan('claude', { ...req, model: 'claude-haiku-5-5', schema });
		expect(plan.args).toContain('-p');
		expect(plan.args[plan.args.indexOf('--tools') + 1]).toBe('');
		expect(plan.args).toContain('--strict-mcp-config');
		expect(plan.args).toContain('--no-session-persistence');
		expect(plan.args[plan.args.indexOf('--system-prompt') + 1]).toBe('Sei nett.');
		expect(plan.args[plan.args.indexOf('--model') + 1]).toBe('claude-haiku-5-5');
		expect(JSON.parse(plan.args[plan.args.indexOf('--json-schema') + 1])).toEqual(schema);
		expect(plan.stdin).toBe('Hallo Lina');
		expect(plan.args.join(' ')).not.toContain('Hallo Lina');
	});

	it('Codex: nur lesen, Shell und Web aus, Antwort in Datei', () => {
		const plan = cliPlan('chatgpt', { ...req, schema });
		expect(plan.args[0]).toBe('exec');
		expect(plan.args[plan.args.indexOf('--sandbox') + 1]).toBe('read-only');
		expect(plan.args).toEqual(expect.arrayContaining(['shell_tool', 'unified_exec']));
		expect(plan.args[plan.args.indexOf('--web-search') + 1]).toBe('disabled');
		expect(plan.args[plan.args.indexOf('-o') + 1]).toBe('antwort.txt');
		expect(plan.args.at(-1)).toBe('-');
		expect(JSON.parse(plan.files['schema.json'] ?? '')).toEqual(schema);
		expect(plan.stdin).toContain('Sei nett.');
		expect(plan.stdin).toContain('Hallo Lina');
	});

	it('Gemini: eigener Systemprompt, nur Planen, Schema im Text', () => {
		const plan = cliPlan('gemini', { ...req, schema });
		expect(plan.args[plan.args.indexOf('--approval-mode') + 1]).toBe('plan');
		expect(plan.files['system.md']).toBe('Sei nett.');
		expect(plan.env.GEMINI_SYSTEM_MD).toBe('./system.md');
		expect(plan.stdin).toContain('ausschließlich mit einem JSON-Objekt');
	});

	it('Gemini-Einstellungen schalten alle Werkzeuge ab', () => {
		const settings = geminiSettings();
		expect(settings.security.auth.selectedType).toBe('oauth-personal');
		expect(settings.tools.core).toEqual(['famhub_ohne_werkzeuge']);
		expect(settings.tools.exclude).toEqual(
			expect.arrayContaining(['run_shell_command', 'read_file', 'web_fetch'])
		);
	});
});

describe('parseCliOutput', () => {
	it('Claude: Ergebnis und strukturierte Antwort', () => {
		const out = parseCliOutput('claude', {
			stdout: JSON.stringify({
				type: 'result',
				is_error: false,
				result: 'Hallo!',
				structured_output: { intent: 'time' }
			}),
			stderr: '',
			code: 0
		});
		expect(out).toEqual({ ok: true, text: 'Hallo!', structured: { intent: 'time' } });
	});

	it('Claude: abgelaufene Anmeldung wird erkannt', () => {
		const out = parseCliOutput('claude', {
			stdout: JSON.stringify({
				is_error: true,
				api_error_status: 401,
				result: 'Failed to authenticate. API Error: 401 OAuth access token is invalid.'
			}),
			stderr: '',
			code: 1
		});
		expect(out).toMatchObject({ ok: false, reason: 'auth' });
	});

	it('Codex: Antwort aus der Datei, Kontingent erschöpft erkannt', () => {
		expect(
			parseCliOutput('chatgpt', { stdout: '', stderr: '', code: 0, answerFile: ' Hallo Ben! \n' })
		).toEqual({ ok: true, text: 'Hallo Ben!' });
		expect(
			parseCliOutput('chatgpt', {
				stdout: '',
				stderr: "You've hit your usage limit. Try again later.",
				code: 1,
				answerFile: null
			})
		).toMatchObject({ ok: false, reason: 'limit' });
	});

	it('Gemini: JSON nach Hinweiszeilen, Fehlerobjekt', () => {
		expect(
			parseCliOutput('gemini', {
				stdout: 'Warning: irgendwas\n{"session_id":"x","response":"Moin!"}',
				stderr: '',
				code: 0
			})
		).toEqual({ ok: true, text: 'Moin!' });
		expect(
			parseCliOutput('gemini', {
				stdout: '{"error":{"type":"Error","message":"invalid_grant","code":1}}',
				stderr: '',
				code: 1
			})
		).toMatchObject({ ok: false, reason: 'auth' });
	});

	it('Unbekannte Fehler bleiben „failed“', () => {
		expect(parseCliOutput('gemini', { stdout: '', stderr: 'Boom', code: 2 })).toMatchObject({
			ok: false,
			reason: 'failed'
		});
	});
});

describe('structuredFrom', () => {
	it('nimmt die strukturierte Antwort, sonst JSON aus dem Text', () => {
		expect(structuredFrom({ text: '', structured: { a: 1 } })).toEqual({ a: 1 });
		expect(structuredFrom({ text: 'Hier:\n```json\n{"a":2}\n```' })).toEqual({ a: 2 });
		expect(structuredFrom({ text: 'Antwort {"a":3} fertig' })).toEqual({ a: 3 });
		expect(structuredFrom({ text: 'kein JSON' })).toBeNull();
	});
});

describe('Anmeldungen', () => {
	it('liest Link und Code der Codex-Anmeldung (auch mit Farben)', () => {
		const out =
			'Follow these steps\n1. Open\n   \x1b[94mhttps://auth.openai.com/codex/device\x1b[0m\n2. Enter this one-time code\n   \x1b[1mI2XB-53DBB\x1b[0m\n';
		expect(parseDeviceCode(out)).toEqual({
			url: 'https://auth.openai.com/codex/device',
			code: 'I2XB-53DBB'
		});
		expect(parseDeviceCode('noch nichts')).toBeNull();
	});

	it('prüft das Claude-Token', () => {
		expect(isClaudeToken(`sk-ant-oat01-${'a'.repeat(80)}`)).toBe(true);
		expect(isClaudeToken('sk-ant-api03-abc')).toBe(false);
		expect(isClaudeToken(`sk-ant-oat01-${'a'.repeat(80)} rm -rf`)).toBe(false);
	});

	it('nimmt aus oauth_creds.json nur die nötigen Felder', () => {
		const creds = parseGeminiCreds(
			JSON.stringify({ refresh_token: '1//abcdefghij', access_token: 'ya29', evil: 'x' })
		);
		expect(JSON.parse(creds ?? '{}')).toEqual({
			refresh_token: '1//abcdefghij',
			access_token: 'ya29'
		});
		expect(parseGeminiCreds('{"access_token":"x"}')).toBeNull();
		expect(parseGeminiCreds('kaputt')).toBeNull();
	});

	it('erkennt eine Codex-Anmeldung', () => {
		expect(isCodexAuth(JSON.stringify({ tokens: { refresh_token: 'r' } }))).toBe(true);
		expect(isCodexAuth('{}')).toBe(false);
		expect(isSubscription('chatgpt')).toBe(true);
		expect(isSubscription('api')).toBe(false);
	});
});
