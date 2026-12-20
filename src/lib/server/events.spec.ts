import { describe, expect, it, vi } from 'vitest';
import { closeAllStreams, listenerCount, onShutdown, publish, subscribe } from './events';

describe('Event-Bus', () => {
	it('stellt Ereignisse nur an die eigene Familie zu', () => {
		const a = vi.fn();
		const b = vi.fn();
		const offA = subscribe('familie-a', a);
		const offB = subscribe('familie-b', b);

		publish('familie-a', 'posts');
		expect(a).toHaveBeenCalledWith({ topic: 'posts' });
		expect(b).not.toHaveBeenCalled();

		offA();
		offB();
		expect(listenerCount()).toBe(0);
	});

	it('ein fehlerhafter Listener stoppt die anderen nicht', () => {
		const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
		const good = vi.fn();
		const off1 = subscribe('f', () => {
			throw new Error('kaputt');
		});
		const off2 = subscribe('f', good);
		publish('f', 'members');
		expect(good).toHaveBeenCalledOnce();
		off1();
		off2();
		spy.mockRestore();
	});
});

describe('Event-Bus – Verwaltung', () => {
	it('zählt Zuhörer je Familie und insgesamt', () => {
		const offs = [subscribe('x', vi.fn()), subscribe('x', vi.fn()), subscribe('y', vi.fn())];
		expect(listenerCount('x')).toBe(2);
		expect(listenerCount('y')).toBe(1);
		expect(listenerCount('z')).toBe(0);
		expect(listenerCount()).toBe(3);
		offs[0]();
		expect(listenerCount('x')).toBe(1);
		// Abmelden ist idempotent und lässt die anderen in Ruhe
		offs[0]();
		expect(listenerCount('x')).toBe(1);
		offs[1]();
		offs[2]();
		expect(listenerCount()).toBe(0);
	});

	it('eine Familie ohne Zuhörer wird nach dem letzten Abmelden neu angelegt', () => {
		const first = vi.fn();
		subscribe('neu', first)();
		const second = vi.fn();
		const off = subscribe('neu', second);
		publish('neu', 'chores');
		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledWith({ topic: 'chores' });
		off();
		publish('neu', 'chores'); // ohne Zuhörer: nichts passiert
		expect(second).toHaveBeenCalledOnce();
	});

	it('ein Zuhörer, der sich beim Zustellen abmeldet, stört die anderen nicht', () => {
		const later = vi.fn();
		const off = subscribe('f2', () => off());
		const off2 = subscribe('f2', later);
		publish('f2', 'posts');
		expect(later).toHaveBeenCalledOnce();
		expect(listenerCount('f2')).toBe(1);
		off2();
	});

	it('meldet fehlerhafte Zuhörer im Log', () => {
		const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
		const off = subscribe('f3', () => {
			throw new Error('kaputt');
		});
		publish('f3', 'posts');
		expect(spy).toHaveBeenCalledWith('Live-Listener fehlgeschlagen', expect.any(Error));
		off();
		spy.mockRestore();
	});

	it('schließt beim Herunterfahren alle offenen Streams', () => {
		const a = vi.fn();
		const b = vi.fn();
		const offA = onShutdown(a);
		onShutdown(b);
		offA();
		closeAllStreams();
		expect(a).not.toHaveBeenCalled();
		expect(b).toHaveBeenCalledOnce();
	});
});
