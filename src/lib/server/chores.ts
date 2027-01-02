import { and, desc, eq, gt, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	mediaLog,
	choreClaims,
	choreCompletions,
	families,
	chores,
	habitPlants,
	members,
	pointsLedger,
	redemptions,
	rewards,
	type Chore,
	type Member
} from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { FormError, raw } from './validation.js';
import {
	MAX_EVERY_DAYS,
	MAX_EVERY_WEEKS,
	MAX_ROUNDS,
	addDays,
	canDo,
	nextRound,
	roundOf,
	occursOn,
	periodKey,
	roundSlot,
	roundsFor,
	slotFor,
	weekStart,
	type Assignment,
	type Recurrence
} from '#lib/chores/schedule.js';
import { MAX_EXPAND } from '#lib/chores/templates.js';
import { MAX_REPEATS, extraRound, pointsWithCap } from '#lib/chores/repeat.js';
import { CHORE_ICONS, REWARD_ICONS } from '#lib/chores/icons.js';
import { getWeather } from './weather.js';
import {
	badOutdoor,
	choreWindow,
	describeWindow,
	weatherTip,
	type ChoreWindow,
	type OutdoorDay
} from '#lib/chores/window.js';
import { canBeHabit, flowerFor } from '#lib/motivation/garden.js';
import { checkBloom, hasBloomed, undoBloom } from './garden.js';
import { checkJar } from './jar.js';
import { absentOnDay } from './escort.js';
import { assigneeOn } from '#lib/absence.js';
import { isPrivilege, rewardFits } from '#lib/reward-rules.js';
import { todayFor } from './today.js';
import {
	MAX_FACTOR,
	MAX_SPOT_CHECK,
	MIN_FACTOR,
	isProof,
	isTime,
	needsReview,
	partialPoints,
	rewardBlocked,
	scaledPoints,
	type Proof
} from '#lib/motivation/fairness.js';
import { SITTER_PHOTO_MAX, imageMime } from '#lib/handover.js';
import { hourIn } from '#lib/time.js';
import { awardBadges } from './progress.js';

const UUID = /^[0-9a-f-]{36}$/i;
type Actor = Pick<Member, 'id' | 'role' | 'displayName'>;

// ---------------------------------------------------------------------------
// Aufgaben verwalten

const RECURRENCES: Recurrence[] = [
	'once',
	'daily',
	'weekdays',
	'weekly',
	'weeks',
	'interval',
	'monthly',
	'yearly'
];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ASSIGNMENTS: Assignment[] = ['each', 'rotating', 'anyone', 'pool'];

export type ChoreInput = {
	title: string;
	icon: string;
	points: number;
	recurrence: Recurrence;
	weekdays: number[];
	assignment: Assignment;
	assigneeIds: string[];
	/** Gewohnheit im Garten (nur wiederkehrend und für jeden einzeln) */
	habit: boolean;
	everyDays: number | null;
	everyWeeks?: number | null;
	anchor: string | null;
	months: number[];
	until: string | null;
	skipRain: boolean;
	project: string | null;
	/** Nachweis (P12) */
	proof: Proof;
	spotCheck: number;
	/** Runden je Zeitraum (fest, Standard 1) */
	rounds?: number;
	/** Eine Runde je so vielen Personen (statt fest) */
	roundsPer?: number | null;
	/** Über das Ziel hinaus beliebig oft abhaken */
	repeatable?: boolean;
	/** Punkte höchstens für so viele Erledigungen je Person und Zeitraum */
	pointsCap?: number | null;
	/** Dringend: oben, hervorgehoben und als Erinnerung aufs Handy */
	urgent?: boolean;
};

/** Runden aus dem Formular: fest („3× am Tag“) oder nach Personenzahl („1× je 2 Personen“) */
function parseRounds(form: FormData): { rounds: number; roundsPer: number | null } {
	const mode = raw(form, 'roundsMode') || 'fixed';
	if (mode === 'people') {
		const per = Number(raw(form, 'roundsPer'));
		if (!Number.isInteger(per) || per < 1 || per > 20) {
			throw new FormError('Eine Runde je wie vielen Personen? (1 bis 20)', 'roundsPer');
		}
		return { rounds: 1, roundsPer: per };
	}
	const text = raw(form, 'rounds').trim();
	const rounds = text === '' ? 1 : Number(text);
	if (!Number.isInteger(rounds) || rounds < 1 || rounds > MAX_ROUNDS) {
		throw new FormError(`Wie oft? 1 bis ${MAX_ROUNDS} Mal.`, 'rounds');
	}
	return { rounds, roundsPer: null };
}

/** „Auch öfter abhaken“ und die optionale Punkte-Obergrenze */
function parseRepeat(form: FormData): { repeatable: boolean; pointsCap: number | null } {
	const repeatable = form.has('repeatable');
	const text = raw(form, 'pointsCap').trim();
	if (!repeatable || text === '') return { repeatable, pointsCap: null };
	const cap = Number(text);
	if (!Number.isInteger(cap) || cap < 0 || cap > MAX_REPEATS) {
		throw new FormError(`Punkte höchstens wie oft? 0 bis ${MAX_REPEATS} Mal.`, 'pointsCap');
	}
	return { repeatable, pointsCap: cap };
}

export function parseChoreForm(form: FormData, familyMemberIds: string[]): ChoreInput {
	const title = raw(form, 'title').trim();
	if (!title || title.length > 60)
		throw new FormError('Bitte einen Namen (max. 60 Zeichen) angeben.', 'title');
	const icon = raw(form, 'icon');
	const points = Number(raw(form, 'points'));
	if (!Number.isInteger(points) || points < 0 || points > 1000) {
		throw new FormError('Punkte: eine ganze Zahl von 0 bis 1000.', 'points');
	}
	const recurrence = raw(form, 'recurrence') as Recurrence;
	if (!RECURRENCES.includes(recurrence)) throw new FormError('Bitte wählen, wie oft.');
	const weekdays = [...new Set(form.getAll('weekdays').map(Number))]
		.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
		.sort((a, b) => a - b);
	if (recurrence === 'weekdays' && weekdays.length === 0) {
		throw new FormError('Bitte mindestens einen Wochentag auswählen.', 'weekdays');
	}
	const assignment = raw(form, 'assignment') as Assignment;
	if (!ASSIGNMENTS.includes(assignment)) throw new FormError('Bitte wählen, wer zuständig ist.');
	const assigneeIds = [...new Set(form.getAll('assigneeIds').map(String))].filter((id) =>
		familyMemberIds.includes(id)
	);
	if (assignment !== 'anyone' && assignment !== 'pool' && assigneeIds.length === 0) {
		throw new FormError('Bitte mindestens eine Person auswählen.', 'assigneeIds');
	}
	// Rhythmus (P15): alle N Tage, monatlich, jährlich – mit Starttag
	let everyDays: number | null = null;
	if (recurrence === 'interval') {
		everyDays = Number(raw(form, 'everyDays'));
		if (!Number.isInteger(everyDays) || everyDays < 2 || everyDays > MAX_EVERY_DAYS) {
			throw new FormError(`Alle wie viele Tage? (2 bis ${MAX_EVERY_DAYS})`, 'everyDays');
		}
	}
	// Alle N Wochen – irgendwann in der Woche, der Tag ist egal
	let everyWeeks: number | null = null;
	if (recurrence === 'weeks') {
		everyWeeks = Number(raw(form, 'everyWeeks'));
		if (!Number.isInteger(everyWeeks) || everyWeeks < 2 || everyWeeks > MAX_EVERY_WEEKS) {
			throw new FormError(`Alle wie viele Wochen? (2 bis ${MAX_EVERY_WEEKS})`, 'everyWeeks');
		}
	}
	const anchorRaw = raw(form, 'anchor');
	if (anchorRaw && !DATE.test(anchorRaw))
		throw new FormError('Bitte ein gültiges Startdatum.', 'anchor');
	if (['interval', 'weeks', 'monthly', 'yearly'].includes(recurrence) && !anchorRaw) {
		throw new FormError('Ab wann? Bitte einen Starttag wählen.', 'anchor');
	}
	const until = raw(form, 'until') || null;
	if (until && (!DATE.test(until) || (anchorRaw && until < anchorRaw))) {
		throw new FormError('„Bis“ muss ein Datum nach dem Start sein.', 'until');
	}
	const months = [...new Set(form.getAll('months').map(Number))]
		.filter((m) => Number.isInteger(m) && m >= 1 && m <= 12)
		.sort((a, b) => a - b);
	const project = raw(form, 'project').trim().slice(0, 40) || null;
	const habit = form.has('habit');
	if (habit && !canBeHabit({ recurrence, weekdays, assignment })) {
		throw new FormError(
			'Eine Gewohnheit muss sich wiederholen und „Jeder für sich“ gelten.',
			'habit'
		);
	}
	const rounds = parseRounds(form);
	if (habit && (rounds.rounds > 1 || rounds.roundsPer)) {
		throw new FormError('Eine Gewohnheit zählt einmal je Zeitraum – ohne Runden.', 'habit');
	}
	const repeat = parseRepeat(form);
	if (habit && repeat.repeatable) {
		throw new FormError('Eine Gewohnheit zählt einmal je Zeitraum – nicht öfter.', 'habit');
	}
	return {
		title,
		icon: CHORE_ICONS.includes(icon) ? icon : '⭐',
		points,
		recurrence,
		weekdays: recurrence === 'weekdays' ? weekdays : [],
		assignment,
		// Im Pool ist niemand eingeteilt
		assigneeIds: assignment === 'pool' ? [] : assigneeIds,
		habit,
		everyDays,
		everyWeeks,
		// Bei „alle N Wochen“ zählt die ganze Woche: Start ist deren Montag
		anchor: (recurrence === 'weeks' && anchorRaw ? weekStart(anchorRaw) : anchorRaw) || null,
		months: months.length === 12 ? [] : months,
		until,
		skipRain: form.has('skipRain'),
		project,
		...parseProof(form),
		...rounds,
		...repeat,
		urgent: form.has('urgent')
	};
}

/**
 * Mehrere Titel aus einer Vorlage („Bad aufräumen“, „Flur aufräumen“): je Titel eine Aufgabe
 * mit denselben Einstellungen. Ohne Vorlage: leer (dann gilt das Feld „Aufgabe“).
 */
export function choreTitles(form: FormData): string[] {
	if (!form.has('fromTemplate')) return [];
	const titles = [
		...new Set(
			form
				.getAll('titles')
				.map((v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''))
				.filter((t) => t.length > 0 && t.length <= 60)
		)
	].slice(0, MAX_EXPAND);
	if (!titles.length) {
		throw new FormError('Bitte bei der Vorlage mindestens eine Auswahl treffen.', 'title');
	}
	return titles;
}

function parseProof(form: FormData): { proof: Proof; spotCheck: number } {
	const proofRaw = raw(form, 'proof') || 'none';
	if (!isProof(proofRaw)) throw new FormError('Bitte wählen, wie nachgewiesen wird.', 'proof');
	const spot = raw(form, 'spotCheck').trim();
	const spotCheck = spot === '' ? 0 : Number(spot);
	if (!Number.isInteger(spotCheck) || spotCheck < 0 || spotCheck > MAX_SPOT_CHECK) {
		throw new FormError(`Stichprobe: 0 bis ${MAX_SPOT_CHECK} Prozent.`, 'spotCheck');
	}
	return { proof: proofRaw, spotCheck: proofRaw === 'parent' ? 0 : spotCheck };
}

export async function listChores(familyId: string) {
	return db
		.select()
		.from(chores)
		.where(and(eq(chores.familyId, familyId), isNull(chores.archivedAt)))
		.orderBy(chores.createdAt);
}

async function getChore(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [chore] = await db
		.select()
		.from(chores)
		.where(and(eq(chores.id, id), eq(chores.familyId, familyId), isNull(chores.archivedAt)));
	return chore ?? null;
}

export async function createChore(familyId: string, input: ChoreInput, today: string) {
	const [chore] = await db
		.insert(chores)
		.values({ familyId, ...input, habitSince: input.habit ? today : null })
		.returning();
	publish(familyId, 'chores');
	return chore;
}

export async function updateChore(familyId: string, id: string, input: ChoreInput, today: string) {
	const chore = await getChore(familyId, id);
	if (!chore) throw new FormError('Aufgabe nicht gefunden.');
	// Neu zur Gewohnheit gemacht: der Garten zählt ab heute
	const habitSince = input.habit ? (chore.habit ? chore.habitSince : today) : null;
	await db
		.update(chores)
		.set({ ...input, habitSince })
		.where(eq(chores.id, chore.id));
	publish(familyId, 'chores');
}

/** Archivieren statt löschen: Erledigungen und Punkte bleiben nachvollziehbar. */
export async function archiveChore(familyId: string, id: string) {
	const chore = await getChore(familyId, id);
	if (!chore) throw new FormError('Aufgabe nicht gefunden.');
	await db.update(chores).set({ archivedAt: new Date() }).where(eq(chores.id, chore.id));
	publish(familyId, 'chores');
}

// ---------------------------------------------------------------------------
// Tagesübersicht

export type BoardSlot = {
	/** null = jeder darf („wer zuerst kommt“) */
	memberId: string | null;
	done: { id: string; memberId: string; points: number; pending: boolean } | null;
	/** Geblühte Gewohnheit: Blume statt Punkte */
	bloom?: string;
	/** Springt ein für … (die eingeteilte Person fehlt heute), mit Extrapunkten */
	standInFor?: string | null;
	standInBonus?: number;
	/** Runde (1 …) bei Aufgaben, die mehrmals anfallen */
	round?: number;
	/** Pool: diese Runde hat sich `memberId` genommen („Nehm ich“) */
	claimed?: boolean;
	/** Über das Ziel hinaus erledigt (nur bei „auch öfter abhaken“) */
	extra?: boolean;
};

export type BoardChore = {
	id: string;
	title: string;
	icon: string;
	points: number;
	recurrence: Recurrence;
	assignment: Assignment;
	habit: boolean;
	proof: Proof;
	/** Runden heute (je Person bei „jeder für sich“) */
	rounds: number;
	/** Aus dem Aufgaben-Pool: man nimmt sie sich */
	pool: boolean;
	/** Darf über das Ziel hinaus weiter abgehakt werden */
	repeatable: boolean;
	/** Dringend: steht ganz oben und kommt aufs Handy */
	urgent: boolean;
	/** Spielraum: irgendwann bis … („diese Woche · noch 3 Tage“, „überfällig“), sonst null */
	window:
		| (ChoreWindow & {
				label: string;
				/** Wetter-Tipp bei „nicht bei Regen oder Sturm“ */
				tip: string | null;
				/** Heute schlechtes Wetter – lieber an einem anderen Tag */
				later: boolean;
		  })
		| null;
	slots: BoardSlot[];
};

/** Wie viele leben gerade im Haushalt? (Mitglieder und aktuelle Gäste, ohne Abwesende) */
async function householdSize(familyId: string, absent: ReadonlySet<string>): Promise<number> {
	const rows = await db
		.select({ id: members.id })
		.from(members)
		.where(
			and(
				eq(members.familyId, familyId),
				or(ne(members.role, 'guest'), gt(members.guestUntil, new Date()))
			)
		);
	return rows.filter((r) => !absent.has(r.id)).length;
}

const roundRule = (chore: Chore) => ({ rounds: chore.rounds, roundsPer: chore.roundsPer });

function rule(chore: Chore) {
	return {
		recurrence: chore.recurrence,
		weekdays: chore.weekdays,
		everyDays: chore.everyDays,
		everyWeeks: chore.everyWeeks,
		anchor: chore.anchor,
		months: chore.months,
		until: chore.until,
		assignment: chore.assignment,
		assigneeIds: chore.assigneeIds
	};
}

/**
 * Vorhersage für draußen ab heute (Tag 0 = heute) – für „nicht bei Regen oder Sturm“ und
 * den besten Tag im Zeitfenster. Leer ohne Standort oder Wetterdaten.
 */
async function outdoorForecast(familyId: string, date: string): Promise<OutdoorDay[]> {
	const [family] = await db
		.select({ lat: families.latitude, lon: families.longitude, tz: families.timezone })
		.from(families)
		.where(eq(families.id, familyId));
	if (!family || family.lat === null || family.lon === null) return [];
	const weather = await getWeather(family.lat, family.lon, family.tz);
	return (weather?.days ?? []).map((d, i) => ({ ...d, date: addDays(date, i) }));
}

/** Wann wurde jede Aufgabe zuletzt erledigt? (Haus-Jahreskalender) */
export async function lastDone(familyId: string): Promise<Map<string, string>> {
	const rows = await db
		.select({
			choreId: choreCompletions.choreId,
			last: sql<string>`max(${choreCompletions.doneOn})`
		})
		.from(choreCompletions)
		.where(eq(choreCompletions.familyId, familyId))
		.groupBy(choreCompletions.choreId);
	return new Map(rows.map((r) => [r.choreId, r.last]));
}

/** Alle Aufgaben, die am Tag `date` dran sind, mit Erledigungsstand. */
export async function choreBoard(familyId: string, date: string): Promise<BoardChore[]> {
	const active = await listChores(familyId);
	if (active.length === 0) return [];
	const absent = await absentOnDay(familyId, date);
	const keys = [
		...new Set([
			date,
			`W${weekStart(date)}`,
			'once',
			...active.map((c) => periodKey(rule(c), date))
		])
	];
	const outdoor = active.some((c) => c.skipRain) ? await outdoorForecast(familyId, date) : [];
	const rainy = !!outdoor[0] && badOutdoor(outdoor[0]);
	const completions = await db
		.select({
			id: choreCompletions.id,
			choreId: choreCompletions.choreId,
			periodKey: choreCompletions.periodKey,
			slot: choreCompletions.slot,
			memberId: choreCompletions.memberId,
			doneOn: choreCompletions.doneOn,
			points: choreCompletions.points,
			status: choreCompletions.status
		})
		.from(choreCompletions)
		.where(
			and(
				eq(choreCompletions.familyId, familyId),
				inArray(
					choreCompletions.choreId,
					active.map((c) => c.id)
				),
				inArray(choreCompletions.periodKey, keys)
			)
		);
	const habitIds = active.filter((c) => c.habit).map((c) => c.id);
	const blooms = habitIds.length
		? await db
				.select({ choreId: habitPlants.choreId, memberId: habitPlants.memberId })
				.from(habitPlants)
				.where(and(inArray(habitPlants.choreId, habitIds), isNotNull(habitPlants.bloomedOn)))
		: [];
	const bloomFor = (choreId: string, memberId: string) =>
		blooms.some((b) => b.choreId === choreId && b.memberId === memberId)
			? flowerFor(choreId)
			: undefined;

	const bonus = absent.size ? await standInBonus(familyId) : 0;
	const people = active.some((c) => c.roundsPer) ? await householdSize(familyId, absent) : 1;
	const poolIds = active.filter((c) => c.assignment === 'pool').map((c) => c.id);
	const claims = poolIds.length
		? await db
				.select()
				.from(choreClaims)
				.where(and(inArray(choreClaims.choreId, poolIds), inArray(choreClaims.periodKey, keys)))
		: [];
	const board: BoardChore[] = [];
	for (const chore of active) {
		const r = rule(chore);
		if (!occursOn(r, date)) continue;
		const key = periodKey(r, date);
		// Mit Spielraum („irgendwann diese Woche“) wird nichts ausgesetzt, sondern verschoben
		const window = choreWindow(r, date);
		// Bei Regen ausgesetzt – außer es ist schon erledigt
		if (
			!window &&
			chore.skipRain &&
			rainy &&
			!completions.some((c) => c.choreId === chore.id && c.periodKey === key)
		) {
			continue;
		}
		const done = completions.filter((c) => c.choreId === chore.id && c.periodKey === key);
		const rounds = roundsFor(roundRule(chore), people);
		const each = <T>(make: (round: number) => T): T[] =>
			Array.from({ length: rounds }, (_, i) => make(i + 1));
		const find = (slot: string) => {
			const c = done.find((d) => d.slot === slot);
			return c
				? { id: c.id, memberId: c.memberId, points: c.points, pending: c.status === 'pending' }
				: null;
		};
		const who = assigneeOn(r, date, absent);
		const round = (k: number) => (rounds > 1 ? { round: k } : {});
		// Wer fehlt (krank, verreist), hat heute nichts zu tun – außer es ist schon erledigt
		const slots: BoardSlot[] =
			chore.assignment === 'each'
				? chore.assigneeIds
						.filter((id) => !absent.has(id) || find(id))
						.flatMap((id) =>
							each((k) => ({
								memberId: id,
								done: find(roundSlot(id, k)),
								bloom: chore.habit ? bloomFor(chore.id, id) : undefined,
								...round(k)
							}))
						)
				: chore.assignment === 'pool'
					? each((k) => {
							const slot = roundSlot('all', k);
							const claim = claims.find(
								(c) => c.choreId === chore.id && c.periodKey === key && c.slot === slot
							);
							const d = find(slot);
							return {
								memberId: d?.memberId ?? claim?.memberId ?? null,
								done: d,
								claimed: !!claim && !d,
								...round(k)
							};
						})
					: who
						? each((k) => ({
								memberId: who.memberId,
								done: find(roundSlot('all', k)),
								standInFor: who.standInFor,
								standInBonus: who.standInFor ? bonus : undefined,
								...round(k)
							}))
						: each((k) => ({ memberId: null, done: find(roundSlot('all', k)), ...round(k) }));
		if (slots.length === 0) continue;
		// Über das Ziel hinaus Erledigtes (Waschmaschine Nr. 3, 4, 5 …) – in der Reihenfolge
		if (chore.repeatable) {
			const extras = done
				.filter((d) => roundOf(d.slot) > rounds)
				.sort((a, b) => roundOf(a.slot) - roundOf(b.slot));
			for (const d of extras) {
				slots.push({
					memberId: d.memberId,
					done: {
						id: d.id,
						memberId: d.memberId,
						points: d.points,
						pending: d.status === 'pending'
					},
					round: roundOf(d.slot),
					extra: true
				});
			}
		}
		// Einmalige Aufgaben und solche mit Spielraum („diese Woche“) verschwinden am Tag nach
		// der letzten Runde – „Erledigt heute“ zeigt nur, was heute geschafft wurde
		if (
			(chore.recurrence === 'once' || (window && !chore.repeatable)) &&
			slots.every((sl) => sl.done) &&
			done.every((d) => d.doneOn < date)
		) {
			continue;
		}
		const tip = window && chore.skipRain ? weatherTip(outdoor, window, date) : null;
		board.push({
			id: chore.id,
			title: chore.title,
			icon: chore.icon,
			points: chore.points,
			recurrence: chore.recurrence,
			assignment: chore.assignment,
			habit: chore.habit,
			proof: chore.proof,
			rounds,
			pool: chore.assignment === 'pool',
			repeatable: chore.repeatable,
			urgent: chore.urgent,
			window: window
				? {
						...window,
						label: describeWindow(window, date),
						tip: tip?.text ?? null,
						later: !!tip?.later
					}
				: null,
			slots
		});
	}
	return board;
}

// ---------------------------------------------------------------------------
// Erledigen und Punkte

export async function completeChore(opts: {
	familyId: string;
	choreId: string;
	actor: Actor;
	/** Eltern dürfen für ein Kind abhaken */
	forMemberId?: string | null;
	date: string;
	/** Nachweisfoto (nachher, optional vorher) */
	photo?: FormDataEntryValue | null;
	photoBefore?: FormDataEntryValue | null;
	random?: () => number;
}) {
	const chore = await getChore(opts.familyId, opts.choreId);
	if (!chore) throw new FormError('Aufgabe nicht gefunden.');
	const doerId = opts.forMemberId || opts.actor.id;
	if (doerId !== opts.actor.id && opts.actor.role !== 'parent') {
		throw new FormError('Du kannst nur deine eigenen Aufgaben abhaken.');
	}
	const [doer] = await db
		.select({ id: members.id, factor: members.pointsFactor, name: members.displayName })
		.from(members)
		.where(and(eq(members.id, doerId), eq(members.familyId, opts.familyId)));
	if (!doer) throw new FormError('Mitglied nicht gefunden.');
	const byParent = opts.actor.role === 'parent';
	const after = await readPhoto(opts.photo ?? null);
	const before = await readPhoto(opts.photoBefore ?? null);
	if (chore.proof === 'photo' && !after && !byParent) {
		throw new FormError(
			'Dafür brauche ich ein Foto vom Ergebnis – tippe dazu auf die Aufgabe.',
			'photo'
		);
	}

	const r = rule(chore);
	if (!occursOn(r, opts.date)) throw new FormError('Diese Aufgabe ist heute nicht dran.');
	const absent = await absentOnDay(opts.familyId, opts.date);
	const who = assigneeOn(r, opts.date, absent);
	const standIn = who?.standInFor && who.memberId === doerId ? who.standInFor : null;
	if (!standIn && !canDo(r, opts.date, doerId)) {
		throw new FormError('Heute ist jemand anderes dran.');
	}
	if (who?.standInFor && who.memberId !== doerId && doerId === who.standInFor) {
		throw new FormError('Du bist heute als fehlend eingetragen – jemand springt ein.');
	}
	// Geblühte Gewohnheiten geben keine Punkte mehr; Einspringer bekommen einen Bonus
	const base =
		chore.habit && (await hasBloomed(chore.id, doerId))
			? 0
			: scaledPoints(chore.points, doer.factor);
	const bonus = standIn ? await standInBonus(opts.familyId) : 0;
	const key = periodKey(r, opts.date);
	// Punkte-Obergrenze: ab der N-ten Erledigung dieser Person im Zeitraum zählt es ohne Punkte
	const doneBefore = chore.pointsCap === null ? 0 : await doneCount(chore.id, key, doerId);
	const points = pointsWithCap(base + bonus, doneBefore, chore.pointsCap);
	// Nachweis (P12): Eltern-Daumen oder Stichprobe → Punkte erst nach dem Nachsehen
	const pending = points > 0 && needsReview(chore, byParent, opts.random);
	const standInName = standIn ? await memberName(standIn) : null;

	const insertCompletion = (slot: string) =>
		db.transaction(async (tx) => {
			const [completion] = await tx
				.insert(choreCompletions)
				.values({
					familyId: opts.familyId,
					choreId: chore.id,
					periodKey: key,
					slot,
					memberId: doerId,
					doneOn: opts.date,
					points,
					fullPoints: points,
					status: pending ? 'pending' : 'ok',
					photo: after?.data ?? null,
					photoMime: after?.mime ?? null,
					photoBefore: before?.data ?? null,
					photoBeforeMime: before?.mime ?? null
				})
				.onConflictDoNothing()
				.returning({ id: choreCompletions.id });
			if (!completion) return null;
			// Pool: die genommene Runde ist jetzt erledigt
			await tx
				.delete(choreClaims)
				.where(
					and(
						eq(choreClaims.choreId, chore.id),
						eq(choreClaims.periodKey, key),
						eq(choreClaims.slot, slot)
					)
				);
			if (points !== 0 && !pending) {
				await tx.insert(pointsLedger).values({
					familyId: opts.familyId,
					memberId: doerId,
					delta: points,
					kind: 'chore',
					reason: standInName
						? `${chore.icon} ${chore.title} (für ${standInName} eingesprungen)`
						: `${chore.icon} ${chore.title}`,
					byMemberId: opts.actor.id
				});
			}
			return completion;
		});
	// Gleichzeitig getippt (zwei Geräte)? Bei „auch öfter“ einfach die nächste Nummer nehmen
	let done: { id: string } | null = null;
	for (let attempt = 0; attempt < (chore.repeatable ? 3 : 1) && !done; attempt++) {
		done = await insertCompletion(await freeRound(opts.familyId, chore, key, doerId, absent));
	}
	if (!done) throw new FormError('Schon erledigt.');
	const bloomed = chore.habit ? await checkBloom(opts.familyId, chore.id, doerId, opts.date) : null;
	const jarFull = pending ? false : await checkJar(opts.familyId);
	// Zwischen-Abzeichen (P12): Punkte-Meilensteine und Serien
	const badge = pending ? null : await awardBadges(await familyOf(opts.familyId), doerId);
	publish(opts.familyId, 'chores');
	if (pending || after) {
		notify(
			{ familyId: opts.familyId, onlyParents: true, exceptMemberId: opts.actor.id },
			{
				kind: 'chores',
				title: `${chore.icon} ${doer.name}: ${chore.title}`,
				body: pending
					? `Erledigt – bitte kurz nachsehen, dann gibt es ${points} Punkte.`
					: 'Erledigt, mit Foto.',
				url: '/app/chores#review',
				tag: `review-${done.id}`,
				...(pending
					? {
							actions: [
								{
									action: 'approve',
									title: '👍 Passt',
									post: '/app/chores?/review',
									fields: { id: done.id, verdict: 'ok' }
								}
							]
						}
					: {})
			}
		);
	}
	return {
		points,
		bonus,
		memberId: doerId,
		bloomed,
		jarFull,
		completionId: done.id,
		pending,
		badge,
		/** Wie oft die Aufgabe in diesem Zeitraum jetzt erledigt ist (alle zusammen) */
		times: await timesInPeriod(chore.id, key)
	};
}

/**
 * Welche Runde erledigt `doerId` jetzt? Die erste freie – im Pool zuerst die selbst genommene,
 * nie eine, die sich jemand anderes genommen hat.
 */
async function freeRound(
	familyId: string,
	chore: Chore,
	key: string,
	doerId: string,
	absent: ReadonlySet<string>
): Promise<string> {
	const base = slotFor(rule(chore), doerId);
	const people = chore.roundsPer ? await householdSize(familyId, absent) : 1;
	const total = roundsFor(roundRule(chore), people);
	const taken = await db
		.select({ slot: choreCompletions.slot })
		.from(choreCompletions)
		.where(and(eq(choreCompletions.choreId, chore.id), eq(choreCompletions.periodKey, key)));
	const used = taken.map((t) => t.slot);
	if (chore.assignment === 'pool') {
		const claims = await db
			.select({ slot: choreClaims.slot, memberId: choreClaims.memberId })
			.from(choreClaims)
			.where(and(eq(choreClaims.choreId, chore.id), eq(choreClaims.periodKey, key)));
		const mine = claims.find((c) => c.memberId === doerId && !used.includes(c.slot));
		if (mine) return mine.slot;
		const k = nextRound(base, total, [
			...used,
			...claims.filter((c) => c.memberId !== doerId).map((c) => c.slot)
		]);
		if (k === null && chore.repeatable) {
			return repeatSlot(base, total, [...used, ...claims.map((c) => c.slot)]);
		}
		if (k === null) {
			throw new FormError(
				claims.length
					? 'Die restlichen Runden haben sich schon andere genommen.'
					: 'Schon erledigt.'
			);
		}
		return roundSlot(base, k);
	}
	const k = nextRound(base, total, used);
	if (k === null && chore.repeatable) return repeatSlot(base, total, used);
	if (k === null) throw new FormError('Schon erledigt.');
	return roundSlot(base, k);
}

/** Über das Ziel hinaus: die nächste freie Nummer */
function repeatSlot(base: string, total: number, used: string[]): string {
	const k = extraRound(base, total, used);
	if (k === null) {
		throw new FormError(`Mehr als ${MAX_REPEATS}× in einem Zeitraum geht nicht – ein Versehen?`);
	}
	return roundSlot(base, k);
}

/** Wie oft ist die Aufgabe im Zeitraum erledigt (von allen)? */
async function timesInPeriod(choreId: string, key: string): Promise<number> {
	const [row] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(choreCompletions)
		.where(and(eq(choreCompletions.choreId, choreId), eq(choreCompletions.periodKey, key)));
	return row?.n ?? 0;
}

/** Wie oft hat `memberId` die Aufgabe im Zeitraum schon erledigt? */
async function doneCount(choreId: string, key: string, memberId: string): Promise<number> {
	const [row] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(choreCompletions)
		.where(
			and(
				eq(choreCompletions.choreId, choreId),
				eq(choreCompletions.periodKey, key),
				eq(choreCompletions.memberId, memberId)
			)
		);
	return row?.n ?? 0;
}

/** Aufgaben-Pool: „Nehm ich“ – reserviert die nächste freie Runde für diese Person */
export async function claimChore(opts: {
	familyId: string;
	choreId: string;
	actor: Actor;
	forMemberId?: string | null;
	date: string;
}) {
	const chore = await getChore(opts.familyId, opts.choreId);
	if (!chore || chore.assignment !== 'pool')
		throw new FormError('Diese Aufgabe ist nicht im Pool.');
	const memberId = opts.forMemberId || opts.actor.id;
	if (memberId !== opts.actor.id && opts.actor.role !== 'parent') {
		throw new FormError('Nehmen kann sich jeder nur selbst etwas.');
	}
	const [who] = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, opts.familyId)));
	if (!who) throw new FormError('Mitglied nicht gefunden.');
	const r = rule(chore);
	if (!occursOn(r, opts.date)) throw new FormError('Diese Aufgabe ist heute nicht dran.');
	const key = periodKey(r, opts.date);
	const absent = await absentOnDay(opts.familyId, opts.date);
	const [claims, doneRows] = await Promise.all([
		db
			.select({ slot: choreClaims.slot, memberId: choreClaims.memberId })
			.from(choreClaims)
			.where(and(eq(choreClaims.choreId, chore.id), eq(choreClaims.periodKey, key))),
		db
			.select({ slot: choreCompletions.slot })
			.from(choreCompletions)
			.where(and(eq(choreCompletions.choreId, chore.id), eq(choreCompletions.periodKey, key)))
	]);
	if (claims.some((c) => c.memberId === memberId)) {
		throw new FormError('Die hast du dir schon genommen – erst erledigen, dann die nächste.');
	}
	const people = chore.roundsPer ? await householdSize(opts.familyId, absent) : 1;
	const k = nextRound('all', roundsFor(roundRule(chore), people), [
		...claims.map((c) => c.slot),
		...doneRows.map((d) => d.slot)
	]);
	if (k === null) throw new FormError('Die ist schon vergeben oder erledigt.');
	const [row] = await db
		.insert(choreClaims)
		.values({
			familyId: opts.familyId,
			choreId: chore.id,
			periodKey: key,
			slot: roundSlot('all', k),
			memberId
		})
		.onConflictDoNothing()
		.returning({ slot: choreClaims.slot });
	if (!row) throw new FormError('Da war jemand schneller – versuch es gleich noch mal.');
	publish(opts.familyId, 'chores');
	return { title: chore.title, icon: chore.icon, memberId };
}

/** Pool: „Doch nicht“ – die genommene Runde ist wieder für alle frei */
export async function releaseChore(opts: {
	familyId: string;
	choreId: string;
	actor: Actor;
	forMemberId?: string | null;
	date: string;
}) {
	const chore = await getChore(opts.familyId, opts.choreId);
	if (!chore) throw new FormError('Aufgabe nicht gefunden.');
	const memberId = opts.forMemberId || opts.actor.id;
	if (memberId !== opts.actor.id && opts.actor.role !== 'parent') {
		throw new FormError('Freigeben kann nur, wer sie genommen hat – oder Mama und Papa.');
	}
	const gone = await db
		.delete(choreClaims)
		.where(
			and(
				eq(choreClaims.familyId, opts.familyId),
				eq(choreClaims.choreId, chore.id),
				eq(choreClaims.periodKey, periodKey(rule(chore), opts.date)),
				eq(choreClaims.memberId, memberId)
			)
		)
		.returning({ slot: choreClaims.slot });
	if (!gone.length) throw new FormError('Die war gar nicht genommen.');
	publish(opts.familyId, 'chores');
	return { title: chore.title };
}

async function readPhoto(file: FormDataEntryValue | null) {
	if (!(file instanceof Blob) || file.size === 0) return null;
	if (file.size > SITTER_PHOTO_MAX) throw new FormError('Das Foto ist zu groß (höchstens 4 MB).');
	const data = Buffer.from(await file.arrayBuffer());
	const mime = imageMime(data);
	if (!mime) throw new FormError('Bitte ein Foto (JPEG, PNG oder WebP).', 'photo');
	return { data, mime };
}

/** Zu prüfen (Eltern): wartende Erledigungen und Fotos der letzten Tage */
export async function reviewList(familyId: string, since: string) {
	const rows = await db
		.select({
			id: choreCompletions.id,
			memberId: choreCompletions.memberId,
			doneOn: choreCompletions.doneOn,
			points: choreCompletions.points,
			fullPoints: choreCompletions.fullPoints,
			status: choreCompletions.status,
			reviewNote: choreCompletions.reviewNote,
			reviewedBy: choreCompletions.reviewedBy,
			hasPhoto: sql<boolean>`${choreCompletions.photoMime} is not null`,
			hasBefore: sql<boolean>`${choreCompletions.photoBeforeMime} is not null`,
			title: chores.title,
			icon: chores.icon
		})
		.from(choreCompletions)
		.innerJoin(chores, eq(chores.id, choreCompletions.choreId))
		.where(
			and(
				eq(choreCompletions.familyId, familyId),
				sql`(${choreCompletions.status} = 'pending' or (${choreCompletions.photoMime} is not null and ${choreCompletions.doneOn} >= ${since}))`
			)
		)
		.orderBy(desc(choreCompletions.createdAt))
		.limit(40);
	return rows;
}

export async function completionPhoto(familyId: string, id: string, before: boolean) {
	if (!UUID.test(id)) return null;
	const [row] = await db
		.select({
			photo: before ? choreCompletions.photoBefore : choreCompletions.photo,
			mime: before ? choreCompletions.photoBeforeMime : choreCompletions.photoMime
		})
		.from(choreCompletions)
		.where(and(eq(choreCompletions.id, id), eq(choreCompletions.familyId, familyId)));
	return row?.photo && row.mime ? { data: row.photo, mime: row.mime } : null;
}

/**
 * Eltern sehen nach (P12): ok = volle Punkte, partial = Teilpunkte mit Begründung,
 * redo = nicht gut genug, die Aufgabe ist wieder offen. Geht auch nachträglich bei Fotos.
 */
export async function reviewCompletion(
	familyId: string,
	id: string,
	reviewer: Actor,
	input: { verdict: string; points?: string; note?: string }
) {
	if (reviewer.role !== 'parent') throw new FormError('Nachsehen dürfen nur Eltern.');
	if (!UUID.test(id)) throw new FormError('Nicht gefunden.');
	const [row] = await db
		.select({
			id: choreCompletions.id,
			memberId: choreCompletions.memberId,
			points: choreCompletions.points,
			fullPoints: choreCompletions.fullPoints,
			status: choreCompletions.status,
			choreId: choreCompletions.choreId,
			title: chores.title,
			icon: chores.icon
		})
		.from(choreCompletions)
		.innerJoin(chores, eq(chores.id, choreCompletions.choreId))
		.where(and(eq(choreCompletions.id, id), eq(choreCompletions.familyId, familyId)));
	if (!row) throw new FormError('Nicht gefunden – vielleicht schon zurückgenommen.');
	const full = row.fullPoints ?? row.points;
	const credited = row.status === 'ok' ? row.points : 0;
	const note = (input.note ?? '').trim().slice(0, 120);
	const label = `${row.icon} ${row.title}`;
	let body: string;
	if (input.verdict === 'redo') {
		if (!note) throw new FormError('Bitte kurz sagen, was noch fehlt.', 'note');
		await db.transaction(async (tx) => {
			await tx.delete(choreCompletions).where(eq(choreCompletions.id, row.id));
			if (credited) {
				await tx.insert(pointsLedger).values({
					familyId,
					memberId: row.memberId,
					delta: -credited,
					kind: 'undo',
					reason: `↩️ ${label}: ${note}`,
					byMemberId: reviewer.id
				});
			}
		});
		await undoBloom(row.choreId, row.memberId, todayFor(await familyOf(familyId)));
		body = `Bitte noch einmal: ${note}`;
	} else {
		const given = input.verdict === 'partial' ? partialPoints(full, Number(input.points)) : full;
		if (input.verdict === 'partial' && !note) {
			throw new FormError('Bitte kurz begründen, warum es weniger Punkte gibt.', 'note');
		}
		if (input.verdict !== 'ok' && input.verdict !== 'partial') {
			throw new FormError('Bitte wählen: passt, Teilpunkte oder noch einmal.');
		}
		await db.transaction(async (tx) => {
			await tx
				.update(choreCompletions)
				.set({
					status: 'ok',
					points: given,
					reviewNote: note || null,
					reviewedBy: reviewer.id
				})
				.where(eq(choreCompletions.id, row.id));
			if (given !== credited) {
				await tx.insert(pointsLedger).values({
					familyId,
					memberId: row.memberId,
					delta: given - credited,
					kind: 'chore',
					reason: given < full ? `${label} (Teilpunkte: ${note})` : label,
					byMemberId: reviewer.id
				});
			}
		});
		await checkJar(familyId);
		await awardBadges(await familyOf(familyId), row.memberId);
		body =
			given < full
				? `${given} von ${full} Punkten – ${note}`
				: `Passt! ${given} Punkte sind gutgeschrieben.`;
	}
	publish(familyId, 'chores');
	notify(
		{ familyId, memberIds: [row.memberId], exceptMemberId: reviewer.id },
		{ kind: 'chores', title: label, body, url: '/app/chores', tag: `review-${row.id}` }
	);
	return { body };
}

async function familyOf(familyId: string) {
	const [fam] = await db.select().from(families).where(eq(families.id, familyId));
	return fam;
}

async function standInBonus(familyId: string) {
	const [row] = await db
		.select({ bonus: families.standInBonus })
		.from(families)
		.where(eq(families.id, familyId));
	return row?.bonus ?? 0;
}

async function memberName(id: string) {
	const [row] = await db
		.select({ name: members.displayName })
		.from(members)
		.where(eq(members.id, id));
	return row?.name ?? null;
}

/** Rückgängig nur am selben Tag, durch die Person selbst oder Eltern. */
export async function undoCompletion(
	familyId: string,
	completionId: string,
	actor: Actor,
	date: string
) {
	if (!UUID.test(completionId)) throw new FormError('Nicht gefunden.');
	const [row] = await db
		.select({
			completion: {
				id: choreCompletions.id,
				memberId: choreCompletions.memberId,
				doneOn: choreCompletions.doneOn,
				points: choreCompletions.points,
				status: choreCompletions.status,
				choreId: choreCompletions.choreId
			},
			title: chores.title,
			icon: chores.icon
		})
		.from(choreCompletions)
		.innerJoin(chores, eq(chores.id, choreCompletions.choreId))
		.where(and(eq(choreCompletions.id, completionId), eq(choreCompletions.familyId, familyId)));
	if (!row) throw new FormError('Nicht gefunden.');
	const { completion } = row;
	if (completion.memberId !== actor.id && actor.role !== 'parent') {
		throw new FormError('Nur die Person selbst oder Eltern können das rückgängig machen.');
	}
	if (completion.doneOn !== date) throw new FormError('Nur am selben Tag rückgängig machbar.');
	await db.transaction(async (tx) => {
		await tx.delete(choreCompletions).where(eq(choreCompletions.id, completion.id));
		if (completion.points !== 0 && completion.status === 'ok') {
			await tx.insert(pointsLedger).values({
				familyId,
				memberId: completion.memberId,
				delta: -completion.points,
				kind: 'undo',
				reason: `↩️ ${row.icon} ${row.title}`,
				byMemberId: actor.id
			});
		}
	});
	await undoBloom(completion.choreId, completion.memberId, completion.doneOn);
	await checkJar(familyId);
	publish(familyId, 'chores');
}

export async function balances(familyId: string): Promise<Record<string, number>> {
	const rows = await db
		.select({
			memberId: pointsLedger.memberId,
			total: sql<number>`coalesce(sum(${pointsLedger.delta}), 0)::int`
		})
		.from(pointsLedger)
		.where(eq(pointsLedger.familyId, familyId))
		.groupBy(pointsLedger.memberId);
	return Object.fromEntries(rows.map((r) => [r.memberId, r.total]));
}

export async function ledger(familyId: string, memberId?: string, limit = 30) {
	return db
		.select({
			id: pointsLedger.id,
			memberId: pointsLedger.memberId,
			delta: pointsLedger.delta,
			kind: pointsLedger.kind,
			reason: pointsLedger.reason,
			createdAt: pointsLedger.createdAt
		})
		.from(pointsLedger)
		.where(
			and(
				eq(pointsLedger.familyId, familyId),
				memberId ? eq(pointsLedger.memberId, memberId) : undefined
			)
		)
		.orderBy(desc(pointsLedger.createdAt))
		.limit(limit);
}

export async function adjustPoints(
	familyId: string,
	memberId: string,
	delta: number,
	reason: string,
	actor: Actor
) {
	if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 10_000) {
		throw new FormError('Bitte eine ganze Zahl ungleich 0 eingeben.');
	}
	const text = reason.trim().slice(0, 80) || (delta > 0 ? 'Bonus' : 'Abzug');
	if (!UUID.test(memberId)) throw new FormError('Mitglied nicht gefunden.');
	const [member] = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, familyId)));
	if (!member) throw new FormError('Mitglied nicht gefunden.');
	await db.insert(pointsLedger).values({
		familyId,
		memberId,
		delta,
		kind: 'adjust',
		reason: `${delta > 0 ? '➕' : '➖'} ${text}`,
		byMemberId: actor.id
	});
	publish(familyId, 'chores');
}

// ---------------------------------------------------------------------------
// Belohnungen

export function parseRewardForm(form: FormData) {
	const title = raw(form, 'title').trim();
	if (!title || title.length > 60)
		throw new FormError('Bitte einen Namen (max. 60 Zeichen) angeben.', 'title');
	const cost = Number(raw(form, 'cost'));
	if (!Number.isInteger(cost) || cost < 0 || cost > 100_000) {
		throw new FormError('Kosten: eine ganze Zahl ab 0 (0 = Privileg).', 'cost');
	}
	const icon = raw(form, 'icon');
	// Nur für bestimmte Kinder / erst ab einem Alter (P18)
	const memberIds = [...new Set(form.getAll('memberIds').map(String))].filter((id) =>
		UUID.test(id)
	);
	const age = raw(form, 'minAge').trim();
	const minAge = age === '' ? null : Number(age);
	if (minAge !== null && (!Number.isInteger(minAge) || minAge < 1 || minAge > 21)) {
		throw new FormError('Alter: eine ganze Zahl von 1 bis 21.', 'minAge');
	}
	return {
		title,
		cost,
		icon: REWARD_ICONS.includes(icon) ? icon : '🎁',
		memberIds,
		minAge,
		...parseLimits(form),
		// Medienzeit (P12): die Belohnung schreibt Minuten aufs Konto
		mediaMinutes: optionalCount(form, 'mediaMinutes', 600, 'Medienzeit')
	};
}

function optionalCount(form: FormData, name: string, max: number, label: string) {
	const text = raw(form, name).trim();
	if (!text) return null;
	const n = Number(text);
	if (!Number.isInteger(n) || n < 1 || n > max) {
		throw new FormError(`${label}: eine ganze Zahl von 1 bis ${max}.`, name);
	}
	return n;
}

/** Grenzen einer Belohnung (P12) */
function parseLimits(form: FormData) {
	const fromTime = raw(form, 'fromTime').trim() || null;
	const toTime = raw(form, 'toTime').trim() || null;
	if ((fromTime && !isTime(fromTime)) || (toTime && !isTime(toTime))) {
		throw new FormError('Uhrzeit bitte als HH:MM.', 'fromTime');
	}
	if (!!fromTime !== !!toTime) {
		throw new FormError('Zeitfenster: bitte „von“ und „bis“ angeben.', 'fromTime');
	}
	if (fromTime && fromTime === toTime) throw new FormError('Das Zeitfenster ist leer.', 'toTime');
	return {
		perDay: optionalCount(form, 'perDay', 20, 'Je Tag'),
		perWeek: optionalCount(form, 'perWeek', 50, 'Je Woche'),
		fromTime,
		toTime,
		bedLock: optionalCount(form, 'bedLock', 240, 'Sperrzeit in Minuten')
	};
}

type RewardInput = ReturnType<typeof parseRewardForm>;

/** Nur Kinder dieser Familie dürfen in „Nur für“ stehen */
async function onlyKids(familyId: string, input: RewardInput): Promise<RewardInput> {
	if (!input.memberIds.length) return input;
	const kids = await db
		.select({ id: members.id })
		.from(members)
		.where(
			and(
				eq(members.familyId, familyId),
				eq(members.role, 'child'),
				inArray(members.id, input.memberIds)
			)
		);
	return { ...input, memberIds: kids.map((k) => k.id) };
}

export async function listRewards(familyId: string) {
	return db
		.select({
			id: rewards.id,
			title: rewards.title,
			icon: rewards.icon,
			cost: rewards.cost,
			memberIds: rewards.memberIds,
			minAge: rewards.minAge,
			perDay: rewards.perDay,
			perWeek: rewards.perWeek,
			fromTime: rewards.fromTime,
			toTime: rewards.toTime,
			bedLock: rewards.bedLock,
			mediaMinutes: rewards.mediaMinutes
		})
		.from(rewards)
		.where(and(eq(rewards.familyId, familyId), isNull(rewards.archivedAt)))
		.orderBy(rewards.cost, rewards.title);
}

export async function createReward(familyId: string, input: RewardInput) {
	await db.insert(rewards).values({ familyId, ...(await onlyKids(familyId, input)) });
	publish(familyId, 'chores');
}

export async function updateReward(familyId: string, id: string, input: RewardInput) {
	if (!UUID.test(id)) throw new FormError('Belohnung nicht gefunden.');
	await db
		.update(rewards)
		.set(await onlyKids(familyId, input))
		.where(and(eq(rewards.id, id), eq(rewards.familyId, familyId)));
	publish(familyId, 'chores');
}

export async function archiveReward(familyId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Belohnung nicht gefunden.');
	await db
		.update(rewards)
		.set({ archivedAt: new Date() })
		.where(and(eq(rewards.id, id), eq(rewards.familyId, familyId)));
	publish(familyId, 'chores');
}

/** Belohnung einlösen: Punkte werden sofort abgebucht, Eltern bekommen Bescheid. */
export async function redeemReward(familyId: string, rewardId: string, member: Actor) {
	if (!UUID.test(rewardId)) throw new FormError('Belohnung nicht gefunden.');
	const [reward] = await db
		.select()
		.from(rewards)
		.where(
			and(eq(rewards.id, rewardId), eq(rewards.familyId, familyId), isNull(rewards.archivedAt))
		);
	if (!reward) throw new FormError('Belohnung nicht gefunden.');
	if (isPrivilege(reward)) {
		throw new FormError('Das ist ein Privileg – das darfst du einfach, ohne Punkte.');
	}
	if (member.role === 'child') {
		const [me] = await db
			.select({ id: members.id, birthday: members.birthday, bedtime: members.bedtime })
			.from(members)
			.where(eq(members.id, member.id));
		const [fam] = await db.select().from(families).where(eq(families.id, familyId));
		if (!me || !fam || !rewardFits(reward, me, todayFor(fam))) {
			throw new FormError('Diese Belohnung gilt nicht für dich.');
		}
		// Grenzen (P12): je Tag/Woche, Zeitfenster, Sperrzeit vor dem Schlafen
		const blocked = rewardBlocked(reward, {
			now: nowHHMM(fam.timezone),
			bedtime: me.bedtime,
			...(await usedCounts(fam, reward.id, me.id))
		});
		if (blocked) throw new FormError(blocked);
	}

	const redemptionId = await db.transaction(async (tx) => {
		// Gleichzeitiges Einlösen desselben Mitglieds serialisieren
		await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${member.id}))`);
		const [{ total }] = await tx
			.select({ total: sql<number>`coalesce(sum(${pointsLedger.delta}), 0)::int` })
			.from(pointsLedger)
			.where(and(eq(pointsLedger.familyId, familyId), eq(pointsLedger.memberId, member.id)));
		if (total < reward.cost) return null;
		const [created] = await tx
			.insert(redemptions)
			.values({
				familyId,
				rewardId: reward.id,
				memberId: member.id,
				title: reward.title,
				icon: reward.icon,
				cost: reward.cost
			})
			.returning({ id: redemptions.id });
		await tx.insert(pointsLedger).values({
			familyId,
			memberId: member.id,
			delta: -reward.cost,
			kind: 'reward',
			reason: `${reward.icon} ${reward.title}`,
			byMemberId: member.id
		});
		if (reward.mediaMinutes) {
			await tx.insert(mediaLog).values({
				familyId,
				memberId: member.id,
				minutes: reward.mediaMinutes,
				kind: 'earn',
				note: `${reward.icon} ${reward.title}`,
				byMemberId: member.id
			});
		}
		return created.id;
	});
	if (!redemptionId) throw new FormError('Dafür reichen die Punkte noch nicht.');
	publish(familyId, 'chores');
	notify(
		{ familyId, onlyParents: true, exceptMemberId: member.id },
		{
			kind: 'chores',
			title: `${reward.icon} ${member.displayName} löst ein`,
			body: `„${reward.title}“ für ${reward.cost} Punkte`,
			url: '/app/chores/rewards',
			tag: 'redemption',
			actions: [
				{
					action: 'fulfill',
					title: '✓ Erfüllt',
					post: '/app/chores/rewards?/fulfill',
					fields: { id: redemptionId }
				}
			]
		}
	);
	return reward;
}

function nowHHMM(timeZone: string, now = new Date()): string {
	const h = hourIn(now, timeZone);
	const m = Number(new Intl.DateTimeFormat('en-GB', { timeZone, minute: '2-digit' }).format(now));
	return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Wie oft hat das Kind diese Belohnung heute und diese Woche eingelöst? */
async function usedCounts(
	fam: Pick<typeof families.$inferSelect, 'timezone'> & { id: string },
	rewardId: string,
	memberId: string
) {
	const today = todayFor(fam);
	const monday = weekStart(today);
	const [row] = await db
		.select({
			today: sql<number>`count(*) filter (where (${redemptions.createdAt} at time zone ${fam.timezone})::date = ${today}::date)::int`,
			week: sql<number>`count(*) filter (where (${redemptions.createdAt} at time zone ${fam.timezone})::date >= ${monday}::date)::int`
		})
		.from(redemptions)
		.where(and(eq(redemptions.rewardId, rewardId), eq(redemptions.memberId, memberId)));
	return { usedToday: row?.today ?? 0, usedWeek: row?.week ?? 0 };
}

/** Punkte dieser Woche je Person (fürs Wochenziel): nur Verdientes, Einlösen zählt nicht */
export async function weekPoints(
	family: Pick<typeof families.$inferSelect, 'timezone' | 'id'>
): Promise<Record<string, number>> {
	const monday = weekStart(todayFor(family));
	const rows = await db
		.select({
			memberId: pointsLedger.memberId,
			total: sql<number>`coalesce(sum(${pointsLedger.delta}), 0)::int`
		})
		.from(pointsLedger)
		.where(
			and(
				eq(pointsLedger.familyId, family.id),
				inArray(pointsLedger.kind, ['chore', 'bonus', 'undo']),
				sql`(${pointsLedger.createdAt} at time zone ${family.timezone})::date >= ${monday}::date`
			)
		)
		.groupBy(pointsLedger.memberId);
	return Object.fromEntries(rows.map((r) => [r.memberId, r.total]));
}

/** Fairness (P12): Punkte-Faktor und Wochenziel je Person, Punkte privat am Tablet */
export async function saveFairness(familyId: string, form: FormData) {
	const all = await db
		.select({ id: members.id })
		.from(members)
		.where(eq(members.familyId, familyId));
	await db.transaction(async (tx) => {
		for (const { id } of all) {
			const factorText = raw(form, `factor:${id}`);
			const goalText = raw(form, `goal:${id}`).trim();
			const factor = factorText ? Number(factorText) : 100;
			if (!Number.isInteger(factor) || factor < MIN_FACTOR || factor > MAX_FACTOR) {
				throw new FormError(`Punkte-Faktor: ${MIN_FACTOR} bis ${MAX_FACTOR} Prozent.`);
			}
			const goal = goalText ? Number(goalText) : null;
			if (goal !== null && (!Number.isInteger(goal) || goal < 1 || goal > 5000)) {
				throw new FormError('Wochenziel: eine ganze Zahl von 1 bis 5000.');
			}
			await tx
				.update(members)
				.set({ pointsFactor: factor, weekGoal: goal })
				.where(eq(members.id, id));
		}
		await tx
			.update(families)
			.set({ pointsPrivate: form.has('pointsPrivate') })
			.where(eq(families.id, familyId));
	});
	publish(familyId, 'chores');
	publish(familyId, 'members');
}

export async function listRedemptions(familyId: string, limit = 30) {
	return db
		.select({
			id: redemptions.id,
			memberId: redemptions.memberId,
			title: redemptions.title,
			icon: redemptions.icon,
			cost: redemptions.cost,
			fulfilledAt: redemptions.fulfilledAt,
			createdAt: redemptions.createdAt
		})
		.from(redemptions)
		.where(eq(redemptions.familyId, familyId))
		.orderBy(sql`${redemptions.fulfilledAt} is not null`, desc(redemptions.createdAt))
		.limit(limit);
}

export async function fulfillRedemption(familyId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Nicht gefunden.');
	const [r] = await db
		.update(redemptions)
		.set({ fulfilledAt: new Date() })
		.where(
			and(
				eq(redemptions.id, id),
				eq(redemptions.familyId, familyId),
				isNull(redemptions.fulfilledAt)
			)
		)
		.returning();
	publish(familyId, 'chores');
	if (r) {
		notify(
			{ familyId, memberIds: [r.memberId] },
			{
				kind: 'chores',
				title: `${r.icon} ${r.title}`,
				body: 'Deine Belohnung ist erfüllt – viel Spaß!',
				url: '/app/chores/rewards',
				tag: `redemption-${r.id}`
			}
		);
	}
}

/** Einlösung zurücknehmen: Punkte gehen zurück aufs Konto. */
export async function cancelRedemption(familyId: string, id: string, actor: Actor) {
	if (!UUID.test(id)) throw new FormError('Nicht gefunden.');
	const refunded = await db.transaction(async (tx) => {
		const [r] = await tx
			.delete(redemptions)
			.where(
				and(
					eq(redemptions.id, id),
					eq(redemptions.familyId, familyId),
					isNull(redemptions.fulfilledAt)
				)
			)
			.returning();
		if (!r) throw new FormError('Nicht gefunden oder schon erfüllt.');
		await tx.insert(pointsLedger).values({
			familyId,
			memberId: r.memberId,
			delta: r.cost,
			kind: 'adjust',
			reason: `↩️ ${r.icon} ${r.title} zurückgenommen`,
			byMemberId: actor.id
		});
		return r;
	});
	publish(familyId, 'chores');
	notify(
		{ familyId, memberIds: [refunded.memberId], exceptMemberId: actor.id },
		{
			kind: 'chores',
			title: `${refunded.icon} ${refunded.title}`,
			body: `Zurückgenommen – die ${refunded.cost} Punkte sind wieder auf dem Konto.`,
			url: '/app/chores/rewards',
			tag: `redemption-${refunded.id}`
		}
	);
}
