import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import {
	completeDeadline,
	createDeadline,
	deleteDeadline,
	listDeadlines,
	parseDeadlineForm,
	reopenDeadline,
	updateDeadline
} from '#lib/server/deadlines.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('orga'), liveKey('members'));
	const [list, people] = await Promise.all([
		listDeadlines(family.id),
		listFamilyMembers(family.id)
	]);
	return {
		today: todayFor(family),
		people: people.map(publicMember),
		deadlines: list.map((d) => ({
			id: d.id,
			title: d.title,
			icon: d.icon,
			due: d.due,
			memberId: d.memberId,
			note: d.note,
			leadDays: d.leadDays,
			repeatMonths: d.repeatMonths,
			done: !!d.doneAt
		}))
	};
};

export const actions: Actions = {
	create: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await createDeadline(family.id, parseDeadlineForm(form));
			return { saved: 'Frist eingetragen.' };
		} catch (e) {
			return formFail(e);
		}
	},
	update: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await updateDeadline(family.id, raw(form, 'id'), parseDeadlineForm(form));
			return { saved: 'Gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	done: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const next = await completeDeadline(family.id, raw(form, 'id'));
		return {
			saved: next
				? `Erledigt. Nächste Frist: ${Number(next.slice(8, 10))}.${Number(next.slice(5, 7))}.${next.slice(0, 4)}`
				: 'Erledigt.'
		};
	},
	reopen: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await reopenDeadline(family.id, raw(form, 'id'));
		return { saved: 'Wieder offen.' };
	},
	remove: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await deleteDeadline(family.id, raw(form, 'id'));
		return { saved: 'Gelöscht.' };
	}
};
