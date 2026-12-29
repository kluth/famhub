import { and, asc, eq, gt, inArray, isNull, lt, lte } from 'drizzle-orm';
import { MAX_TIMERS, sameTimer } from '#lib/timers.js';
import { db } from './db/index.js';
import { devices, kioskTimers, noticeLog } from './db/schema.js';
import { notify } from './notify.js';

/** Wie lange nach dem Ablauf ein Timer noch klingeln darf (danach: verpasst) */
const RING_GRACE_MS = 30_000;
/** Erst melden, wenn das Tablet den Timer so lange nicht abgeholt hat */
const MISSED_PUSH_MS = 2 * 60_000;

export type ServerTimer = { id: string; seconds: number; label: string; endsAt: number };

const toTimer = (t: typeof kioskTimers.$inferSelect): ServerTimer => ({
	id: t.id,
	seconds: t.seconds,
	label: t.label,
	endsAt: t.endsAt.getTime()
});

/** Neuer Timer – die Endzeit steht auf dem Server, nicht nur im Tablet */
export async function startTimer(
	familyId: string,
	deviceId: string,
	seconds: number,
	label: string,
	now = new Date()
): Promise<ServerTimer> {
	// Mehrere Timer je Tablet (P10): gleicher Name ersetzt, sonst höchstens MAX_TIMERS
	const running = await runningTimers(deviceId, now);
	const replaced = running.filter((t) => sameTimer(t.label, label));
	const left = running.filter((t) => !replaced.includes(t));
	const overflow = left
		.toSorted((a, b) => a.endsAt - b.endsAt)
		.slice(0, Math.max(0, left.length - (MAX_TIMERS - 1)));
	const gone = [...replaced, ...overflow].map((t) => t.id);
	if (gone.length) {
		await db
			.update(kioskTimers)
			.set({ doneAt: now })
			.where(and(eq(kioskTimers.deviceId, deviceId), inArray(kioskTimers.id, gone)));
	}
	const [row] = await db
		.insert(kioskTimers)
		.values({
			familyId,
			deviceId,
			seconds,
			label,
			endsAt: new Date(now.getTime() + seconds * 1000)
		})
		.returning();
	return toTimer(row);
}

/** Laufende Timer des Tablets (auch nach Neuladen oder Absturz), der nächste zuerst */
export async function runningTimers(deviceId: string, now = new Date()) {
	const rows = await db
		.select()
		.from(kioskTimers)
		.where(
			and(
				eq(kioskTimers.deviceId, deviceId),
				isNull(kioskTimers.doneAt),
				gt(kioskTimers.endsAt, new Date(now.getTime() - RING_GRACE_MS))
			)
		)
		.orderBy(asc(kioskTimers.endsAt));
	return rows.map(toTimer);
}

/** Per Sprache gestoppt: alle passenden (oder ohne Namen den einzigen) */
export async function stopTimers(deviceId: string, ids: string[], now = new Date()) {
	if (!ids.length) return;
	await db
		.update(kioskTimers)
		.set({ doneAt: now })
		.where(and(eq(kioskTimers.deviceId, deviceId), inArray(kioskTimers.id, ids)));
}

/** Abgelaufen, während das Tablet weg war: einmal berichten, dann erledigt */
export async function takeMissedTimers(deviceId: string, now = new Date()) {
	const rows = await db
		.update(kioskTimers)
		.set({ doneAt: now })
		.where(
			and(
				eq(kioskTimers.deviceId, deviceId),
				isNull(kioskTimers.doneAt),
				lte(kioskTimers.endsAt, new Date(now.getTime() - RING_GRACE_MS))
			)
		)
		.returning();
	return rows.map(toTimer);
}

/** Geklingelt oder weggetippt */
export async function finishTimer(deviceId: string, id: string, now = new Date()) {
	await db
		.update(kioskTimers)
		.set({ doneAt: now })
		.where(and(eq(kioskTimers.id, id), eq(kioskTimers.deviceId, deviceId)));
}

/**
 * Minütlich: Ein Timer ist abgelaufen, aber das Tablet hat sich seitdem nicht gemeldet
 * (Akku leer, WLAN weg, abgestürzt) – dann klingelt es eben auf den Handys der Eltern.
 */
export async function pushMissedTimers(now = new Date()) {
	const due = await db
		.select({ timer: kioskTimers, lastSeenAt: devices.lastSeenAt, device: devices.name })
		.from(kioskTimers)
		.innerJoin(devices, eq(devices.id, kioskTimers.deviceId))
		.where(
			and(
				isNull(kioskTimers.doneAt),
				lt(kioskTimers.endsAt, new Date(now.getTime() - MISSED_PUSH_MS)),
				gt(kioskTimers.endsAt, new Date(now.getTime() - 6 * 3_600_000))
			)
		);
	for (const { timer, lastSeenAt, device } of due) {
		// Das Tablet war nach dem Ablauf noch da: es hat ihn gezeigt, nur nicht abgehakt
		if (lastSeenAt && lastSeenAt > timer.endsAt) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: timer.familyId, key: `timer:${timer.id}` })
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		notify(
			{ familyId: timer.familyId, onlyParents: true },
			{
				kind: 'family',
				title: `Timer abgelaufen${timer.label ? `: ${timer.label}` : ''}`,
				body: `${device} ist gerade nicht erreichbar und konnte nicht klingeln.`,
				url: '/app',
				tag: `timer-${timer.id}`
			}
		);
	}
}

export async function pruneTimers(now = new Date()) {
	await db
		.delete(kioskTimers)
		.where(lt(kioskTimers.createdAt, new Date(now.getTime() - 7 * 24 * 3_600_000)));
}
