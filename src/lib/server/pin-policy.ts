export const PIN_FREE_ATTEMPTS = 5;
const BASE_LOCK_MS = 60_000;
const MAX_LOCK_MS = 60 * 60_000;

/**
 * Sperrdauer nach einem Fehlversuch: Nach 5 Fehlversuchen 1 Minute,
 * danach verdoppelt sich die Sperre mit jedem weiteren Fehlversuch (max. 1 Stunde).
 */
export function lockDurationMs(failedAttempts: number): number {
	if (failedAttempts < PIN_FREE_ATTEMPTS) return 0;
	return Math.min(BASE_LOCK_MS * 2 ** (failedAttempts - PIN_FREE_ATTEMPTS), MAX_LOCK_MS);
}
