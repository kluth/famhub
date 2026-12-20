import type { LiveTopic } from '#lib/live-topics.js';

/**
 * In-Process-Event-Bus für Live-Updates, getrennt nach Familie.
 * Reicht für eine einzelne Server-Instanz (Heimserver). Für mehrere Instanzen
 * müsste er z. B. durch Postgres LISTEN/NOTIFY ersetzt werden.
 */
export type LiveEvent = { topic: LiveTopic };
type Listener = (event: LiveEvent) => void;

const listeners = new Map<string, Set<Listener>>();

export function subscribe(familyId: string, listener: Listener): () => void {
	let set = listeners.get(familyId);
	if (!set) {
		set = new Set();
		listeners.set(familyId, set);
	}
	set.add(listener);
	return () => {
		set.delete(listener);
		if (set.size === 0) listeners.delete(familyId);
	};
}

export function publish(familyId: string, topic: LiveTopic) {
	const set = listeners.get(familyId);
	if (!set) return;
	for (const listener of [...set]) {
		try {
			listener({ topic });
		} catch (e) {
			console.error('Live-Listener fehlgeschlagen', e);
		}
	}
}

export function listenerCount(familyId?: string): number {
	if (familyId) return listeners.get(familyId)?.size ?? 0;
	let total = 0;
	for (const set of listeners.values()) total += set.size;
	return total;
}

/** Beim Herunterfahren alle offenen Streams schließen, damit der Prozess nicht hängen bleibt. */
const shutdownHandlers = new Set<() => void>();
export function onShutdown(handler: () => void): () => void {
	shutdownHandlers.add(handler);
	return () => shutdownHandlers.delete(handler);
}
export function closeAllStreams() {
	for (const handler of [...shutdownHandlers]) handler();
}
