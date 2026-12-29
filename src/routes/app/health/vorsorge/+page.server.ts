import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { formFail, FormError, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import {
	addTick,
	closeTick,
	fluGiven,
	saveSteps,
	setFluOptIn,
	setRoutine,
	yearOverview
} from '#lib/server/health-year.js';
import { liveKey } from '#lib/live-topics.js';
import { DEFAULT_HEAT_STEPS, DEFAULT_POLLEN_STEPS, FLU_AGE } from '#lib/health-year.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('health'), liveKey('members'));
	const year = await yearOverview(family);
	return {
		...year,
		fluAge: FLU_AGE,
		pollenSteps: family.pollenSteps,
		heatSteps: family.heatSteps,
		defaultPollen: DEFAULT_POLLEN_STEPS,
		defaultHeat: DEFAULT_HEAT_STEPS
	};
};

type Event = Parameters<Actions[string]>[0];
const wrap = (fn: (event: Event) => Promise<object>) => async (event: Event) => {
	try {
		return await fn(event);
	} catch (e) {
		return formFail(e);
	}
};

/** Eigene Vorsorge darf man selbst abhaken, für andere nur Eltern */
function selfOrParent(event: Event, memberId: string) {
	const ctx = requireFamilyMember(event);
	if (ctx.member.role !== 'parent' && ctx.member.id !== memberId) {
		throw new FormError('Das dürfen nur Eltern eintragen.');
	}
	return ctx;
}

export const actions: Actions = {
	routine: wrap(async (event) => {
		const form = await event.request.formData();
		const { family } = selfOrParent(event, raw(form, 'memberId'));
		await setRoutine(family.id, form);
		return { saved: 'Eingetragen.', at: `routine-${raw(form, 'memberId')}` };
	}),
	fluOptIn: wrap(async (event) => {
		const form = await event.request.formData();
		const { family } = selfOrParent(event, raw(form, 'memberId'));
		await setFluOptIn(family.id, raw(form, 'memberId'), form.get('on') === 'on');
		return { saved: 'Gespeichert.', at: `routine-${raw(form, 'memberId')}` };
	}),
	fluGiven: wrap(async (event) => {
		const form = await event.request.formData();
		const { family } = selfOrParent(event, raw(form, 'memberId'));
		await fluGiven(family.id, raw(form, 'memberId'), todayFor(family));
		return { saved: 'Grippe-Impfung eingetragen.', at: `routine-${raw(form, 'memberId')}` };
	}),
	tick: wrap(async (event) => {
		const { family } = requireFamilyMember(event);
		const name = await addTick(family.id, await event.request.formData(), todayFor(family));
		return {
			saved: `Zeckenstich bei ${name} eingetragen – FamHub erinnert nach 7, 14 und 28 Tagen ans Nachsehen.`,
			at: 'tick'
		};
	}),
	closeTick: wrap(async (event) => {
		const { family } = requireFamilyMember(event);
		await closeTick(family.id, raw(await event.request.formData(), 'id'));
		return { saved: 'Abgeschlossen.', at: 'tick' };
	}),
	steps: wrap(async (event) => {
		const { family } = requireParent(event);
		await saveSteps(family.id, await event.request.formData());
		return { saved: 'Gespeichert.', at: 'steps' };
	})
};
