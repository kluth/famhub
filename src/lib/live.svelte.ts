import { invalidate, invalidateAll } from '$app/navigation';
import { LIVE_TOPICS, liveKey, type LiveTopic } from './live-topics';

/**
 * Hält eine SSE-Verbindung zu /events und lädt bei Änderungen die betroffenen Daten neu.
 * EventSource verbindet sich bei Netzwerkfehlern selbst neu; nach einer Unterbrechung
 * wird einmal alles neu geladen, damit verpasste Änderungen ankommen.
 */
export class LiveConnection {
	connected = $state(false);
	private source: EventSource | null = null;
	private hadError = false;
	private retryTimer: ReturnType<typeof setTimeout> | null = null;
	private stopped = false;
	/** Thema selbst behandeln statt neu zu laden (true = erledigt), z. B. Fernbedienung */
	onTopic: ((topic: LiveTopic) => boolean) | null = null;

	start() {
		this.stopped = false;
		this.open();
		return () => this.stop();
	}

	stop() {
		this.stopped = true;
		if (this.retryTimer) clearTimeout(this.retryTimer);
		this.source?.close();
		this.source = null;
		this.connected = false;
	}

	private open() {
		const source = new EventSource('/events');
		this.source = source;

		source.addEventListener('ready', () => {
			this.connected = true;
			if (this.hadError) {
				this.hadError = false;
				void invalidateAll();
			}
		});

		source.addEventListener('change', (e: MessageEvent<string>) => {
			try {
				const { topic } = JSON.parse(e.data) as { topic: LiveTopic };
				if (this.onTopic?.(topic)) return;
				if ((LIVE_TOPICS as readonly string[]).includes(topic)) void invalidate(liveKey(topic));
			} catch {
				// ungültige Nachricht ignorieren
			}
		});

		source.addEventListener('unauthorized', () => {
			source.close();
			void invalidateAll();
		});

		source.onerror = () => {
			this.connected = false;
			this.hadError = true;
			// Bei HTTP-Fehlern (z. B. 401) gibt EventSource auf – dann selbst neu versuchen
			if (source.readyState === EventSource.CLOSED && !this.stopped) {
				this.retryTimer = setTimeout(() => {
					if (!this.stopped) {
						void invalidateAll();
						this.open();
					}
				}, 10_000);
			}
		};
	}
}
