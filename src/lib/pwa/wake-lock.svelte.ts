/**
 * Hält den Bildschirm an (Screen Wake Lock), z. B. beim Einkaufen mit der
 * Liste in der Hand. Der Browser gibt die Sperre frei, sobald die Seite im
 * Hintergrund ist; kommt sie zurück, wird sie neu angefordert.
 */
type Sentinel = { release(): Promise<void>; addEventListener(t: 'release', f: () => void): void };
type WakeLockApi = { request(type: 'screen'): Promise<Sentinel> };

export class ScreenWakeLock {
	wanted = $state(false);
	active = $state(false);
	readonly supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
	private sentinel: Sentinel | null = null;

	private onVisible = () => {
		if (document.visibilityState === 'visible' && this.wanted) void this.acquire();
	};

	private async acquire() {
		if (!this.supported || this.sentinel) return;
		try {
			const api = (navigator as Navigator & { wakeLock: WakeLockApi }).wakeLock;
			this.sentinel = await api.request('screen');
			this.active = true;
			this.sentinel.addEventListener('release', () => {
				this.sentinel = null;
				this.active = false;
			});
		} catch {
			this.active = false;
		}
	}

	async set(on: boolean) {
		this.wanted = on;
		if (on) await this.acquire();
		else await this.sentinel?.release();
	}

	/** Für `$effect`: meldet sich bei Sichtbarkeitswechseln an und räumt auf. */
	attach() {
		document.addEventListener('visibilitychange', this.onVisible);
		return () => {
			document.removeEventListener('visibilitychange', this.onVisible);
			void this.sentinel?.release();
		};
	}
}
