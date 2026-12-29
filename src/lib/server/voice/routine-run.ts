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
import {
	conflictsAnswer,
	driversAnswer,
	normalize,
	runInGroups,
	type BusyEvent,
	type RoutineStep
} from '#lib/routines.js';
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

/** Was ein einzelner Baustein beiträgt; `show` setzt die Seite auch über frühere hinweg */
type StepOut = Partial<Omit<RoutineResult, 'say'>> & { say?: string; show?: boolean };

/**
 * Bausteine ausführen: nacheinander oder – mit „gleichzeitig mit dem davor“ – parallel.
 * Die Ansage folgt immer der Reihenfolge der Bausteine, egal welcher zuerst fertig ist.
 */
export async function runRoutine(
	ctx: RoutineRunCtx,
	routine: RoutineRow,
	by: Member | null,
	runVoice: (text: string) => Promise<VoiceReply>,
	now = new Date()
): Promise<RoutineResult> {
	const adults = ctx.members.filter((m) => m.role === 'parent');
	// Gleichzeitige Bausteine teilen sich eine Abfrage der Termine
	let eventsOnce: Promise<BusyEvent[]> | null = null;
	const events = () => (eventsOnce ??= busyEvents(ctx));

	async function step(s: RoutineStep): Promise<StepOut> {
		switch (s.kind) {
			case 'say':
				return { say: s.text };
			case 'voice': {
				const r = await runVoice(s.text);
				return { say: r.say, navigate: r.navigate, navigateTo: r.navigateTo, timer: r.timer };
			}
			case 'checklist': {
				const id = await fillChecklist(ctx.family, s.text, s.items, by);
				return {
					say: `Die Checkliste „${s.text}“ ist am Tablet.`,
					navigateTo: `/kiosk/shopping/${id}`
				};
			}
			case 'drivers': {
				const [busy, away] = await Promise.all([events(), awayAdults(ctx.family.id, ctx.today)]);
				const list = adults.map((a) => {
					const hit = away.find((x) => x.memberId === a.id);
					return {
						id: a.id,
						name: a.displayName,
						away: hit && hit.reason !== 'off' ? (AWAY_WORDS[hit.reason] ?? 'nicht da') : null
					};
				});
				return { say: driversAnswer(list, busy, now, s.minutes, ctx.family.timezone) };
			}
			case 'conflicts': {
				const names = Object.fromEntries(ctx.members.map((m) => [m.id, m.displayName]));
				return {
					say: conflictsAnswer(await events(), names, now, s.minutes, ctx.family.timezone)
				};
			}
			case 'notify':
				notify(
					{ familyId: ctx.family.id, onlyParents: true },
					{
						title: `${routine.icon} ${routine.name}`,
						body: s.text,
						url: '/app',
						tag: `routine-${routine.id}`,
						kind: 'family'
					}
				);
				return { say: 'Die Eltern haben eine Nachricht bekommen.' };
			case 'show':
				return { say: `Ich zeige ${KIOSK_PAGES[s.page]}.`, navigateTo: s.page, show: true };
			case 'timer':
				return {
					say: `Timer ${s.text}: ${s.minutes} Minuten.`,
					timer: { seconds: s.minutes * 60, label: s.text }
				};
		}
	}

	const results = await runInGroups(routine.steps, async (s) => {
		try {
			return await step(s);
		} catch (e) {
			console.warn('Routine: Baustein fehlgeschlagen', s.kind, e);
			return { say: 'Ein Schritt hat nicht geklappt.' } satisfies StepOut;
		}
	});

	const out: RoutineResult = { say: '' };
	const parts: string[] = [];
	for (const r of results) {
		if (r.say) parts.push(r.say);
		out.navigate ??= r.navigate;
		out.navigateTo = r.show ? r.navigateTo : (out.navigateTo ?? r.navigateTo);
		out.timer ??= r.timer;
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
