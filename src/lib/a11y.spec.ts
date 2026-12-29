import { describe, expect, it } from 'vitest';
import { NO_PROFILE, hasProfile, isTextScale, parseA11y, replyHoldMs } from './a11y.js';

function form(entries: Record<string, string>) {
	const f = new FormData();
	for (const [k, v] of Object.entries(entries)) f.set(k, v);
	return f;
}

describe('Barrierefreiheitsprofil', () => {
	it('liest das Formular', () => {
		expect(parseA11y(form({ textScale: '150', slowSpeech: 'on' }))).toEqual({
			textScale: 150,
			slowSpeech: true,
			loudSpeech: false
		});
		expect(parseA11y(form({ textScale: '300', loudSpeech: 'on' }))).toEqual({
			textScale: 100,
			slowSpeech: false,
			loudSpeech: true
		});
		expect(parseA11y(form({}))).toEqual(NO_PROFILE);
	});

	it('kennt nur die angebotenen Größen', () => {
		expect(isTextScale(100)).toBe(true);
		expect(isTextScale(125)).toBe(true);
		expect(isTextScale(150)).toBe(true);
		expect(isTextScale(200)).toBe(false);
	});

	it('Profil an: Antworten bleiben doppelt so lange stehen', () => {
		expect(hasProfile(NO_PROFILE)).toBe(false);
		expect(hasProfile(null)).toBe(false);
		expect(hasProfile({ ...NO_PROFILE, textScale: 125 })).toBe(true);
		expect(hasProfile({ ...NO_PROFILE, slowSpeech: true })).toBe(true);
		expect(hasProfile({ ...NO_PROFILE, loudSpeech: true })).toBe(true);
		expect(replyHoldMs(5000, NO_PROFILE)).toBe(5000);
		expect(replyHoldMs(5000, { ...NO_PROFILE, loudSpeech: true })).toBe(10000);
	});
});
