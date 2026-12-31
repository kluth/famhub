import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { eventsForDays } from '#lib/server/calendar.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	addPackItem,
	addPackRule,
	deletePackItem,
	deletePackRule,
	listPackItems,
	parsePackItemForm,
	listPackRules,
	listPlans,
	morningFor,
	parseMorningSettings,
	parsePackRuleForm,
	parsePlanForm,
	saveMorningSettings,
	savePlan,
	startMorning,
	stopMorning
} from '#lib/server/morning.js';
import { isTime } from '#lib/morning.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { getWeather } from '#lib/server/weather.js';
import { KIOSK_VIEWER } from '#lib/calendar/filters.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('morning'), liveKey('members'), liveKey('family'));
	const today = todayFor(family);
	const [people, plans, rules, items, events, weather] = await Promise.all([
		listFamilyMembers(family.id),
		listPlans(family.id),
		listPackRules(family.id),
		listPackItems(family.id, today),
		eventsForDays(family, today, 1, KIOSK_VIEWER),
		getWeather(family.latitude, family.longitude, family.timezone)
	]);
	const preview = await morningFor(family, today, events, weather);
	return {
		people: people
			.map(publicMember)
			.sort((a, b) => (a.role === b.role ? 0 : a.role === 'child' ? -1 : 1)),
		plans,
		rules: rules.map(({ id, memberId, weekdays, keyword, item, icon, validFrom, validUntil }) => ({
			id,
			memberId,
			weekdays,
			keyword,
			item,
			icon,
			validFrom,
			validUntil
		})),
		items: items.map(({ id, memberId, day, item, icon, prep }) => ({
			id,
			memberId,
			day,
			item,
			icon,
			prep
		})),
		today,
		preview,
		settings: {
			lead: family.morningLeadMinutes,
			weather: family.morningWeather,
			buffer: family.morningWeatherBuffer,
			announce: family.morningAnnounce
		}
	};
};

export const actions: Actions = {
	plan: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await savePlan(family.id, raw(form, 'memberId'), parsePlanForm(form));
			return { saved: 'Morgen gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	addRule: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			if (raw(form, 'mode') === 'day') {
				await addPackItem(family.id, parsePackItemForm(form, todayFor(family)));
				return { saved: 'Für den Tag notiert.' };
			}
			await addPackRule(family.id, parsePackRuleForm(form));
			return { saved: 'Regel hinzugefügt.' };
		} catch (e) {
			return formFail(e);
		}
	},
	removeRule: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await deletePackRule(family.id, raw(form, 'id'));
		return { saved: 'Regel gelöscht.' };
	},
	removeItem: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await deletePackItem(family.id, raw(form, 'id'));
		return { saved: 'Gelöscht.' };
	},
	/** Morgenroutine jetzt starten – auch am Wochenende, in den Ferien oder nachmittags */
	start: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const id = raw(form, 'memberId');
		const leaveAt = raw(form, 'leaveAt');
		if (leaveAt && !isTime(leaveAt)) {
			return formFail(new FormError('Bitte eine Uhrzeit wie 15:30 angeben.'));
		}
		const { started, leaveAt: at } = await startMorning(family, id ? [id] : null, leaveAt || null);
		if (!started.length) return formFail(new FormError('Dafür ist noch kein Morgen-Fahrplan da.'));
		return { saved: `Die Morgenroutine läuft: los um ${at}.` };
	},
	stop: async (event) => {
		const { family } = requireParent(event);
		await stopMorning(family, null);
		return { saved: 'Morgenroutine beendet.' };
	},
	settings: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await saveMorningSettings(family.id, parseMorningSettings(form));
			return { saved: 'Gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	}
};
