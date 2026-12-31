import { describe, expect, it } from 'vitest';
import {
	MAX_STAY_DAYS,
	areaPath,
	checkUntil,
	daysLeft,
	isDeviceKind,
	keyAction,
	nextInDirection,
	parseRemote,
	untilLabel,
	type Box
} from './tv';

describe('Kopplung auf Zeit', () => {
	it('leer heißt dauerhaft', () => {
		expect(checkUntil('', '2026-07-01')).toEqual({ ok: true, day: null });
		expect(checkUntil('  ', '2026-07-01')).toEqual({ ok: true, day: null });
	});

	it('nimmt heute bis zur Höchstdauer', () => {
		expect(checkUntil('2026-07-01', '2026-07-01')).toEqual({ ok: true, day: '2026-07-01' });
		expect(checkUntil('2026-07-14', '2026-07-01')).toEqual({ ok: true, day: '2026-07-14' });
		expect(checkUntil('2026-10-29', '2026-07-01')).toEqual({ ok: true, day: '2026-10-29' });
	});

	it('lehnt Vergangenheit, zu lang und Unsinn ab', () => {
		expect(checkUntil('2026-06-30', '2026-07-01')).toMatchObject({ ok: false });
		const tooLong = checkUntil('2026-10-30', '2026-07-01');
		expect(tooLong).toMatchObject({ ok: false });
		expect(!tooLong.ok && tooLong.error).toContain(String(MAX_STAY_DAYS));
		expect(checkUntil('2026-02-30', '2026-02-01')).toEqual({
			ok: false,
			error: 'Bitte ein gültiges Datum wählen.'
		});
		expect(checkUntil('morgen', '2026-07-01')).toMatchObject({ ok: false });
	});

	it('zählt die Tage bis zum Ablauf', () => {
		expect(daysLeft('2026-07-14', '2026-07-01')).toBe(13);
		expect(daysLeft('2026-07-01', '2026-07-01')).toBe(0);
		expect(daysLeft('2026-06-01', '2026-07-01')).toBe(0);
		expect(daysLeft('kaputt', '2026-07-01')).toBe(0);
		expect(untilLabel('2026-07-01', '2026-07-01')).toBe('heute (Mi., 1. Juli)');
		expect(untilLabel('2026-07-02', '2026-07-01')).toBe('morgen (Do., 2. Juli)');
		expect(untilLabel('2026-07-14', '2026-07-01')).toBe('Di., 14. Juli – noch 13 Tage');
	});

	it('kennt die Gerätearten', () => {
		expect(isDeviceKind('tv')).toBe(true);
		expect(isDeviceKind('tablet')).toBe(true);
		expect(isDeviceKind('toaster')).toBe(false);
	});
});

describe('Tasten der Fernbedienung', () => {
	it('Pfeile, Zurück und Start', () => {
		expect(keyAction('ArrowUp')).toEqual({ key: 'up' });
		expect(keyAction('ArrowDown')).toEqual({ key: 'down' });
		expect(keyAction('ArrowLeft')).toEqual({ key: 'left' });
		expect(keyAction('ArrowRight')).toEqual({ key: 'right' });
		expect(keyAction('Escape')).toEqual({ key: 'back' });
		expect(keyAction('GoBack')).toEqual({ key: 'back' });
		expect(keyAction('BrowserBack')).toEqual({ key: 'back' });
		expect(keyAction('Backspace')).toEqual({ key: 'back' });
		expect(keyAction('BrowserHome')).toEqual({ key: 'home' });
		expect(keyAction('Home')).toEqual({ key: 'home' });
	});

	it('Zurück-Tasten von Samsung und LG', () => {
		expect(keyAction('Unidentified', 10009)).toEqual({ key: 'back' });
		expect(keyAction('Unidentified', 461)).toEqual({ key: 'back' });
	});

	it('Farbtasten öffnen Bereiche, Ziffern die Kacheln', () => {
		expect(keyAction('ColorF0Red')).toEqual({ area: 'home' });
		expect(keyAction('ColorF1Green')).toEqual({ area: 'calendar' });
		expect(keyAction('Unidentified', 405)).toEqual({ area: 'chores' });
		expect(keyAction('Unidentified', 406)).toEqual({ area: 'shopping' });
		expect(keyAction('3')).toEqual({ digit: 3 });
		expect(keyAction('0')).toBeNull();
		expect(keyAction('a')).toBeNull();
		expect(keyAction('Enter')).toBeNull();
	});
});

describe('Räumliche Navigation', () => {
	// Zwei Reihen mit je drei Kacheln
	const grid: Box[] = [
		{ x: 0, y: 0, w: 100, h: 100 },
		{ x: 120, y: 0, w: 100, h: 100 },
		{ x: 240, y: 0, w: 100, h: 100 },
		{ x: 0, y: 120, w: 100, h: 100 },
		{ x: 120, y: 120, w: 100, h: 100 },
		{ x: 240, y: 120, w: 100, h: 100 }
	];

	it('springt zum direkten Nachbarn', () => {
		expect(nextInDirection(grid[0], grid, 'right')).toBe(1);
		expect(nextInDirection(grid[1], grid, 'left')).toBe(0);
		expect(nextInDirection(grid[1], grid, 'down')).toBe(4);
		expect(nextInDirection(grid[5], grid, 'up')).toBe(2);
	});

	it('am Rand gibt es kein Ziel', () => {
		expect(nextInDirection(grid[0], grid, 'left')).toBe(-1);
		expect(nextInDirection(grid[0], grid, 'up')).toBe(-1);
		expect(nextInDirection(grid[5], grid, 'right')).toBe(-1);
		expect(nextInDirection(grid[5], grid, 'down')).toBe(-1);
	});

	it('bevorzugt, was in der Spalte liegt, vor dem schräg Näheren', () => {
		const from: Box = { x: 0, y: 0, w: 300, h: 40 };
		const wide = [
			{ x: 400, y: 50, w: 50, h: 40 },
			{ x: 100, y: 200, w: 100, h: 40 }
		];
		expect(nextInDirection(from, wide, 'down')).toBe(1);
	});

	it('nimmt sich selbst nicht als Ziel', () => {
		expect(nextInDirection(grid[4], [grid[4]], 'down')).toBe(-1);
	});
});

describe('Befehle vom Handy', () => {
	it('Tasten und Bereiche', () => {
		expect(parseRemote('key:up')).toEqual({ kind: 'key', key: 'up' });
		expect(parseRemote('key:ok')).toEqual({ kind: 'key', key: 'ok' });
		expect(parseRemote('go:calendar')).toEqual({ kind: 'go', area: 'calendar' });
		expect(areaPath('calendar')).toBe('/kiosk/calendar');
		expect(areaPath('admin')).toBeNull();
	});

	it('Text zum Sprechen wird gekürzt und geglättet', () => {
		expect(parseRemote('say', '  Was gibt es   heute zu essen? ')).toEqual({
			kind: 'say',
			text: 'Was gibt es heute zu essen?'
		});
		expect(parseRemote('say', 'x'.repeat(400))).toMatchObject({ text: 'x'.repeat(300) });
		expect(parseRemote('say', '   ')).toBeNull();
	});

	it('Unbekanntes fällt weg', () => {
		expect(parseRemote('key:explode')).toBeNull();
		expect(parseRemote('go:/admin')).toBeNull();
		expect(parseRemote('eval:1')).toBeNull();
		expect(parseRemote('')).toBeNull();
	});
});
