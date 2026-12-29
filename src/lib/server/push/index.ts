/**
 * Web-Push-Versand: VAPID-Schlüssel, Abos der Konten und Zustellung der
 * Benachrichtigungen aus notify.ts an die Handys/PCs der Familie.
 */
import { sleepingMembers } from '../shifts.js';
import { awayRouting } from '../away.js';
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT } from '$app/env/private';
import { db } from '../db/index.js';
import { members, pushSubscriptions, serverSettings } from '../db/schema.js';
import { setNotificationSender, type Audience, type Notice } from '../notify.js';
import { countSent } from './stats.js';
import { applyBudget, noteLoud } from '../notify-budget.js';
import type { SubscriptionInput } from './endpoints.js';
import { generateVapidKeys, isValidVapidKeys, sendPush, type VapidKeys } from './webpush.js';

const VAPID_SETTING = 'vapid';
/** Nach so vielen Fehlversuchen in Folge wird ein Abo verworfen. */
const MAX_FAILURES = 5;

let keysPromise: Promise<VapidKeys> | null = null;

async function loadKeys(): Promise<VapidKeys> {
	if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
		const keys = { publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY };
		if (!isValidVapidKeys(keys))
			throw new Error('VAPID_PUBLIC_KEY passt nicht zu VAPID_PRIVATE_KEY');
		return keys;
	}
	const read = async () => {
		const [row] = await db
			.select({ value: serverSettings.value })
			.from(serverSettings)
			.where(eq(serverSettings.key, VAPID_SETTING));
		return row ? (JSON.parse(row.value) as VapidKeys) : null;
	};
	const existing = await read();
	if (existing) return existing;
	await db
		.insert(serverSettings)
		.values({ key: VAPID_SETTING, value: JSON.stringify(generateVapidKeys()) })
		.onConflictDoNothing();
	const created = await read();
	if (!created) throw new Error('VAPID-Schlüssel konnten nicht gespeichert werden');
	return created;
}

export function getVapidKeys(): Promise<VapidKeys> {
	keysPromise ??= loadKeys().catch((e: unknown) => {
		keysPromise = null;
		throw e;
	});
	return keysPromise;
}

function subject() {
	return VAPID_SUBJECT ?? process.env.ORIGIN ?? 'mailto:famhub@example.org';
}

export async function saveSubscription(userId: string, sub: SubscriptionInput, label: string) {
	await db
		.insert(pushSubscriptions)
		.values({ userId, endpoint: sub.endpoint, ...sub.keys, label })
		.onConflictDoUpdate({
			target: pushSubscriptions.endpoint,
			set: { userId, ...sub.keys, label, failures: 0 }
		});
}

export async function removeSubscription(
	userId: string,
	where: { endpoint?: string; id?: string }
) {
	if (where.id && !/^[0-9a-f-]{36}$/i.test(where.id)) return;
	const cond = where.id
		? eq(pushSubscriptions.id, where.id)
		: where.endpoint
			? eq(pushSubscriptions.endpoint, where.endpoint)
			: null;
	if (!cond) return;
	await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, userId), cond));
}

export function listSubscriptions(userId: string) {
	return db
		.select({
			id: pushSubscriptions.id,
			endpoint: pushSubscriptions.endpoint,
			label: pushSubscriptions.label,
			lastSuccessAt: pushSubscriptions.lastSuccessAt,
			createdAt: pushSubscriptions.createdAt
		})
		.from(pushSubscriptions)
		.where(eq(pushSubscriptions.userId, userId))
		.orderBy(pushSubscriptions.createdAt);
}

type Payload = Pick<Notice, 'title' | 'body' | 'url' | 'tag' | 'actions' | 'silent'> & {
	kind?: Notice['kind'];
};

/** Schickt eine Nachricht an alle Geräte der Konten. Gibt die Zahl der Zustellungen zurück. */
export async function sendToUsers(userIds: string[], notice: Payload): Promise<number> {
	if (userIds.length === 0) return 0;
	const subs = await db
		.select()
		.from(pushSubscriptions)
		.where(inArray(pushSubscriptions.userId, userIds));
	if (subs.length === 0) return 0;
	const keys = await getVapidKeys();
	const payload = {
		title: notice.title,
		body: notice.body,
		url: notice.url,
		tag: notice.tag,
		...(notice.kind ? { kind: notice.kind } : {}),
		...(notice.silent ? { silent: true } : {}),
		...(notice.actions?.length ? { actions: notice.actions } : {})
	};
	const results = await Promise.all(
		subs.map(async (sub) => {
			try {
				const { status } = await sendPush(sub, payload, keys, subject(), {
					topic: notice.tag,
					urgency: 'normal'
				});
				if (status === 404 || status === 410) {
					// Abo existiert beim Push-Dienst nicht mehr
					await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id));
					return false;
				}
				if (status >= 200 && status < 300) {
					await db
						.update(pushSubscriptions)
						.set({ failures: 0, lastSuccessAt: new Date() })
						.where(eq(pushSubscriptions.id, sub.id));
					return true;
				}
				throw new Error(`Push-Dienst antwortet ${status}`);
			} catch (e) {
				console.error('Push fehlgeschlagen', new URL(sub.endpoint).host, (e as Error).message);
				await db
					.update(pushSubscriptions)
					.set({ failures: sql`${pushSubscriptions.failures} + 1` })
					.where(eq(pushSubscriptions.id, sub.id));
				await db
					.delete(pushSubscriptions)
					.where(
						and(
							eq(pushSubscriptions.id, sub.id),
							sql`${pushSubscriptions.failures} >= ${MAX_FAILURES}`
						)
					);
				return false;
			}
		})
	);
	return results.filter(Boolean).length;
}

const PREF_COLUMN = {
	calendar: members.notifyCalendar,
	chores: members.notifyChores,
	board: members.notifyBoard,
	waste: members.notifyWaste,
	orga: members.notifyOrga,
	travel: members.notifyTravel,
	health: members.notifyHealth,
	family: members.notifyFamily
} as const;

/** Welche Konten bekommen eine Benachrichtigung? Berücksichtigt die Einstellungen pro Mitglied. */
export async function recipients(audience: Audience, kind: Notice['kind']): Promise<string[]> {
	return (await recipientRows(audience, kind))
		.map((r) => r.userId)
		.filter((id, i, all) => all.indexOf(id) === i);
}

async function recipientRows(
	audience: Audience,
	kind: Notice['kind']
): Promise<{ userId: string; memberId: string }[]> {
	if (audience.memberIds && audience.memberIds.length === 0) return [];
	// Abwesende Erwachsene (P16): Vertretung bekommt mit, Aufgaben/Müll gehen nicht an Abwesende
	const routing = await awayRouting(audience.familyId);
	const memberIds = audience.memberIds && [
		...new Set([...audience.memberIds, ...routing.extra(audience.memberIds)])
	];
	const rows = await db
		.select({ userId: members.userId, memberId: members.id })
		.from(members)
		.where(
			and(
				eq(members.familyId, audience.familyId),
				isNotNull(members.userId),
				eq(PREF_COLUMN[kind], true),
				audience.onlyParents ? eq(members.role, 'parent') : undefined,
				memberIds ? inArray(members.id, memberIds) : undefined
			)
		);
	return rows
		.filter((r) => r.memberId !== audience.exceptMemberId && !routing.quiet(r.memberId, kind))
		.map((r) => ({ userId: r.userId!, memberId: r.memberId }));
}

export function startPush() {
	setNotificationSender(async (audience, notice) => {
		const all = await recipientRows(audience, notice.kind);
		// Meldungs-Budget (P14): Ruhezeit sammelt, über dem Budget und an Feiertagen ohne Ton
		const decisions = await applyBudget(audience.familyId, all, notice);
		const rows = all.filter((r) => decisions.get(r.memberId) !== 'hold');
		// Tagschlaf nach dem Nachtdienst (P16): ankommen ja, aber ohne Ton und Vibration
		const sleeping = await sleepingMembers(audience.familyId);
		const quietUsers = new Set(
			rows
				.filter((r) => sleeping.has(r.memberId) || decisions.get(r.memberId) === 'silent')
				.map((r) => r.userId)
		);
		const userIds = [...new Set(rows.map((r) => r.userId))];
		const loud = userIds.filter((id) => !quietUsers.has(id));
		for (const r of rows) if (loud.includes(r.userId)) noteLoud(r.memberId);
		const sent =
			(await sendToUsers(loud, notice)) +
			(quietUsers.size ? await sendToUsers([...quietUsers], { ...notice, silent: true }) : 0);
		// Nur zählen, was wirklich rausging (ohne Abo keine Quote)
		if (sent > 0)
			await countSent(
				rows.map((r) => r.memberId),
				notice.kind
			);
	});
	// Schlüssel früh anlegen, damit der erste Abo-Wunsch nicht warten muss
	getVapidKeys().catch((e: unknown) => console.error('VAPID-Schlüssel', e));
}
