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
vi.mock('../google/crypto.js', () => ({
	decryptToken: (sealed: string) =>
		sealed === 'kaputt' ? Promise.reject(new Error('nope')) : Promise.resolve(`plain:${sealed}`)
}));

const speech = await import('./speech.js');
const { clearSpeechCache } = await import('./tts.js');

type Fam = Parameters<typeof speech.serverSpeaks>[0];
const fam = (over: Partial<Fam> = {}): Fam => ({
	voiceStt: 'server',
	voiceTts: 'server',
	voiceElevenKey: null,
	voiceElevenVoice: null,
	...over
});
const eleven = fam({
	voiceStt: 'elevenlabs',
	voiceTts: 'elevenlabs',
	voiceElevenKey: 'sealed',
	voiceElevenVoice: 'v1'
});

function fakeFetch(handler: (url: string) => Response | null) {
	const urls: string[] = [];
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string) => {
			urls.push(url);
			const res = handler(url);
			return res ? Promise.resolve(res) : Promise.reject(new Error('offline'));
		})
	);
	return urls;
}
const mp3 = () => new Response(new Uint8Array([1]), { headers: { 'content-type': 'audio/mpeg' } });

beforeEach(() => {
	env.VOICE_STT_URL = 'http://whisper.test';
	speech.forgetSpoken();
	clearSpeechCache();
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('maySpeak', () => {
	it('feste Ansagen immer, eigene Antworten nur für dieses Tablet und nur kurz', () => {
		expect(speech.maySpeak('t1', 'Ich habe nichts gehört.')).toBe(true);
		expect(speech.maySpeak('t1', 'Beliebiger Text')).toBe(false);
		speech.rememberSpoken('t1', 'Es ist 8 Uhr.', 1000);
		expect(speech.maySpeak('t1', 'Es ist 8 Uhr.', 2000)).toBe(true);
		expect(speech.maySpeak('t2', 'Es ist 8 Uhr.', 2000)).toBe(false);
		expect(speech.maySpeak('t1', 'Es ist 8 Uhr.', 1000 + 10 * 60_000 + 1)).toBe(false);
	});
	it('vergisst alte Antworten, wenn viele kommen', () => {
		for (let i = 0; i < 25; i++) speech.rememberSpoken('t1', `Antwort ${i}`);
		expect(speech.maySpeak('t1', 'Antwort 0')).toBe(false);
		expect(speech.maySpeak('t1', 'Antwort 24')).toBe(true);
		speech.rememberSpoken('t1', '');
		expect(speech.maySpeak('t1', '')).toBe(false);
	});
});

describe('serverSpeaks / serverHears', () => {
	it('Server-Stimme nur mit Whisper-Dienst', () => {
		expect(speech.serverSpeaks(fam())).toBe(true);
		env.VOICE_STT_URL = undefined;
		expect(speech.serverSpeaks(fam())).toBe(false);
		expect(speech.serverHears(fam())).toBe(false);
	});
	it('ElevenLabs braucht Schlüssel (und zum Sprechen eine Stimme)', () => {
		env.VOICE_STT_URL = undefined;
		expect(speech.serverSpeaks(eleven)).toBe(true);
		expect(speech.serverHears(eleven)).toBe(true);
		expect(speech.serverSpeaks({ ...eleven, voiceElevenVoice: null })).toBe(false);
		expect(speech.serverHears({ ...eleven, voiceElevenKey: null })).toBe(false);
	});
	it('„Tablet“ heißt: der Server liefert kein Audio', () => {
		expect(speech.serverSpeaks(fam({ voiceTts: 'tablet' }))).toBe(false);
		expect(speech.serverSpeaks(fam({ voiceTts: 'quatsch' }))).toBe(false);
	});
});

describe('speechChain / speakWith', () => {
	it('ElevenLabs zuerst, die Server-Stimme als Ersatz', async () => {
		expect(await speech.speechChain(eleven)).toEqual([
			{ provider: 'elevenlabs', key: 'plain:sealed', voice: 'v1' },
			{ provider: 'server' }
		]);
		expect(await speech.speechChain(fam({ voiceTts: 'tablet' }))).toEqual([]);
	});
	it('unlesbarer Schlüssel: nur die Server-Stimme', async () => {
		expect(await speech.speechChain({ ...eleven, voiceElevenKey: 'kaputt' })).toEqual([
			{ provider: 'server' }
		]);
	});
	it('fällt bei ElevenLabs-Fehlern auf die Server-Stimme zurück', async () => {
		const urls = fakeFetch((url) =>
			url.startsWith('https://eleven.test') ? new Response('', { status: 402 }) : mp3()
		);
		const result = await speech.speakWith(await speech.speechChain(eleven), 'Hallo');
		expect(result.provider).toBe('server');
		expect(urls).toHaveLength(2);
	});
	it('wirft, wenn keine Stimme klappt', async () => {
		fakeFetch(() => null);
		await expect(speech.speakWith([{ provider: 'server' }], 'Hallo')).rejects.toThrow(
			/nicht erreichbar/
		);
		await expect(speech.speakWith([], 'Hallo')).rejects.toThrow(/Keine Stimme/);
	});
});

describe('transcribeFor', () => {
	const wav = new Blob([new Uint8Array([1, 2])]);
	const hints = { prompt: 'Namen: Lina.', terms: ['Lina'] };

	it('erkennt mit ElevenLabs, wenn gewählt', async () => {
		const urls = fakeFetch(() => Response.json({ text: ' Hallo  Lina ' }));
		expect(await speech.transcribeFor(eleven, wav, hints)).toBe('Hallo Lina');
		expect(urls).toEqual(['https://eleven.test/v1/speech-to-text']);
	});
	it('fällt auf Whisper zurück, wenn ElevenLabs ausfällt', async () => {
		const urls = fakeFetch((url) =>
			url.startsWith('https://eleven.test')
				? new Response('', { status: 401 })
				: Response.json({ text: 'Whisper' })
		);
		expect(await speech.transcribeFor(eleven, wav, hints)).toBe('Whisper');
		expect(urls[1]).toBe('http://whisper.test/v1/audio/transcriptions');
	});
	it('ohne Whisper: Fehler von ElevenLabs als SttError', async () => {
		env.VOICE_STT_URL = undefined;
		fakeFetch(() => new Response('', { status: 401 }));
		await expect(speech.transcribeFor(eleven, wav, hints)).rejects.toThrow(/API-Schlüssel/);
	});
	it('sonst Whisper', async () => {
		const urls = fakeFetch(() => Response.json({ text: 'Hallo' }));
		expect(await speech.transcribeFor(fam(), wav, hints)).toBe('Hallo');
		expect(urls).toEqual(['http://whisper.test/v1/audio/transcriptions']);
	});
});

it('isSttProvider', () => {
	expect(speech.isSttProvider('elevenlabs')).toBe(true);
	expect(speech.isSttProvider('tablet')).toBe(false);
});
