/**
 * Verbindungswächter: Google, Picnic, Untis, Müll-Kalender (iCal) und Wetter. Gestörte
 * Verbindungen melden sich beim Besitzer mit „neu verbinden“; am Tablet leuchtet ein Punkt.
 */

export type ConnectionKey = 'google' | 'picnic' | 'untis' | 'waste' | 'weather';

export type ConnectionState = {
	key: ConnectionKey;
	/** Bei mehreren Google-Konten: welches */
	id: string;
	label: string;
	/** Zuletzt erfolgreich (null: noch nie oder unbekannt) */
	okAt: Date | null;
	error: string | null;
	/** Wo man es neu verbindet */
	href: string;
	/** Wem die Verbindung gehört (null: allen Eltern) */
	ownerId: string | null;
};

/** Ohne Fehler, aber so lange schon kein Abgleich mehr: auch gestört */
export const STALE_HOURS: Record<ConnectionKey, number> = {
	google: 6,
	picnic: 24 * 7,
	untis: 48,
	waste: 24 * 10,
	weather: 6
};

/** Erst melden, wenn es so lange gestört ist (kurze Aussetzer bleiben still) */
export const GRACE_MINUTES = 60;

export type ConnectionIssue = ConnectionState & { problem: string };

export function connectionIssue(c: ConnectionState, now: Date): ConnectionIssue | null {
	const staleMs = STALE_HOURS[c.key] * 3_600_000;
	if (c.error) return { ...c, problem: c.error };
	if (c.okAt && now.getTime() - c.okAt.getTime() > staleMs) {
		return { ...c, problem: 'Seit längerer Zeit kein Abgleich mehr.' };
	}
	return null;
}

/** Lange genug gestört, um jemanden zu stören? */
export function worthTelling(issue: ConnectionIssue, now: Date): boolean {
	if (!issue.okAt) return true;
	return now.getTime() - issue.okAt.getTime() > GRACE_MINUTES * 60_000;
}

/** Text für den Statuspunkt am Tablet */
export function statusText(issues: { label: string }[]): string | null {
	if (issues.length === 0) return null;
	const names = issues.map((i) => i.label);
	return `Verbindung gestört: ${names.join(', ')}`;
}

/** Einmal je Störung melden: Schlüssel bleibt gleich, solange der letzte Erfolg derselbe ist */
export function issueKey(issue: Pick<ConnectionIssue, 'key' | 'id' | 'okAt'>): string {
	return `conn:${issue.key}:${issue.id}:${issue.okAt?.toISOString() ?? 'nie'}`;
}
