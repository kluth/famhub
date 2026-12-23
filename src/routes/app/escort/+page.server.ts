import { fail } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { creditEscortsFor } from '#lib/server/bonus.js';
import { db } from '#lib/server/db/index.js';
import { families } from '#lib/server/db/schema.js';
import { publish } from '#lib/server/events.js';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import {
	changeEscort,
	freeChildren,
	holidayFreeMap,
	listEscortChanges,
	listEscortPlan,
	saveEscortPlan
} from '#lib/server/escort.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { schoolHolidaysFor } from '#lib/server/holidays.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import { addDays } from '#lib/chores/schedule.js';
import { escortDay } from '#lib/escort.js';
import { holidayName, schoolHolidayOn } from '#lib/holidays.js';
import { liveKey } from '#lib/live-topics.js';

const DAYS = 14;

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('morning'), liveKey('members'), liveKey('family'));
	const today = todayFor(family);
	const until = addDays(today, DAYS - 1);
	// Wer heute schon gebracht/abgeholt hat, bekommt seine Punkte (sonst alle paar Minuten)
	await creditEscortsFor(family).catch((e: unknown) => console.error('Punkte fürs Bringen', e));
	const [people, plan, changes, school, holidayFree] = await Promise.all([
		listFamilyMembers(family.id),
		listEscortPlan(family.id),
		listEscortChanges(family.id, today, until),
		schoolHolidaysFor(family.state),
		holidayFreeMap(family.id)
	]);
	const childIds = people.filter((p) => p.role === 'child').map((p) => p.id);
	const days = Array.from({ length: DAYS }, (_, i) => addDays(today, i)).map((day) => {
		const free = freeChildren(day, family.state, school, holidayFree, childIds);
		return {
			day,
			off: holidayName(day, family.state) ?? schoolHolidayOn(day, school)?.name ?? null,
			entries: escortDay(childIds, plan, changes, day, free)
		};
	});
	return {
		today,
		me: member.id,
		escortPoints: family.escortPoints,
		people: people.map(publicMember),
		plan: plan.map(({ memberId, weekday, kind, escortId, time }) => ({
			memberId,
			weekday,
			kind,
			escortId,
			time
		})),
		days
	};
};

export const actions: Actions = {
	points: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const points = Number(raw(form, 'escortPoints') || 0);
		if (!Number.isInteger(points) || points < 0 || points > 100) {
			return fail(400, { error: 'Punkte zwischen 0 und 100.', field: 'escortPoints' });
		}
		await db.update(families).set({ escortPoints: points }).where(eq(families.id, family.id));
		publish(family.id, 'family');
		return {
			saved: points
				? `Jedes Bringen und Abholen gibt jetzt ${points} Punkte.`
				: 'Bringen und Abholen geben keine Punkte mehr.'
		};
	},
	plan: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await saveEscortPlan(family.id, raw(form, 'memberId'), form);
			return { saved: 'Wochenplan gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	change: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			await changeEscort(family, member, form);
			const action = raw(form, 'action');
			return {
				saved:
					action === 'cant'
						? 'Die anderen Eltern sind gefragt.'
						: action === 'take'
							? 'Danke, du übernimmst.'
							: 'Gespeichert.'
			};
		} catch (e) {
			return formFail(e);
		}
	}
};
