/**
 * Benachrichtigungen an Familienmitglieder. Der Versand per Web Push wird in
 * push.ts registriert; ohne Konfiguration passiert hier nichts.
 */
export type Notice = {
	title: string;
	body: string;
	/** Pfad in der App, der beim Antippen geöffnet wird */
	url: string;
	/** Gleiche Tags ersetzen sich auf dem Handy statt sich zu stapeln */
	tag?: string;
	/** Art der Benachrichtigung – Nutzer können Arten abbestellen */
	kind: 'calendar' | 'chores' | 'board' | 'waste' | 'orga' | 'travel' | 'health' | 'family';
	/** Knöpfe in der Benachrichtigung, die direkt eine Form-Action ausführen */
	actions?: NoticeAction[];
	/** Ohne Ton und Vibration (z. B. das Änderungs-Echo) */
	silent?: boolean;
};

export type NoticeAction = {
	action: string;
	title: string;
	/** Pfad der Form-Action, z. B. `/app/chores/rewards?/fulfill` */
	post: `/app/${string}`;
	fields: Record<string, string>;
};

export type Audience = {
	familyId: string;
	onlyParents?: boolean;
	exceptMemberId?: string | null;
	/** Nur an diese Mitglieder (leer oder weggelassen: alle) */
	memberIds?: string[];
};

type Sender = (audience: Audience, notice: Notice) => Promise<void>;
let sender: Sender | null = null;

export function setNotificationSender(fn: Sender | null) {
	sender = fn;
}

/** Feuert und vergisst: Fehler beim Versand dürfen keine Aktion scheitern lassen. */
export function notify(audience: Audience, notice: Notice) {
	if (!sender) return;
	sender(audience, notice).catch((e: unknown) =>
		console.error('Benachrichtigung fehlgeschlagen', e)
	);
}
