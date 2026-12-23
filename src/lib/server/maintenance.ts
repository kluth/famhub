import { refreshStaleHolidays } from './holidays.js';
import { cleanupOrga } from './orga-cleanup.js';
import { and, isNotNull, lt } from 'drizzle-orm';
import { db } from './db/index.js';
import { noticeLog, posts } from './db/schema.js';
import { refreshWasteFeeds } from './waste.js';
import { prunePurchases } from './shopping.js';
import { cleanupTogether } from './together.js';

const HOUR = 60 * 60 * 1000;
/** Abgelaufene Pinnwand-Nachrichten werden noch so lange aufbewahrt, bevor sie gelöscht werden. */
const EXPIRED_POST_RETENTION_MS = 7 * 24 * HOUR;

let timer: ReturnType<typeof setInterval> | null = null;

export async function cleanupExpiredPosts(now = new Date()) {
	const cutoff = new Date(now.getTime() - EXPIRED_POST_RETENTION_MS);
	await db.delete(posts).where(and(isNotNull(posts.expiresAt), lt(posts.expiresAt, cutoff)));
}

/** Verschickte Tages-Hinweise werden nach 60 Tagen vergessen. */
export async function cleanupNoticeLog(now = new Date()) {
	await db
		.delete(noticeLog)
		.where(lt(noticeLog.createdAt, new Date(now.getTime() - 60 * 24 * HOUR)));
}

/** Stündliche Aufräumarbeiten im Hintergrund. */
export function startMaintenance() {
	if (timer) return;
	timer = setInterval(() => {
		cleanupExpiredPosts().catch((e) => console.error('Aufräumen fehlgeschlagen', e));
		cleanupNoticeLog().catch((e) => console.error('Aufräumen fehlgeschlagen', e));
		refreshWasteFeeds().catch((e) => console.error('Abfuhrkalender fehlgeschlagen', e));
		refreshStaleHolidays().catch((e) => console.error('Schulferien fehlgeschlagen', e));
		cleanupOrga().catch((e) => console.error('Aufräumen fehlgeschlagen', e));
		prunePurchases().catch((e) => console.error('Aufräumen fehlgeschlagen', e));
		cleanupTogether().catch((e) => console.error('Aufräumen fehlgeschlagen', e));
	}, HOUR);
	timer.unref();
}
