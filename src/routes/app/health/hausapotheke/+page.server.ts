import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { formFail, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import {
	addCabinet,
	backToSchoolFor,
	cabinetQuick,
	cabinetToShopping,
	listCabinet,
	saveBackRules,
	updateCabinet
} from '#lib/server/pharmacy.js';
import { liveKey } from '#lib/live-topics.js';
import { CABINET_TEXT, cabinetExpiry, cabinetState } from '#lib/pharmacy.js';
import { localTime } from '#lib/time.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('health'), liveKey('members'));
	const today = todayFor(family);
	const [people, items] = await Promise.all([listFamilyMembers(family.id), listCabinet(family.id)]);
	const children = people.filter((p) => p.role === 'child');
	const back = await Promise.all(children.map((c) => backToSchoolFor(family, c.id)));
	const order = { expired: 0, soon: 1, low: 2, ok: 3 };
	return {
		today,
		feverHours: family.schoolFeverHours,
		stomachHours: family.schoolStomachHours,
		children: children.map((c, i) => {
			const answer = back[i];
			const until =
				answer.state === 'wait'
					? new Intl.DateTimeFormat('de-DE', {
							timeZone: family.timezone,
							weekday: 'short',
							day: '2-digit',
							month: '2-digit'
						}).format(new Date(answer.until)) +
						' ' +
						localTime(new Date(answer.until), family.timezone)
					: null;
			return { ...publicMember(c), answer, until };
		}),
		items: items
			.map((i) => {
				const st = cabinetState(i, today);
				return { ...i, until: cabinetExpiry(i), state: st, stateText: CABINET_TEXT[st] };
			})
			.sort((a, b) => order[a.state] - order[b.state] || a.name.localeCompare(b.name, 'de'))
	};
};

const wrap =
	(fn: (event: Parameters<Actions[string]>[0]) => Promise<object>) =>
	async (event: Parameters<Actions[string]>[0]) => {
		try {
			return await fn(event);
		} catch (e) {
			return formFail(e);
		}
	};

export const actions: Actions = {
	add: wrap(async (event) => {
		const { family } = requireParent(event);
		await addCabinet(family.id, await event.request.formData());
		return { saved: 'In die Hausapotheke eingetragen.' };
	}),
	update: wrap(async (event) => {
		const { family } = requireParent(event);
		await updateCabinet(family.id, await event.request.formData());
		return { saved: 'Gespeichert.' };
	}),
	quick: wrap(async (event) => {
		const form = await event.request.formData();
		const what = raw(form, 'what');
		if (what !== 'opened' && what !== 'low' && what !== 'remove') return { saved: '' };
		// „Fast leer“ darf jede und jeder melden, alles andere nur Eltern
		const { family } = what === 'low' ? requireFamilyMember(event) : requireParent(event);
		await cabinetQuick(family.id, raw(form, 'id'), what, todayFor(family));
		return {
			saved:
				what === 'opened'
					? 'Als heute angebrochen vermerkt.'
					: what === 'low'
						? 'Gespeichert.'
						: 'Entfernt.'
		};
	}),
	shop: wrap(async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		const list = await cabinetToShopping(family.id, raw(form, 'id'), member.id);
		return { saved: `Steht jetzt auf der Liste „${list}“.` };
	}),
	rules: wrap(async (event) => {
		const { family } = requireParent(event);
		await saveBackRules(family.id, await event.request.formData());
		return { saved: 'Regeln gespeichert.' };
	})
};
