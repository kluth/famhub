import { describe, expect, it } from 'vitest';
import { parseTimer, parseUtterance, type VoiceContext } from './intents.js';
import { tokenize } from './text.js';
import { durationWords } from '#lib/server/voice/handle.js';

const t = (s: string) => parseTimer(tokenize(s));

describe('Sprach-Timer', () => {
	it('erkennt Dauer und Bezeichnung', () => {
		expect(t('Zwei Minuten Zähneputzen')).toEqual({ seconds: 120, label: 'Zähneputzen' });
		expect(t('Stell einen Timer auf fünf Minuten')).toEqual({ seconds: 300, label: '' });
		expect(t('Timer 30 Sekunden')).toEqual({ seconds: 30, label: '' });
		expect(t('Bitte 3 Minuten Hände waschen')).toEqual({ seconds: 180, label: 'Hände waschen' });
		expect(t('Eine halbe Minute')).toEqual({ seconds: 30, label: '' });
		expect(t('Starte einen Wecker für zehn Minuten Aufräumen')).toEqual({
			seconds: 600,
			label: 'Aufräumen'
		});
		expect(t('Zähneputzen Timer zwei Minuten')).toEqual({ seconds: 120, label: 'Zähneputzen' });
		expect(t('eine Stunde lesen')).toEqual({ seconds: 3600, label: 'lesen' });
		expect(t('zwanzig Minuten Mittagsschlaf')?.seconds).toBe(1200);
	});

	it('nicht bei anderen Sätzen', () => {
		expect(t('In zehn Minuten gibt es Essen')).toBe(null);
		expect(t('Ich habe zwei Minuten Zähne geputzt')).toBe(null);
		expect(t('Minuten')).toBe(null);
		expect(t('Timer')).toBe(null);
		expect(t('zwei Stunden fernsehen')).toBe(null);
		expect(t('Timer 2 Sekunden')).toBe(null);
		expect(t('viele Minuten')).toBe(null);
	});

	it('als Absicht erkannt', () => {
		const ctx: VoiceContext = {
			today: '2026-12-16',
			members: [],
			chores: [{ id: 'teeth', title: 'Zähne putzen' }],
			lists: [],
			specials: [],
			wakeWord: 'hallo tablet'
		};
		expect(parseUtterance('Hallo Tablet, zwei Minuten Zähneputzen', ctx).intent).toEqual({
			kind: 'timer',
			seconds: 120,
			label: 'Zähneputzen'
		});
	});

	it('Dauer in Worten', () => {
		expect(durationWords(30)).toBe('30 Sekunden');
		expect(durationWords(60)).toBe('eine Minute');
		expect(durationWords(120)).toBe('2 Minuten');
		expect(durationWords(90)).toBe('eine Minute 30');
	});
});
