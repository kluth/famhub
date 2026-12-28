import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import {
	applyAgeSuggestion,
	archiveItem,
	finishAgeCheck,
	keepItem,
	reviewFor
} from '#lib/server/review.js';
import { liveKey } from '#lib/live-topics.js';

const KINDS = ['chore', 'reward', 'rule'] as const;
type Kind = (typeof KINDS)[number];
const kindOf = (form: FormData): Kind => {
	const k = raw(form, 'kind') as Kind;
	return KINDS.includes(k) ? k : 'chore';
};

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('chores'), liveKey('members'), liveKey('rules'));
	return reviewFor(family, todayFor(family));
};

export const actions: Actions = {
	keep: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await keepItem(family, todayFor(family), kindOf(form), raw(form, 'id'));
			return { saved: 'Bleibt – FamHub fragt in acht Wochen wieder.' };
		} catch (e) {
			return formFail(e);
		}
	},
	archive: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await archiveItem(family, kindOf(form), raw(form, 'id'));
			return { saved: 'Archiviert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	apply: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await applyAgeSuggestion(family, todayFor(family), raw(form, 'memberId'), raw(form, 'key'));
			return { saved: 'Übernommen.' };
		} catch (e) {
			return formFail(e);
		}
	},
	done: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await finishAgeCheck(family, todayFor(family), raw(form, 'memberId'));
		return { saved: 'Erledigt.' };
	}
};
