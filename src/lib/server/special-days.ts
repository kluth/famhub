/** Geburtstage der Mitglieder und Countdowns einer Familie. */
import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm';
import { DAILY_NOTICE_HOUR } from '$app/env/private';
import { db } from './db/index.js';
import { countdowns, families, members, noticeLog, type Family } from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { FormError, raw, str } from './validation.js';
import { hourIn } from '#lib/time.js';
import { nextSchoolHoliday } from '#lib/holidays.js';
import { schoolHolidaysFor } from './holidays.js';
import {
	COUNTDOWN_ICONS,
	eveningNotice,
	isValidDate,
	upcomingDays,
	type SpecialKind,
	type SpecialSource
} from '#lib/special-days.js';

import { canSee } from '#lib/presence.js';
import type { Viewer } from '#lib/calendar/filters.js';

const UUID = /^[0-9a-f-]{36}$/i;
const KINDS: SpecialKind[] = ['once', 'yearly', 'birthday'];

export function listCountdowns(familyId: string) {
	return db
		.select()
		.from(countdowns)
		.where(eq(countdowns.familyId, familyId))
		.orderBy(asc(countdowns.date));
}

export async function specialSources(familyId: string, viewer?: Viewer): Promise<SpecialSource[]> {
	const [people, items, [family]] = await Promise.all([
		db
			.select({ id: members.id, displayName: members.displayName, birthday: members.birthday })
			.from(members)
			.where(and(eq(members.familyId, familyId), isNotNull(members.birthday))),
		listCountdowns(familyId),
		db
			.select({ state: families.state, timezone: families.timezone })
			.from(families)
			.where(eq(families.id, familyId))
	]);
	// Die nächsten Schulferien zählen mit („Noch 12× schlafen bis zu den Herbstferien“)
	const ferien = family?.state
		? nextSchoolHoliday(todayFor(family), await schoolHolidaysFor(family.state))
		: null;
	return [
		...people.map((m) => ({
			key: `member:${m.id}`,
			title: m.displayName,
			icon: '🎂',
			date: m.birthday!,
			kind: 'birthday' as const,
			memberId: m.id
		})),
		...items
			.filter((c) => !viewer || canSee(c, viewer))
			.map((c) => ({
				key: `countdown:${c.id}`,
				title: c.title,
				icon: c.icon,
				date: c.date,
				kind: c.kind,
				memberId: null
			})),
		...(ferien
			? [
					{
						key: `holiday:${ferien.start}`,
						title: ferien.name,
						icon: '🏖️',
						date: ferien.start,
						kind: 'once' as const,
						memberId: null
					}
				]
			: [])
	];
}

/** Ohne `viewer` alles (auch Geheimes) – nur für Code, der nichts anzeigt */
export async function upcomingFor(
	family: Pick<Family, 'id' | 'timezone'>,
	horizonDays: number,
	viewer?: Viewer
) {
	return upcomingDays(await specialSources(family.id, viewer), todayFor(family), horizonDays);
}

export function parseCountdownForm(form: FormData) {
	const title = str(form, 'title', { label: 'Titel', max: 40 });
	const icon = raw(form, 'icon');
	if (!COUNTDOWN_ICONS.includes(icon)) throw new FormError('Bitte ein Bild auswählen.');
	const date = raw(form, 'date');
	if (!isValidDate(date)) throw new FormError('Bitte ein gültiges Datum angeben.', 'date');
	const kind = raw(form, 'kind') as SpecialKind;
	if (!KINDS.includes(kind)) throw new FormError('Bitte die Art auswählen.');
	return { title, icon, date, kind };
}

export async function createCountdown(
	familyId: string,
	input: ReturnType<typeof parseCountdownForm> & { hiddenFrom?: string[] }
) {
	await db.insert(countdowns).values({ familyId, ...input });
	publish(familyId, 'calendar');
}

export async function deleteCountdown(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db.delete(countdowns).where(and(eq(countdowns.id, id), eq(countdowns.familyId, familyId)));
	publish(familyId, 'calendar');
}

export function parseBirthday(form: FormData): string | null {
	const value = raw(form, 'birthday').trim();
	if (!value) return null;
	if (!isValidDate(value)) throw new FormError('Bitte ein gültiges Geburtsdatum angeben.');
	if (value > new Date().toISOString().slice(0, 10)) {
		throw new FormError('Der Geburtstag kann nicht in der Zukunft liegen.');
	}
	return value;
}

/**
 * Hinweis am Vorabend (ab DAILY_NOTICE_HOUR, Standard 18 Uhr Ortszeit): „Morgen hat Lina Geburtstag“.
 * Jeder Hinweis wird über `notice_log` nur einmal verschickt.
 */
export async function sendEveningNotices(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone })
		.from(families)
		.where(isNull(families.disabledAt));
	let sent = 0;
	for (const family of list) {
		if (hourIn(now, family.timezone) < DAILY_NOTICE_HOUR) continue;
		const tomorrow = upcomingDays(await specialSources(family.id), todayFor(family, now), 1).filter(
			(d) => d.days === 1
		);
		for (const day of tomorrow) {
			const [fresh] = await db
				.insert(noticeLog)
				.values({ familyId: family.id, key: `special:${day.key}:${day.on}` })
				.onConflictDoNothing()
				.returning();
			if (!fresh) continue;
			sent++;
			notify(
				// Das Geburtstagskind selbst bekommt keinen Hinweis
				{ familyId: family.id, exceptMemberId: day.memberId ?? null },
				{ kind: 'calendar', ...eveningNotice(day), url: '/app/countdowns', tag: day.key }
			);
		}
	}
	return sent;
}
