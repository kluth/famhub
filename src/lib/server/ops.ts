/**
 * Betrieb über Jahre: sammelt den Zustand des Servers (Sicherungen, Admins, Push) für die
 * Admin-Seite und schickt neue Probleme an alle Server-Admins. Dazu Fristen der Familien-KI:
 * Ablauf des Claude-Abo-Tokens und eine abgelaufene Anmeldung gehen an die Eltern.
 */
import { desc, eq, inArray, isNotNull } from 'drizzle-orm';
import { db } from './db/index.js';
import { families, noticeLog, pushSubscriptions, users } from './db/schema.js';
import { getSetting, setSetting } from './settings.js';
import { lastUpdate, newestDailyBackup } from './update.js';
import { notify } from './notify.js';
import { sendToUsers } from './push/index.js';
import { opsItems, type OpsItem } from '#lib/ops.js';
import { expiryStage, tokenExpiry } from '#lib/ai-cost.js';
import { CLI_ERRORS } from '#lib/ai-access.js';

export async function serverAdmins() {
	return db
		.select({ id: users.id, email: users.email, displayName: users.displayName })
		.from(users)
		.where(eq(users.isServerAdmin, true));
}

export async function opsState(now = new Date()): Promise<OpsItem[]> {
	const admins = await serverAdmins();
	const ids = admins.map((a) => a.id);
	const subs = ids.length
		? await db
				.select({ id: pushSubscriptions.id })
				.from(pushSubscriptions)
				.where(inArray(pushSubscriptions.userId, ids))
				.limit(1)
		: [];
	return opsItems({
		now,
		update: await lastUpdate(),
		daily: await newestDailyBackup(),
		adminCount: admins.length,
		pushReady: subs.length > 0
	});
}

/** Neue Betriebsmeldungen an alle Admins (je Meldung einmal) */
export async function sendOpsAlerts(now = new Date()) {
	const items = (await opsState(now)).filter((i) => i.push);
	if (!items.length) return;
	const admins = await serverAdmins();
	for (const item of items) {
		const key = `ops.sent.${item.key}`;
		if (await getSetting(key)) continue;
		await setSetting(key, now.toISOString());
		await sendToUsers(
			admins.map((a) => a.id),
			{ title: `FamHub: ${item.title}`, body: item.detail, url: '/admin#betrieb', tag: 'ops' }
		);
	}
}

const DAY = 24 * 60 * 60 * 1000;

/** Claude-Abo-Token läuft ab / Anmeldung gilt nicht mehr → Eltern der Familie */
export async function sendAiNotices(now = new Date()) {
	const list = await db
		.select({
			id: families.id,
			aiProvider: families.aiProvider,
			aiClaudeTokenAt: families.aiClaudeTokenAt,
			aiLastError: families.aiLastError,
			aiLastErrorAt: families.aiLastErrorAt,
			aiLastOkAt: families.aiLastOkAt
		})
		.from(families)
		.where(isNotNull(families.aiProvider));
	for (const f of list) {
		const notices: { key: string; title: string; body: string }[] = [];
		if (f.aiProvider === 'claude' && f.aiClaudeTokenAt) {
			const end = tokenExpiry(f.aiClaudeTokenAt);
			const stage = expiryStage(end, now);
			const date = end.toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' });
			if (stage) {
				notices.push({
					key: `ai-token:${end.toISOString().slice(0, 10)}:${stage}`,
					title: stage === 'over' ? 'Claude-Abo: Anmeldung abgelaufen' : 'Claude-Abo läuft bald ab',
					body:
						stage === 'over'
							? `Das Token galt bis ${date}. Bitte unter Einstellungen → Verstehen neu anmelden – bis dahin gelten die Regeln.`
							: `Das Token gilt bis ${date}. Bitte rechtzeitig unter Einstellungen → Verstehen neu anmelden.`
				});
			}
		}
		// Anmeldung eines Abos abgelehnt und seitdem nichts mehr gelungen
		const authFailed =
			f.aiLastError === CLI_ERRORS.auth &&
			f.aiLastErrorAt &&
			(!f.aiLastOkAt || f.aiLastOkAt < f.aiLastErrorAt) &&
			now.getTime() - f.aiLastErrorAt.getTime() < DAY;
		if (authFailed) {
			notices.push({
				key: `ai-auth:${now.toISOString().slice(0, 10)}`,
				title: 'KI-Abo: Anmeldung gilt nicht mehr',
				body: 'Bitte unter Einstellungen → Verstehen neu anmelden – bis dahin gelten die Regeln.'
			});
		}
		for (const n of notices) {
			const [fresh] = await db
				.insert(noticeLog)
				.values({ familyId: f.id, key: n.key })
				.onConflictDoNothing()
				.returning();
			if (!fresh) continue;
			notify(
				{ familyId: f.id, onlyParents: true },
				{
					kind: 'orga',
					title: n.title,
					body: n.body,
					url: '/app/settings#ki-status',
					tag: 'ai-status'
				}
			);
		}
	}
}

/** Admin-Rechte geben oder nehmen. Der letzte Admin bleibt immer. */
export async function setServerAdmin(userId: string, admin: boolean) {
	return db.transaction(async (tx) => {
		if (!admin) {
			const others = await tx
				.select({ id: users.id })
				.from(users)
				.where(eq(users.isServerAdmin, true));
			if (others.filter((o) => o.id !== userId).length === 0) return false;
		}
		await tx.update(users).set({ isServerAdmin: admin }).where(eq(users.id, userId));
		return true;
	});
}

/** Konten, die Admin werden können: alle Erwachsenen mit Konto */
export async function adminCandidates() {
	return db
		.select({
			id: users.id,
			email: users.email,
			displayName: users.displayName,
			isServerAdmin: users.isServerAdmin
		})
		.from(users)
		.orderBy(desc(users.isServerAdmin), users.displayName);
}
