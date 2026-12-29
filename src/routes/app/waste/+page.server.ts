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
import { families, members, turns } from '#lib/server/db/schema.js';
import { dutiesFor, listDutyChoices, setDuty } from '#lib/server/waste-duty.js';
import { publish } from '#lib/server/events.js';
import { todayFor } from '#lib/server/today.js';
import { asc, eq } from 'drizzle-orm';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { addDays } from '#lib/chores/schedule.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('calendar'), liveKey('family'));
	const today = todayFor(family);
	const isParent = member.role === 'parent';
	const [pickups, rules, dutyChoices, people, rows] = await Promise.all([
		pickupsBetween(family.id, today, addDays(today, 55)),
		listRules(family.id),
		listDutyChoices(family.id),
		db
			.select({ id: members.id, name: members.displayName, role: members.role })
			.from(members)
			.where(eq(members.familyId, family.id))
			.orderBy(asc(members.createdAt)),
		db
			.select({ id: turns.id, title: turns.title, icon: turns.icon })
			.from(turns)
			.where(eq(turns.familyId, family.id))
	]);
	const next = pickups[0]?.date ?? null;
	const nextDuties = next
		? await dutiesFor(
				family.id,
				pickups.filter((p) => p.date === next).map((p) => p.type),
				next
			)
		: [];
	return {
		today,
		pickups,
		rules,
		isParent,
		dutyChoices,
		dutyPeople: people.filter((p) => p.role !== 'guest'),
		dutyTurns: rows,
		nextDuties: nextDuties.map((d) => ({ type: d.type, name: d.name, absent: d.absent })),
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
	duty: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await setDuty(family.id, raw(form, 'type'), raw(form, 'value'));
			return { saved: 'Zuständigkeit gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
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
