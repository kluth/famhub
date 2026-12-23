/**
 * KI über ein Abo statt API-Schlüssel: FamHub ruft die offiziellen Kommandozeilen-Programme
 * der Anbieter auf (Claude Code, Codex, Gemini CLI) – mit eurem Login, ohne Werkzeuge.
 * Hier steht alles ohne Netz und Prozesse: Anbieter, Argumente, Auswertung der Ausgabe.
 */

export const AI_SUBSCRIPTIONS = [
	{
		value: 'claude',
		label: 'Claude-Abo (Pro/Max)',
		company: 'Anthropic',
		program: 'Claude Code',
		pkg: '@anthropic-ai/claude-code',
		bin: 'claude'
	},
	{
		value: 'chatgpt',
		label: 'ChatGPT-Abo (Plus/Pro)',
		company: 'OpenAI',
		program: 'Codex',
		pkg: '@openai/codex',
		bin: 'codex'
	},
	{
		value: 'gemini',
		label: 'Google-Konto (Gemini)',
		company: 'Google',
		program: 'Gemini CLI',
		pkg: '@google/gemini-cli',
		bin: 'gemini'
	}
] as const;

export type AiSubscription = (typeof AI_SUBSCRIPTIONS)[number]['value'];
/** `api` = Anthropic-API-Schlüssel (wie bisher) */
export type AiProvider = 'api' | AiSubscription;

export function isSubscription(value: unknown): value is AiSubscription {
	return AI_SUBSCRIPTIONS.some((s) => s.value === value);
}

export function subscriptionInfo(value: AiSubscription) {
	return AI_SUBSCRIPTIONS.find((s) => s.value === value)!;
}

/** Werkzeuge der Gemini CLI – alle aus (dazu `core` mit einem Namen, den es nicht gibt) */
const GEMINI_TOOLS = [
	'run_shell_command',
	'read_file',
	'read_many_files',
	'write_file',
	'replace',
	'glob',
	'grep_search',
	'list_directory',
	'web_fetch',
	'google_web_search',
	'save_memory',
	'write_todos',
	'invoke_agent',
	'activate_skill',
	'ask_user',
	'get_internal_docs',
	'list_mcp_resources',
	'read_mcp_resource'
];

export function geminiSettings() {
	return {
		security: { auth: { selectedType: 'oauth-personal' } },
		tools: { core: ['famhub_ohne_werkzeuge'], exclude: GEMINI_TOOLS },
		telemetry: { enabled: false },
		privacy: { usageStatisticsEnabled: false },
		general: { disableAutoUpdate: true, disableUpdateNag: true }
	};
}

export type CliRequest = {
	system: string;
	prompt: string;
	/** JSON-Schema für eine strukturierte Antwort */
	schema?: Record<string, unknown>;
	/** Nur Claude: Modell (sonst nimmt das Programm das Standardmodell des Abos) */
	model?: string;
};

export type CliPlan = {
	args: string[];
	stdin: string;
	/** Dateien relativ zum Arbeitsordner des Aufrufs */
	files: Record<string, string>;
	/** Zusätzliche Umgebungsvariablen (Pfade relativ zum Arbeitsordner beginnen mit ./) */
	env: Record<string, string>;
};

function schemaHint(schema: Record<string, unknown>) {
	return `\n\nAntworte ausschließlich mit einem JSON-Objekt nach diesem Schema, ohne Text davor oder danach:\n${JSON.stringify(schema)}`;
}

/** Aufruf je Programm: Frage über die Standardeingabe, nie in der Befehlszeile */
export function cliPlan(provider: AiSubscription, req: CliRequest): CliPlan {
	if (provider === 'claude') {
		return {
			args: [
				'-p',
				'--output-format',
				'json',
				'--tools',
				'',
				'--strict-mcp-config',
				'--no-session-persistence',
				'--system-prompt',
				req.system,
				...(req.model ? ['--model', req.model] : []),
				...(req.schema ? ['--json-schema', JSON.stringify(req.schema)] : [])
			],
			stdin: req.prompt,
			files: {},
			env: {}
		};
	}
	if (provider === 'chatgpt') {
		return {
			args: [
				'exec',
				'--skip-git-repo-check',
				'--ephemeral',
				'--sandbox',
				'read-only',
				'--disable',
				'shell_tool',
				'--disable',
				'unified_exec',
				'--web-search',
				'disabled',
				'--color',
				'never',
				'-o',
				'antwort.txt',
				...(req.schema ? ['--output-schema', 'schema.json'] : []),
				'-'
			],
			stdin: `${req.system}\n\n---\n\n${req.prompt}`,
			files: req.schema ? { 'schema.json': JSON.stringify(req.schema) } : {},
			env: {}
		};
	}
	return {
		args: [
			'--skip-trust',
			'--output-format',
			'json',
			'--approval-mode',
			'plan',
			'-p',
			'Beantworte die Eingabe oben.'
		],
		stdin: req.prompt + (req.schema ? schemaHint(req.schema) : ''),
		files: { 'system.md': req.system },
		env: { GEMINI_SYSTEM_MD: './system.md' }
	};
}

export type CliOutcome =
	| { ok: true; text: string; structured?: unknown }
	| { ok: false; reason: 'auth' | 'limit' | 'failed'; detail: string };

function classify(detail: string): CliOutcome {
	const d = detail.slice(0, 400);
	if (
		/401|403|unauthori[sz]ed|authenticat|invalid[_ ]grant|not logged in|log ?in again|expired|token is invalid|manual authorization is required|refresh token/i.test(
			d
		)
	) {
		return { ok: false, reason: 'auth', detail: d };
	}
	if (/429|rate.?limit|usage limit|quota|too many requests|limit reached/i.test(d)) {
		return { ok: false, reason: 'limit', detail: d };
	}
	return { ok: false, reason: 'failed', detail: d };
}

function jsonObject(text: string): unknown {
	try {
		return JSON.parse(text) as unknown;
	} catch {
		return undefined;
	}
}

/** JSON am Ende der Ausgabe (manche Programme schreiben vorher noch Hinweise) */
function trailingJson(text: string): unknown {
	const whole = jsonObject(text.trim());
	if (whole !== undefined) return whole;
	const start = text.indexOf('{');
	const end = text.lastIndexOf('}');
	return start >= 0 && end > start ? jsonObject(text.slice(start, end + 1)) : undefined;
}

/** Ausgabe des Programms auswerten (bei Codex: Inhalt von antwort.txt) */
export function parseCliOutput(
	provider: AiSubscription,
	out: { stdout: string; stderr: string; code: number | null; answerFile?: string | null }
): CliOutcome {
	if (provider === 'claude') {
		const data = trailingJson(out.stdout) as
			| {
					is_error?: boolean;
					result?: unknown;
					structured_output?: unknown;
					api_error_status?: number;
			  }
			| undefined;
		if (!data || typeof data !== 'object') return classify(out.stderr || out.stdout || 'leer');
		if (data.is_error) {
			return classify(
				`${data.api_error_status ?? ''} ${typeof data.result === 'string' ? data.result : ''}`
			);
		}
		const text = typeof data.result === 'string' ? data.result : '';
		return { ok: true, text, structured: data.structured_output };
	}
	if (provider === 'chatgpt') {
		const text = (out.answerFile ?? '').trim();
		if (out.code === 0 && text) return { ok: true, text };
		return classify(`${out.stderr}\n${out.stdout}`.trim() || 'keine Antwort');
	}
	const data = trailingJson(out.stdout) as
		{ response?: unknown; error?: { message?: unknown; code?: unknown } } | undefined;
	if (data && typeof data.response === 'string' && out.code === 0) {
		return { ok: true, text: data.response };
	}
	const message = data?.error
		? `${typeof data.error.code === 'string' || typeof data.error.code === 'number' ? data.error.code : ''} ${typeof data.error.message === 'string' ? data.error.message : ''}`
		: '';
	return classify(message || `${out.stderr}\n${out.stdout}`.trim() || 'keine Antwort');
}

/** Strukturierte Antwort: vom Programm geliefert oder als JSON im Text (auch in ```json) */
export function structuredFrom(outcome: { text: string; structured?: unknown }): unknown {
	if (outcome.structured && typeof outcome.structured === 'object') return outcome.structured;
	const text = outcome.text.trim();
	const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text)?.[1];
	const candidate = fenced ?? text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
	return candidate ? (jsonObject(candidate) ?? null) : null;
}

/** Codex-Anmeldung per Gerätecode: Link und Code aus der Ausgabe lesen */
export function parseDeviceCode(output: string): { url: string; code: string } | null {
	const clean = output.replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g'), '');
	const url = /https:\/\/auth\.openai\.com\/[\w./?=&-]+/.exec(clean)?.[0];
	const code = /\b([A-Z0-9]{4}-[A-Z0-9]{4,6})\b/.exec(clean)?.[1];
	return url && code ? { url, code } : null;
}

/** Langlebiges Token aus `claude setup-token` */
export function isClaudeToken(value: string): boolean {
	return /^sk-ant-oat\d{2}-[\w-]{40,400}$/.test(value);
}

/** Inhalt von ~/.gemini/oauth_creds.json – nur die nötigen Felder, sauber neu geschrieben */
export function parseGeminiCreds(value: string): string | null {
	const data = jsonObject(value.trim()) as Record<string, unknown> | undefined;
	if (!data || typeof data !== 'object') return null;
	if (typeof data.refresh_token !== 'string' || data.refresh_token.length < 10) return null;
	const keep: Record<string, unknown> = {};
	for (const key of [
		'access_token',
		'refresh_token',
		'scope',
		'token_type',
		'id_token',
		'expiry_date'
	]) {
		if (data[key] !== undefined) keep[key] = data[key];
	}
	return JSON.stringify(keep);
}

/** Gespeicherte Codex-Anmeldung (auth.json) grob prüfen */
export function isCodexAuth(value: string): boolean {
	const data = jsonObject(value) as { tokens?: { refresh_token?: unknown } } | undefined;
	return !!data && typeof data === 'object' && typeof data.tokens?.refresh_token === 'string';
}

export const CLI_ERRORS: Record<'auth' | 'limit' | 'failed' | 'missing' | 'timeout', string> = {
	auth: 'Die Anmeldung gilt nicht mehr. Bitte in den Einstellungen neu anmelden.',
	limit: 'Das Kontingent des Abos ist gerade aufgebraucht.',
	failed: 'Das Programm hat keine brauchbare Antwort geliefert.',
	missing: 'Das Programm ist noch nicht installiert.',
	timeout: 'Das Programm hat zu lange gebraucht.'
};
