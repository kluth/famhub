import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireDevice, setKioskMember } from '#lib/server/auth.js';
import { requireKioskMember } from '#lib/server/kiosk.js';
import { formFail, raw } from '#lib/server/validation.js';
import { createPost, deletePost, listPosts, parsePostForm, setPinned } from '#lib/server/posts.js';
import { getWeather } from '#lib/server/weather.js';
import { choreBoard } from '#lib/server/chores.js';
import { todayFor } from '#lib/server/today.js';
import { eventsForDays } from '#lib/server/calendar.js';
import { KIOSK_VIEWER } from '#lib/calendar/filters.js';
import { mealsOn } from '#lib/server/meals.js';
import { pickupsBetween } from '#lib/server/waste.js';
import { addDays } from '#lib/chores/schedule.js';
import { WASTE_HORIZON_DAYS, pickupHint, upcomingPickupDays } from '#lib/waste.js';
import { currentSlot, nextMeal } from '#lib/meals.js';
import { hourIn } from '#lib/time.js';
import { liveKey } from '#lib/live-topics.js';
import { morningFor } from '#lib/server/morning.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('posts'), liveKey('family'), liveKey('chores'), liveKey('calendar'));
	event.depends(liveKey('meals'), liveKey('morning'));
	const today = todayFor(family);
	const [posts, weather, board, events, todayMeals, pickups] = await Promise.all([
		listPosts(family.id, 24),
		getWeather(family.latitude, family.longitude, family.timezone),
		choreBoard(family.id, today),
		eventsForDays(family, today, 2, KIOSK_VIEWER),
		mealsOn(family.id, today),
		pickupsBetween(family.id, today, addDays(today, WASTE_HORIZON_DAYS))
	]);
	const morning = await morningFor(family, today, events, weather);
	// Offene Aufgaben pro Person (null = „wer mag“)
	const open = new Map<string | null, number>();
	let total = 0;
	for (const chore of board) {
		for (const slot of chore.slots) {
			total++;
			if (!slot.done) open.set(slot.memberId, (open.get(slot.memberId) ?? 0) + 1);
		}
	}
	return {
		today,
		events,
		waste: pickupHint(pickups, today),
		pickupDays: upcomingPickupDays(pickups, today, 3),
		meal: nextMeal(todayMeals, currentSlot(hourIn(new Date(), family.timezone))),
		posts,
		weather,
		morning,
		chores: {
			total,
			open: [...open].map(([memberId, count]) => ({ memberId, count }))
		}
	};
};

export const actions: Actions = {
	createPost: async (event) => {
		const form = await event.request.formData();
		try {
			const { device, family, member } = await requireKioskMember(event);
			const input = parsePostForm(form, family.timezone);
			await createPost({ familyId: family.id, authorMemberId: member.id, ...input });
			await setKioskMember(device.id, member.id);
			return { posted: true };
		} catch (e) {
			return formFail(e);
		}
	},

	deletePost: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			if (!(await deletePost(family.id, raw(form, 'id'), member))) {
				return fail(404, { error: 'Nachricht nicht gefunden.' });
			}
			return { deleted: true };
		} catch (e) {
			return formFail(e);
		}
	},

	pinPost: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			await setPinned(family.id, raw(form, 'id'), raw(form, 'pinned') === 'true', member);
			return { pinned: true };
		} catch (e) {
			return formFail(e);
		}
	}
};
