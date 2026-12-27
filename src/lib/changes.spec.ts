import { describe, expect, it } from 'vitest';
import { mayUndo, undoableByVoice, voiceHow, wantsEcho } from './changes';

describe('Änderungsprotokoll', () => {
	it('erkennt, woher FamHub die Person kennt', () => {
		expect(voiceHow(null, null, null)).toBe('unbekannt');
		expect(voiceHow('a', 'a', 'b')).toBe('stimme');
		expect(voiceHow('b', 'a', 'b')).toBe('angemeldet');
		expect(voiceHow('c', 'a', 'b')).toBe('genannt');
	});

	it('Echo nur, wenn es nicht ein sicher erkannter Elternteil war', () => {
		expect(wantsEcho('parent', 'stimme')).toBe(false);
		expect(wantsEcho('parent', 'angemeldet')).toBe(false);
		expect(wantsEcho('parent', 'genannt')).toBe(true);
		expect(wantsEcho('child', 'angemeldet')).toBe(true);
		expect(wantsEcho(null, 'unbekannt')).toBe(true);
	});

	it('„Zurück!“ nur am selben Tablet und in den ersten 10 Minuten', () => {
		const at = new Date('2026-12-27T10:00:00Z');
		const change = {
			channel: 'voice',
			deviceId: 'd1',
			undo: { type: 'tally.remove' as const, tallyId: 't' },
			undoneAt: null,
			at
		};
		expect(undoableByVoice(change, 'd1', new Date('2026-12-27T10:09:00Z'))).toBe(true);
		expect(undoableByVoice(change, 'd1', new Date('2026-12-27T10:11:00Z'))).toBe(false);
		expect(undoableByVoice(change, 'd2', new Date('2026-12-27T10:01:00Z'))).toBe(false);
		expect(undoableByVoice({ ...change, undoneAt: at }, 'd1', at)).toBe(false);
		expect(undoableByVoice({ ...change, channel: 'app' }, 'd1', at)).toBe(false);
	});

	it('zurücknehmen: Eltern alles, sonst nur Eigenes', () => {
		const change = {
			memberId: 'k',
			undo: { type: 'rule.drop' as const, ruleId: 'r' },
			undoneAt: null
		};
		expect(mayUndo(change, { id: 'p', role: 'parent' })).toBe(true);
		expect(mayUndo(change, { id: 'k', role: 'child' })).toBe(true);
		expect(mayUndo(change, { id: 'x', role: 'child' })).toBe(false);
		expect(mayUndo({ ...change, undo: null }, { id: 'p', role: 'parent' })).toBe(false);
	});
});
