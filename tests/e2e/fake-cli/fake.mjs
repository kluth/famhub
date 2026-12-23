/**
 * Nachgebaute KI-Programme (Claude Code, Codex, Gemini CLI) für die E2E-Tests. Sie protokollieren
 * Aufruf, Umgebung und Ordner nach .state/calls.jsonl und antworten mit dem, was der Test in
 * .state/next-<programm>.json hinterlegt hat ({ text, structured, error }), sonst mit „OK“.
 */
/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-return -- Testattrappe liest freies JSON */
import fs from 'node:fs';
import path from 'node:path';

const STATE = path.join(import.meta.dirname, '.state');

function readStdin() {
	try {
		return fs.readFileSync(0, 'utf8');
	} catch {
		return '';
	}
}

/** @param {string} bin */
function nextAnswer(bin) {
	const file = path.join(STATE, `next-${bin}.json`);
	if (!fs.existsSync(file)) return { text: 'OK' };
	const answer = JSON.parse(fs.readFileSync(file, 'utf8'));
	fs.rmSync(file);
	return answer;
}

/**
 * @param {string} bin
 * @param {Record<string, unknown>} extra
 */
function log(bin, extra) {
	fs.mkdirSync(STATE, { recursive: true });
	const home = process.env.HOME ?? '';
	const list = (/** @type {string} */ dir) => {
		try {
			return fs.readdirSync(dir, { recursive: true }).map(String).sort();
		} catch {
			return [];
		}
	};
	fs.appendFileSync(
		path.join(STATE, 'calls.jsonl'),
		JSON.stringify({
			bin,
			args: process.argv.slice(2),
			envKeys: Object.keys(process.env).sort(),
			cwdFiles: list(process.cwd()),
			homeFiles: list(home),
			...extra
		}) + '\n'
	);
}

export function claude() {
	const args = process.argv.slice(2);
	const prompt = readStdin();
	const token = process.env.CLAUDE_CODE_OAUTH_TOKEN ?? '';
	log('claude', { prompt, tokenEnd: token.slice(-6) });
	if (!token || token.includes('ABGELAUFEN')) {
		console.log(
			JSON.stringify({
				type: 'result',
				is_error: true,
				api_error_status: 401,
				result: 'Failed to authenticate. API Error: 401 OAuth access token is invalid.'
			})
		);
		process.exit(1);
	}
	const answer = nextAnswer('claude');
	if (answer.error) {
		console.log(JSON.stringify({ type: 'result', is_error: true, result: answer.error }));
		process.exit(1);
	}
	const schema = args.includes('--json-schema');
	console.log(
		JSON.stringify({
			type: 'result',
			is_error: false,
			result: answer.text ?? '',
			...(schema && answer.structured ? { structured_output: answer.structured } : {})
		})
	);
}

export function codex() {
	const args = process.argv.slice(2);
	const home = process.env.CODEX_HOME ?? '';
	const authFile = path.join(home, 'auth.json');
	if (args[0] === 'login' && args.includes('--device-auth')) {
		log('codex', {});
		console.log('\nWelcome to Codex [v0.0.0-test]\n');
		console.log('Follow these steps to sign in with ChatGPT using device code authorization:\n');
		console.log('1. Open this link in your browser and sign in to your account');
		console.log('   \u001b[94mhttps://auth.openai.com/codex/device\u001b[0m\n');
		console.log('2. Enter this one-time code \u001b[90m(expires in 15 minutes)\u001b[0m');
		console.log('   \u001b[94mTEST-12345\u001b[0m\n');
		setTimeout(() => {
			if (fs.existsSync(path.join(STATE, 'codex-login-fail'))) {
				console.error('Error logging in: device code expired');
				process.exit(1);
			}
			fs.writeFileSync(
				authFile,
				JSON.stringify({
					OPENAI_API_KEY: null,
					tokens: {
						id_token: 'test.id.token',
						access_token: 'zugang-1',
						refresh_token: 'erneuern-1',
						account_id: 'konto-test'
					},
					last_refresh: new Date().toISOString()
				})
			);
			console.log('Successfully logged in');
			process.exit(0);
		}, 2500);
		return;
	}
	const prompt = readStdin();
	const auth = fs.existsSync(authFile) ? JSON.parse(fs.readFileSync(authFile, 'utf8')) : null;
	log('codex', { prompt, refresh: auth?.tokens?.refresh_token ?? null });
	if (!auth?.tokens?.refresh_token) {
		console.error('Not logged in. Run codex login.');
		process.exit(1);
	}
	// Wie das echte Programm: der Zugang wird bei Gelegenheit erneuert
	const n = Number(String(auth.tokens.refresh_token).split('-')[1] ?? 1) + 1;
	auth.tokens.refresh_token = `erneuern-${n}`;
	auth.tokens.access_token = `zugang-${n}`;
	fs.writeFileSync(authFile, JSON.stringify(auth));
	const answer = nextAnswer('codex');
	if (answer.error) {
		console.error(answer.error);
		process.exit(1);
	}
	const out = args[args.indexOf('-o') + 1];
	const text = answer.structured ? JSON.stringify(answer.structured) : (answer.text ?? '');
	fs.writeFileSync(path.join(process.cwd(), out), text);
}

export function gemini() {
	const home = process.env.HOME ?? '';
	const credsFile = path.join(home, '.gemini', 'oauth_creds.json');
	const prompt = readStdin();
	const settings = fs.existsSync(path.join(home, '.gemini', 'settings.json'))
		? JSON.parse(fs.readFileSync(path.join(home, '.gemini', 'settings.json'), 'utf8'))
		: null;
	const system = process.env.GEMINI_SYSTEM_MD
		? fs.readFileSync(process.env.GEMINI_SYSTEM_MD, 'utf8')
		: null;
	const creds = fs.existsSync(credsFile) ? JSON.parse(fs.readFileSync(credsFile, 'utf8')) : null;
	log('gemini', { prompt, system, settings });
	if (!creds?.refresh_token || String(creds.refresh_token).includes('ABGELAUFEN')) {
		console.log(JSON.stringify({ error: { type: 'Error', message: 'invalid_grant', code: 1 } }));
		process.exit(1);
	}
	creds.access_token = `${creds.access_token ?? 'ya29'}-neu`;
	fs.writeFileSync(credsFile, JSON.stringify(creds));
	const answer = nextAnswer('gemini');
	const text = answer.structured ? JSON.stringify(answer.structured) : (answer.text ?? '');
	console.log(JSON.stringify({ session_id: 'test', response: text, stats: {} }));
}
