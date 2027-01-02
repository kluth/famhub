/**
 * Erinnerungen aufs Handy: morgens zur eingestellten Uhrzeit die Morgen-Erinnerungen des
 * Tages und die dringenden Aufgaben, nachmittags nochmal die dringenden, die noch offen sind.
 */
import { and, eq, isNotNull, isNull, or } from 'drizzle-orm';
import { db } from './db/index.js';
import { chores, families, members, noticeLog } from './db/schema.js';
import { notify } from './notify.js';
import { notesOfDay } from './morning-notes.js';
import { choreBoard } from './chores.js';
import { todayFor } from './today.js';
import { clockIn, notePush, pushAudience, pushDue, urgentPush } from '#lib/reminder-push.js';

/** Nur einmal je Schlüssel – auch bei parallelen Läufen */
async function claim(familyId: string, key: string): Promise<boolean> {
	const [fresh] = await db
		.insert(noticeLog)
		.values({ familyId, key })
		.onConflictDoNothing()
		.returning();
	return Boolean(fresh);
}

export async function sendReminderPushes(now = new Date()) {
	const list = await db
		.select()
		.from(families)
		.where(
			and(
				isNull(families.disabledAt),
				or(isNotNull(families.notePushAt), isNotNull(families.urgentAgainAt))
			)
		);
	let sent = 0;
	for (const family of list) {
		const clock = clockIn(now, family.timezone);
		const morning = pushDue(clock, family.notePushAt);
		const again = pushDue(clock, family.urgentAgainAt);
		if (!morning && !again) continue;
		const today = todayFor(family, now);
		const people = await db
			.select({ id: members.id, role: members.role, name: members.displayName })
			.from(members)
			.where(eq(members.familyId, family.id));
		const names = new Map(people.map((p) => [p.id, p.name]));

		if (morning) {
			for (const note of await notesOfDay(family.id, today)) {
				if (note.done || !(await claim(family.id, `note:${note.id}:${today}`))) continue;
				sent++;
				const memberIds = pushAudience(note.memberId ? [note.memberId] : [], people);
				notify(
					{ familyId: family.id, ...(memberIds.length ? { memberIds } : {}) },
					{
						kind: 'family',
						...notePush(note, names),
						url: '/app/morning',
						tag: `note-${note.id}`
					}
				);
			}
		}

		// Den Tagesplan nur rechnen, wenn es überhaupt dringende Aufgaben gibt
		const [any] = await db
			.select({ id: chores.id })
			.from(chores)
			.where(
				and(eq(chores.familyId, family.id), eq(chores.urgent, true), isNull(chores.archivedAt))
			)
			.limit(1);
		if (!any) continue;
		const urgent = (await choreBoard(family.id, today)).filter((c) => c.urgent);
		for (const chore of urgent) {
			const open = chore.slots.filter((s) => !s.done);
			if (!open.length) continue;
			// Morgens: einmal. Nachmittags: nur, was dann noch offen ist
			const turn = again ? 'pm' : 'am';
			if (!(await claim(family.id, `urgent:${chore.id}:${today}:${turn}`))) continue;
			sent++;
			const anyone = open.some((s) => s.memberId === null);
			const assigned = [...new Set(open.map((s) => s.memberId).filter((id) => id !== null))];
			const memberIds = anyone ? [] : pushAudience(assigned, people);
			notify(
				{ familyId: family.id, ...(memberIds.length ? { memberIds } : {}) },
				{
					kind: 'chores',
					...urgentPush(
						chore,
						assigned.map((id) => names.get(id) ?? '').filter(Boolean),
						turn === 'pm'
					),
					url: '/app/chores',
					tag: `urgent-${chore.id}`
				}
			);
		}
	}
	return sent;
}
