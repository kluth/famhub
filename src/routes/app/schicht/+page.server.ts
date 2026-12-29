import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import {
	changeEscort,
	freeOn,
	holidayFreeMap,
	listAbsences,
	listEscortChanges,
	listEscortPlan
} from '#lib/server/escort.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { schoolHolidaysFor } from '#lib/server/holidays.js';
import { publicMember } from '#lib/server/public.js';
import { listShiftPlans, readShiftPhoto, saveShiftPlan } from '#lib/server/shifts.js';
import { todayFor } from '#lib/server/today.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { addDays } from '#lib/chores/schedule.js';
import { absentOn, escortDay, passengerIds } from '#lib/escort.js';
import { liveKey } from '#lib/live-topics.js';
import { shiftConflicts, shiftOn } from '#lib/shifts.js';

const DAYS = 14;

/** Schichtdienst (P16): Muster je Person, Vorschau und Konflikte beim Bringen/Abholen */
export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('family'), liveKey('morning'), liveKey('members'));
	const today = todayFor(family);
	const until = addDays(today, DAYS - 1);
	const [people, plans, plan, changes, school, holidayFree, away] = await Promise.all([
		listFamilyMembers(family.id),
		listShiftPlans(family.id),
		listEscortPlan(family.id),
		listEscortChanges(family.id, today, until),
		schoolHolidaysFor(family.state),
		holidayFreeMap(family.id),
		listAbsences(family.id, today, until)
	]);
	const days = Array.from({ length: DAYS }, (_, i) => addDays(today, i));
	const riders = passengerIds(people, plan, changes);
	const entries = days.flatMap((day) =>
		escortDay(
			riders,
			plan,
			changes,
			day,
			freeOn(day, family.state, school, holidayFree, people, away)
		)
	);
	const parents = people.filter((p) => p.role === 'parent').map((p) => p.id);
	const conflicts = shiftConflicts(entries, plans, parents, (id, day) =>
		absentOn(away, day).has(id)
	);
	return {
		today,
		hasKey: !!family.voiceAiKey,
		people: people.map(publicMember),
		plans: plans.map((p) => ({
			...p,
			days: days.map((day) => ({ day, code: shiftOn(p, day) }))
		})),
		conflicts
	};
};

export const actions: Actions = {
	save: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const pattern = await saveShiftPlan(family.id, form);
			return {
				saved: pattern ? `Schichtmuster ${pattern} gespeichert.` : 'Schichtplan gelöscht.',
				at: raw(form, 'memberId')
			};
		} catch (e) {
			if (!(e instanceof FormError)) throw e;
			return fail(400, {
				error: e.message,
				field: e.field,
				values: { pattern: raw(form, 'pattern') },
				at: raw(form, 'memberId')
			});
		}
	},
	/** Dienstplan-Foto lesen: Vorschlag fürs Formular, noch nichts gespeichert */
	photo: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const at = raw(form, 'memberId');
		try {
			return { suggest: await readShiftPhoto(family, form), at };
		} catch (e) {
			if (!(e instanceof FormError)) throw e;
			return fail(400, { error: e.message, field: 'photo', at });
		}
	},
	/** Vorschlag übernehmen: jemand anderes bringt/holt an diesem Tag */
	resolve: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		form.set('action', 'assign');
		try {
			await changeEscort(family, member, form);
			return { saved: 'Eingetragen.' };
		} catch (e) {
			return formFail(e);
		}
	}
};
