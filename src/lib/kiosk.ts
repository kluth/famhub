import { getContext, setContext } from 'svelte';
import type { SubmitFunction } from '$app/forms';

export type KioskMember = {
	id: string;
	displayName: string;
	avatar: string;
	color: string;
	role: 'parent' | 'child';
	hasPin: boolean;
};

/** Gemeinsamer Zustand aller Kiosk-Seiten (Anmeldung, Hinweise). */
export interface KioskContext {
	readonly activeMember: KioskMember | null;
	/** Führt `action` aus – vorher ggf. Anmeldung per Avatar/PIN anfordern. */
	withMember(action: () => void, prompt?: string): void;
	notify(text: string): void;
}

const KEY = Symbol('kiosk');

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

/** Formular-Handler für Kiosk-Seiten: Fehler als Hinweis anzeigen, Erfolg melden. */
export function kioskSubmit(
	ctx: KioskContext,
	onSuccess?: (data: Record<string, unknown> | undefined) => void
): SubmitFunction {
	return () =>
		async ({ result, update }) => {
			await update({ reset: false, invalidateAll: true });
			if (result.type === 'success') onSuccess?.(result.data);
			else if (result.type === 'failure') {
				const error = (result.data as { error?: string } | undefined)?.error;
				ctx.notify(error ?? 'Das hat nicht geklappt.');
			} else if (result.type === 'error') ctx.notify('Fehler – bitte nochmal versuchen.');
		};
}
