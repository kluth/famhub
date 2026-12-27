import type { Actions, PageServerLoad } from './$types';
import { eq } from 'drizzle-orm';
import { requireFamilyMember } from '#lib/server/auth.js';
import { db } from '#lib/server/db/index.js';
import { devices } from '#lib/server/db/schema.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { listChanges, undoChange } from '#lib/server/changes.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { channelLabel, howLabel, mayUndo } from '#lib/changes.js';

export const load: PageServerLoad = async (event) => {
	event.depends(liveKey('log'), liveKey('members'));
	const { family, member } = requireFamilyMember(event);
	const isParent = member.role === 'parent';
	const [changes, people, tablets] = await Promise.all([
		// Kinder sehen nur, was sie selbst geändert haben
		listChanges(family.id, isParent ? {} : { memberId: member.id }),
		listFamilyMembers(family.id),
		db
			.select({ id: devices.id, name: devices.name })
			.from(devices)
			.where(eq(devices.familyId, family.id))
	]);
	const tablet = (id: string | null) => tablets.find((d) => d.id === id)?.name ?? null;
	const name = (id: string | null) => people.find((p) => p.id === id)?.displayName ?? null;
	const stamp = new Intl.DateTimeFormat('de-DE', {
		weekday: 'short',
		day: 'numeric',
		month: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: family.timezone
	});
	return {
		isParent,
		changes: changes.map((c) => ({
			id: c.id,
			at: stamp.format(c.at),
			who: name(c.memberId) ?? 'Unbekannt',
			how: howLabel(c.how),
			channel: tablet(c.deviceId)
				? `${channelLabel(c.channel)} am Tablet „${tablet(c.deviceId)}“`
				: channelLabel(c.channel),
			summary: c.summary,
			before: c.before,
			after: c.after,
			undone: c.undoneAt ? (name(c.undoneBy) ?? 'jemand') : null,
			canUndo: mayUndo(c, member)
		}))
	};
};

export const actions: Actions = {
	undo: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const done = await undoChange(family, raw(form, 'id'), member);
			return { saved: `Zurückgenommen: ${done.summary}` };
		} catch (e) {
			return formFail(e);
		}
	}
};
