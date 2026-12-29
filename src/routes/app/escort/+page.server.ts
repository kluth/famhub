import { fail } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { creditEscortsFor } from '#lib/server/bonus.js';
import { db } from '#lib/server/db/index.js';
import { families, type Family } from '#lib/server/db/schema.js';
import {
	CHILD_CONTACT_KINDS,
	addChildContact,
	listChildContacts,
	removeChildContact,
	saveSickSettings,
	setCaregiver,
	sickDays,
	stayHomeSuggestion,
	vulnerableLines,
	type ChildContactKind
} from '#lib/server/sick.js';
import { excuseText } from '#lib/absence.js';
import { publish } from '#lib/server/events.js';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import {
	addAbsence,
	changeEscort,
	addRide,
	freeOn,
	saveDrivers,
	holidayFreeMap,
	listAbsences,
	removeAbsence,
	listEscortChanges,
	listEscortPlan,
	saveEscortPlan,
	homesToday,
	markHome
} from '#lib/server/escort.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { schoolHolidaysFor } from '#lib/server/holidays.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import { addDays } from '#lib/chores/schedule.js';
import { absentOn, escortDay, passengerIds } from '#lib/escort.js';
import { holidayName, schoolHolidayOn } from '#lib/holidays.js';
import { weekLetter } from '#lib/escort.js';
import { liveKey } from '#lib/live-topics.js';

const DAYS = 14;

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('morning'), liveKey('members'), liveKey('family'));
	const today = todayFor(family);
	const until = addDays(today, DAYS - 1);
	// Wer heute schon gebracht/abgeholt hat, bekommt seine Punkte (sonst alle paar Minuten)
	await creditEscortsFor(family).catch((e: unknown) => console.error('Punkte fürs Bringen', e));
	const [people, plan, changes, school, holidayFree, away] = await Promise.all([
		listFamilyMembers(family.id),
		listEscortPlan(family.id),
		listEscortChanges(family.id, today, until),
		schoolHolidaysFor(family.state),
		holidayFreeMap(family.id),
		listAbsences(family.id, addDays(today, -1), addDays(today, 400))
	]);
	// Kinder und jede Person mit Plan oder Fahrdienst (Oma zum Arzt, P16)
	const riders = passengerIds(people, plan, changes);
	const sick = member.role === 'parent' ? await sickHelp(family, member, away, today) : null;
	const days = Array.from({ length: DAYS }, (_, i) => addDays(today, i)).map((day) => {
		const free = freeOn(day, family.state, school, holidayFree, people, away);
		return {
			day,
			off: holidayName(day, family.state) ?? schoolHolidayOn(day, school)?.name ?? null,
			absent: [...absentOn(away, day)].map(([memberId, label]) => ({ memberId, label })),
			entries: escortDay(riders, plan, changes, day, free)
		};
	});
	return {
		today,
		me: member.id,
		escortPoints: family.escortPoints,
		absences: away
			.filter((a) => a.toDay >= today)
			.map(({ id, memberId, fromDay, toDay, reason, caregiverId, note, standInId }) => ({
				id,
				memberId,
				fromDay,
				toDay,
				reason,
				caregiverId,
				note,
				standInId
			})),
		sick,
		people: people.map(publicMember),
		plan: plan.map(
			({ memberId, weekday, kind, escortId, driver, altEscortId, altDriver, time }) => ({
				memberId,
				weekday,
				kind,
				escortId,
				driver,
				altEscortId,
				altDriver,
				time
			})
		),
		/** Fahrgemeinschaft im Wechsel: Ist diese Woche eine A- oder B-Woche? */
		weekLetter: weekLetter(today),
		/** „Wieder zu Hause“ heute (P16) */
		homes: await homesToday(family),
		drivers: family.escortDrivers,
		days
	};
};

/** Krank-Hilfe für Eltern: Krankmeldung, Kontakte, wer zu Hause bleibt, Kinderkrankentage */
async function sickHelp(
	family: Family,
	member: { displayName: string },
	away: Awaited<ReturnType<typeof listAbsences>>,
	today: string
) {
	const year = Number(today.slice(0, 4));
	const [contacts, days] = await Promise.all([
		listChildContacts(family.id),
		sickDays(family, year)
	]);
	const people = await listFamilyMembers(family.id);
	const active = away.filter(
		(a) =>
			a.reason === 'sick' &&
			a.toDay >= today &&
			people.some((p) => p.id === a.memberId && p.role === 'child')
	);
	const nameOf = (id: string) => people.find((p) => p.id === id)?.displayName ?? '';
	const current = await Promise.all(
		active.map(async (a) => {
			const from = a.fromDay > today ? a.fromDay : today;
			const kidContacts = contacts.filter((c) => c.memberId === a.memberId);
			const letter = (kind: 'today' | 'excuse', toName?: string) =>
				excuseText({
					kind,
					child: nameOf(a.memberId),
					from: kind === 'today' ? from : a.fromDay,
					to: kind === 'today' ? from : a.toDay,
					toName,
					signer: member.displayName
				});
			return {
				absenceId: a.id,
				memberId: a.memberId,
				fromDay: a.fromDay,
				toDay: a.toDay,
				caregiverId: a.caregiverId,
				stayHome: await stayHomeSuggestion(family, a.memberId, from),
				vulnerable: await vulnerableLines(
					family,
					nameOf(a.memberId),
					from > a.fromDay ? from : a.fromDay,
					Math.round(
						(Date.parse(a.toDay) - Date.parse(from > a.fromDay ? from : a.fromDay)) / 86_400_000
					) + 1
				),
				today: letter('today'),
				excuse: letter('excuse'),
				contacts: kidContacts.map((c) => ({
					...c,
					label: CHILD_CONTACT_KINDS[c.kind as ChildContactKind]
				}))
			};
		})
	);
	return {
		current,
		contacts: contacts.map((c) => ({
			...c,
			label: CHILD_CONTACT_KINDS[c.kind as ChildContactKind]
		})),
		days,
		year,
		limit: family.sickDayLimit,
		standInBonus: family.standInBonus,
		kinds: Object.entries(CHILD_CONTACT_KINDS).map(([value, label]) => ({ value, label }))
	};
}

export const actions: Actions = {
	caregiver: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await setCaregiver(family.id, raw(form, 'id'), raw(form, 'caregiverId'));
			return { saved: 'Vermerkt – zählt für die Kinderkrankentage.' };
		} catch (e) {
			return formFail(e);
		}
	},
	contact: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await addChildContact(family.id, form);
			return { saved: 'Kontakt gespeichert.' };
		} catch (e) {
			return formFail(e, {
				memberId: raw(form, 'memberId'),
				kind: raw(form, 'kind'),
				name: raw(form, 'name'),
				phone: raw(form, 'phone'),
				email: raw(form, 'email')
			});
		}
	},
	removeContact: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await removeChildContact(family.id, raw(form, 'id'));
		return { saved: 'Kontakt gelöscht.' };
	},
	sickSettings: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await saveSickSettings(family.id, form);
			return { saved: 'Gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	points: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const points = Number(raw(form, 'escortPoints') || 0);
		if (!Number.isInteger(points) || points < 0 || points > 100) {
			return fail(400, { error: 'Punkte zwischen 0 und 100.', field: 'escortPoints' });
		}
		await db.update(families).set({ escortPoints: points }).where(eq(families.id, family.id));
		publish(family.id, 'family');
		return {
			saved: points
				? `Jedes Bringen und Abholen gibt jetzt ${points} Punkte.`
				: 'Bringen und Abholen geben keine Punkte mehr.'
		};
	},
	absence: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			await addAbsence(family, member, form);
			return { saved: 'Eingetragen – Bringen und Abholen fallen dann aus.' };
		} catch (e) {
			return formFail(e, {
				memberId: raw(form, 'memberId'),
				from: raw(form, 'from'),
				to: raw(form, 'to'),
				reason: raw(form, 'reason')
			});
		}
	},
	removeAbsence: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await removeAbsence(family.id, raw(form, 'id'));
		return { saved: 'Gelöscht – es gilt wieder der Wochenplan.' };
	},
	plan: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await saveEscortPlan(family.id, raw(form, 'memberId'), form);
			return { saved: 'Wochenplan gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	drivers: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const list = await saveDrivers(family.id, raw(form, 'drivers'));
		return {
			saved: list.length
				? `${list.length} ${list.length === 1 ? 'Fahrer' : 'Fahrer'} ohne Konto gespeichert.`
				: 'Keine Fahrer ohne Konto mehr.'
		};
	},
	ride: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			await addRide(family, member, form);
			return {
				saved: raw(form, 'escort')
					? 'Fahrt eingetragen.'
					: 'Fahrt eingetragen – die anderen Eltern sind gefragt.'
			};
		} catch (e) {
			return formFail(e, {
				memberId: raw(form, 'memberId'),
				day: raw(form, 'day'),
				time: raw(form, 'time'),
				note: raw(form, 'note')
			});
		}
	},
	/** „Wieder zu Hause“ (P16): Eltern und Gäste melden die Rückkehr */
	home: async (event) => {
		const { family, member } = requireFamilyMember(event);
		if (member.role === 'child') return fail(403, { error: 'Nur für Erwachsene.' });
		const form = await event.request.formData();
		try {
			const fresh = await markHome(family, member, form);
			return { saved: fresh ? 'Danke – alle wissen Bescheid.' : 'Schon gemeldet.' };
		} catch (e) {
			return formFail(e);
		}
	},
	change: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		// Gäste (Oma, Babysitterin) dürfen nur übernehmen – planen bleibt bei den Eltern
		const guestTakes = member.role === 'guest' && raw(form, 'action') === 'take';
		if (member.role !== 'parent' && !guestTakes) return fail(403, { error: 'Nur für Eltern.' });
		try {
			await changeEscort(family, member, form);
			const action = raw(form, 'action');
			return {
				saved:
					action === 'cant'
						? 'Die anderen Eltern sind gefragt.'
						: action === 'take'
							? 'Danke, du übernimmst.'
							: 'Gespeichert.'
			};
		} catch (e) {
			return formFail(e);
		}
	}
};
