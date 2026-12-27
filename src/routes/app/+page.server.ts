import { and, eq, isNull } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import { devices, users } from '#lib/server/db/schema.js';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { liveKey } from '#lib/live-topics.js';
import { listPosts } from '#lib/server/posts.js';
import { getWeather } from '#lib/server/weather.js';
import { eventsForDays } from '#lib/server/calendar.js';
import { memberViewer } from '#lib/calendar/filters.js';
import { choreBoard } from '#lib/server/chores.js';
import { listLists } from '#lib/server/shopping.js';
import { todayFor } from '#lib/server/today.js';
import { listSubscriptions } from '#lib/server/push/index.js';
import { upcomingFor } from '#lib/server/special-days.js';
import { mealsOn } from '#lib/server/meals.js';
import { pickupsBetween } from '#lib/server/waste.js';
import { WASTE_HORIZON_DAYS, pickupHint, upcomingPickupDays } from '#lib/waste.js';
import { addDays } from '#lib/chores/schedule.js';
import { listTurns, moveTurn } from '#lib/server/turns.js';
import { formFail, raw } from '#lib/server/validation.js';
import { hourIn, isNightHour } from '#lib/time.js';
import { unreadNews } from '#lib/news.js';

/** Tageszeit der Familie: bestimmt, was auf der Übersicht oben steht */
export type Phase = 'morgen' | 'tag' | 'abend' | 'nacht';

function phaseFor(hour: number, nightStart: number, nightEnd: number): Phase {
	if (isNightHour(hour, nightStart, nightEnd)) return 'nacht';
	if (hour < 11) return 'morgen';
	if (hour >= 17) return 'abend';
	return 'tag';
}

export const load: PageServerLoad = async (event) => {
	const { family, user, member } = requireFamilyMember(event);
	event.depends(liveKey('posts'), liveKey('devices'), liveKey('members'));
	event.depends(liveKey('family'), liveKey('calendar'), liveKey('chores'), liveKey('shopping'));
	event.depends(liveKey('meals'), liveKey('turns'));
	const now = new Date();
	const today = todayFor(family, now);
	const hour = hourIn(now, family.timezone);
	const [
		familyMembers,
		activeDevices,
		posts,
		weather,
		events,
		board,
		lists,
		subscriptions,
		special,
		todayMeals,
		pickups,
		turns
	] = await Promise.all([
		listFamilyMembers(family.id),
		db
			.select({ id: devices.id })
			.from(devices)
			.where(and(eq(devices.familyId, family.id), isNull(devices.revokedAt))),
		listPosts(family.id, 3, new Date(), memberViewer(member.id)),
		getWeather(family.latitude, family.longitude, family.timezone),
		eventsForDays(family, today, 2, memberViewer(member.id)),
		choreBoard(family.id, today),
		listLists(family.id),
		listSubscriptions(user.id),
		upcomingFor(family, 14, memberViewer(member.id)),
		mealsOn(family.id, today),
		pickupsBetween(family.id, today, addDays(today, WASTE_HORIZON_DAYS)),
		listTurns(family.id, today)
	]);
	// Offene Aufgaben heute pro Person (null = „wer mag“)
	const open: Record<string, number> = {};
	let choreSlots = 0;
	for (const chore of board) {
		for (const slot of chore.slots) {
			choreSlots++;
			if (!slot.done) open[slot.memberId ?? ''] = (open[slot.memberId ?? ''] ?? 0) + 1;
		}
	}
	return {
		now,
		hour,
		phase: phaseFor(hour, family.nightStart, family.nightEnd),
		members: familyMembers.map(publicMember),
		deviceCount: activeDevices.length,
		posts,
		weather,
		today,
		timezone: family.timezone,
		events,
		chores: {
			total: choreSlots,
			open: Object.entries(open).map(([memberId, count]) => ({
				memberId: memberId || null,
				count
			}))
		},
		lists: lists.filter((l) => l.openCount > 0),
		pushEnabled: subscriptions.length > 0,
		special,
		meals: todayMeals,
		waste: pickupHint(pickups, today),
		pickupDays: upcomingPickupDays(pickups, today, 3),
		turns,
		news: unreadNews(user.newsSeenAt)
	};
};

export const actions: Actions = {
	/** „Was ist neu?“ gelesen */
	newsSeen: async (event) => {
		const { user } = requireFamilyMember(event);
		await db.update(users).set({ newsSeenAt: new Date() }).where(eq(users.id, user.id));
		return { newsSeen: true };
	},
	/** „Wer ist dran?“: an die/den Nächsten weiterreichen */
	turn: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await moveTurn({
				familyId: family.id,
				id: raw(form, 'id'),
				actor: member,
				today: todayFor(family),
				expect: raw(form, 'expect') || null
			});
			return { turned: true };
		} catch (e) {
			return formFail(e);
		}
	}
};
