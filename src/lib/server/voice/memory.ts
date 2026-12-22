/**
 * Kurzes Gedächtnis je Tablet: der letzte verstandene Satz und die letzten Wortwechsel.
 * Nur im Arbeitsspeicher und nur ein paar Minuten – genug für Nachfragen.
 */
import type { VoiceMemory, VoiceTurn } from '#lib/voice/context.js';
import type { VoiceIntent } from '#lib/voice/intents.js';

export const MEMORY_MS = 3 * 60 * 1000;
const MAX_TURNS = 6;

type Entry = VoiceMemory & { turns: VoiceTurn[]; at: number };

const store = new Map<string, Entry>();

export function recall(deviceId: string, now = Date.now()): Entry | null {
	const entry = store.get(deviceId);
	if (!entry) return null;
	if (now - entry.at > MEMORY_MS) {
		store.delete(deviceId);
		return null;
	}
	return entry;
}

export function remember(
	deviceId: string,
	turn: VoiceTurn,
	understood: { last: VoiceIntent; speakerId: string | null } | null,
	now = Date.now()
) {
	const prev = recall(deviceId, now);
	const turns = [...(prev?.turns ?? []), turn].slice(-MAX_TURNS);
	// Unverstandenes ersetzt nicht den Zusammenhang
	const last = understood?.last ?? prev?.last;
	if (!last) {
		store.set(deviceId, {
			last: { kind: 'unknown' },
			say: turn.assistant,
			speakerId: null,
			turns,
			at: now
		});
		return;
	}
	store.set(deviceId, {
		last,
		say: turn.assistant,
		speakerId: understood?.speakerId ?? prev?.speakerId ?? null,
		turns,
		at: now
	});
	// Alte Einträge gelegentlich wegräumen
	if (store.size > 50) for (const [id, e] of store) if (now - e.at > MEMORY_MS) store.delete(id);
}

export function forget(deviceId: string) {
	store.delete(deviceId);
}

/** Nur für Tests */
export function forgetAll() {
	store.clear();
}
