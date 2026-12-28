import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import {
	addRule,
	deleteRule,
	listRules,
	parseRuleForm,
	pickupsBetween,
	setWasteFeed,
	syncWasteFeed
} from '#lib/server/waste.js';
import { db } from '#lib/server/db/index.js';
import { families } from '#lib/server/db/schema.js';
import { publish } from '#lib/server/events.js';
import { todayFor } from '#lib/server/today.js';
import { eq } from 'drizzle-orm';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { addDays } from '#lib/chores/schedule.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('calendar'), liveKey('family'));
	const today = todayFor(family);
	const isParent = member.role === 'parent';
	const [pickups, rules] = await Promise.all([
		pickupsBetween(family.id, today, addDays(today, 55)),
		listRules(family.id)
	]);
	return {
		today,
		pickups,
		rules,
		isParent,
		wasteShift: family.wasteShift,
		hasState: !!family.state,
		feed: isParent
			? {
					url: family.wasteIcalUrl,
					syncedAt: family.wasteSyncedAt,
					error: family.wasteError
				}
			: null
	};
};

export const actions: Actions = {
	feed: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const count = await setWasteFeed(family, raw(form, 'url'));
			return {
				saved:
					count === null
						? 'Abfuhrkalender entfernt.'
						: `Abfuhrkalender verbunden: ${count} Abholtermine.`
			};
		} catch (e) {
			return formFail(e, { url: raw(form, 'url') });
		}
	},

	refresh: async (event) => {
		const { family } = requireParent(event);
		try {
			if (!family.wasteIcalUrl) throw new FormError('Kein Abfuhrkalender verbunden.');
			const count = await syncWasteFeed(family);
			return { saved: `Aktualisiert: ${count} Abholtermine.` };
		} catch (e) {
			return formFail(e);
		}
	},

	addRule: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await addRule(family.id, parseRuleForm(form));
			return { saved: 'Rhythmus gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},

	deleteRule: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await deleteRule(family.id, raw(form, 'id'));
		return { saved: 'Rhythmus gelöscht.' };
	},
	shift: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await db
			.update(families)
			.set({ wasteShift: form.get('wasteShift') === 'on' })
			.where(eq(families.id, family.id));
		publish(family.id, 'calendar');
		publish(family.id, 'family');
		return { saved: 'Gespeichert.' };
	}
};
