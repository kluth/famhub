/**
 * Eigene Routinen ausführen: Bausteine nacheinander, die Antworten werden zu einer Ansage
 * zusammengefasst. Ein „Sprachbefehl“-Baustein läuft wie ein gesprochener Satz – mit den
 * Rechten dessen, der die Routine ausgelöst hat.
 */
import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { shoppingItems, type Family, type Member } from '../db/schema.js';
import { awayAdults } from '../away.js';
import { eventsForDays } from '../calendar.js';
import { notify } from '../notify.js';
import { addItem, createList, listLists } from '../shopping.js';
import { markRun, type RoutineRow } from '../routines.js';
import { publish } from '../events.js';
import { conflictsAnswer, driversAnswer, normalize, type BusyEvent } from '#lib/routines.js';
import { KIOSK_PAGES } from '#lib/voice/intents.js';
import type { VoiceReply } from './handle.js';

const AWAY_WORDS: Record<string, string> = {
	sick: 'krank',
	away: 'unterwegs',
	vacation: 'im Urlaub'
};

export type RoutineRunCtx = {
	family: Family;
	today: string;
	members: Member[];
};

export type RoutineResult = Pick<VoiceReply, 'say' | 'navigate' | 'navigateTo' | 'timer'>;

/** Checkliste als Liste zum Abhaken: vorhandene gleichen Namens wird neu gefüllt */
async function fillChecklist(family: Family, title: string, items: string[], by: Member | null) {
	const lists = await listLists(family.id);
	const list =
		lists.find((l) => normalize(l.name) === normalize(title)) ??
		(await createList(family.id, title, '✅'));
	await db
		.delete(shoppingItems)
		.where(and(eq(shoppingItems.familyId, family.id), eq(shoppingItems.listId, list.id)));
	for (const input of items) {
		await addItem({ familyId: family.id, listId: list.id, input, memberId: by?.id ?? null });
	}
	publish(family.id, 'shopping');
	return list.id;
}

async function busyEvents(ctx: RoutineRunCtx): Promise<BusyEvent[]> {
	const rows = await eventsForDays(ctx.family, ctx.today, 2, { kind: 'kiosk' });
	return rows.map((e) => ({
		title: e.title,
		startAt: e.startAt,
		endAt: e.endAt,
		allDay: e.allDay,
		memberIds: e.memberIds
	}));
}

export async function runRoutine(
	ctx: RoutineRunCtx,
	routine: RoutineRow,
	by: Member | null,
	runVoice: (text: string) => Promise<VoiceReply>,
	now = new Date()
): Promise<RoutineResult> {
	const parts: string[] = [];
	const out: RoutineResult = { say: '' };
	let events: BusyEvent[] | null = null;
	const adults = ctx.members.filter((m) => m.role === 'parent');

	for (const step of routine.steps) {
		try {
			switch (step.kind) {
				case 'say':
					parts.push(step.text);
					break;
				case 'voice': {
					const r = await runVoice(step.text);
					if (r.say) parts.push(r.say);
					out.navigate ??= r.navigate;
					out.navigateTo ??= r.navigateTo;
					out.timer ??= r.timer;
					break;
				}
				case 'checklist': {
					const id = await fillChecklist(ctx.family, step.text, step.items, by);
					out.navigateTo ??= `/kiosk/shopping/${id}`;
					parts.push(`Die Checkliste „${step.text}“ ist am Tablet.`);
					break;
				}
				case 'drivers': {
					events ??= await busyEvents(ctx);
					const away = await awayAdults(ctx.family.id, ctx.today);
					const list = adults.map((a) => {
						const hit = away.find((x) => x.memberId === a.id);
						return {
							id: a.id,
							name: a.displayName,
							away: hit && hit.reason !== 'off' ? (AWAY_WORDS[hit.reason] ?? 'nicht da') : null
						};
					});
					parts.push(driversAnswer(list, events, now, step.minutes, ctx.family.timezone));
					break;
				}
				case 'conflicts': {
					events ??= await busyEvents(ctx);
					const names = Object.fromEntries(ctx.members.map((m) => [m.id, m.displayName]));
					parts.push(conflictsAnswer(events, names, now, step.minutes, ctx.family.timezone));
					break;
				}
				case 'notify':
					notify(
						{ familyId: ctx.family.id, onlyParents: true },
						{
							title: `${routine.icon} ${routine.name}`,
							body: step.text,
							url: '/app',
							tag: `routine-${routine.id}`,
							kind: 'family'
						}
					);
					parts.push('Die Eltern haben eine Nachricht bekommen.');
					break;
				case 'show':
					out.navigateTo = step.page;
					parts.push(`Ich zeige ${KIOSK_PAGES[step.page]}.`);
					break;
				case 'timer':
					out.timer ??= { seconds: step.minutes * 60, label: step.text };
					parts.push(`Timer ${step.text}: ${step.minutes} Minuten.`);
					break;
			}
		} catch (e) {
			console.warn('Routine: Baustein fehlgeschlagen', step.kind, e);
			parts.push('Ein Schritt hat nicht geklappt.');
		}
	}
	await markRun(routine.id);
	out.say = parts.length
		? parts.join(' ')
		: `${routine.name}: Diese Routine hat noch keine Bausteine.`;
	return out;
}

/** Für die Tablet-Knöpfe: nur eingeschaltete Routinen „im Schnellzugriff“ */
export function tabletRoutines(list: readonly RoutineRow[]) {
	return list
		.filter((r) => r.enabled && r.onTablet && r.steps.length)
		.map((r) => ({ id: r.id, name: r.name, icon: r.icon, say: r.phrases[0] ?? r.name }));
}
