/**
 * Spieleabend im Browser: Live-Stand per Server-Sent Events, auf alten Geräten ohne
 * EventSource jede Sekunde nachfragen. Spielzüge gehen als JSON an /spiel/CODE/aktion.
 */
import type { RoomView } from '#lib/server/spieleabend.js';

export type { RoomView };

export function connectRoom(
	code: string,
	onState: (view: RoomView, offsetMs: number) => void,
	onGone: () => void
): () => void {
	let stopped = false;
	const receive = (view: RoomView) => onState(view, view.serverNow - Date.now());
	if (typeof EventSource !== 'undefined') {
		const source = new EventSource(`/spiel/${code}/stream`);
		source.addEventListener('state', (e: MessageEvent<string>) =>
			receive(JSON.parse(e.data) as RoomView)
		);
		source.addEventListener('gone', () => {
			source.close();
			if (!stopped) onGone();
		});
		return () => {
			stopped = true;
			source.close();
		};
	}
	const poll = async () => {
		if (stopped) return;
		try {
			const res = await fetch(`/spiel/${code}/stream?once=1`, { cache: 'no-store' });
			if (res.status === 404 || res.status === 403) return onGone();
			const body = (await res.json()) as RoomView | { gone: true };
			if ('gone' in body) return onGone();
			receive(body);
		} catch {
			// kurz weg – gleich nochmal
		}
		setTimeout(() => void poll(), 1000);
	};
	void poll();
	return () => {
		stopped = true;
	};
}

export async function sendMove(
	code: string,
	body: Record<string, unknown>
): Promise<{ ok: boolean; error?: string; result?: string }> {
	try {
		const res = await fetch(`/spiel/${code}/aktion`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', accept: 'application/json' },
			body: JSON.stringify(body)
		});
		const data = (await res.json().catch(() => ({}))) as {
			error?: string;
			message?: string;
			result?: string;
		};
		if (res.ok) return { ok: true, result: data.result };
		return { ok: false, error: data.error ?? data.message ?? 'Das hat nicht geklappt.' };
	} catch {
		return { ok: false, error: 'Keine Verbindung – nochmal versuchen.' };
	}
}

/** Restsekunden bis zur Frist, mit der Uhr des Servers verrechnet */
export function secondsLeft(deadline: number | null, offsetMs: number, now: number): number {
	if (deadline === null) return 0;
	return Math.max(0, Math.ceil((deadline - (now + offsetMs)) / 1000));
}

/** Anteil der verbleibenden Zeit (1 = gerade angefangen, 0 = abgelaufen) */
export function timeLeftShare(
	deadline: number | null,
	durationMs: number,
	offsetMs: number,
	now: number
): number {
	if (deadline === null || durationMs <= 0) return 0;
	return Math.max(0, Math.min(1, (deadline - (now + offsetMs)) / durationMs));
}
