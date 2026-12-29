import type { Actions, PageServerLoad } from './$types';
import { fail } from '@sveltejs/kit';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import {
	defaultEveningSteps,
	eveningPlansFor,
	listEveningPlans,
	saveEveningPlan,
	startEveningEarly
} from '#lib/server/together.js';
import { localTime } from '#lib/time.js';
import {
	approveException,
	exceptionsBetween,
	removeException,
	setException
} from '#lib/server/time-profile.js';
import { addDays } from '#lib/chores/schedule.js';
import { isValidDate } from '#lib/special-days.js';
import { liveKey } from '#lib/live-topics.js';

import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { families } from '#lib/server/db/schema.js';
import { publish } from '#lib/server/events.js';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('together'), liveKey('members'));
	const today = todayFor(family);
	const [people, plans, exceptions, tonight] = await Promise.all([
		listFamilyMembers(family.id),
		listEveningPlans(family.id),
		exceptionsBetween(family.id, today, addDays(today, 60)),
		eveningPlansFor(family)
	]);
	const hm = localTime(new Date(), family.timezone);
	const fallback = defaultEveningSteps();
	const kidsQuiet = family.kidsQuiet;
	const children = people.filter((p) => p.role === 'child');
	return {
		today,
		kidsQuiet,
		children: children.map((p) => {
			const plan = plans.find((x) => x.memberId === p.id);
			return {
				...publicMember(p),
				bedtime: p.bedtime ?? '',
				configured: !!plan,
				steps: plan ? plan.steps.map((s) => `${s.icon} ${s.label}`).join('\n') : fallback,
				leadMinutes: plan?.leadMinutes ?? 45,
				yellowMinutes: plan?.yellowMinutes ?? 15,
				points: plan?.points ?? 10,
				waitPoints: plan?.waitPoints ?? 0,
				wakeTimes: plan?.wakeTimes ?? Array(7).fill(''),
				holidayWake: plan?.holidayWake ?? '',
				holidayBedtime: plan?.holidayBedtime ?? '',
				easeDays: plan?.easeDays ?? 3,
				dstEase: plan?.dstEase ?? false
			};
		}),
		/** Heute Abend: früher starten, wenn die Kinder schon müde sind */
		tonight: tonight.children
			.filter((c) => hm < c.until)
			.map((c) => ({
				memberId: c.memberId,
				name: people.find((p) => p.id === c.memberId)?.displayName ?? '',
				from: c.from,
				early: c.early,
				running: hm >= c.from
			})),
		exceptions: exceptions
			.filter((e) => children.some((c) => c.id === e.memberId))
			.sort((a, b) => a.day.localeCompare(b.day))
			.map((e) => ({
				id: e.id,
				memberId: e.memberId,
				day: e.day,
				which: e.which,
				time: e.time,
				approved: !!e.approvedBy
			}))
	};
};

export const actions: Actions = {
	early: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const id = raw(form, 'memberId');
		const { started } = await startEveningEarly(family, id ? [id] : null);
		return started.length
			? { saved: 'Die Abendroutine läuft jetzt – das Tablet zeigt sie an.' }
			: fail(409, { error: 'Die Abendroutine läuft schon oder ist für heute vorbei.' });
	},
	save: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await saveEveningPlan(family.id, form);
			return { saved: 'Abendroutine gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	quiet: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await db
			.update(families)
			.set({ kidsQuiet: form.has('kidsQuiet') })
			.where(eq(families.id, family.id));
		publish(family.id, 'members');
		return { saved: 'Sprachruhe gespeichert.' };
	},
	addException: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			const memberId = raw(form, 'memberId');
			const people = await listFamilyMembers(family.id);
			if (!people.some((p) => p.id === memberId && p.role === 'child')) {
				throw new FormError('Bitte ein Kind auswählen.');
			}
			const day = raw(form, 'day');
			if (!isValidDate(day) || day < todayFor(family)) {
				throw new FormError('Bitte einen Tag ab heute.', 'day');
			}
			const which = raw(form, 'which') === 'bed' ? 'bed' : 'wake';
			const time = raw(form, 'time');
			if (!TIME.test(time)) throw new FormError('Bitte eine Uhrzeit.', 'time');
			await setException(family, { memberId, day, which, time, by: member, approved: true });
			return { saved: 'Ausnahme gilt.' };
		} catch (e) {
			return formFail(e);
		}
	},
	approveException: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		const ok = await approveException(family.id, raw(form, 'id'), member.id);
		if (!ok) return fail(404, { error: 'Die Ausnahme gibt es nicht mehr.' });
		return { saved: 'Passt – gilt jetzt.' };
	},
	deleteException: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await removeException(family.id, raw(form, 'id'));
		return { saved: 'Ausnahme gelöscht.' };
	}
};
