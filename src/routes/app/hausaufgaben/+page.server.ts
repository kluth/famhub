import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	acceptWeekPlan,
	listSchoolWork,
	removeSchoolWork,
	saveSchoolWork,
	scanWeekPlan,
	togglePlanStep,
	toggleSchoolWork
} from '#lib/server/schoolwork.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import { liveKey } from '#lib/live-topics.js';

/** Hausaufgaben und Klassenarbeiten (P13b) je Kind, mit Lernplan */
export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('learn'));
	const people = await listFamilyMembers(family.id);
	const kids = people
		.filter((p) => p.role === 'child' && (member.role === 'parent' || p.id === member.id))
		.map((k) => ({ id: k.id, name: k.displayName }));
	const all = await listSchoolWork(family.id);
	const mine = new Set(kids.map((k) => k.id));
	return {
		today: todayFor(family),
		kids,
		work: all
			.filter((w) => mine.has(w.memberId))
			.map((w) => ({
				id: w.id,
				memberId: w.memberId,
				kind: w.kind as 'homework' | 'exam',
				subject: w.subject,
				title: w.title,
				dueOn: w.dueOn,
				plan: w.plan,
				done: !!w.doneAt
			}))
	};
};

export const actions: Actions = {
	save: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await saveSchoolWork(family, member, form);
			return { saved: 'Eingetragen.' };
		} catch (e) {
			return formFail(e, { subject: raw(form, 'subject'), title: raw(form, 'title') });
		}
	},
	toggle: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const done = await toggleSchoolWork(family, member, raw(form, 'id'));
			return { saved: done ? 'Erledigt – super!' : 'Wieder offen.' };
		} catch (e) {
			return formFail(e);
		}
	},
	step: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const own = (await listSchoolWork(family.id)).find((w) => w.id === raw(form, 'id'));
			if (!own || (member.role !== 'parent' && own.memberId !== member.id)) {
				throw new FormError('Klassenarbeit nicht gefunden.');
			}
			const done = await togglePlanStep(family.id, own.id, raw(form, 'day'));
			return { saved: done ? 'Lernschritt geschafft!' : 'Lernschritt wieder offen.' };
		} catch (e) {
			return formFail(e);
		}
	},
	remove: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await removeSchoolWork(family, member, raw(form, 'id'));
			return { saved: 'Gelöscht.' };
		} catch (e) {
			return formFail(e);
		}
	},
	/** Wochenplan abfotografieren → Vorschläge zum Prüfen */
	scan: async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const photo = form.get('photo');
			const items = await scanWeekPlan(family, photo instanceof File ? photo : null);
			return { proposals: items, memberId: raw(form, 'memberId') };
		} catch (e) {
			return formFail(e);
		}
	},
	accept: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const n = await acceptWeekPlan(family, member, form);
			return {
				saved:
					n === 0
						? 'Das war schon alles eingetragen.'
						: `${n} ${n === 1 ? 'Eintrag' : 'Einträge'} übernommen.`
			};
		} catch (e) {
			return formFail(e);
		}
	}
};
