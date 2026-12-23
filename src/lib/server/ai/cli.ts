/**
 * Offizielle KI-Programme der Anbieter auf dem Server: installieren (aus den Einstellungen) und
 * sicher aufrufen. Jeder Aufruf bekommt einen frischen, leeren Ordner als Zuhause, nur die
 * Anmeldung der Familie und keine Geheimnisse des Servers in der Umgebung; die Werkzeuge der
 * Programme (Shell, Dateien, Web) sind abgeschaltet.
 */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { chmod, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { AI_CLI_DIR, AI_TOOLS_DIR } from '$app/env/private';
import {
	cliPlan,
	geminiSettings,
	parseCliOutput,
	subscriptionInfo,
	type AiSubscription,
	type CliOutcome,
	type CliRequest
} from '#lib/ai-access.js';

const MAX_OUTPUT = 1024 * 1024;
const INSTALL_TIMEOUT_MS = 15 * 60_000;

export function toolsDir(): string {
	return AI_TOOLS_DIR ?? join(homedir(), '.famhub-tools');
}

function packageDir(provider: AiSubscription) {
	return join(toolsDir(), provider);
}

/** Pfad zum Programm oder null, wenn es (noch) nicht installiert ist */
export function programPath(provider: AiSubscription): string | null {
	const bin = subscriptionInfo(provider).bin;
	const path = AI_CLI_DIR
		? join(AI_CLI_DIR, bin)
		: join(packageDir(provider), 'node_modules', '.bin', bin);
	return existsSync(path) ? path : null;
}

/** Umgebung für Programme: nur das Nötigste, nie DATABASE_URL & Co. */
function baseEnv(home: string): Record<string, string> {
	const env: Record<string, string> = {
		PATH: `${dirname(process.execPath)}:/usr/local/bin:/usr/bin:/bin`,
		HOME: home,
		LANG: 'C.UTF-8',
		TERM: 'dumb',
		NO_COLOR: '1',
		DISABLE_AUTOUPDATER: '1',
		DISABLE_TELEMETRY: '1'
	};
	// Firmen-Proxy und eigene Zertifikate weiterreichen, sonst kommt das Programm nicht raus
	for (const key of [
		'HTTPS_PROXY',
		'HTTP_PROXY',
		'NO_PROXY',
		'https_proxy',
		'http_proxy',
		'no_proxy',
		'NODE_EXTRA_CA_CERTS',
		'SSL_CERT_FILE'
	]) {
		const value = process.env[key];
		if (value) env[key] = value;
	}
	return env;
}

let swept = false;

/** Reste abgebrochener Aufrufe (z. B. nach einem Neustart) wegräumen */
async function sweep() {
	if (swept) return;
	swept = true;
	const runs = join(toolsDir(), 'run');
	const names = await readdir(runs).catch(() => [] as string[]);
	for (const name of names) {
		const path = join(runs, name);
		const info = await stat(path).catch(() => null);
		if (info && Date.now() - info.mtimeMs > 60 * 60_000) {
			await rm(path, { recursive: true, force: true }).catch(() => undefined);
		}
	}
}

async function freshDir(): Promise<string> {
	await sweep();
	const dir = join(toolsDir(), 'run', randomUUID());
	await mkdir(dir, { recursive: true, mode: 0o700 });
	return dir;
}

type Spawned = { stdout: string; stderr: string; code: number | null; timedOut: boolean };

function run(
	bin: string,
	args: string[],
	opts: { cwd: string; env: Record<string, string>; stdin?: string; timeoutMs: number }
): Promise<Spawned> {
	return new Promise((resolve, reject) => {
		const child = spawn(bin, args, { cwd: opts.cwd, env: opts.env, stdio: 'pipe' });
		let stdout = '';
		let stderr = '';
		let timedOut = false;
		const timer = setTimeout(() => {
			timedOut = true;
			child.kill('SIGKILL');
		}, opts.timeoutMs);
		child.stdout.on('data', (chunk: Buffer) => {
			if (stdout.length < MAX_OUTPUT) stdout += chunk.toString('utf8');
		});
		child.stderr.on('data', (chunk: Buffer) => {
			if (stderr.length < MAX_OUTPUT) stderr += chunk.toString('utf8');
		});
		child.on('error', (e) => {
			clearTimeout(timer);
			reject(e);
		});
		child.on('close', (code) => {
			clearTimeout(timer);
			resolve({ stdout, stderr, code, timedOut });
		});
		child.stdin.on('error', () => {});
		child.stdin.end(opts.stdin ?? '');
	});
}

async function writePrivate(path: string, content: string) {
	await mkdir(dirname(path), { recursive: true, mode: 0o700 });
	await writeFile(path, content, { mode: 0o600 });
	await chmod(path, 0o600);
}

/** Wo das Programm seine Anmeldung ablegt (relativ zum Zuhause des Aufrufs) */
const CREDENTIAL_FILE: Partial<Record<AiSubscription, string>> = {
	chatgpt: '.codex/auth.json',
	gemini: '.gemini/oauth_creds.json'
};

/** Je Familie und Programm nur ein Aufruf gleichzeitig (Anmeldungen erneuern sich dabei) */
const queues = new Map<string, Promise<unknown>>();

function serialized<T>(key: string, task: () => Promise<T>): Promise<T> {
	const before = queues.get(key) ?? Promise.resolve();
	const next = before.then(task, task);
	const settled = next.catch(() => undefined);
	queues.set(key, settled);
	void settled.then(() => {
		if (queues.get(key) === settled) queues.delete(key);
	});
	return next;
}

export type CliResult = {
	outcome: CliOutcome | { ok: false; reason: 'missing' | 'timeout'; detail: string };
	/** Hat das Programm seine Anmeldung erneuert? Dann diese speichern. */
	credential?: string;
};

/**
 * Eine Frage an das Programm. `credential`: Token (Claude) bzw. Inhalt der Anmeldedatei
 * (Codex, Gemini).
 */
export function askProgram(
	key: string,
	provider: AiSubscription,
	credential: string,
	req: CliRequest,
	timeoutMs: number
): Promise<CliResult> {
	return serialized(`${key}:${provider}`, async () => {
		const bin = programPath(provider);
		if (!bin) return { outcome: { ok: false, reason: 'missing', detail: 'nicht installiert' } };
		const root = await freshDir();
		try {
			const home = join(root, 'home');
			const work = join(root, 'work');
			await mkdir(home, { recursive: true, mode: 0o700 });
			await mkdir(work, { recursive: true, mode: 0o700 });
			const plan = cliPlan(provider, req);
			for (const [name, content] of Object.entries(plan.files)) {
				await writePrivate(join(work, name), content);
			}
			const env = baseEnv(home);
			for (const [name, value] of Object.entries(plan.env)) {
				env[name] = value.startsWith('./') ? join(work, value.slice(2)) : value;
			}
			if (provider === 'claude') env.CLAUDE_CODE_OAUTH_TOKEN = credential;
			if (provider === 'chatgpt') env.CODEX_HOME = join(home, '.codex');
			if (provider === 'gemini') {
				await writePrivate(
					join(home, '.gemini', 'settings.json'),
					JSON.stringify(geminiSettings())
				);
			}
			const file = CREDENTIAL_FILE[provider];
			if (file) await writePrivate(join(home, file), credential);

			const out = await run(bin, plan.args, { cwd: work, env, stdin: plan.stdin, timeoutMs });
			let credentialAfter: string | undefined;
			if (file) {
				const now = await readFile(join(home, file), 'utf8').catch(() => null);
				if (now && now !== credential) credentialAfter = now;
			}
			if (out.timedOut) {
				return {
					outcome: { ok: false, reason: 'timeout', detail: 'Zeit abgelaufen' },
					credential: credentialAfter
				};
			}
			const answerFile =
				provider === 'chatgpt'
					? await readFile(join(work, 'antwort.txt'), 'utf8').catch(() => null)
					: null;
			return {
				outcome: parseCliOutput(provider, { ...out, answerFile }),
				credential: credentialAfter
			};
		} finally {
			await rm(root, { recursive: true, force: true }).catch(() => undefined);
		}
	});
}

// --- Installation -------------------------------------------------------------------------------

export type ProgramState = {
	installed: boolean;
	version: string | null;
	installing: boolean;
	error: string | null;
	/** Programme kommen aus AI_CLI_DIR (Tests) – nichts zu installieren */
	provided: boolean;
};

const installs = new Map<AiSubscription, { running: boolean; error: string | null }>();

async function installedVersion(provider: AiSubscription): Promise<string | null> {
	const pkg = subscriptionInfo(provider).pkg;
	const file = join(packageDir(provider), 'node_modules', ...pkg.split('/'), 'package.json');
	const text = await readFile(file, 'utf8').catch(() => null);
	if (!text) return null;
	try {
		const data = JSON.parse(text) as { version?: unknown };
		return typeof data.version === 'string' ? data.version : null;
	} catch {
		return null;
	}
}

export async function programState(provider: AiSubscription): Promise<ProgramState> {
	const install = installs.get(provider);
	if (AI_CLI_DIR) {
		const installed = !!programPath(provider);
		return {
			installed,
			version: installed ? 'Test' : null,
			installing: false,
			error: null,
			provided: true
		};
	}
	return {
		installed: !!programPath(provider),
		version: await installedVersion(provider),
		installing: install?.running ?? false,
		error: install?.error ?? null,
		provided: false
	};
}

/** Installiert bzw. aktualisiert das Programm im Hintergrund (npm, neueste Version) */
export function installProgram(provider: AiSubscription): void {
	if (AI_CLI_DIR || installs.get(provider)?.running) return;
	installs.set(provider, { running: true, error: null });
	void (async () => {
		const dir = packageDir(provider);
		try {
			await mkdir(dir, { recursive: true, mode: 0o700 });
			const npmHome = join(toolsDir(), 'npm-home');
			await mkdir(npmHome, { recursive: true, mode: 0o700 });
			const out = await run(
				'npm',
				[
					'install',
					'--prefix',
					dir,
					'--no-audit',
					'--no-fund',
					'--loglevel=error',
					`${subscriptionInfo(provider).pkg}@latest`
				],
				{ cwd: dir, env: baseEnv(npmHome), timeoutMs: INSTALL_TIMEOUT_MS }
			);
			if (out.code !== 0 || !programPath(provider)) {
				const detail = (out.stderr || out.stdout).trim().split('\n').slice(-3).join(' ');
				throw new Error(out.timedOut ? 'Zeit abgelaufen' : detail.slice(0, 300) || 'unbekannt');
			}
			installs.set(provider, { running: false, error: null });
		} catch (e) {
			const message = e instanceof Error ? e.message : String(e);
			console.warn(`KI-Programm ${provider}: Installation fehlgeschlagen`, message);
			installs.set(provider, {
				running: false,
				error: `Installation fehlgeschlagen: ${message}`
			});
		}
	})();
}

// --- Anmeldung bei ChatGPT per Gerätecode (Codex) ----------------------------------------------

export type DeviceLogin = {
	state: 'waiting' | 'done' | 'failed';
	url: string | null;
	code: string | null;
	error: string | null;
	startedAt: number;
};

const logins = new Map<string, DeviceLogin & { stop?: () => void }>();
const LOGIN_TIMEOUT_MS = 16 * 60_000;

export function deviceLogin(key: string): DeviceLogin | null {
	const login = logins.get(key);
	if (!login) return null;
	return {
		state: login.state,
		url: login.url,
		code: login.code,
		error: login.error,
		startedAt: login.startedAt
	};
}

export function cancelDeviceLogin(key: string) {
	logins.get(key)?.stop?.();
	logins.delete(key);
}

/**
 * Startet `codex login --device-auth` und liefert Link und Code, sobald das Programm sie
 * zeigt. Ist die Anmeldung im Browser fertig, wird `onDone` mit der neuen auth.json gerufen.
 */
export async function startDeviceLogin(
	key: string,
	parse: (output: string) => { url: string; code: string } | null,
	accept: (content: string) => boolean,
	onDone: (content: string) => Promise<void>
): Promise<DeviceLogin> {
	const running = logins.get(key);
	if (running?.state === 'waiting' && running.url) return deviceLogin(key)!;
	cancelDeviceLogin(key);
	const bin = programPath('chatgpt');
	if (!bin) throw new Error('missing');
	const root = await freshDir();
	const home = join(root, 'home');
	await mkdir(join(home, '.codex'), { recursive: true, mode: 0o700 });
	const env = { ...baseEnv(home), CODEX_HOME: join(home, '.codex') };
	const login: DeviceLogin & { stop?: () => void } = {
		state: 'waiting',
		url: null,
		code: null,
		error: null,
		startedAt: Date.now()
	};
	logins.set(key, login);

	const child = spawn(bin, ['login', '--device-auth'], { cwd: root, env, stdio: 'pipe' });
	let output = '';
	const cleanup = () => void rm(root, { recursive: true, force: true }).catch(() => undefined);
	const timer = setTimeout(() => child.kill('SIGKILL'), LOGIN_TIMEOUT_MS);
	login.stop = () => {
		clearTimeout(timer);
		child.kill('SIGKILL');
		cleanup();
	};

	return new Promise((resolve) => {
		let answered = false;
		const answer = () => {
			if (answered) return;
			answered = true;
			resolve(deviceLogin(key) ?? { ...login });
		};
		const onData = (chunk: Buffer) => {
			if (output.length < 64 * 1024) output += chunk.toString('utf8');
			const found = parse(output);
			if (found && !login.url) {
				login.url = found.url;
				login.code = found.code;
				answer();
			}
		};
		child.stdout.on('data', onData);
		child.stderr.on('data', onData);
		child.stdin.end();
		child.on('error', (e) => {
			login.state = 'failed';
			login.error = e.message;
			clearTimeout(timer);
			cleanup();
			answer();
		});
		child.on('close', (code) => {
			clearTimeout(timer);
			void (async () => {
				const auth = await readFile(join(home, '.codex', 'auth.json'), 'utf8').catch(() => null);
				if (code === 0 && auth && accept(auth)) {
					try {
						await onDone(auth);
						login.state = 'done';
					} catch (e) {
						login.state = 'failed';
						login.error = e instanceof Error ? e.message : String(e);
					}
				} else if (login.state === 'waiting') {
					login.state = 'failed';
					login.error = login.url
						? 'Die Anmeldung wurde nicht abgeschlossen (oder der Code ist abgelaufen).'
						: 'Codex hat keinen Anmeldecode geliefert.';
				}
				cleanup();
				answer();
			})();
		});
		// Spätestens nach 30 Sekunden antworten, auch ohne Code
		setTimeout(answer, 30_000);
	});
}
