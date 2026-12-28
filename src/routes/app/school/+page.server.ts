import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import {
	accountView,
	connectUntis,
	disconnectUntis,
	lessonsBetween,
	linkUntis,
	listUntisAccounts,
	listUntisLinks,
	searchUntisSchools,
	syncUntisAccount
} from '#lib/server/untis.js';
import { addDays } from '#lib/chores/schedule.js';
import {
	addTimetableEntry,
	freeDays,
	listTimetable,
	removeTimetableEntry,
	schoolYearFor,
	toggleSchoolYearCheck
} from '#lib/server/timetable.js';
import { planLooksEmpty } from '#lib/school.js';
import { liveKey } from '#lib/live-topics.js';
import { parseUntisUrl, schoolWeekStart } from '#lib/school.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('travel'), liveKey('members'));
	const today = todayFor(family);
	const week = Math.max(0, Math.min(1, Number(event.url.searchParams.get('woche') ?? '0') || 0));
	const monday = addDays(schoolWeekStart(today), week * 7);
	const days = [0, 1, 2, 3, 4].map((i) => addDays(monday, i));
	const ahead = Array.from({ length: 14 }, (_, i) => addDays(today, i));
	const [accounts, links, people, lessons, upcoming, timetable, isFree, schoolYear] =
		await Promise.all([
			listUntisAccounts(family.id),
			listUntisLinks(family.id),
			listFamilyMembers(family.id),
			lessonsBetween(family.id, days[0], days[4]),
			lessonsBetween(family.id, today, ahead[13]),
			listTimetable(family.id),
			freeDays(family),
			schoolYearFor(family, today)
		]);
	// Untis-Wächter: zugeordnet, aber an mehreren Schultagen keine einzige Stunde
	const emptyPlans = links
		.filter((l) =>
			planLooksEmpty(
				upcoming.filter((x) => x.memberId === l.memberId),
				ahead,
				isFree
			)
		)
		.map((l) => l.memberId);
	return {
		today,
		week,
		days,
		people: people.map(publicMember),
		accounts: accounts.map(accountView),
		links: links.map((l) => ({
			memberId: l.memberId,
			accountId: l.accountId,
			key: `${l.elementType}:${l.elementId}`,
			name: l.elementName,
			isClass: l.elementType === 1
		})),
		lessons,
		timetable,
		emptyPlans,
		schoolYear,
		freeDays: days.filter(isFree)
	};
};

export const actions: Actions = {
	search: async (event) => {
		requireParent(event);
		const form = await event.request.formData();
		const query = raw(form, 'query');
		try {
			const schools = await searchUntisSchools(query);
			if (!schools.length) throw new FormError('Keine Schule gefunden. Bitte anders suchen.');
			return { schools, query };
		} catch (e) {
			return formFail(e);
		}
	},
	connect: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		// Bei Fehlern (z. B. Passwort) bleibt die gewählte Schule stehen
		const keep = { pick: raw(form, 'pick'), username: raw(form, 'username') };
		try {
			let server = '';
			let school = '';
			let schoolName = '';
			const picked = raw(form, 'pick');
			const url = raw(form, 'url');
			if (picked) {
				[server, school, schoolName] = picked.split('|');
			} else if (url) {
				const parsed = parseUntisUrl(url);
				if (!parsed) {
					throw new FormError(
						'Diese Adresse kennt FamHub nicht. Sie sieht etwa so aus: https://….webuntis.com/WebUntis/?school=…',
						'url'
					);
				}
				({ server, school } = parsed);
				schoolName = school;
			} else {
				throw new FormError('Bitte zuerst die Schule suchen oder die WebUntis-Adresse einfügen.');
			}
			await connectUntis({
				familyId: family.id,
				server: server ?? '',
				school: school ?? '',
				schoolName: schoolName ?? '',
				username: raw(form, 'username'),
				password: raw(form, 'password')
			});
			return { saved: 'Verbunden. Jetzt noch festlegen, wessen Stundenplan es ist.' };
		} catch (e) {
			return formFail(e, keep);
		}
	},
	link: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const [accountId = '', personKey = ''] = raw(form, 'person').split('/');
			await linkUntis(family.id, accountId, raw(form, 'memberId'), personKey);
			return { saved: personKey ? 'Stundenplan zugeordnet.' : 'Zuordnung gelöst.' };
		} catch (e) {
			return formFail(e);
		}
	},
	refresh: async (event) => {
		const { family } = requireFamilyMember(event);
		const accounts = await listUntisAccounts(family.id);
		let ok = true;
		for (const a of accounts) ok = (await syncUntisAccount(a.id)) && ok;
		return ok
			? { saved: 'Stundenplan aktualisiert.' }
			: formFail(new FormError('WebUntis hat nicht geantwortet. Siehe Hinweis beim Konto.'));
	},
	addEntry: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const n = await addTimetableEntry(family.id, form);
			return { saved: n === 1 ? 'Eingetragen.' : `${n} Tage eingetragen.` };
		} catch (e) {
			return formFail(e);
		}
	},
	removeEntry: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await removeTimetableEntry(family.id, raw(form, 'id'));
		return { saved: 'Gelöscht.' };
	},
	schoolYear: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await toggleSchoolYearCheck(
				family,
				todayFor(family),
				raw(form, 'memberId'),
				raw(form, 'item')
			);
			return {};
		} catch (e) {
			return formFail(e);
		}
	},
	disconnect: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await disconnectUntis(family.id, raw(form, 'id'));
		return { saved: 'Schulkonto entfernt.' };
	}
};
