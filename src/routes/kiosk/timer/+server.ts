import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { finishTimer, runningTimers, takeMissedTimers } from '#lib/server/timers.js';
import { listChanges } from '#lib/server/changes.js';
import { listFamilyMembers } from '#lib/server/families.js';

/** Größte Lücke, über die das Tablet berichtet (sonst wird der Bericht zur Chronik) */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_REPORT_MS = 24 * 3_600_000;

/**
 * Nach dem Start oder einem Ausfall: laufender Timer (Endzeit vom Server), Timer, die
 * inzwischen abgelaufen sind, und was in der Zwischenzeit geändert wurde.
 */
export const GET: RequestHandler = async (event) => {
	const { device, family } = requireDevice(event);
	const raw = Number(event.url.searchParams.get('since'));
	const since =
		Number.isFinite(raw) && raw > 0 ? new Date(Math.max(raw, Date.now() - MAX_REPORT_MS)) : null;
	const [timers, missed, changes, members] = await Promise.all([
		runningTimers(device.id),
		takeMissedTimers(device.id),
		since ? listChanges(family.id, { since }) : Promise.resolve([]),
		listFamilyMembers(family.id)
	]);
	const name = (id: string | null) => members.find((m) => m.id === id)?.displayName ?? null;
	return json({
		now: Date.now(),
		running: timers[0] ?? null,
		timers,
		missed,
		changes: changes
			.filter((c) => !c.undoneAt && c.deviceId !== device.id)
			.slice(0, 5)
			.map((c) => ({ summary: c.summary, who: name(c.memberId) }))
	});
};

/** Geklingelt oder weggetippt */
export const POST: RequestHandler = async (event) => {
	const { device } = requireDevice(event);
	const body = (await event.request.json().catch(() => null)) as { id?: unknown } | null;
	if (typeof body?.id === 'string' && UUID.test(body.id)) await finishTimer(device.id, body.id);
	return json({ ok: true });
};
