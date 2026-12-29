import { petsDue } from '#lib/server/pets.js';
import { PET_SPECIES } from '#lib/pets.js';
import { DEFAULT_HEAT_STEPS, DEFAULT_POLLEN_STEPS } from '#lib/health-year.js';
import { daySleep } from '#lib/server/shifts.js';
import { quietState } from '#lib/server/quiet.js';
import { awayAdults } from '#lib/server/away.js';
import { listDeadlines } from '#lib/server/deadlines.js';
import { needsSignature } from '#lib/deadlines.js';
import { beliefLabel, cleanBeliefs } from '#lib/surprises.js';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireDevice, setKioskMember } from '#lib/server/auth.js';
import { requireKioskMember } from '#lib/server/kiosk.js';
import { formFail, raw } from '#lib/server/validation.js';
import {
	createPost,
	deletePost,
	listPosts,
	parsePostForm,
	readPostPhoto,
	setPinned
} from '#lib/server/posts.js';
import { getWeather } from '#lib/server/weather.js';
import { familyAlerts } from '#lib/server/warnings.js';
import { choreBoard, listRewards } from '#lib/server/chores.js';
import { todayFor } from '#lib/server/today.js';
import { eventsForDays } from '#lib/server/calendar.js';
import { kioskViewer } from '#lib/server/secrets.js';
import { mealsOn } from '#lib/server/meals.js';
import { pickupsBetween } from '#lib/server/waste.js';
import { addDays } from '#lib/chores/schedule.js';
import { WASTE_HORIZON_DAYS, pickupHint } from '#lib/waste.js';
import { currentSlot, nextMeal } from '#lib/meals.js';
import { hourIn } from '#lib/time.js';
import { liveKey } from '#lib/live-topics.js';
import { listPackRules, morningFor } from '#lib/server/morning.js';
import { RECENT_MINUTES } from '#lib/quick.js';
import {
	freeChildren,
	holidayFreeMap,
	listAbsences,
	listEscortChanges,
	listEscortPlan
} from '#lib/server/escort.js';
import { schoolHolidaysFor } from '#lib/server/holidays.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { escortDay } from '#lib/escort.js';
import { openJar } from '#lib/server/jar.js';
import { listTurns, moveTurn, undoTurn } from '#lib/server/turns.js';
import { pantryOverview } from '#lib/server/pantry.js';
import { openPreview } from '#lib/server/shopping.js';
import { picnicDelivery } from '#lib/server/picnic.js';
import { PANTRY_SOON_DAYS, daysLeft } from '#lib/pantry.js';
import { lessonsBetween, listUntisLinks } from '#lib/server/untis.js';
import { boards, listStops } from '#lib/server/departures.js';
import { listParcels } from '#lib/server/parcels.js';
import { schoolDay } from '#lib/school.js';
import { inShowWindow } from '#lib/departures.js';
import { parcelsToday } from '#lib/parcels.js';
import { localTime } from '#lib/time.js';
import { stormSoon } from '#lib/hourly.js';
import {
	kioskDoses,
	listCheckups,
	listContacts,
	listVaccinations,
	pollenForecast
} from '#lib/server/health.js';
import {
	EMERGENCY_NUMBERS,
	babysitterActive,
	checkupPlan,
	nextCheckup,
	poisonCentreFor,
	pollenDays
} from '#lib/health.js';
import {
	eveningFor,
	listOutings,
	listPolls,
	onThisDay,
	voiceForDevice,
	weekendTip
} from '#lib/server/together.js';

/** Kinder-Selbstständig-Modus (P16): nur, wenn alle Eltern heute krank eingetragen sind */
async function selfcareFor(
	familyId: string,
	people: { id: string; role: string; displayName: string }[],
	away: { memberId: string; reason: string }[]
) {
	const parents = people.filter((p) => p.role === 'parent');
	const sick = (id: string) => away.some((a) => a.memberId === id && a.reason === 'sick');
	if (!parents.length || !parents.every((p) => sick(p.id))) return null;
	const contacts = await listContacts(familyId);
	const helper =
		contacts.find((c) => c.kind === 'family') ?? contacts.find((c) => c.kind !== 'doctor');
	return {
		parents: parents.map((p) => p.displayName),
		meal: null,
		contact: helper ? { name: helper.name, phone: helper.phone } : null
	};
}

export const load: PageServerLoad = async (event) => {
	const { device, family } = requireDevice(event);
	event.depends(liveKey('posts'), liveKey('family'), liveKey('chores'), liveKey('calendar'));
	event.depends(liveKey('meals'), liveKey('morning'), liveKey('turns'), liveKey('shopping'));
	event.depends(liveKey('travel'), liveKey('health'), liveKey('together'), liveKey('presence'));
	// Schnellzugriff (?show=evening): frisch laden, damit auch „gerade vorbei“ stimmt
	void event.url.searchParams.get('show');
	const today = todayFor(family);
	const [posts, weather, board, events, todayMeals, pickups, shopping, alerts] = await Promise.all([
		listPosts(family.id, 24, new Date(), kioskViewer(device, family)),
		getWeather(family.latitude, family.longitude, family.timezone),
		choreBoard(family.id, today),
		eventsForDays(family, today, 2, kioskViewer(device, family)),
		mealsOn(family.id, today),
		pickupsBetween(family.id, today, addDays(today, WASTE_HORIZON_DAYS)),
		openPreview(family.id, 4, kioskViewer(device, family)),
		familyAlerts(family)
	]);
	const [morning, people, plan, changes, school, holidayFree, jar, turnList, pantry, absent] =
		await Promise.all([
			morningFor(family, today, events, weather),
			listFamilyMembers(family.id),
			listEscortPlan(family.id),
			listEscortChanges(family.id, today, today),
			schoolHolidaysFor(family.state),
			holidayFreeMap(family.id),
			openJar(family.id),
			listTurns(family.id, today),
			pantryOverview(family.id, today),
			listAbsences(family.id, today, today)
		]);
	const tomorrow = addDays(today, 1);
	const [untisLinks, lessons, stops, parcelList] = await Promise.all([
		listUntisLinks(family.id),
		lessonsBetween(family.id, today, tomorrow),
		listStops(family.id),
		listParcels(family.id, kioskViewer(device, family))
	]);
	const sitter = babysitterActive(family.babysitterUntil);
	const [meds, forecast, done, vacc, contacts, petList] = await Promise.all([
		kioskDoses(family, device),
		pollenForecast(family.pollenRegion),
		listCheckups(family.id),
		listVaccinations(family.id),
		sitter ? listContacts(family.id) : Promise.resolve([]),
		petsDue(family)
	]);
	const pollen = forecast ? pollenDays(forecast, today) : null;
	const [pollList, outingList, voice, memories, evening] = await Promise.all([
		listPolls(family.id),
		listOutings(family.id),
		voiceForDevice(family.id),
		onThisDay(family, today),
		// Auch gerade vorbei: über den Schnellzugriff noch eine Stunde erreichbar
		eveningFor(family, new Date(), RECENT_MINUTES)
	]);
	const tip = await weekendTip(family, today, outingList);
	// Abends schon an morgen denken: Losgehzeit und Tasche (ohne Wettertipps – die kommen morgens)
	if (evening.children.length) {
		const next = await morningFor(family, tomorrow, events, null);
		for (const kid of evening.children) {
			const plan = next.children.find((c) => c.memberId === kid.memberId);
			if (plan?.leaveAt) {
				kid.tomorrow = {
					leaveAt: plan.leaveAt,
					pack: plan.pack.map((p) => ({ icon: p.icon, item: p.item }))
				};
			}
		}
	}
	const firstMemory = memories.events[0] ?? null;
	const memoryYears = firstMemory?.years ?? memories.photos[0]?.years ?? null;
	// Abfahrten nur im Zeitfenster (und kurz davor) abfragen – Transitous schonen
	const nowHm = localTime(new Date(), family.timezone);
	const soon = localTime(new Date(Date.now() + 15 * 60_000), family.timezone);
	const activeStops = stops.filter(
		(s) =>
			inShowWindow(nowHm, s.showFrom, s.showUntil) || inShowWindow(soon, s.showFrom, s.showUntil)
	);
	const departures = (await boards(activeStops, 2500)).map((b) => {
		const s = activeStops.find((x) => x.id === b.id)!;
		return {
			id: b.id,
			name: b.label ?? b.name,
			stop: b.name,
			walkMinutes: b.walkMinutes,
			memberIds: b.memberIds,
			showFrom: s.showFrom,
			showUntil: s.showUntil,
			departures: b.departures
		};
	});
	// Vorrat: was in den nächsten Tagen weg muss, mit einem eigenen Rezept dazu
	const urgent = pantry.soon.filter((i) => daysLeft(i.expiresOn, today) <= PANTRY_SOON_DAYS);
	const recipe = pantry.recipes.find((r) => r.uses.some((u) => urgent.some((i) => i.name === u)));
	const childIds = people.filter((p) => p.role === 'child').map((p) => p.id);
	const adultsAway = await awayAdults(family.id, today);
	// Wer holt heute wen ab? (Kinder fragen das gern)
	const pickupsToday = plan.length
		? escortDay(
				childIds,
				plan,
				changes,
				today,
				freeChildren(today, family.state, school, holidayFree, childIds, absent)
			).filter((e) => e.kind === 'pick' && e.status !== 'off')
		: [];
	// Offene Aufgaben pro Person (null = „wer mag“)
	const open = new Map<string | null, number>();
	let total = 0;
	for (const chore of board) {
		for (const slot of chore.slots) {
			total++;
			if (!slot.done) open.set(slot.memberId, (open.get(slot.memberId) ?? 0) + 1);
		}
	}
	// Für die Karte „Erkannt“: offene Aufgaben je Person (eigene zuerst, dann „wer mag“)
	const openChores = board.flatMap((c) =>
		c.slots
			.filter((slot) => !slot.done)
			.map((slot) => ({
				choreId: c.id,
				title: c.title,
				icon: c.icon,
				points: c.points,
				memberId: slot.memberId
			}))
	);
	return {
		today,
		shopping,
		openChores,
		rewards: (await listRewards(family.id))
			.filter((r) => !r.memberIds.length && r.minAge === null && r.cost > 0)
			.map((r) => ({
				title: r.title,
				icon: r.icon,
				cost: r.cost
			})),
		events,
		waste: pickupHint(pickups, today),
		meal: nextMeal(todayMeals, currentSlot(hourIn(new Date(), family.timezone))),
		posts,
		weather,
		morning,
		pickupsToday,
		jar,
		turns: turnList,
		delivery: picnicDelivery(family.id),
		pantry: urgent.length
			? {
					names: urgent.map((i) => i.name),
					days: Math.max(0, daysLeft(urgent[0].expiresOn, today)),
					recipe: recipe ? `${recipe.icon} ${recipe.name}` : null
				}
			: null,
		school: untisLinks.map((l) => {
			const mine = lessons.filter((x) => x.memberId === l.memberId);
			return {
				memberId: l.memberId,
				today: schoolDay(mine, today),
				tomorrow: schoolDay(mine, tomorrow)
			};
		}),
		departures,
		parcels: parcelList.length ? parcelsToday(parcelList, family.timezone, today) : null,
		doses: meds.slots,
		doseLog: meds.doses.map((d) => ({ id: d.id, medicationId: d.medicationId, time: d.time })),
		asNeeded: meds.medications
			.filter((m) => m.asNeeded)
			.map((m) => ({
				id: m.id,
				memberId: m.memberId,
				name: m.name,
				dose: m.dose,
				given: meds.doses.filter((d) => d.medicationId === m.id).map((d) => d.time)
			})),
		uv: weather?.days[0]?.uvIndex ?? null,
		alerts,
		storm: weather?.hours.length
			? stormSoon(weather.hours, `${today}T${localTime(new Date(), family.timezone)}`)
			: null,
		pollenSteps: family.pollenSteps.length ? family.pollenSteps : DEFAULT_POLLEN_STEPS,
		heatSteps: family.heatSteps.length ? family.heatSteps : DEFAULT_HEAT_STEPS,
		pets: petList.map((p) => ({
			petId: p.petId,
			name: p.name,
			icon: PET_SPECIES[p.species].icon,
			time: p.time,
			task: p.task,
			late: p.late
		})),
		pollen: pollen && {
			people: people
				.filter((p) => p.pollenAllergies.length)
				.map((p) => ({ id: p.id, allergies: p.pollenAllergies })),
			today: pollen.today,
			tomorrow: pollen.tomorrow
		},
		checkups: people
			.filter((p) => p.role === 'child' && p.birthday)
			.flatMap((p) => {
				const mine = Object.fromEntries(
					done.filter((c) => c.memberId === p.id).map((c) => [c.code, c.doneOn])
				);
				const next = nextCheckup(checkupPlan(p.birthday!, mine, today), today);
				return next
					? [
							{
								memberId: p.id,
								code: next.code,
								state: next.state,
								tolTo: next.tolTo,
								tolFrom: next.tolFrom
							}
						]
					: [];
			}),
		vaccines: vacc.flatMap((v) =>
			v.dueOn ? [{ id: v.id, memberId: v.memberId, name: v.name, dueOn: v.dueOn }] : []
		),
		/** Babysitter-Modus: alles Wichtige statt der normalen Startseite */
		babysitter: sitter
			? {
					until: localTime(family.babysitterUntil!, family.timezone),
					emergency: EMERGENCY_NUMBERS,
					poison: poisonCentreFor(family.poisonCentre, family.state),
					contacts: contacts.map((c) => ({
						id: c.id,
						kind: c.kind,
						name: c.name,
						phone: c.phone,
						note: c.note
					})),
					children: people
						.filter((p) => p.role === 'child')
						.map((p) => ({
							id: p.id,
							notes: p.healthNotes,
							bedtime: p.bedtime,
							beliefs: cleanBeliefs(p.beliefs).map(beliefLabel)
						})),
					note: family.babysitterNote
				}
			: null,
		chores: {
			total,
			open: [...open].map(([memberId, count]) => ({ memberId, count }))
		},
		polls: pollList
			.filter((p) => p.open)
			.map((p) => ({
				id: p.id,
				question: p.question,
				missing: people.filter((m) => !p.votes.some((v) => v.memberId === m.id)).map((m) => m.id)
			})),
		voice: {
			fromIds: voice.filter((m) => !m.fromDevice && !m.listenedAt).map((m) => m.fromMemberId)
		},
		outing: tip
			? {
					title: tip.outing.title,
					icon: ({ outdoor: '🌳', indoor: '🏛️', any: '☂️' } as Record<string, string>)[
						tip.outing.setting
					],
					place: tip.outing.place,
					weatherIcon: tip.weather
						? `${tip.weather.icon} ${Math.round(tip.weather.tempMax)}°`
						: null
				}
			: null,
		memory:
			memoryYears !== null
				? {
						years: memoryYears,
						title: firstMemory?.title ?? null,
						photoId: memories.photos.find((p) => p.years === memoryYears)?.id ?? null,
						photos: memories.photos.filter((p) => p.years === memoryYears).length
					}
				: null,
		/** Abendroutine: Kinder, deren Zeit vor dem Schlafengehen gerade läuft */
		evening,
		/** Erwachsene unterwegs (P16): Countdown für die Kinder */
		awayAdults: adultsAway.map(({ memberId, reason, toDay, note }) => ({
			memberId,
			reason,
			toDay,
			note
		})),
		/** Alle Eltern krank (P16): Kinder-Selbstständig-Modus mit Notfall-Kontakt */
		selfcare: await selfcareFor(family.id, people, adultsAway),
		/** Schichtdienst (P16): jemand schläft nach dem Nachtdienst */
		sleep: await daySleep(family),
		/** Leise-/Call-Modus (P14): „Mama telefoniert bis 10:00“ */
		quiet: await quietState(family),
		signatures: (await listDeadlines(family.id))
			.filter((d) => !d.doneAt && (d.due === today || d.due === tomorrow) && needsSignature(d))
			.map((d) => ({ id: d.id, title: d.title, memberId: d.memberId, due: d.due })),
		/** Stichwort-Regeln der Mitbringliste – für „Gleich: Schwimmkurs · Denk an Badesachen“ */
		packRules: (await listPackRules(family.id))
			.filter((r) => r.keyword)
			.map(({ id, memberId, weekdays, keyword, item, icon, validFrom, validUntil }) => ({
				id,
				memberId,
				weekdays,
				keyword,
				item,
				icon,
				validFrom,
				validUntil
			}))
	};
};

export const actions: Actions = {
	/** „Wer ist dran?“ weiterreichen – nur, wer gerade dran ist (oder ein Elternteil) */
	turn: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			const who = await moveTurn({
				familyId: family.id,
				id: raw(form, 'id'),
				actor: member,
				today: todayFor(family),
				expect: raw(form, 'expect') || null,
				allow: (current) => member.role === 'parent' || member.id === current
			});
			return { turned: who?.current ?? null };
		} catch (e) {
			return formFail(e);
		}
	},

	undoTurn: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			await undoTurn(family.id, raw(form, 'id'), new Date(), member);
			return { turnUndone: true };
		} catch (e) {
			return formFail(e);
		}
	},

	createPost: async (event) => {
		const form = await event.request.formData();
		try {
			const { device, family, member } = await requireKioskMember(event);
			const photo = await readPostPhoto(form);
			const input = parsePostForm(form, family.timezone, new Date(), !!photo);
			await createPost({ familyId: family.id, authorMemberId: member.id, ...input, photo });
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
