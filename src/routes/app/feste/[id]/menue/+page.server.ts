import { error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { getParty } from '#lib/server/parties.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	addCourse,
	addPreOrder,
	eaters,
	listCourses,
	listPreOrders,
	markPreOrder,
	removeCourse,
	removePreOrder,
	updateCourse
} from '#lib/server/feast.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { dayLabel } from '#lib/knowledge.js';
import { cookPlan, courseAllergens, courseWarnings } from '#lib/feast.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('family'), liveKey('orga'));
	const found = await getParty(family.id, event.params.id);
	if (!found) error(404, 'Fest nicht gefunden.');
	const today = todayFor(family);
	const [courses, orders, people, who] = await Promise.all([
		listCourses(found.party.id),
		listPreOrders(found.party.id),
		listFamilyMembers(family.id),
		eaters(family.id, found.party.id)
	]);
	const nameOf = new Map(people.map((p) => [p.id, p.displayName]));
	const plan = cookPlan(courses);
	return {
		today,
		party: {
			id: found.party.id,
			title: found.party.title,
			label: dayLabel(found.party.day, today)
		},
		eaters: who.length,
		allergic: who
			.filter((w) => w.allergens.length)
			.map((w) => `${w.name}: ${w.allergens.join(', ')}`),
		courses: courses.map((c) => {
			const allergens = courseAllergens(c);
			return { ...c, allergens, warnings: courseWarnings(allergens, who) };
		}),
		plan,
		orders: orders.map((o) => ({
			...o,
			orderLabel: o.orderBy ? dayLabel(o.orderBy, today) : null,
			orderLate: !!o.orderBy && !o.orderedAt && o.orderBy < today,
			pickupLabel: o.pickupDay ? dayLabel(o.pickupDay, today) : null,
			pickupName: o.pickupMemberId ? (nameOf.get(o.pickupMemberId) ?? null) : null
		})),
		adults: people
			.filter((p) => p.role === 'parent' || p.role === 'guest')
			.map((p) => ({ id: p.id, name: p.displayName }))
	};
};

function guard<T>(
	fn: (event: Parameters<Actions[string]>[0], family: { id: string }, form: FormData) => Promise<T>
) {
	return async (event: Parameters<Actions[string]>[0]) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			return await fn(event, family, form);
		} catch (e) {
			return formFail(e);
		}
	};
}

export const actions: Actions = {
	course: guard(async (event, family, form) => {
		await addCourse(family.id, event.params.id, form);
		return { saved: 'Gang eingetragen.' };
	}),
	courseSave: guard(async (event, family, form) => {
		await updateCourse(family.id, event.params.id, form);
		return { saved: 'Gang gespeichert.' };
	}),
	courseRemove: guard(async (event, family, form) => {
		await removeCourse(family.id, event.params.id, raw(form, 'id'));
		return { saved: 'Gang entfernt.' };
	}),
	order: guard(async (event, family, form) => {
		await addPreOrder(family.id, event.params.id, form);
		return { saved: 'Vorbestellung eingetragen – die Fristen stehen im Fristenwächter.' };
	}),
	ordered: guard(async (event, family, form) => {
		await markPreOrder(family.id, event.params.id, raw(form, 'id'), 'ordered');
		return { saved: 'Als bestellt abgehakt.' };
	}),
	picked: guard(async (event, family, form) => {
		await markPreOrder(family.id, event.params.id, raw(form, 'id'), 'picked');
		return { saved: 'Als abgeholt abgehakt.' };
	}),
	orderRemove: guard(async (event, family, form) => {
		await removePreOrder(family.id, event.params.id, raw(form, 'id'));
		return { saved: 'Vorbestellung entfernt.' };
	})
};
