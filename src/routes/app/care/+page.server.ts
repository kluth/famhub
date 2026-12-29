import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import {
	carePlan,
	newCareRequest,
	setCampTimes,
	setCare,
	stopCareRequest
} from '#lib/server/holiday-care.js';
import { schoolHolidaysFor } from '#lib/server/holidays.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import { CARE_KINDS, careDayLabel, holidayLabel, planHolidays } from '#lib/holiday-care.js';
import type { Family } from '#lib/server/db/schema.js';
import { liveKey } from '#lib/live-topics.js';

/** Die gewählten (oder die nächsten) Ferien */
async function chosen(family: Family, start: string | null) {
	const list = planHolidays(await schoolHolidaysFor(family.state), todayFor(family), 4);
	return { list, holiday: list.find((h) => h.start === start) ?? list[0] ?? null };
}

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('calendar'), liveKey('members'));
	const { list, holiday } = await chosen(family, event.url.searchParams.get('f'));
	const base = {
		state: family.state,
		holidays: list.map((h) => ({ start: h.start, label: holidayLabel(h) })),
		isParent: member.role === 'parent',
		origin: event.url.origin,
		kinds: Object.entries(CARE_KINDS).map(([value, label]) => ({ value, label }))
	};
	if (!holiday) return { ...base, holiday: null, plan: null };
	const plan = await carePlan(family, holiday);
	const cell = (childId: string, day: string) => {
		const entry = plan.entries.find((e) => e.childId === childId && e.day === day);
		if (entry) {
			const who = entry.caregiverId
				? plan.caregivers.find((c) => c.id === entry.caregiverId)?.displayName
				: entry.kind === 'other'
					? entry.name || CARE_KINDS.other
					: CARE_KINDS[entry.kind as keyof typeof CARE_KINDS];
			return {
				value: entry.caregiverId ? `member:${entry.caregiverId}` : (entry.kind ?? ''),
				label: who ?? '?',
				name: entry.name ?? '',
				status: 'set' as const
			};
		}
		if (plan.away.some((a) => a.childId === childId && a.day === day)) {
			return { value: '', label: 'Urlaub', name: '', status: 'away' as const };
		}
		return { value: '', label: 'offen', name: '', status: 'open' as const };
	};
	return {
		...base,
		holiday: { start: holiday.start, end: holiday.end, label: holidayLabel(holiday) },
		plan: {
			children: plan.children.map((c) => ({ id: c.id, displayName: c.displayName })),
			caregivers: plan.caregivers.map((c) => ({ id: c.id, displayName: c.displayName })),
			openCount: plan.gaps.reduce((n, g) => n + g.childIds.length, 0),
			days: plan.days.map((day) => ({
				day,
				label: careDayLabel(day),
				cells: plan.children.map((c) => ({ childId: c.id, ...cell(c.id, day) }))
			})),
			// Ferienprogramm wie ein Schultag: Zeiten je Kind
			camp: plan.children.flatMap((c) => {
				const days = plan.entries.filter((e) => e.childId === c.id && e.kind === 'camp');
				if (!days.length) return [];
				const timed = days.find((d) => d.bringTime || d.pickTime);
				return [
					{
						childId: c.id,
						displayName: c.displayName,
						days: days.length,
						bring: timed?.bringTime ?? '',
						pick: timed?.pickTime ?? ''
					}
				];
			}),
			requests: plan.requests.map((r) => ({
				id: r.id,
				name: r.name,
				token: r.token,
				days: r.days.length
			}))
		}
	};
};

export const actions: Actions = {
	set: async (event) => {
		const { family } = requireParent(event);
		try {
			await setCare(family.id, await event.request.formData());
			return { saved: 'Eingetragen.' };
		} catch (e) {
			return formFail(e);
		}
	},
	camp: async (event) => {
		const { family } = requireParent(event);
		try {
			const n = await setCampTimes(family.id, await event.request.formData());
			return {
				camp: true,
				saved: `Zeiten für ${n} ${n === 1 ? 'Tag' : 'Tage'} übernommen – sie stehen jetzt bei Bringen & Abholen.`
			};
		} catch (e) {
			return formFail(e);
		}
	},
	request: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			const { holiday } = await chosen(family, raw(form, 'holiday'));
			if (!holiday) return { saved: 'Keine Ferien in Sicht.' };
			const token = await newCareRequest(family, holiday, form, member.id);
			return { saved: 'Link erstellt – jetzt verschicken.', token };
		} catch (e) {
			return formFail(e, { name: raw(form, 'name') });
		}
	},
	stopRequest: async (event) => {
		const { family } = requireParent(event);
		await stopCareRequest(family.id, raw(await event.request.formData(), 'id'));
		return { saved: 'Link gelöscht.' };
	}
};
