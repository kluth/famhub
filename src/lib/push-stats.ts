/** Arten der Mitteilungen und die Bewertung der Push-Quote (JA-04) */
export const NOTICE_KINDS = [
	'calendar',
	'chores',
	'board',
	'waste',
	'orga',
	'travel',
	'health',
	'family'
] as const;

/** Ab so vielen Mitteilungen lohnt ein Urteil */
export const QUOTA_MIN_SENT = 8;
/** Darunter: „kaum geöffnet“ */
export const QUOTA_LOW = 0.1;

export type QuotaRow = { kind: string; sent: number; opened: number };

export function quota(row: QuotaRow): { rate: number | null; low: boolean } {
	if (row.sent <= 0) return { rate: null, low: false };
	const rate = Math.min(1, row.opened / row.sent);
	return { rate, low: row.sent >= QUOTA_MIN_SENT && rate < QUOTA_LOW };
}

export function quotaText(row: QuotaRow): string {
	const { rate } = quota(row);
	if (rate === null) return 'keine';
	return `${row.opened} von ${row.sent} geöffnet (${Math.round(rate * 100)} %)`;
}
