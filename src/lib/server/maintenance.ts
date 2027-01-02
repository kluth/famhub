import { releaseScheduledPosts } from './posts.js';
import { priceTick, searchTick } from './acquisitions.js';
import { researchTick } from './contract-research.js';
import { refreshStaleHolidays } from './holidays.js';
import { cleanupOrga } from './orga-cleanup.js';
import { and, isNotNull, lt } from 'drizzle-orm';
import { db } from './db/index.js';
import { noticeLog, posts } from './db/schema.js';
import { refreshWasteFeeds } from './waste.js';
import { refreshFeeds } from './calendar-feeds.js';
import { prunePurchases } from './shopping.js';
import { cleanupParties } from './parties.js';
import { cleanupQuestions } from './topics.js';
import { voucherTick } from './vouchers.js';
import { schoolWorkTick } from './schoolwork.js';
import { cleanupTogether } from './together.js';
import { sendAiNotices, sendOpsAlerts } from './ops.js';
import { pruneRecognitionLog } from './biometrics.js';
import { pruneSignInRequests } from './sign-in-requests.js';
import { checkDevices } from './device-health.js';
import { prunePhotos, yearReviewTick } from './memories.js';
import { sendRuleReviews } from './rules.js';
import { pruneChanges } from './changes.js';
import { checkConnections } from './connections.js';
import { pruneTimers, pushMissedTimers } from './timers.js';
import { expireGuests } from './guests.js';
import { pruneTrash } from './calendar.js';
import { releaseHeldNotices } from './notify-budget.js';
import { candleTick } from './candles.js';
import { sendToUsers } from './push/index.js';
import { deleteExpiredDevices } from './pairing.js';

const HOUR = 60 * 60 * 1000;
/** Abgelaufene Pinnwand-Nachrichten werden noch so lange aufbewahrt, bevor sie gelöscht werden. */
const EXPIRED_POST_RETENTION_MS = 7 * 24 * HOUR;

let timer: ReturnType<typeof setInterval> | null = null;
let deviceTimer: ReturnType<typeof setInterval> | null = null;
let minuteTimer: ReturnType<typeof setInterval> | null = null;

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

function checkOps() {
	sendOpsAlerts().catch((e) => console.error('Betriebsmeldungen fehlgeschlagen', e));
	sendAiNotices().catch((e) => console.error('KI-Hinweise fehlgeschlagen', e));
}

/** Stündliche Aufräumarbeiten im Hintergrund. */
export function startMaintenance() {
	if (timer) return;
	timer = setInterval(() => {
		cleanupExpiredPosts().catch((e) => console.error('Aufräumen fehlgeschlagen', e));
		cleanupNoticeLog().catch((e) => console.error('Aufräumen fehlgeschlagen', e));
		refreshWasteFeeds().catch((e) => console.error('Abfuhrkalender fehlgeschlagen', e));
		refreshFeeds().catch((e) => console.error('Kalender-Abos fehlgeschlagen', e));
		refreshStaleHolidays().catch((e) => console.error('Schulferien fehlgeschlagen', e));
		cleanupOrga().catch((e) => console.error('Aufräumen fehlgeschlagen', e));
		prunePurchases().catch((e) => console.error('Aufräumen fehlgeschlagen', e));
		cleanupTogether().catch((e) => console.error('Aufräumen fehlgeschlagen', e));
		pruneRecognitionLog().catch((e) => console.error('Aufräumen fehlgeschlagen', e));
		pruneSignInRequests().catch((e) => console.error('Aufräumen fehlgeschlagen', e));
		prunePhotos().catch((e) => console.error('Fotos aufräumen fehlgeschlagen', e));
		yearReviewTick().catch((e) => console.error('Jahresrückblick fehlgeschlagen', e));
		sendRuleReviews().catch((e) => console.error('Regel-Wiedervorlage fehlgeschlagen', e));
		pruneChanges().catch((e) => console.error('Aufräumen fehlgeschlagen', e));
		pruneTrash().catch((e) => console.error('Aufräumen fehlgeschlagen', e));
		pruneTimers().catch((e) => console.error('Aufräumen fehlgeschlagen', e));
		cleanupParties().catch((e) => console.error('Feste aufräumen fehlgeschlagen', e));
		cleanupQuestions().catch((e) => console.error('Fragen aufräumen fehlgeschlagen', e));
		voucherTick().catch((e) => console.error('Gutschein-Erinnerung fehlgeschlagen', e));
		schoolWorkTick().catch((e) => console.error('Hausaufgaben-Erinnerung fehlgeschlagen', e));
		expireGuests().catch((e) => console.error('Gäste aufräumen fehlgeschlagen', e));
		checkConnections().catch((e) => console.error('Verbindungswächter fehlgeschlagen', e));
		priceTick().catch((e) => console.error('Anschaffungen: Preise prüfen fehlgeschlagen', e));
		searchTick().catch((e) => console.error('Anschaffungen: KI-Preissuche fehlgeschlagen', e));
		researchTick().catch((e) => console.error('Verträge: KI-Recherche fehlgeschlagen', e));
		checkOps();
	}, HOUR);
	timer.unref();
	// Tablets: still oder Akku leer – öfter als stündlich, damit es morgens auffällt
	deviceTimer = setInterval(() => {
		checkDevices().catch((e) => console.error('Tablet-Prüfung fehlgeschlagen', e));
		// Urlaubsgeräte: Kopplung nach dem letzten Tag löschen
		deleteExpiredDevices().catch((e) => console.error('Urlaubsgeräte aufräumen fehlgeschlagen', e));
	}, 10 * 60_000);
	deviceTimer.unref();
	// Timer, die ein ausgefallenes Tablet nicht klingeln lassen kann
	minuteTimer = setInterval(() => {
		pushMissedTimers().catch((e) => console.error('Timer-Prüfung fehlgeschlagen', e));
		releaseScheduledPosts().catch((e) => console.error('Pinnwand fehlgeschlagen', e));
		candleTick().catch((e) => console.error('Kerzen-Wächter fehlgeschlagen', e));
		releaseHeldNotices((userId, n) => sendToUsers([userId], n)).catch((e) =>
			console.error('Ruhezeit-Zusammenfassung fehlgeschlagen', e)
		);
	}, 60_000);
	minuteTimer.unref();
	// Kurz nach dem Start: z. B. eine gescheiterte Sicherung vor dem Update sofort melden
	setTimeout(checkOps, 60_000).unref();
}
