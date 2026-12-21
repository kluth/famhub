import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ ELEVENLABS_API_URL: 'https://eleven.test' }));

const { ElevenLabsError, elevenSpeech, elevenTranscribe, elevenVoices, keyterms } =
	await import('./elevenlabs.js');

type Call = { url: string; init: RequestInit };
function fakeFetch(...responses: Response[]) {
	const calls: Call[] = [];
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string, init: RequestInit) => {
			calls.push({ url, init });
			const next = responses.shift();
			return next ? Promise.resolve(next) : Promise.reject(new Error('offline'));
		})
	);
	return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('keyterms', () => {
	it('lässt Namen und Aufgaben durch, ohne Emojis und Doppelte', () => {
		expect(keyterms(['Lina', 'lina', '🪥 Zähne putzen', 'Tom'])).toEqual([
			'Lina',
			'Zähne putzen',
			'Tom'
		]);
	});
	it('verwirft zu lange Begriffe und mehr als fünf Wörter', () => {
		expect(keyterms(['x'.repeat(51), 'eins zwei drei vier fünf sechs', 'ok'])).toEqual(['ok']);
	});
	it('entfernt verbotene Zeichen und begrenzt die Anzahl', () => {
		expect(keyterms(['<Mia>', '{Ben}'])).toEqual(['Mia', 'Ben']);
		expect(keyterms(['a', 'b', 'c'], 2)).toEqual(['a', 'b']);
		expect(keyterms(['  ', '🎉'])).toEqual([]);
	});
});

describe('elevenVoices', () => {
	it('liest die Stimmen und schickt den Schlüssel im Header', async () => {
		const calls = fakeFetch(
			Response.json({
				voices: [
					{ voice_id: 'abc123', name: 'Anna' },
					{ voice_id: 'ohne-name' },
					{ voice_id: 'bad id!', name: 'X' },
					{ name: 'ohne id' }
				]
			})
		);
		expect(await elevenVoices('sk_test')).toEqual([
			{ id: 'abc123', name: 'Anna' },
			{ id: 'ohne-name', name: 'ohne-name' }
		]);
		expect(calls[0]?.url).toBe('https://eleven.test/v2/voices?page_size=100');
		expect(new Headers(calls[0]?.init.headers).get('xi-api-key')).toBe('sk_test');
	});
	it('meldet einen abgelehnten Schlüssel verständlich', async () => {
		fakeFetch(new Response('nope', { status: 401 }));
		await expect(elevenVoices('sk_bad')).rejects.toThrow(/lehnt den API-Schlüssel ab/);
	});
	it('meldet ein aufgebrauchtes Kontingent', async () => {
		fakeFetch(new Response('', { status: 429 }));
		await expect(elevenVoices('k')).rejects.toThrow(/Kontingent/);
	});
	it('wirft ElevenLabsError, wenn der Dienst nicht erreichbar ist', async () => {
		fakeFetch();
		await expect(elevenVoices('k')).rejects.toBeInstanceOf(ElevenLabsError);
	});
	it('kommt mit unerwarteten Antworten klar', async () => {
		fakeFetch(Response.json({ voices: 'x' }));
		expect(await elevenVoices('k')).toEqual([]);
	});
});

describe('elevenSpeech', () => {
	it('fordert deutsches MP3 mit dem schnellen Modell an', async () => {
		const calls = fakeFetch(
			new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/mpeg' } })
		);
		const speech = await elevenSpeech('sk', 'voice-1', 'Hallo');
		expect(speech.type).toBe('audio/mpeg');
		expect(speech.audio.byteLength).toBe(3);
		expect(calls[0]?.url).toBe(
			'https://eleven.test/v1/text-to-speech/voice-1?output_format=mp3_44100_64'
		);
		expect(JSON.parse(calls[0]?.init.body as string)).toEqual({
			text: 'Hallo',
			model_id: 'eleven_flash_v2_5',
			language_code: 'de'
		});
	});
	it('lehnt Antworten ohne Audio ab', async () => {
		fakeFetch(Response.json({ ok: true }));
		await expect(elevenSpeech('sk', 'v', 'x')).rejects.toThrow(/kein Audio/);
		fakeFetch(new Response(new Uint8Array(), { headers: { 'content-type': 'audio/mpeg' } }));
		await expect(elevenSpeech('sk', 'v', 'x')).rejects.toThrow(/unbrauchbare/);
		fakeFetch(new Response('boom', { status: 500 }));
		await expect(elevenSpeech('sk', 'v', 'x')).rejects.toThrow(/500: boom/);
	});
});

describe('elevenTranscribe', () => {
	const wav = new Blob([new Uint8Array([82, 73, 70, 70])], { type: 'audio/wav' });

	it('schickt Aufnahme, Sprache und Begriffe und liefert den Text', async () => {
		const calls = fakeFetch(Response.json({ text: 'Ich habe Zähne geputzt' }));
		expect(await elevenTranscribe('sk', wav, ['Lina', 'Tom'])).toBe('Ich habe Zähne geputzt');
		const form = calls[0]?.init.body as FormData;
		expect(calls[0]?.url).toBe('https://eleven.test/v1/speech-to-text');
		expect(form.get('model_id')).toBe('scribe_v3');
		expect(form.get('language_code')).toBe('de');
		expect(form.get('tag_audio_events')).toBe('false');
		expect(form.getAll('keyterms')).toEqual(['Lina', 'Tom']);
		expect(form.get('file')).toBeInstanceOf(Blob);
	});
	it('versucht es ohne Begriffe noch einmal, wenn sie abgelehnt werden', async () => {
		const calls = fakeFetch(
			new Response('bad keyterms', { status: 422 }),
			Response.json({ text: 'Hallo' })
		);
		expect(await elevenTranscribe('sk', wav, ['X'])).toBe('Hallo');
		expect((calls[1]?.init.body as FormData).getAll('keyterms')).toEqual([]);
	});
	it('ohne Begriffe kein zweiter Versuch', async () => {
		const calls = fakeFetch(new Response('bad', { status: 400 }));
		await expect(elevenTranscribe('sk', wav)).rejects.toThrow(/400/);
		expect(calls).toHaveLength(1);
	});
	it('liefert leeren Text bei unerwarteter Antwort', async () => {
		fakeFetch(Response.json({ words: [] }));
		expect(await elevenTranscribe('sk', wav)).toBe('');
	});
});
