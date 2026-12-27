import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { listTrash, restoreEvent } from '#lib/server/calendar.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';

const SOURCE: Record<string, string> = {
	app: 'in der App',
	tablet: 'am Tablet',
	voice: 'per Sprache',
	google: 'bei Google'
};

export const load: PageServerLoad = async (event) => {
	event.depends(liveKey('calendar'));
	const { family, member } = requireFamilyMember(event);
	const [trash, people] = await Promise.all([listTrash(family.id), listFamilyMembers(family.id)]);
	const name = (id: string | null) => people.find((p) => p.id === id)?.displayName ?? null;
	const when = (allDay: boolean) =>
		new Intl.DateTimeFormat('de-DE', {
			weekday: 'short',
			day: 'numeric',
			month: 'long',
			year: 'numeric',
			...(allDay ? {} : { hour: '2-digit', minute: '2-digit' }),
			timeZone: family.timezone
		});
	const stamp = new Intl.DateTimeFormat('de-DE', {
		day: 'numeric',
		month: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: family.timezone
	});
	return {
		isParent: member.role === 'parent',
		trash: trash.map((t) => ({
			id: t.id,
			title: t.title,
			when: when(t.event.allDay).format(new Date(t.event.startAt)),
			recurring: t.event.recurring,
			deleted: `${stamp.format(t.deletedAt)} ${SOURCE[t.source] ?? ''}${
				name(t.deletedBy) ? ` von ${name(t.deletedBy)}` : ''
			}`
		}))
	};
};

export const actions: Actions = {
	restore: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const created = await restoreEvent(family, raw(form, 'id'));
			return { saved: `„${created.title}“ ist wieder im Kalender.` };
		} catch (e) {
			return formFail(e);
		}
	}
};
