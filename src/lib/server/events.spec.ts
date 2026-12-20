import { describe, expect, it, vi } from 'vitest';
import { listenerCount, publish, subscribe } from './events';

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
