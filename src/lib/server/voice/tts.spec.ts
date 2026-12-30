import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(
	(): {
		VOICE_STT_URL: string | undefined;
		VOICE_STT_MODEL: string;
		VOICE_TTS_MODEL: string;
		ELEVENLABS_API_URL: string;
	} => ({
		VOICE_STT_URL: 'http://whisper.test',
		VOICE_STT_MODEL: 'Systran/faster-whisper-small',
		VOICE_TTS_MODEL: 'speaches-ai/piper-de_DE-thorsten-medium',
		ELEVENLABS_API_URL: 'https://eleven.test'
	})
);
vi.mock('$app/env/private', () => env);

const { clearSpeechCache, isTtsProvider, piperVoice, speechHash, synthesize, TtsError } =
	await import('./tts.js');
type Speech = import('./tts.js').Speech;

type Call = { url: string; init?: RequestInit };
function fakeFetch(...responses: Response[]) {
	const calls: Call[] = [];
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string, init?: RequestInit) => {
			calls.push({ url, init });
			const next = responses.shift();
			return next ? Promise.resolve(next) : Promise.reject(new Error('offline'));
		})
	);
	return calls;
}
const mp3 = () =>
	new Response(new Uint8Array([9, 9]), { headers: { 'content-type': 'audio/mpeg' } });

beforeEach(() => {
	clearSpeechCache();
	env.VOICE_STT_URL = 'http://whisper.test';
});
afterEach(() => vi.unstubAllGlobals());

describe('piperVoice', () => {
	it('liest den Stimmnamen aus dem Modell', () => {
		expect(piperVoice('speaches-ai/piper-de_DE-thorsten-medium')).toBe('thorsten');
		expect(piperVoice('speaches-ai/piper-de_DE-thorsten_emotional-medium')).toBe(
			'thorsten_emotional'
		);
		expect(piperVoice('speaches-ai/piper-de_DE-eva_k-x_low')).toBe('eva_k');
		expect(piperVoice('irgendwas')).toBe('default');
	});
});

it('isTtsProvider', () => {
	expect(['server', 'elevenlabs', 'tablet'].every(isTtsProvider)).toBe(true);
	expect(isTtsProvider('laut')).toBe(false);
});

describe('synthesize (Server-Stimme)', () => {
	it('fragt speaches nach MP3 mit der Piper-Stimme', async () => {
		const calls = fakeFetch(mp3());
		const speech = await synthesize({ provider: 'server' }, '  Hallo   Lina ');
		expect(speech.type).toBe('audio/mpeg');
		expect(calls[0]?.url).toBe('http://whisper.test/v1/audio/speech');
		expect(JSON.parse(calls[0]?.init?.body as string)).toEqual({
			model: 'speaches-ai/piper-de_DE-thorsten-medium',
			voice: 'thorsten',
			input: 'Hallo Lina',
			response_format: 'mp3',
			speed: 1
		});
	});

	it('lädt die Stimme beim ersten Mal herunter und versucht es erneut', async () => {
		const calls = fakeFetch(
			Response.json({ detail: 'Model is not installed locally' }, { status: 404 }),
			new Response('ok', { status: 200 }),
			mp3()
		);
		await synthesize({ provider: 'server' }, 'Hallo');
		expect(calls.map((c) => c.url)).toEqual([
			'http://whisper.test/v1/audio/speech',
			'http://whisper.test/v1/models/speaches-ai/piper-de_DE-thorsten-medium',
			'http://whisper.test/v1/audio/speech'
		]);
	});

	it('merkt sich erzeugte Ansagen', async () => {
		const calls = fakeFetch(mp3());
		await synthesize({ provider: 'server' }, 'Ich habe nichts gehört.');
		await synthesize({ provider: 'server' }, 'Ich habe nichts gehört.');
		expect(calls).toHaveLength(1);
	});

	it('meldet Fehler als TtsError', async () => {
		fakeFetch(new Response('kaputt', { status: 404 }));
		await expect(synthesize({ provider: 'server' }, 'x')).rejects.toThrow(/404: kaputt/);
		fakeFetch();
		await expect(synthesize({ provider: 'server' }, 'y')).rejects.toBeInstanceOf(TtsError);
		fakeFetch(Response.json({}));
		await expect(synthesize({ provider: 'server' }, 'z')).rejects.toThrow(/kein Audio/);
		await expect(synthesize({ provider: 'server' }, '   ')).rejects.toThrow(/Kein Text/);
	});

	it('ohne Whisper-Dienst keine Server-Stimme', async () => {
		env.VOICE_STT_URL = undefined;
		await expect(synthesize({ provider: 'server' }, 'x')).rejects.toThrow(/VOICE_STT_URL/);
	});
});

describe('synthesize (ElevenLabs)', () => {
	it('nutzt Schlüssel und Stimme der Familie', async () => {
		const calls = fakeFetch(mp3());
		await synthesize({ provider: 'elevenlabs', key: 'sk', voice: 'v1' }, 'Hallo');
		expect(calls[0]?.url).toContain('https://eleven.test/v1/text-to-speech/v1');
	});
	it('meldet ElevenLabs-Fehler als TtsError', async () => {
		fakeFetch(new Response('', { status: 401 }));
		await expect(
			synthesize({ provider: 'elevenlabs', key: 'sk', voice: 'v1' }, 'Hallo')
		).rejects.toBeInstanceOf(TtsError);
	});
	it('trennt den Zwischenspeicher nach Schlüssel und Stimme', async () => {
		const calls = fakeFetch(mp3(), mp3(), mp3());
		await synthesize({ provider: 'elevenlabs', key: 'a', voice: 'v1' }, 'Hallo');
		await synthesize({ provider: 'elevenlabs', key: 'b', voice: 'v1' }, 'Hallo');
		await synthesize({ provider: 'elevenlabs', key: 'b', voice: 'v2' }, 'Hallo');
		await synthesize({ provider: 'elevenlabs', key: 'b', voice: 'v2' }, 'Hallo');
		expect(calls).toHaveLength(3);
	});
});

describe('gespeicherte Ansagen (ElevenLabs)', () => {
	/** Speicher wie in der Datenbank, nur im Arbeitsspeicher */
	function memoryStore() {
		const saved = new Map<string, { text: string; speech: Speech }>();
		const hits: string[] = [];
		return {
			saved,
			hits,
			store: {
				get: (hash: string) => {
					const hit = saved.get(hash);
					if (hit) hits.push(hit.text);
					return Promise.resolve(hit?.speech ?? null);
				},
				put: (hash: string, entry: { voice: string; text: string }, speech: Speech) => {
					saved.set(hash, { text: entry.text, speech });
					return Promise.resolve();
				}
			}
		};
	}
	/** MPEG1-Frame (417 Bytes) mit Füllwert, damit man die Stücke wiedererkennt */
	const frame = (fill: number) => {
		const f = new Uint8Array(417).fill(fill);
		f.set([0xff, 0xfb, 0x90, 0x00]);
		return new Response(f, { headers: { 'content-type': 'audio/mpeg' } });
	};
	const sent = (calls: Call[]) =>
		calls.map((c) => (JSON.parse(c.init?.body as string) as { text: string }).text);

	it('erzeugt jeden Text nur einmal, auch nach einem Neustart', async () => {
		const { store, saved } = memoryStore();
		const config = { provider: 'elevenlabs' as const, key: 'sk', voice: 'v1', store };
		const calls = fakeFetch(mp3());
		await synthesize(config, 'Ich habe nichts gehört.');
		expect(saved.size).toBe(1);
		expect([...saved.keys()]).toEqual([speechHash('v1', 'Ich habe nichts gehört.', 1)]);
		clearSpeechCache(); // wie nach einem Neustart: nur noch der Speicher weiß es
		await synthesize({ ...config, key: 'neuer-schluessel' }, 'Ich habe nichts gehört.');
		expect(calls).toHaveLength(1);
		// Andere Stimme oder anderes Tempo: neu erzeugen
		expect(speechHash('v2', 'Ich habe nichts gehört.', 1)).not.toBe(
			speechHash('v1', 'Ich habe nichts gehört.', 1)
		);
		expect(speechHash('v1', 'Ich habe nichts gehört.', 0.85)).not.toBe(
			speechHash('v1', 'Ich habe nichts gehört.', 1)
		);
	});

	it('speichert Satz für Satz und setzt die Stücke zusammen', async () => {
		const { store, hits } = memoryStore();
		const config = {
			provider: 'elevenlabs' as const,
			key: 'sk',
			voice: 'v1',
			store,
			sentences: true
		};
		const calls = fakeFetch(frame(1), frame(2), frame(3));
		const first = await synthesize(
			config,
			'„Zahnarzt“ ist gelöscht. Sag „zurück“, wenn das falsch war.'
		);
		expect(sent(calls)).toEqual(['„Zahnarzt“ ist gelöscht.', 'Sag „zurück“, wenn das falsch war.']);
		expect(first.type).toBe('audio/mpeg');
		expect(first.audio.byteLength).toBe(834);
		// Der zweite Satz kommt aus dem Speicher – ElevenLabs erzeugt nur den neuen
		const second = await synthesize(
			config,
			'„Turnen“ ist gelöscht. Sag „zurück“, wenn das falsch war.'
		);
		expect(sent(calls)).toEqual([
			'„Zahnarzt“ ist gelöscht.',
			'Sag „zurück“, wenn das falsch war.',
			'„Turnen“ ist gelöscht.'
		]);
		expect(hits).toEqual(['Sag „zurück“, wenn das falsch war.']);
		const bytes = new Uint8Array(second.audio);
		expect([bytes[10], bytes[427]]).toEqual([3, 2]);
	});

	it('ohne Satz-Modus am Stück; ein kaputter Speicher stört nicht', async () => {
		const calls = fakeFetch(mp3());
		const broken = {
			get: () => Promise.reject(new Error('DB weg')),
			put: () => Promise.reject(new Error('DB weg'))
		};
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		await synthesize(
			{ provider: 'elevenlabs', key: 'sk', voice: 'v1', store: broken, sentences: false },
			'Erster Satz. Zweiter Satz.'
		);
		expect(sent(calls)).toEqual(['Erster Satz. Zweiter Satz.']);
		expect(warn).toHaveBeenCalledTimes(2);
		warn.mockRestore();
	});
});
