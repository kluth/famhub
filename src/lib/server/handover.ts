/**
 * Übergabe-Briefing und Haussitter-Link (P16): Links ohne Konto mit Zeitfenster.
 * Das Briefing entsteht aus den Daten der Familie – nichts muss doppelt eingetragen werden.
 */
import { stormFor } from './storm.js';
import { STORM_CHECKLIST, STORM_LABEL, inWords } from '#lib/hourly.js';
import { randomBytes } from 'node:crypto';
import { and, asc, eq, gt, inArray, isNull } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	families,
	handoverLinks,
	members,
	morningPlans,
	redemptions,
	sitterChecks,
	type Family,
	type Member
} from './db/schema.js';
import { listEvents } from './calendar.js';
import {
	listAbsences,
	listEscortChanges,
	listEscortPlan,
	freeChildren,
	holidayFreeMap
} from './escort.js';
import { schoolHolidaysFor } from './holidays.js';
import { listContacts, listMedications } from './health.js';
import { listRules } from './rules.js';
import { listChildContacts, CHILD_CONTACT_KINDS } from './sick.js';
import { listTimetable } from './timetable.js';
import { timesBetween } from './time-profile.js';
import { todayFor } from './today.js';
import { pickupsBetween } from './waste.js';
import { notify } from './notify.js';
import { FormError, raw, str } from './validation.js';
import { addDays, isoWeekday } from '#lib/chores/schedule.js';
import { escortDay, escortName, ESCORT_LABELS } from '#lib/escort.js';
import {
	CUSTOM_TASK_MAX,
	MAX_CUSTOM_TASKS,
	MAX_LINK_DAYS,
	SITTER_PHOTO_MAX,
	imageMime,
	isSitterTask,
	sitterTodos
} from '#lib/handover.js';
import { CONTACT_KINDS } from '#lib/health.js';
import { BELIEFS } from '#lib/surprises.js';
import { ageOn } from '#lib/greeting.js';
import { localTime } from '#lib/time.js';
import { careOn } from '#lib/school.js';

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TOKEN = /^[A-Za-z0-9_-]{20,40}$/;
const MAX_LINKS = 20;

export type LinkKind = 'handover' | 'sitter';

/** Neuer Link: an wen, von–bis, Kinder (Übergabe) oder Aufgaben (Haussitter) */
export async function createLink(
	family: Pick<Family, 'id' | 'timezone'>,
	actor: Pick<Member, 'id'>,
	kind: LinkKind,
	form: FormData
) {
	const name = str(form, 'name', { label: 'An wen', max: 40 });
	const fromDay = raw(form, 'from');
	const toDay = raw(form, 'to') || fromDay;
	const today = todayFor(family);
	if (!DATE.test(fromDay) || fromDay < today) throw new FormError('Ab heute, bitte.', 'from');
	if (!DATE.test(toDay) || toDay < fromDay)
		throw new FormError('„Bis“ muss nach „von“ liegen.', 'to');
	if (toDay > addDays(fromDay, MAX_LINK_DAYS - 1)) {
		throw new FormError(`Höchstens ${MAX_LINK_DAYS} Tage.`, 'to');
	}
	const note = raw(form, 'note').trim().slice(0, 300) || null;
	const people = await db
		.select({ id: members.id, role: members.role })
		.from(members)
		.where(eq(members.familyId, family.id));
	let childIds: string[] = [];
	let tasks: string[] = [];
	if (kind === 'handover') {
		const kids = new Set(people.filter((p) => p.role === 'child').map((p) => p.id));
		childIds = form
			.getAll('childId')
			.map(String)
			.filter((id) => kids.has(id));
		if (!childIds.length) throw new FormError('Bitte mindestens ein Kind wählen.', 'childId');
	} else {
		tasks = [...new Set(form.getAll('task').map(String).filter(isSitterTask))];
		const custom = raw(form, 'custom')
			.split('\n')
			.map((t) => t.trim().slice(0, CUSTOM_TASK_MAX))
			.filter(Boolean)
			.slice(0, MAX_CUSTOM_TASKS);
		tasks.push(...custom.map((t) => `custom:${t}`));
		if (!tasks.length) throw new FormError('Bitte mindestens eine Aufgabe wählen.', 'task');
	}
	const open = await db
		.select({ id: handoverLinks.id })
		.from(handoverLinks)
		.where(and(eq(handoverLinks.familyId, family.id), gt(handoverLinks.expiresAt, new Date())));
	if (open.length >= MAX_LINKS) throw new FormError('Es sind schon sehr viele Links offen.');
	const token = randomBytes(18).toString('base64url');
	await db.insert(handoverLinks).values({
		familyId: family.id,
		token,
		kind,
		name,
		fromDay,
		toDay,
		childIds,
		tasks,
		note,
		createdBy: actor.id,
		expiresAt: new Date(`${addDays(toDay, 1)}T23:59:59Z`)
	});
	return token;
}

export function listLinks(familyId: string) {
	return db
		.select({
			id: handoverLinks.id,
			token: handoverLinks.token,
			kind: handoverLinks.kind,
			name: handoverLinks.name,
			fromDay: handoverLinks.fromDay,
			toDay: handoverLinks.toDay,
			tasks: handoverLinks.tasks,
			childIds: handoverLinks.childIds,
			expiresAt: handoverLinks.expiresAt
		})
		.from(handoverLinks)
		.where(and(eq(handoverLinks.familyId, familyId), gt(handoverLinks.expiresAt, new Date())))
		.orderBy(asc(handoverLinks.fromDay));
}

export async function stopLink(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(handoverLinks)
		.where(and(eq(handoverLinks.id, id), eq(handoverLinks.familyId, familyId)));
}

async function linkByToken(token: string, kind: LinkKind) {
	if (!TOKEN.test(token)) return null;
	const [link] = await db
		.select()
		.from(handoverLinks)
		.where(
			and(
				eq(handoverLinks.token, token),
				eq(handoverLinks.kind, kind),
				gt(handoverLinks.expiresAt, new Date())
			)
		);
	if (!link) return null;
	const [family] = await db.select().from(families).where(eq(families.id, link.familyId));
	return family ? { link, family } : null;
}

const hm = (t: string | null | undefined) => (t ? t.replace(/^0/, '') : '');

/**
 * Das Übergabe-Briefing: Kinder (Alter, Gesundheit, Schlaf, Medizin, Kinderglaube, Kontakte),
 * Tag für Tag (Aufstehen, Losgehen, Bringen/Abholen, Hort, Termine, Müll), Regeln, Notfall.
 */
export async function handoverBriefing(token: string) {
	const found = await linkByToken(token, 'handover');
	if (!found) return null;
	const { link, family } = found;
	const today = todayFor(family);
	const from = link.fromDay > today ? link.fromDay : today;
	const to = link.toDay;
	const days: string[] = [];
	for (let d = from; d <= to && days.length < MAX_LINK_DAYS; d = addDays(d, 1)) days.push(d);
	const people = await db
		.select()
		.from(members)
		.where(eq(members.familyId, family.id))
		.orderBy(asc(members.createdAt));
	const kids = people.filter((p) => link.childIds.includes(p.id));
	const childIds = kids.map((k) => k.id);
	const nameOf = (id: string | null) => people.find((p) => p.id === id)?.displayName ?? '';
	const [
		contacts,
		childContacts,
		meds,
		rules,
		times,
		plans,
		escortPlan,
		escortChanges,
		school,
		holidayFree,
		away,
		pickups,
		timetable,
		events,
		vouchers
	] = await Promise.all([
		listContacts(family.id),
		listChildContacts(family.id),
		listMedications(family.id),
		listRules(family.id),
		timesBetween(family, childIds, from, to),
		childIds.length
			? db.select().from(morningPlans).where(inArray(morningPlans.memberId, childIds))
			: [],
		listEscortPlan(family.id),
		listEscortChanges(family.id, from, to),
		schoolHolidaysFor(family.state),
		holidayFreeMap(family.id),
		listAbsences(family.id, from, to),
		pickupsBetween(family.id, from, to),
		listTimetable(family.id),
		// Wie am Tablet ohne Anmeldung: Geheimes und „nur für …“ bleibt verborgen
		listEvents(
			family.id,
			new Date(`${addDays(from, -1)}T12:00:00Z`),
			new Date(`${addDays(to, 1)}T12:00:00Z`),
			{ kind: 'kiosk', activeId: null, strangers: true }
		),
		// Eingelöste, noch nicht erfüllte Gutscheine (P12): der Babysitter darf sie erfüllen
		childIds.length
			? db
					.select({
						memberId: redemptions.memberId,
						title: redemptions.title,
						icon: redemptions.icon
					})
					.from(redemptions)
					.where(
						and(
							eq(redemptions.familyId, family.id),
							inArray(redemptions.memberId, childIds),
							isNull(redemptions.fulfilledAt)
						)
					)
			: []
	]);
	const beliefLabel = (key: string) => BELIEFS.find((b) => b.key === key)?.label ?? key;
	const children = kids.map((k) => ({
		id: k.id,
		name: k.displayName,
		avatar: k.avatar,
		age: ageOn(k.birthday, today),
		healthNotes: k.healthNotes,
		beliefs: k.beliefs.map(beliefLabel),
		vouchers: vouchers.filter((v) => v.memberId === k.id).map((v) => `${v.icon} ${v.title}`),
		meds: meds
			.filter((m) => m.memberId === k.id && m.startOn <= to && (!m.endOn || m.endOn >= from))
			.map((m) => ({
				name: m.name,
				dose: m.dose,
				times: m.asNeeded ? 'bei Bedarf' : m.times.map(hm).join(', '),
				note: m.note
			})),
		contacts: childContacts
			.filter((c) => c.memberId === k.id)
			.map((c) => ({
				kind: CHILD_CONTACT_KINDS[c.kind as keyof typeof CHILD_CONTACT_KINDS] ?? c.kind,
				name: c.name,
				phone: c.phone
			}))
	}));
	const dayPlans = days.map((day) => {
		const items: { time: string; text: string }[] = [];
		const wd = isoWeekday(day);
		const free = freeChildren(day, family.state, school, holidayFree, childIds, away);
		for (const k of kids) {
			const t = times.get(k.id)?.find((x) => x.day === day);
			if (t?.wake) items.push({ time: t.wake, text: `${k.displayName} steht auf` });
			const leave = plans.find((p) => p.memberId === k.id)?.leaveTimes[wd - 1];
			if (leave && !free.has(k.id)) items.push({ time: leave, text: `${k.displayName} geht los` });
			for (const c of careOn(timetable, k.id, wd, day)) {
				if (free.has(k.id)) continue;
				items.push({ time: c.start, text: `${k.displayName}: ${c.subject} bis ${hm(c.end)}` });
			}
			if (t?.bed) items.push({ time: t.bed, text: `${k.displayName} geht ins Bett` });
		}
		for (const e of escortDay(childIds, escortPlan, escortChanges, day, free)) {
			if (e.status === 'off') continue;
			const who = escortName(e, nameOf) ?? 'noch offen';
			items.push({
				time: e.time,
				text: `${ESCORT_LABELS[e.kind]} ${nameOf(e.memberId)}: ${who}`
			});
		}
		for (const ev of events) {
			const mine = ev.memberIds.some((id) => childIds.includes(id));
			if (!mine) continue;
			const starts = ev.allDay ? ev.startDate : localDay(ev.startAt, family.timezone);
			if (ev.allDay ? !(ev.startDate! <= day && day < ev.endDate!) : starts !== day) continue;
			items.push({
				time: ev.allDay ? '' : localTime(ev.startAt, family.timezone),
				text: `📅 ${ev.title}`
			});
		}
		const bins = pickups.filter((p) => p.date === addDays(day, 1)).map((p) => p.label);
		if (bins.length) items.push({ time: '19:00', text: `🗑️ Tonne raus: ${bins.join(', ')}` });
		items.sort((a, b) => (a.time || '00:00').localeCompare(b.time || '00:00'));
		return {
			day,
			free: childIds.filter((id) => free.has(id)).map(nameOf),
			items: items.map((i) => ({ time: hm(i.time), text: i.text }))
		};
	});
	return {
		name: link.name,
		family: family.name,
		from: link.fromDay,
		to: link.toDay,
		note: link.note ?? family.babysitterNote,
		poisonCentre: family.poisonCentre,
		parents: people.filter((p) => p.role === 'parent').map((p) => p.displayName),
		contacts: contacts.map((c) => ({
			kind: CONTACT_KINDS[c.kind as keyof typeof CONTACT_KINDS] ?? c.kind,
			name: c.name,
			phone: c.phone,
			note: c.note
		})),
		children,
		days: dayPlans,
		rules: rules
			.filter(
				(r) =>
					r.status === 'active' &&
					(!r.validFrom || r.validFrom <= to) &&
					(r.memberIds.length === 0 || r.memberIds.some((id) => childIds.includes(id)))
			)
			.map((r) => r.text)
	};
}

function localDay(at: Date, timeZone: string) {
	return new Intl.DateTimeFormat('sv-SE', { timeZone }).format(at);
}

/** Haussitter-Seite: Aufgaben heute (und was schon erledigt ist) */
export async function sitterView(token: string) {
	const found = await linkByToken(token, 'sitter');
	if (!found) return null;
	const { link, family } = found;
	const today = todayFor(family);
	const active = today >= link.fromDay && today <= link.toDay;
	const pickups = await pickupsBetween(family.id, today, addDays(today, 1));
	const done = await db
		.select({ task: sitterChecks.task, hasPhoto: sitterChecks.photoMime })
		.from(sitterChecks)
		.where(and(eq(sitterChecks.linkId, link.id), eq(sitterChecks.day, today)));
	const todos = active ? sitterTodos(today, link.fromDay, link.tasks, pickups) : [];
	// Kurzfrist-Unwetter: die Haussitterin soll Fenster und Gartenmöbel sichern
	const storm = active ? await stormFor(family).catch(() => null) : null;
	return {
		name: link.name,
		family: family.name,
		from: link.fromDay,
		to: link.toDay,
		note: link.note,
		today,
		active,
		storm: storm
			? {
					title: `${STORM_LABEL[storm.kind]} ${inWords(storm.minutes)} (gegen ${Number(storm.hour.time.slice(11, 13))} Uhr)`,
					steps: [...STORM_CHECKLIST[storm.kind]]
				}
			: null,
		todos: todos.map((t) => ({
			...t,
			done: done.some((d) => d.task === t.key),
			photo: done.some((d) => d.task === t.key && d.hasPhoto)
		}))
	};
}

/** Haussitter hakt ab (optional mit Foto); die Eltern bekommen Bescheid */
export async function checkSitterTask(token: string, form: FormData) {
	const found = await linkByToken(token, 'sitter');
	if (!found) throw new FormError('Diesen Link gibt es nicht (mehr).');
	const { link, family } = found;
	const today = todayFor(family);
	if (today < link.fromDay || today > link.toDay) {
		throw new FormError('Heute ist nichts zu tun.');
	}
	const pickups = await pickupsBetween(family.id, today, addDays(today, 1));
	const task = raw(form, 'task');
	const todo = sitterTodos(today, link.fromDay, link.tasks, pickups).find((t) => t.key === task);
	if (!todo) throw new FormError('Diese Aufgabe steht heute nicht an.');
	let photo: Buffer | null = null;
	let photoMime: string | null = null;
	const file = form.get('photo');
	if (file instanceof Blob && file.size > 0) {
		if (file.size > SITTER_PHOTO_MAX) throw new FormError('Das Foto ist zu groß (höchstens 4 MB).');
		photo = Buffer.from(await file.arrayBuffer());
		photoMime = imageMime(photo);
		if (!photoMime) throw new FormError('Bitte ein Foto (JPEG, PNG oder WebP).');
	}
	const [row] = await db
		.insert(sitterChecks)
		.values({ linkId: link.id, familyId: family.id, day: today, task, photo, photoMime })
		.onConflictDoNothing()
		.returning({ id: sitterChecks.id });
	if (!row) return false;
	notify(
		{ familyId: family.id, onlyParents: true },
		{
			kind: 'family',
			title: `✅ ${link.name}: ${todo.label}`,
			body: photo ? 'Mit Foto – tippen zum Ansehen.' : (todo.detail ?? 'Erledigt.'),
			url: '/app/uebergabe',
			tag: `sitter-${link.id}-${today}-${task}`
		}
	);
	return true;
}

/** Erledigtes der Haussitter-Links (für die Eltern), neueste zuerst */
export async function sitterLog(familyId: string) {
	return db
		.select({
			id: sitterChecks.id,
			linkId: sitterChecks.linkId,
			day: sitterChecks.day,
			task: sitterChecks.task,
			photo: sitterChecks.photoMime,
			doneAt: sitterChecks.doneAt
		})
		.from(sitterChecks)
		.where(eq(sitterChecks.familyId, familyId))
		.orderBy(asc(sitterChecks.doneAt));
}

export async function sitterPhoto(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [row] = await db
		.select({ photo: sitterChecks.photo, mime: sitterChecks.photoMime })
		.from(sitterChecks)
		.where(and(eq(sitterChecks.id, id), eq(sitterChecks.familyId, familyId)));
	return row?.photo && row.mime ? { data: row.photo, mime: row.mime } : null;
}
