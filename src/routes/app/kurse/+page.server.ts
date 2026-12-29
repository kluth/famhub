import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { fail } from '@sveltejs/kit';
import { FormError, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	changeCourseTimes,
	deleteCourse,
	listCourses,
	listMensa,
	mensaBalances,
	saveCourse,
	saveMensa,
	setMensaBalance
} from '#lib/server/courses.js';
import { courseText, endsIn } from '#lib/courses.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('morning'));
	const today = todayFor(family);
	const [people, list, mensa, balances] = await Promise.all([
		listFamilyMembers(family.id),
		listCourses(family.id),
		listMensa(family.id),
		mensaBalances(family)
	]);
	const kids = people.filter((p) => p.role === 'child');
	return {
		today,
		kids: kids.map((k) => ({ id: k.id, displayName: k.displayName })),
		courses: list
			.filter((c) => !c.untilDay || c.untilDay >= today)
			.map((c) => ({
				...c,
				child: kids.find((k) => k.id === c.memberId)?.displayName ?? '',
				text: courseText(c),
				endsIn: endsIn(c, today)
			})),
		mensa: kids.map((k) => {
			const plan = mensa.find((m) => m.memberId === k.id) ?? null;
			return {
				childId: k.id,
				displayName: k.displayName,
				plan,
				balance: balances.get(k.id) ?? null
			};
		})
	};
};

const ok = (key: string, saved: string) => ({ at: key, saved });

function failAt(at: string, e: unknown) {
	if (e instanceof FormError) return fail(400, { at, error: e.message, field: e.field });
	throw e;
}

export const actions: Actions = {
	course: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await saveCourse(family, form);
			return ok(raw(form, 'id') || 'new', 'Kurs gespeichert.');
		} catch (e) {
			return failAt(raw(form, 'id') || 'new', e);
		}
	},
	times: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await changeCourseTimes(family, form);
			return ok(raw(form, 'id'), 'Neue Zeiten eingetragen.');
		} catch (e) {
			return failAt(raw(form, 'id'), e);
		}
	},
	remove: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await deleteCourse(family.id, raw(form, 'id'));
		return ok('list', 'Kurs entfernt.');
	},
	mensa: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await saveMensa(family, form);
			return ok(`mensa-${raw(form, 'memberId')}`, 'Mensa gespeichert.');
		} catch (e) {
			return failAt(`mensa-${raw(form, 'memberId')}`, e);
		}
	},
	balance: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await setMensaBalance(family, form);
			return ok(`mensa-${raw(form, 'memberId')}`, 'Guthaben eingetragen.');
		} catch (e) {
			return failAt(`mensa-${raw(form, 'memberId')}`, e);
		}
	}
};
