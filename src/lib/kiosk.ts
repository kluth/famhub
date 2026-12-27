import { getContext, setContext } from 'svelte';
import type { SubmitFunction } from '$app/forms';
import type { QuickKey } from './quick.js';

export type KioskMember = {
	id: string;
	displayName: string;
	avatar: string;
	color: string;
	role: 'parent' | 'child' | 'guest';
	hasPin: boolean;
};

/** Gemeinsamer Zustand aller Kiosk-Seiten (Anmeldung, Hinweise). */
export interface KioskContext {
	readonly activeMember: KioskMember | null;
	/**
	 * Führt `action` aus – vorher ggf. Anmeldung per Avatar/PIN anfordern.
	 * `once`: eine persönliche Wahl (Abstimmen, „Will ich mit“). Sie zählt nur für jemanden,
	 * der sich gerade eben dafür ausgewiesen hat – sonst wird abgemeldet und neu gefragt,
	 * damit niemand aus Versehen für die zuletzt angemeldete Person abstimmt.
	 */
	withMember(action: () => void, prompt?: string, opts?: { once?: boolean }): void;
	notify(text: string): void;
	/** Laut sagen, wenn die Sprachausgabe an ist (z. B. Rückfrage vor dem Löschen) */
	say(text: string): void;
	/** Die Startseite meldet, welche große Ansicht sie gerade zeigt (für den Schnellzugriff) */
	showing(board: QuickKey | null): void;
	/** Von der Kamera erkannt und begrüßt (nicht angemeldet): die Startseite zeigt die Karte */
	readonly recognized: string | null;
	clearRecognized(): void;
	/** Die Startseite meldet ihr Blättern (Knopf unten rechts in der Leiste) */
	pager(pager: KioskPager | null): void;
}

export type KioskPager = { label: string; next: () => void };

const KEY = Symbol('kiosk');

/** Formularfeld: für wen das Tablet eine Aktion hält */
export const KIOSK_AS = 'kioskAs';

/** So lange nach dem Antippen des eigenen Bildes zählt eine persönliche Wahl ohne neue Frage */
export const KIOSK_FRESH_MS = 30_000;

export function setKioskContext(ctx: KioskContext) {
	setContext(KEY, ctx);
}

export function kiosk(): KioskContext {
	return getContext<KioskContext>(KEY);
}

export type SessionResult = {
	ok: boolean;
	error?: string;
	/** Bei Gesicht: wer erkannt wurde, bzw. warum nicht */
	memberId?: string;
	name?: string;
	reason?: string;
};

/** Ruft /kiosk/session auf (JSON, siehe Endpunkt). */
export async function kioskSession(
	method: 'POST' | 'PUT' | 'DELETE',
	body: Record<string, unknown> = {}
): Promise<SessionResult> {
	try {
		const res = await fetch('/kiosk/session', {
			method,
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
		if (!res.headers.get('content-type')?.includes('application/json')) {
			return { ok: false, error: 'Verbindung unterbrochen.' };
		}
		return (await res.json()) as SessionResult;
	} catch {
		return { ok: false, error: 'Keine Verbindung zum Server.' };
	}
}

/** Abgeschickte Tablet-Formulare, deren Antwort noch aussteht */
const inflight = new Set<Promise<void>>();

/**
 * Warten, bis abgeschickte Formulare beantwortet sind (höchstens `maxMs`) – erst danach darf
 * sich das Tablet abmelden, sonst käme die Abmeldung womöglich vor der Stimme an.
 */
export async function kioskSettled(maxMs = 5000): Promise<void> {
	if (!inflight.size) return;
	await Promise.race([
		Promise.allSettled([...inflight]),
		new Promise((resolve) => setTimeout(resolve, maxMs))
	]);
}

/** Formular-Handler für Kiosk-Seiten: Fehler als Hinweis anzeigen, Erfolg melden. */
export function kioskSubmit(
	ctx: KioskContext,
	onSuccess?: (data: Record<string, unknown> | undefined) => void
): SubmitFunction {
	return ({ formData }) => {
		// Für wen das Tablet die Aktion hält – der Server lehnt ab, wenn inzwischen
		// jemand anderes angemeldet ist (siehe requireKioskMember)
		formData.set(KIOSK_AS, ctx.activeMember?.id ?? '');
		let done = () => {};
		const pending = new Promise<void>((resolve) => (done = resolve));
		inflight.add(pending);
		return async ({ result, update }) => {
			try {
				await update({ reset: false, invalidateAll: true });
				if (result.type === 'success') onSuccess?.(result.data);
				else if (result.type === 'failure') {
					const error = (result.data as { error?: string } | undefined)?.error;
					ctx.notify(error ?? 'Das hat nicht geklappt.');
				} else if (result.type === 'error') ctx.notify('Fehler – bitte nochmal versuchen.');
			} finally {
				inflight.delete(pending);
				done();
			}
		};
	};
}
