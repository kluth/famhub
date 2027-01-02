/**
 * Führt einen gesprochenen Befehl am Tablet aus und formuliert die Antwort.
 */
import { spokenChore } from '#lib/chores/spoken-window.js';
import { byUrgency } from '#lib/chores/urgency.js';
import { familyDictionary } from './dictionary.js';
import { applyDictionary } from '#lib/voice/dictionary.js';
import { listPetNames, petVoiceDone, petVoiceStatus } from '#lib/server/pets.js';
import { earlyEnd } from '#lib/server/early.js';
import { coursesVoice } from '#lib/server/courses.js';
import { practicingNow, practiceVoice, startPractice, stopPractice } from '#lib/server/practice.js';
import { addSize, listSizes, sizeSavedText } from '#lib/server/sizes.js';
import { sizesSpeech } from '#lib/sizes.js';
import { prepVoiceAsk, prepVoiceRead, schoolVoiceNote, schoolVoiceRead } from '#lib/server/prep.js';
import { kidsQuietCheck, mediaAccounts } from '../little-ones.js';
import { QUIET_REPLY, minutesWords } from '#lib/motivation/kids.js';
import { createProposal, guessKind } from '../proposals.js';
import { PROPOSAL_TITLE_MAX } from '#lib/motivation/progress.js';
import { arrivedHome, setHardDay } from '../child-self.js';
import { greetingFacts } from '../greeting.js';
import { aloneGreeting, hardDayReply, trustedPeople } from '#lib/child-self.js';
import { setException } from '../time-profile.js';
import { clockText } from '#lib/time-profile.js';
import { joinList } from '#lib/morning.js';
import { morningFor } from '../morning.js';
import { adventDay, beliefNote, giftsMissingText, huntAnswerMatches } from '#lib/surprises.js';
import { activeHunt, huntTurn, latestWichtel, listGifts, openAdventDoor } from '../surprises.js';
import { runningTimers, startTimer, stopTimers } from '../timers.js';
import { matchTimers, timerQueryText } from '#lib/timers.js';
import { approveCook, cookAmount, endCook, getCook, moveCook } from '#lib/server/cooking.js';
import { rateByVoice } from '#lib/server/meal-ratings.js';
import { partyVoice } from '#lib/server/parties.js';
import { birthdayScene } from '../birthday.js';
import { voucherVoice } from '../vouchers.js';
import { finishHomeworkBySubject, listSchoolWork } from '../schoolwork.js';
import { listScans } from '../letters.js';
import { examSpeech, homeworkSpeech, type Work } from '#lib/schoolwork.js';
import {
	answerDrill,
	drillFor,
	endDrill,
	getDrill,
	hideDrill,
	selfCheckDrill,
	startDrill,
	stepDrill
} from '../drill.js';
import { outingPackVoice } from '../outing-assist.js';
import { sceneSpeech } from '#lib/birthday.js';
import { lastVoiceChange, logChange, undoChange } from '#lib/server/changes.js';
import { UNDO_MINUTES, voiceHow, type ChangeUndo } from '#lib/changes.js';
import { addRule, addTally, listRules } from '#lib/server/rules.js';
import { guessTopic, topicLabel } from '#lib/rules.js';
import { familyKnowledge } from '#lib/server/knowledge.js';
import { rememberQuestion } from '../topics.js';
import type { Device, Family, Member } from '../db/schema.js';
import { getKioskMember } from '../auth.js';
import { listFamilyMembers } from '../families.js';
import { balances, choreBoard, completeChore, type BoardChore } from '../chores.js';
import { addItem, listItems, listLists } from '../shopping.js';
import { mealsOn } from '../meals.js';
import { eventsForDays, skipEvent } from '../calendar.js';
import { fold, similarity, titleScore, tokenize } from '#lib/voice/text.js';
import { addExpense, markBillPaid, openBills, summaryFor } from '../money.js';
import { addStock, listStock, speakStaple, staplesOnList } from '../staples.js';
import type { StapleLevel } from '#lib/stock.js';
import { budgetAnswer, euroText, spendingAnswer } from '#lib/money.js';
import type { Viewer } from '#lib/calendar/filters.js';
import { canSee } from '#lib/presence.js';
import { commandById, matchCommand, paramsFromAi } from '#lib/voice/commands.js';
import { matchRoutine } from '#lib/routines.js';
import { listRoutines } from '../routines.js';
import { runRoutine } from './routine-run.js';
import {
	commandSettings,
	fillMissing,
	matchOptions,
	runCommand,
	type CommandTools
} from './commands.js';
import { kioskViewer } from '../secrets.js';
import { companyUntil, setCompany } from '../company.js';
import { dislikedAnswers } from '../ratings.js';
import { privacyText, setCameraOff } from '../presence.js';
import { pickupsBetween } from '../waste.js';
import { listCountdowns, specialSources } from '../special-days.js';
import { getWeather } from '../weather.js';
import {
	dryWindow,
	hourAt,
	isWet,
	nextRain,
	partSummary,
	rainStops,
	stormSay,
	stormSoon,
	type Hour
} from '#lib/hourly.js';
import { drawIdea } from '../boredom.js';
import { listBeds, listStays } from '../sleepover.js';
import { findStay, nights } from '#lib/sleepover.js';
import { monthFacts } from '../milestones.js';
import { addMonths } from '#lib/deadlines.js';
import { dutiesFor, dutySentence } from '../waste-duty.js';
import { todayFor } from '../today.js';
import { FormError } from '../validation.js';
import { addDays, dayNumber } from '#lib/chores/schedule.js';
import { currentSlot, nextMeal, type MealSlot } from '#lib/meals.js';
import { nextOccurrence, upcomingDays } from '#lib/special-days.js';
import { hourIn, localDate, localTime } from '#lib/time.js';
import { pickupLabel, WASTE_TYPES, type Pickup } from '#lib/waste.js';
import { HOLIDAYS, nextHoliday } from '#lib/voice/holidays.js';
import { aiPrompt, toUnderstanding } from '#lib/voice/ai.js';
import { stripEcho, withContext } from '#lib/voice/context.js';
import { isoWeekday } from '#lib/chores/schedule.js';
import { aiAccess, aiText, askAi, type AiAccess } from '../ai/access.js';
import { applySuggestions, suggestMeals } from '../meal-suggest.js';
import { addIngredientsToList, listMeals } from '../meals.js';
import { spokenSuggestions } from '#lib/meal-suggest.js';
import { yesNo } from '#lib/voice/intents.js';
import { ageOn } from '#lib/greeting.js';
import {
	ASK_SYSTEM,
	TUTOR_SYSTEM,
	tutorPrompt,
	askPrompt,
	builtinJoke,
	cleanSpoken,
	JOKE_SYSTEM,
	jokePrompt,
	MAX_ANSWER,
	MAX_JOKE,
	MAX_STORY,
	STORY_SYSTEM,
	storyPrompt,
	type Listener
} from '#lib/voice/fun.js';
import { listTurns } from '../turns.js';
import { dosesToday, giveDose } from '../health.js';
import { addSymptom, spokenSummary, symptomLog } from '../symptoms.js';
import { formatTemperature } from '#lib/health.js';
import { addAbsenceDays, changeEscort, endAbsence, listAbsences } from '../escort.js';
import { whereIsText, type AbsenceReason } from '#lib/escort.js';
import { openJar } from '../jar.js';
import { jarSentence } from '#lib/motivation/jar.js';
import { turnSentence } from '#lib/motivation/turns.js';
import { recall, remember } from './memory.js';
import {
	departureBoards,
	escortLines,
	lessonsFor,
	medLines,
	missedItems,
	openDeadlines,
	weekDays,
	weekStart
} from './queries.js';
import { saveVoiceMessage } from '../together.js';
import { addVoiceEvent, eventClashes, requestEvent, type VoiceEvent } from '../event-requests.js';
import { fillPicnicCart, getPicnicAccount, picnicMatches, type PicnicPick } from '../picnic.js';
import { coverageAnswer } from '../delivery-plan.js';
import { basketView } from '../picnic-basket.js';
import { basketAnswer } from '#lib/picnic-basket.js';
import { setChecked } from '../shopping.js';
import { backToSchoolFor, listCabinet } from '../pharmacy.js';
import { cabinetAnswer, backAnswer } from '#lib/pharmacy.js';
import {
	deadlinesAnswer,
	departuresAnswer,
	escortAnswer,
	lastDoseAnswer,
	missedAnswer,
	scheduleAnswer,
	weekBrief,
	type WeekBand
} from '#lib/voice/answers.js';
import {
	dayWords,
	KIOSK_PAGES,
	parseUtterance,
	type KioskPage,
	type VoiceContext,
	type VoiceIntent
} from '#lib/voice/intents.js';
import {
	dateWords,
	durationWords,
	listJoin,
	pointsWords,
	sleepsUntil,
	speakable,
	timeWords
} from '#lib/voice/say.js';

/** Was das Tablet nach der nächsten Aufnahme mitschickt, wenn eine Rückfrage offen ist. */
export type VoicePending =
	| { need: 'speaker'; intent: VoiceIntent }
	| { need: 'command'; speakerId: string }
	/** Ja/Nein: Vorschläge eintragen bzw. Zutaten einkaufen (Einzelheiten merkt sich der Server) */
	| { need: 'confirm'; action: 'mealplan' | 'mealshop' | 'absence' | 'event' | 'picnic' | 'bill' }
	/** Schatzsuche läuft: der nächste Satz kann das Lösungswort sein */
	| { need: 'hunt' }
	/** Befehl aus dem Register wartet auf Angaben („Bis wann?“) */
	| {
			need: 'params';
			id: string;
			params: Record<string, string | number>;
			speakerId: string | null;
	  };

export type VoiceReply = {
	transcript: string;
	say: string;
	/** Anzeige statt `say` (Diktat: das Wort nur vorlesen, nicht zeigen) */
	show?: string;
	navigate?: KioskPage;
	/** Freier Pfad am Tablet (Routine: Checkliste unter /kiosk/shopping/…) */
	navigateTo?: string;
	/** Gleich weiter zuhören (ohne Aktivierungswort) und das hier mitschicken */
	pending?: VoicePending;
	/** Wurde der Satz verstanden? */
	understood: boolean;
	/** Kurz weiter zuhören, damit man nachfragen kann („und morgen?“) */
	followUp?: boolean;
	/** Nichts sagen und still schließen (Nachhören hat nur Geräusche aufgefangen) */
	silent?: boolean;
	/** Nachts: Antwort nur anzeigen, nicht vorlesen */
	quiet?: boolean;
	/** Timer am Tablet starten */
	timer?: { seconds: number; label: string; id?: string; endsAt?: number };
	/** Per Sprache gestoppte Timer (P10) */
	timerStop?: string[];
	/** Putz-Modus am Tablet */
	clean?: boolean;
	/** Diese Antwort hat etwas geändert: Knopf „Rückgängig“ auf der Antwort-Karte */
	undoId?: string;
	/** Wochenbriefing: ein Band mit allen Tagen auf der Antwort-Karte */
	week?: WeekBand;
};

type Ctx = {
	family: Family;
	today: string;
	members: Member[];
	board: BoardChore[];
	lists: { id: string; name: string }[];
	voice: VoiceContext;
	activeMember: Member | null;
	/** Wie die angemeldete Person am Tablet erkannt wurde (pin, face, …) */
	activeVia: string | null;
	/** Wer vor dem Tablet steht – für „Geheim vor …“ in Antworten */
	viewer: Viewer;
	/** An der Stimme erkannt (nur wenn eingelernt und sicher) */
	voiceSpeaker: Member | null;
	deviceId: string;
	/** Claude als Sprachverständnis, falls ein Schlüssel eingetragen ist */
	ai: AiAccess | null;
};

/** Wer woran glaubt (nur Kinder) – für Fragen und Geschichten */
function beliefsOf(ctx: Ctx): string | null {
	return beliefNote(
		ctx.members
			.filter((m) => m.role === 'child')
			.map((m) => ({ name: m.displayName, beliefs: m.beliefs }))
	);
}

export async function voiceContext(family: Family, device: Device): Promise<Ctx> {
	const today = todayFor(family);
	const [members, board, lists, countdowns, activeMember, ai, turns, meds, cabinet, petList] =
		await Promise.all([
			listFamilyMembers(family.id),
			choreBoard(family.id, today),
			listLists(family.id),
			listCountdowns(family.id).then((list) =>
				list.filter((c) => canSee(c, kioskViewer(device, family)))
			),
			getKioskMember(device),
			aiAccess(family),
			listTurns(family.id, today),
			dosesToday(family).then((d) => d.medications),
			listCabinet(family.id),
			listPetNames(family.id)
		]);
	return {
		family,
		today,
		members,
		board,
		lists,
		activeMember,
		activeVia: device.activeMemberVia ?? null,
		viewer: kioskViewer(device, family),
		voiceSpeaker: null,
		deviceId: device.id,
		ai,
		voice: {
			today,
			members: members.map((m) => ({ id: m.id, name: m.displayName, alias: m.callName })),
			chores: board.map((c) => ({ id: c.id, title: c.title })),
			lists: lists.map((l) => ({ id: l.id, name: l.name })),
			specials: countdowns.map((c) => ({ key: `countdown:${c.id}`, title: c.title })),
			turns: turns.map((t) => ({ id: t.id, title: t.title })),
			meds: [...new Set(meds.map((m) => m.name))].map((name) => ({ name })),
			cabinet: cabinet.map((c) => ({ name: c.name })),
			pets: petList,
			wakeWord: family.voiceWakeWord
		}
	};
}

/** Hinweis für Whisper: so schreibt es Namen und Aufgaben richtig. */
export function sttPrompt(ctx: Ctx): string {
	const names = ctx.members.map((m) => m.displayName);
	const chores = ctx.board.map((c) => c.title);
	return [
		names.length ? `Namen: ${names.join(', ')}.` : '',
		chores.length ? `Aufgaben: ${chores.join(', ')}.` : '',
		'Einkaufsliste, Essensplan, Kalender, Müll, Geburtstag.'
	]
		.filter(Boolean)
		.join(' ');
}

/** Namen und Aufgaben als Fachbegriffe für die Erkennung (ElevenLabs) */
export function sttTerms(ctx: Ctx): string[] {
	return [
		...ctx.members.map((m) => m.displayName),
		...ctx.board.map((c) => c.title),
		'Einkaufsliste',
		'Essensplan'
	];
}

/** Darf diese Person per Sprache (ohne PIN-Anmeldung) Aufgaben abhaken? */
export function mayActByVoice(
	member: Member,
	active: Member | null,
	recognized: Member | null = null,
	activeVia: string | null = null
): boolean {
	// Eltern nur mit dem Gesicht erkannt: zählt erst mit der eigenen Stimme (s. unten)
	if (active?.id === member.id && !(member.role === 'parent' && activeVia === 'face')) return true;
	// An der eigenen Stimme erkannt – zählt wie angemeldet
	if (recognized?.id === member.id) return true;
	if (member.voiceByName) return true;
	return member.role === 'child' && !member.pinHash;
}

function nameOf(ctx: Ctx, id: string | null | undefined) {
	return ctx.members.find((m) => m.id === id) ?? null;
}

/** Eine Änderung per Sprache festhalten (Protokoll, leises Echo an die Eltern) */
async function record(
	ctx: Ctx,
	who: Member | null,
	kind: string,
	summary: string,
	undo: ChangeUndo | null,
	after: string | null = null
) {
	const row = await logChange({
		familyId: ctx.family.id,
		member: who,
		deviceId: ctx.deviceId,
		channel: 'voice',
		how: voiceHow(who?.id ?? null, ctx.voiceSpeaker?.id ?? null, ctx.activeMember?.id ?? null),
		kind,
		summary,
		after,
		undo
	});
	return row.id;
}

/** Das verstehen die Regeln sicher – dafür muss niemand Claude fragen */
const PLAIN = new Set<VoiceIntent['kind']>([
	'pet.done',
	'pet.query',
	'escort.early',
	'course.query',
	'timer.query',
	'timer.stop',
	'cook.step',
	'cook.amount',
	'cook.approve',
	'cook.end',
	'meal.rate',
	'party.query',
	'birthday.scene',
	'voucher.query',
	'outing.pack',
	'drill.start',
	'drill.answer',
	'drill.self',
	'drill.hide',
	'drill.end',
	'homework',
	'schoolwork.query',
	'reading.start',
	'letter.search',
	'letter.scan',
	'exam.query',
	'schoolwork.done',
	'practice.start',
	'practice.stop',
	'practice.query',
	'size.set',
	'size.query',
	'prep.ask',
	'prep.read',
	'school.note',
	'school.read',
	'cabinet.query',
	'back.school',
	'hardDay',
	'arrived',
	'whereis',
	'company',
	'camera',
	'privacy',
	'speaker.fix',
	'advent',
	'hunt',
	'wichtel',
	'gifts.missing',
	'cancel',
	'thanks',
	'repeat',
	'greet',
	'time',
	'date',
	'timer',
	'clean',
	'ask',
	'joke',
	'story',
	'mealplan',
	'absence',
	'absence.end',
	'event.skip',
	'symptom',
	'symptom.history',
	'dose.give',
	'rule.add',
	'rules',
	'tally',
	'undo',
	'schedule',
	'departures',
	'escort.query',
	'escort.cant',
	'deadlines',
	'dose.last',
	'missed',
	'tell',
	'event.add',
	'picnic.fill',
	'picnic.cart',
	'picnic.enough',
	'week.brief',
	'expense.add',
	'budget.query',
	'bills.open',
	'bill.paid',
	'stock.add',
	'stock.query',
	'staple.level',
	'staple.count'
]);
/** Bei Besuch nicht laut: Punkte, Abwesenheiten, Strichliste, Geschenke und freie Fragen ans Familienwissen */
const COMPANY_QUIET = new Set<VoiceIntent['kind']>([
	'back.school',
	'points',
	'absence',
	'absence.end',
	'event.skip',
	'symptom',
	'symptom.history',
	'dose.give',
	'tally',
	'gifts.missing',
	'wichtel',
	'ask',
	'jar',
	'deadlines',
	'dose.last',
	'missed',
	'escort.cant',
	'tell',
	'picnic.fill',
	'picnic.cart',
	'picnic.enough',
	'expense.add',
	'budget.query',
	'bills.open',
	'bill.paid'
]);
/** Ohne „ich“ im Satz zählt trotzdem, wer am Tablet steht */
const ACTOR_INTENTS = new Set<VoiceIntent['kind']>([
	'tell',
	'event.add',
	'picnic.fill',
	'picnic.cart',
	'picnic.enough',
	'expense.add',
	'budget.query',
	'bills.open',
	'bill.paid',
	'stock.add',
	'staple.level',
	'staple.count'
]);
/** Danach ergibt Nachfragen keinen Sinn */
/** Gehen auch in der Sprachruhe: Abbrechen, Rückgängig, Wiederholen */
const QUIET_PASS = new Set<VoiceIntent['kind']>(['cancel', 'undo', 'repeat', 'unknown']);

const FINAL = new Set<VoiceIntent['kind']>([
	'cancel',
	'thanks',
	'unknown',
	'navigate',
	'timer',
	'clean',
	'story'
]);

async function understand(
	ctx: Ctx,
	transcript: string,
	turns: { user: string; assistant: string }[]
) {
	if (!ctx.ai) return null;
	const now = new Date();
	const prompt = aiPrompt(ctx.voice, transcript, turns, {
		weekday: isoWeekday(ctx.today),
		time: localTime(now, ctx.family.timezone),
		roles: Object.fromEntries(ctx.members.map((m) => [m.id, m.role]))
	});
	return toUnderstanding(await askAi(ctx.ai, prompt), ctx.voice);
}

export async function handleTranscript(
	ctx: Ctx,
	transcript: string,
	pending: VoicePending | null,
	opts: { followUp?: boolean; inRoutine?: boolean } = {}
): Promise<VoiceReply> {
	const reply = (say: string, extra: Partial<VoiceReply> = {}): VoiceReply => ({
		transcript,
		say: speakable(say),
		understood: true,
		...extra
	});
	const silent = (): VoiceReply => ({ transcript, say: '', understood: false, silent: true });
	// Beim Nachhören: den mitgehörten Rest der eigenen Antwort abschneiden
	if (opts.followUp) transcript = stripEcho(transcript, recall(ctx.deviceId)?.say);
	// Familien-Wörterbuch (P14): Dialekt und Familienwörter vor dem Verstehen übersetzen
	const dictionary = await familyDictionary(ctx.family.id);
	if (dictionary.length) transcript = applyDictionary(transcript, dictionary);

	if (!transcript.trim()) {
		if (opts.followUp) return silent();
		return reply('Ich habe dich leider nicht verstanden. Sag es bitte noch einmal.', {
			understood: false
		});
	}

	// Offene Ja/Nein-Rückfrage („Soll ich das eintragen?“)
	if (pending?.need === 'confirm') {
		const answer = yesNo(transcript);
		const done = await confirmReply(ctx, pending.action, answer, reply);
		if (done) {
			remember(ctx.deviceId, { user: transcript, assistant: done.say }, null);
			return done;
		}
		// Etwas ganz anderes gesagt: Rückfrage verfällt, der Satz zählt neu
		offers.delete(ctx.deviceId);
	}

	// Schatzsuche: das Lösungswort öffnet den nächsten Hinweis
	if (pending?.need === 'hunt') {
		const hunt = await activeHunt(ctx.family.id);
		const step = hunt?.steps[hunt.solved];
		if (step?.answer && huntAnswerMatches(transcript, step.answer)) {
			const turn = (await huntTurn(ctx.family.id, transcript))!;
			return reply(turn.say, turn.done ? {} : { pending: { need: 'hunt' } });
		}
	}

	// Befehl wartet auf Angaben: der Satz ergänzt sie („Bis wann?“ – „Freitag“)
	if (pending?.need === 'params') {
		const done = await commandAnswer(ctx, pending, transcript, reply);
		if (done) {
			remember(ctx.deviceId, { user: transcript, assistant: done.say }, null);
			return done;
		}
	}

	// Eigene Routinen: „Wir haben verschlafen!“ löst die Bausteine der Familie aus
	if (!opts.inRoutine && !pending) {
		const routine = matchRoutine(await listRoutines(ctx.family.id), transcript);
		if (routine) {
			const who = ctx.voiceSpeaker ?? ctx.activeMember;
			if (routine.parentsOnly && !parentActing(ctx, who)) {
				return reply(
					`„${routine.name}“ starten bitte Mama oder Papa – sag kurz deinen Namen oder melde dich an.`
				);
			}
			const done = await runRoutine(ctx, routine, who, (text) =>
				handleTranscript(ctx, text, null, { inRoutine: true })
			);
			remember(ctx.deviceId, { user: transcript, assistant: done.say }, null);
			return reply(done.say, {
				navigate: done.navigate,
				navigateTo: done.navigateTo,
				timer: done.timer
			});
		}
	}

	const memory = recall(ctx.deviceId);
	const rules = parseUtterance(transcript, ctx.voice);
	// Übe-Modus (P21c): solange ein Kind übt, hört das Tablet nur auf „fertig mit üben“
	if (rules.intent.kind !== 'practice.stop' && (await practicingNow(ctx.family.id)).length) {
		return silent();
	}
	let parsed = withContext(rules, transcript, memory, ctx.voice);
	const fromContext = parsed !== rules;

	// Nichts erkannt (oder nur eine Abfrage): das Befehlsregister mit den Wörtern der Familie.
	// Eine Abfrage („Fristen?“) weicht einer Aktion mit vollem Auslöser („Neue Frist: …“).
	const weak = parsed.intent.kind === 'unknown' || QUERY_KINDS.has(parsed.intent.kind);
	if (!fromContext && pending?.need !== 'speaker') {
		const settings = await commandSettings(ctx.family.id);
		const match = matchCommand(tokenize(transcript), matchOptions(ctx, settings));
		const def = match ? commandById(match.id) : null;
		const action = match && !def?.page && match.id !== 'commands.help';
		// Eindeutige Register-Sätze („Was fehlt für die Steuer?“) gehen auch festen Regeln vor
		const strong = !!(match && def?.strong && match.score >= 2);
		if (
			match &&
			(strong || (weak && (parsed.intent.kind === 'unknown' || (action && match.score >= 2))))
		) {
			const speaker =
				nameOf(ctx, parsed.speakerId) ??
				ctx.voiceSpeaker ??
				nameOf(ctx, memory?.speakerId) ??
				ctx.activeMember;
			const done = await runCommand(ctx, match, commandTools(ctx, speaker, reply));
			remember(ctx.deviceId, { user: transcript, assistant: done.say }, null);
			return done;
		}
	}

	// Freie Sätze: Claude fragen (nicht für Namen auf Rückfrage und Eindeutiges)
	if (ctx.ai && pending?.need !== 'speaker' && !fromContext && !PLAIN.has(parsed.intent.kind)) {
		const ai = await understand(ctx, transcript, memory?.turns ?? []);
		if (ai) {
			parsed = {
				...parsed,
				intent:
					ai.intent.kind === 'ask' && !ai.intent.question
						? { kind: 'ask', question: transcript.trim().slice(0, 300) }
						: ai.intent,
				speakerId: ai.speakerId ?? parsed.speakerId,
				mentionedIds: [...new Set([...ai.mentionedIds, ...parsed.mentionedIds])]
			};
		}
	}

	let intent = parsed.intent;
	let speaker = nameOf(ctx, parsed.speakerId);
	// Beim Kochen heißt „zurück“ allein: einen Schritt zurück (sonst Rückgängig)
	if (
		intent.kind === 'undo' &&
		/^zur(ü|ue)ck\W*$/i.test(transcript.trim()) &&
		(await getCook(ctx.deviceId))
	) {
		intent = { kind: 'cook.step', delta: -1 };
	}

	// Schatzsuche: falsches Wort – Hinweis nochmal, weiter zuhören
	if (pending?.need === 'hunt' && intent.kind === 'unknown') {
		const turn = await huntTurn(ctx.family.id, transcript);
		if (turn && !turn.done) return reply(turn.say, { pending: { need: 'hunt' } });
	}

	if (pending?.need === 'speaker') {
		const named = speaker ?? nameOf(ctx, parsed.mentionedIds[0]);
		if (named && (intent.kind === 'greet' || intent.kind === 'unknown')) {
			intent = pending.intent;
			speaker = named;
		} else if (intent.kind === 'unknown') {
			return reply('Ich kenne den Namen leider nicht. Versuch es bitte noch einmal von vorn.', {
				understood: false
			});
		}
	} else if (pending?.need === 'command') {
		speaker ??= nameOf(ctx, pending.speakerId);
	}

	// An der Stimme erkannt: gilt für „ich“ und Sätze ohne andere Namen
	// („Lina hat Zähne geputzt“ von Mama meint weiter Lina)
	if (!speaker && ctx.voiceSpeaker && (parsed.firstPerson || parsed.mentionedIds.length === 0)) {
		speaker = ctx.voiceSpeaker;
	}

	// „ich“ ohne Namen: wer sich im Gespräch genannt hat, sonst wer am Tablet angemeldet ist
	// Abhaken nur mit Namen im Satz – sonst bekommt vielleicht das falsche Kind die Punkte.
	if (!speaker && parsed.firstPerson) {
		const remembered = intent.kind === 'chores.done' ? null : nameOf(ctx, memory?.speakerId);
		speaker = remembered ?? ctx.activeMember;
	}
	// Aufträge („Trag … ein“, „Sag Papa …“, „Füll den Picnic-Korb“) kommen von der Person davor
	if (!speaker && ACTOR_INTENTS.has(intent.kind)) {
		speaker = ctx.activeMember ?? nameOf(ctx, memory?.speakerId);
	}

	// Im Nachhören zählt nur, was eindeutig ans Tablet ging
	if (opts.followUp && intent.kind === 'unknown') return silent();

	const result =
		intent.kind === 'repeat'
			? memory?.say
				? reply(memory.say)
				: reply('Ich habe gerade noch nichts gesagt.')
			: await runIntent(ctx, intent, speaker, parsed.mentionedIds, reply);

	if (opts.followUp && !result.understood) return silent();

	const keep = result.understood && !FINAL.has(intent.kind) && intent.kind !== 'repeat';
	if (intent.kind !== 'repeat') {
		remember(
			ctx.deviceId,
			{ user: transcript, assistant: result.say },
			keep ? { last: intent, speakerId: speaker?.id ?? null } : null
		);
	}
	result.followUp =
		ctx.family.voiceFollowUp && result.understood && !result.pending && !FINAL.has(intent.kind);
	return result;
}

async function runIntent(
	ctx: Ctx,
	intent: VoiceIntent,
	speaker: Member | null,
	mentionedIds: string[],
	reply: (say: string, extra?: Partial<VoiceReply>) => VoiceReply
): Promise<VoiceReply> {
	const { family, today } = ctx;
	const askSpeaker = () =>
		reply('Wer bist du? Sag bitte deinen Namen.', { pending: { need: 'speaker', intent } });

	// Besuch oder Party: nichts Persönliches laut sagen (Punkte, Abwesenheiten, Strichliste, Wissen)
	const company = ctx.viewer.kind === 'kiosk' && ctx.viewer.strangers;
	if (company && COMPANY_QUIET.has(intent.kind)) {
		return reply('Gerade ist Besuch da – das sage ich lieber später oder in der App.');
	}

	// Kinder-Sprachruhe (P12): ab der Schlafenszeit eine Geschichte, sonst „Psst“
	if (!QUIET_PASS.has(intent.kind)) {
		const quiet = await kidsQuietCheck(
			family,
			speaker ?? ctx.activeMember ?? null,
			intent.kind === 'story' ? 'story' : 'other'
		);
		if (!quiet.allowed) {
			return reply(
				quiet.reason === 'storyDone'
					? 'Eine Geschichte gab es heute schon. Jetzt wird geschlafen – gute Nacht!'
					: QUIET_REPLY
			);
		}
	}

	switch (intent.kind) {
		case 'help': {
			const child = ctx.members.find((m) => m.role === 'child')?.displayName ?? 'Emma';
			if (ctx.ai)
				return reply(
					`Sprich einfach ganz normal mit mir. Frag zum Beispiel, ob du morgen eine Jacke brauchst, ` +
						`was es heute Abend gibt oder wann der Müll kommt. Sag mir, wenn etwas alle ist, ` +
						`oder: Ich bin ${child} und habe mein Zimmer aufgeräumt. Du kannst mich auch ` +
						`Sachen fragen wie: Warum ist der Himmel blau? Oder sag: Erzähl mir einen Witz, ` +
						`oder: Erzähl mir eine Gute-Nacht-Geschichte über einen Drachen. ` +
						`Und wenn ihr nicht wisst, was ihr kochen sollt: Was sollen wir diese Woche kochen?`
				);
			return reply(
				`Du kannst mich zum Beispiel fragen: Was gibt es heute zu essen? Wann kommt der Müll? ` +
					`Wie oft muss ich noch schlafen bis Weihnachten? Oder sag: Ich bin ${child}, ich habe Zähne geputzt. ` +
					`Oder: Schreib Milch auf die Einkaufsliste. Oder: Was sollen wir diese Woche kochen?`
			);
		}
		case 'cancel':
			return reply('Okay.');
		case 'repeat':
			return reply('Ich habe gerade noch nichts gesagt.');
		case 'thanks':
			return reply('Gern geschehen!');
		case 'greet':
			if (!speaker) return reply('Hallo! Was möchtest du?');
			return reply(`Hallo ${speaker.displayName}! Was möchtest du?`, {
				pending: { need: 'command', speakerId: speaker.id }
			});
		case 'navigate':
			return reply(`Ich zeige dir ${KIOSK_PAGES[intent.page]}.`, { navigate: intent.page });

		case 'timer': {
			const span = durationWords(intent.seconds);
			const what = intent.label ? `${span} ${intent.label}` : `Der Timer läuft: ${span}`;
			// Endzeit auf dem Server: überlebt Neuladen, und fällt das Tablet aus, klingelt das Handy
			const timer = await startTimer(family.id, ctx.deviceId, intent.seconds, intent.label);
			return reply(`Okay! ${what}. Los geht's!`, { timer });
		}
		case 'cook.step':
			if (await getDrill(ctx.deviceId)) {
				return reply(
					...(await drillShown(
						ctx.deviceId,
						await stepDrill(family.id, ctx.deviceId, intent.delta)
					))
				);
			}
			return reply(await moveCook(family.id, ctx.deviceId, intent.delta));
		case 'letter.scan':
			return reply(
				'Gern! Leg den Brief flach hin und tippe auf „Brief fotografieren“. Die Eltern prüfen die Vorschläge danach in der App.',
				{ navigate: '/kiosk/brief' }
			);
		case 'letter.search': {
			// Am Tablet hört jeder mit: Vertrauliches nie, und nur als Eltern Genaueres
			const found = (await listScans(family.id, intent.query)).filter((x) => !x.sensitive);
			const hit = found[0];
			if (!hit) {
				return reply(
					intent.query
						? `Zu „${intent.query}“ habe ich in den Briefen dieses Schuljahres nichts gefunden.`
						: 'Ich habe noch keinen Elternbrief gelesen. Fotografiere einen unter Schule → Elternbrief.'
				);
			}
			const day = new Intl.DateTimeFormat('de-DE', {
				day: 'numeric',
				month: 'long',
				timeZone: family.timezone
			}).format(hit.createdAt);
			const open =
				hit.status === 'done' ? '' : ' Die Vorschläge daraus sind noch nicht übernommen.';
			return reply(`Im Brief „${hit.title}“ vom ${day}: ${hit.summary}${open}`);
		}
		case 'reading.start':
			return reply(
				'Super, ich höre dir gern zu! Fotografiere zuerst die Buchseite, dann tippst du auf „Ich lese vor“.',
				{ navigate: '/kiosk/lesen' }
			);
		case 'schoolwork.query':
		case 'exam.query': {
			const kids = schoolKids(ctx, intent.memberId, speaker);
			if (!kids.length) return reply('Hier ist noch kein Kind angelegt.');
			const speech = intent.kind === 'exam.query' ? examSpeech : homeworkSpeech;
			const parts = await Promise.all(
				kids.map(async (k) =>
					speech(k.displayName, (await listSchoolWork(family.id, k.id)).map(asWork), ctx.today)
				)
			);
			return reply(parts.join(' '), { navigate: '/kiosk/ueben' });
		}
		case 'schoolwork.done': {
			const kids = schoolKids(ctx, intent.memberId, speaker);
			if (kids.length !== 1) {
				return reply(
					`Wer hat sie gemacht? Sag zum Beispiel: „${ctx.members.find((m) => m.role === 'child')?.displayName ?? 'Ben'}, ${intent.subject}-Hausaufgabe fertig“.`
				);
			}
			return reply(await finishHomeworkBySubject(family, kids[0].id, intent.subject));
		}
		case 'drill.start': {
			const child = (m: Member | null | undefined) => (m?.role === 'child' ? m.id : null);
			const who = intent.memberId ?? child(speaker) ?? child(ctx.activeMember) ?? null;
			const set = await drillFor(family.id, who, intent.mode);
			if (!set) {
				return reply(
					`Dafür gibt es noch keine Liste. Leg sie in der App unter Mehr → Lernen an – oder wähl hier eine aus.`,
					{ navigate: '/kiosk/ueben' }
				);
			}
			const [say, extra] = await drillShown(
				ctx.deviceId,
				await startDrill(family.id, ctx.deviceId, set.id, intent.mode)
			);
			return reply(say, { ...extra, navigate: '/kiosk/ueben' });
		}
		case 'drill.answer':
			return reply(await answerDrill(family.id, ctx.deviceId, intent.value));
		case 'drill.self':
			return reply(await selfCheckDrill(family.id, ctx.deviceId, intent.ok));
		case 'drill.hide':
			return reply(await hideDrill(family.id, ctx.deviceId, intent.hidden));
		case 'drill.end':
			await endDrill(family.id, ctx.deviceId);
			return reply('Gut gemacht! Üben beendet.');
		case 'homework': {
			if (!ctx.ai) {
				return reply(
					'Beim Erklären helfe ich nur mit KI. Eure Eltern können sie in der App einschalten.'
				);
			}
			const raw = await aiText(
				ctx.ai,
				TUTOR_SYSTEM,
				tutorPrompt(intent.question, listenerOf(ctx, speaker))
			);
			const answer = raw ? cleanSpoken(raw, MAX_ANSWER) : null;
			// „Themen, die … beschäftigen“: nur wenn die Eltern es für dieses Kind eingeschaltet haben
			if (answer) {
				await rememberQuestion(speaker ?? ctx.activeMember, intent.question).catch((e: unknown) => {
					console.error('Frage merken', e);
				});
			}
			return answer
				? reply(answer)
				: reply('Das kann ich gerade nicht erklären. Frag doch mal deine Eltern!', {
						understood: false
					});
		}
		case 'cook.amount':
			return reply(await cookAmount(ctx.deviceId, intent.item));
		case 'cook.approve':
			return reply(
				await approveCook(
					family.id,
					ctx.deviceId,
					speaker ?? ctx.voiceSpeaker ?? ctx.activeMember ?? null
				)
			);
		case 'party.query':
			return reply(await partyVoice(family));
		case 'birthday.scene': {
			const people = await birthdayScene(family, ctx.today);
			return reply(
				sceneSpeech(
					people.map((p) => ({ name: p.name, age: p.age, greetings: p.greetings.length }))
				),
				people.length ? { navigate: '/kiosk/geburtstag' } : {}
			);
		}
		case 'voucher.query':
			return reply(await voucherVoice(family));
		case 'outing.pack':
			return reply(await outingPackVoice(family, ctx.today));
		case 'meal.rate': {
			const who = speaker ?? ctx.voiceSpeaker ?? ctx.activeMember ?? null;
			if (!who) return askSpeaker();
			return reply(await rateByVoice(family, who, intent.rating));
		}
		case 'cook.end':
			await endCook(family.id, ctx.deviceId);
			return reply('Kochen beendet. Guten Appetit!');
		case 'timer.query': {
			const timers = await runningTimers(ctx.deviceId);
			return reply(timerQueryText(timers, intent.label, Date.now()));
		}
		case 'timer.stop': {
			const timers = await runningTimers(ctx.deviceId);
			if (!timers.length) return reply('Gerade läuft kein Timer.');
			const hits = matchTimers(timers, intent.label);
			if (!hits.length) return reply(timerQueryText(timers, intent.label, Date.now()));
			if (!intent.label && hits.length > 1) {
				return reply(
					`Welchen? Es laufen: ${hits.map((t) => t.label || 'Timer').join(', ')}. Sag zum Beispiel: Stopp den ${hits[0].label || 'ersten'}-Timer.`
				);
			}
			await stopTimers(
				ctx.deviceId,
				hits.map((t) => t.id)
			);
			const names = hits.map((t) => t.label).filter(Boolean);
			return reply(names.length ? `Timer ${names.join(' und ')} gestoppt.` : 'Timer gestoppt.', {
				timerStop: hits.map((t) => t.id)
			});
		}
		case 'clean':
			return reply('Putz-Modus: Eine Minute lang darfst du abwischen.', { clean: true });
		case 'time':
			return reply(`Es ist ${timeWords(localTime(new Date(), family.timezone))}.`);
		case 'date': {
			const text = new Intl.DateTimeFormat('de-DE', {
				timeZone: family.timezone,
				weekday: 'long',
				day: 'numeric',
				month: 'long'
			}).format(new Date());
			const [weekday, rest] = text.split(', ');
			return reply(`Heute ist ${weekday}, der ${rest}.`);
		}

		case 'weather':
			return reply(await weatherText(family, intent.day));
		case 'weather.when':
		case 'weather.rain':
		case 'weather.dry':
		case 'weather.storm':
			return reply(await hourlyText(family, intent));

		case 'meal':
			return reply(await mealText(ctx, intent.day, intent.slot));

		case 'mealplan':
			return mealPlanReply(ctx, intent.day, speaker, reply);

		case 'agenda': {
			const date = addDays(today, intent.day);
			const events = await eventsForDays(family, date, 1, ctx.viewer);
			const when = dayWords(intent.day, today);
			const When = when.charAt(0).toUpperCase() + when.slice(1);
			if (events.length === 0) return reply(`${When} steht nichts im Kalender.`);
			const parts = events
				.slice(0, 5)
				.map((e) =>
					e.allDay
						? `den ganzen Tag ${e.title}`
						: `um ${timeWords(localTime(e.startAt, family.timezone))} ${e.title}`
				);
			const more = events.length > 5 ? ` Und ${events.length - 5} weitere Termine.` : '';
			return reply(`${When}: ${listJoin(parts)}.${more}`);
		}

		case 'waste':
			return reply(await wasteText(ctx, intent.type));

		case 'countdown':
			return countdownReply(ctx, intent, speaker, reply, askSpeaker);

		case 'points': {
			const points = await balances(family.id);
			if (speaker) {
				return reply(`${speaker.displayName}, du hast ${pointsWords(points[speaker.id] ?? 0)}.`);
			}
			const named = ctx.members
				.filter((m) => points[m.id] !== undefined)
				.map((m) => `${m.displayName} hat ${pointsWords(points[m.id])}`);
			return reply(named.length ? `${listJoin(named)}.` : 'Noch hat niemand Punkte gesammelt.');
		}

		case 'turn': {
			const turns = await listTurns(family.id, ctx.today);
			const name = (id: string | null) => ctx.members.find((m) => m.id === id)?.displayName ?? null;
			const say = (t: (typeof turns)[number]) => {
				const s = turnSentence(t.title, name(t.current) ?? 'niemand', name(t.next));
				const away = t.skipped.map(name).filter(Boolean);
				return away.length ? `${s} ${listJoin(away as string[])} fehlt heute.` : s;
			};
			const picked = turns.find((t) => t.id === intent.turnId);
			if (picked) return reply(say(picked));
			if (turns.length === 0)
				return reply(
					'Es gibt noch keine Reihenfolge. Die Eltern können sie in der App unter „Wer ist dran?“ anlegen.'
				);
			return reply(turns.slice(0, 3).map(say).join(' '));
		}

		case 'jar': {
			const jar = await openJar(family.id);
			return reply(
				jar
					? jarSentence(jar)
					: 'Gerade steht kein Familien-Glas. Die Eltern können eins bei den Belohnungen aufstellen.'
			);
		}

		case 'chores.list':
			return reply(choreListText(ctx, speaker));

		case 'chores.done': {
			const doer = speaker ?? nameOf(ctx, mentionedIds[0]) ?? ctx.activeMember;
			const open = ctx.board.filter((c) =>
				c.slots.some((s) => !s.done && (!doer || s.memberId === null || s.memberId === doer.id))
			);
			if (intent.choreIds.length === 0) {
				return reply(
					open.length
						? `Welche Aufgabe meinst du? Heute gibt es noch: ${listJoin(open.slice(0, 5).map((c) => c.title))}.`
						: 'Ich habe keine passende Aufgabe gefunden.',
					{ understood: false }
				);
			}
			const candidates = ctx.board.filter((c) => intent.choreIds.includes(c.id));
			if (candidates.length > 1) {
				return reply(
					`Meinst du ${listJoin(
						candidates.map((c) => c.title),
						'oder'
					)}?`,
					{
						understood: false
					}
				);
			}
			if (!doer) return askSpeaker();
			const chore = candidates[0];
			if (!chore) return reply('Die Aufgabe gibt es heute nicht.', { understood: false });
			if (!mayActByVoice(doer, ctx.activeMember, ctx.voiceSpeaker, ctx.activeVia)) {
				return reply(
					`${doer.displayName}, dafür musst du dich bitte erst unten auf deinem Bild anmelden.`
				);
			}
			try {
				const result = await completeChore({
					familyId: family.id,
					choreId: chore.id,
					actor: doer,
					date: today
				});
				const points = result.pending
					? ` Mama oder Papa schauen kurz drauf, dann gibt es ${pointsWords(result.points)}.`
					: result.points > 0
						? ` Dafür bekommst du ${pointsWords(result.points)}.`
						: '';
				const bloom = result.bloomed
					? ' Und deine Pflanze im Garten blüht jetzt – das ist richtig Gewohnheit geworden!'
					: '';
				const jar = result.jarFull ? ' Das Familien-Glas ist voll!' : '';
				const undoId = await record(ctx, doer, 'chores', `${chore.title} abgehakt`, {
					type: 'chore.undo',
					completionId: result.completionId,
					choreId: chore.id,
					day: today
				});
				const times =
					chore.repeatable && result.times > 1 ? ` Das war heute das ${result.times}. Mal.` : '';
				return reply(
					`Super, ${doer.displayName}! ${chore.title} ist abgehakt.${times}${points}${bloom}${jar}`,
					{ undoId }
				);
			} catch (e) {
				if (e instanceof FormError) {
					const msg = e.message === 'Schon erledigt.' ? 'Das ist heute schon erledigt.' : e.message;
					return reply(`${doer.displayName}, ${msg.charAt(0).toLowerCase()}${msg.slice(1)}`);
				}
				throw e;
			}
		}

		case 'shopping.add': {
			const list = ctx.lists.find((l) => l.id === intent.listId) ?? ctx.lists[0];
			if (!list) return reply('Es gibt noch keine Einkaufsliste.');
			const added: string[] = [];
			const addedIds: string[] = [];
			const already: string[] = [];
			for (const input of intent.items.slice(0, 5)) {
				try {
					const { item, merged } = await addItem({
						familyId: family.id,
						listId: list.id,
						input,
						memberId: speaker?.id ?? ctx.activeMember?.id ?? null
					});
					(merged ? already : added).push(item.name);
					if (!merged) addedIds.push(item.id);
				} catch (e) {
					if (!(e instanceof FormError)) throw e;
				}
			}
			const parts: string[] = [];
			if (added.length)
				parts.push(
					`${listJoin(added)} ${added.length === 1 ? 'steht' : 'stehen'} jetzt auf der Liste ${list.name}.`
				);
			if (already.length)
				parts.push(
					`${listJoin(already)} ${already.length === 1 ? 'stand' : 'standen'} schon drauf.`
				);
			// „Mehl ist alle“: der Grundvorrat weiß es dann auch
			await staplesOnList(family.id, [...added, ...already]).catch(() => null);
			const who = speaker ?? ctx.activeMember;
			const undoId = addedIds.length
				? await record(
						ctx,
						who,
						'shopping',
						`${listJoin(added)} auf die Liste ${list.name}`,
						{ type: 'shopping.remove', itemIds: addedIds },
						added.join(', ')
					)
				: undefined;
			return reply(parts.length ? `Okay. ${parts.join(' ')}` : 'Das konnte ich nicht eintragen.', {
				...(undoId ? { undoId } : {})
			});
		}

		case 'shopping.read': {
			const list = ctx.lists.find((l) => l.id === intent.listId) ?? ctx.lists[0];
			if (!list) return reply('Es gibt noch keine Einkaufsliste.');
			const open = (await listItems(family.id, list.id)).filter(
				(i) => !i.checked && canSee(i, ctx.viewer)
			);
			if (open.length === 0) return reply(`Auf der Liste ${list.name} steht gerade nichts.`);
			const names = open.slice(0, 6).map((i) => (i.quantity ? `${i.quantity} ${i.name}` : i.name));
			const more = open.length > 6 ? ` und ${open.length - 6} weitere Sachen` : '';
			return reply(
				`Auf der Liste ${list.name} ${open.length === 1 ? 'steht' : 'stehen'}: ${listJoin(names)}${more}.`
			);
		}

		case 'ask': {
			if (!ctx.ai) {
				return reply(
					'Solche Fragen kann ich nur mit KI beantworten. Eure Eltern können sie in der App einschalten.'
				);
			}
			const who = speaker ?? ctx.activeMember;
			const facts = await familyKnowledge(
				family,
				ctx.members,
				ctx.board,
				ctx.today,
				who,
				intent.question
			).catch((e: unknown) => {
				console.error('Familienwissen', e);
				return '';
			});
			const raw = await aiText(
				ctx.ai,
				ASK_SYSTEM,
				askPrompt(intent.question, listenerOf(ctx, speaker), facts, beliefsOf(ctx))
			);
			const answer = raw ? cleanSpoken(raw, MAX_ANSWER) : null;
			// „Themen, die … beschäftigen“: nur wenn die Eltern es für dieses Kind eingeschaltet haben
			if (answer) {
				await rememberQuestion(who, intent.question).catch((e: unknown) => {
					console.error('Frage merken', e);
				});
			}
			return answer
				? reply(answer)
				: reply('Darauf weiß ich gerade keine Antwort. Frag doch mal deine Eltern!', {
						understood: false
					});
		}

		case 'hardDay': {
			if (!speaker) return askSpeaker();
			await setHardDay(family, speaker, true);
			const trusted = trustedPeople(ctx.members, speaker.id);
			return reply(hardDayReply(speaker.displayName, trusted, speaker.role === 'child'));
		}

		case 'arrived': {
			if (!speaker) return askSpeaker();
			if (speaker.role !== 'child') return reply(`Willkommen zu Hause, ${speaker.displayName}!`);
			const facts = await greetingFacts(family, speaker);
			await arrivedHome(family, speaker);
			return reply(aloneGreeting(facts));
		}

		case 'milestones.month': {
			const id = intent.memberId ?? (ctx.activeMember ?? ctx.voiceSpeaker)?.id ?? null;
			const who = id ? ctx.members.find((m) => m.id === id) : null;
			if (!who) return reply('Wessen Monat? Sag zum Beispiel: Was hat Leo diesen Monat geschafft?');
			const month = intent.last
				? addMonths(`${ctx.today.slice(0, 7)}-01`, -1).slice(0, 7)
				: ctx.today.slice(0, 7);
			return reply((await monthFacts(family.id, who, month)).text);
		}
		case 'sleepWhere': {
			const stays = await listStays(family.id, ctx.today);
			const stay = findStay(stays, intent.name, ctx.today);
			if (!stay) return reply('Dazu steht nichts im Übernachtungsplan.');
			const bed = stay.bedId ? (await listBeds(family.id)).find((b) => b.id === stay.bedId) : null;
			const n = nights(stay).length;
			const span = `vom ${dateWords(stay.arrive)} bis ${dateWords(stay.depart)}, ${n === 1 ? 'eine Nacht' : `${n} Nächte`}`;
			return reply(
				bed
					? `${stay.guest} schläft ${span}, im Schlafplatz „${bed.name}“.`
					: `${stay.guest} kommt ${span} – ein Schlafplatz ist noch nicht festgelegt.`
			);
		}
		case 'boredom': {
			return reply(await drawIdea(family, ctx.activeMember ?? ctx.voiceSpeaker, ctx.today));
		}
		case 'joke': {
			const recent = recentJokes(family.id);
			const flops = await dislikedAnswers(family.id);
			let joke: string | null = null;
			if (ctx.ai) {
				const raw = await aiText(
					ctx.ai,
					JOKE_SYSTEM,
					jokePrompt(listenerOf(ctx, speaker), recent, flops)
				);
				joke = raw ? cleanSpoken(raw, MAX_JOKE) : null;
			}
			joke ??= builtinJoke(recent, Math.random, flops);
			rememberJoke(family.id, joke);
			return reply(joke);
		}

		case 'story': {
			if (!ctx.ai) {
				return reply(
					'Geschichten ausdenken kann ich nur mit KI. Eure Eltern können sie in der App einschalten. Aber einen Witz kann ich dir erzählen!'
				);
			}
			const raw = await aiText(
				ctx.ai,
				STORY_SYSTEM,
				storyPrompt(listenerOf(ctx, speaker), intent.topic, beliefsOf(ctx)),
				{ long: true }
			);
			const story = raw ? cleanSpoken(raw, MAX_STORY) : null;
			return story
				? reply(story)
				: reply('Mir fällt gerade keine Geschichte ein. Versuch es gleich noch einmal.', {
						understood: false
					});
		}

		case 'absence':
		case 'absence.end':
			return absenceReply(ctx, intent, speaker, mentionedIds, reply);

		case 'event.skip':
			return eventSkipReply(ctx, intent, speaker, mentionedIds, reply);

		case 'time.exception':
			return timeExceptionReply(ctx, intent, speaker, mentionedIds, reply);

		case 'pack.query':
			return packReply(ctx, intent, speaker, mentionedIds, reply);

		case 'symptom':
		case 'symptom.history':
		case 'dose.give':
			return healthReply(ctx, intent, speaker, mentionedIds, reply);

		case 'rule.add': {
			// „Neue Regel …“ hat kein „ich“ – es zählt, wer am Tablet ist
			speaker ??= ctx.voiceSpeaker ?? ctx.activeMember;
			if (!speaker) return askSpeaker();
			const topic = guessTopic(intent.text) ?? 'sonstiges';
			const named = mentionedIds.filter((id) =>
				ctx.members.some((m) => m.id === id && m.role === 'child')
			);
			const { rule, conflicts } = await addRule(
				family.id,
				speaker,
				{ topic, text: intent.text, memberIds: named, validFrom: null, reviewOn: null },
				{ byVoice: true }
			);
			const undoId = await record(ctx, speaker, 'rules', `Regel vorgeschlagen: ${rule.text}`, {
				type: 'rule.drop',
				ruleId: rule.id
			});
			if (speaker.role !== 'parent') {
				return reply('Dein Vorschlag ist notiert. Mama und Papa schauen ihn sich an.', {
					undoId
				});
			}
			return reply(
				conflicts.length
					? `Notiert. Das widerspricht vielleicht der Regel: ${conflicts[0].text}. Ich frage nach, bevor sie gilt.`
					: 'Notiert. Sie gilt, sobald jemand am Handy mit Daumen hoch bestätigt.',
				{ undoId }
			);
		}

		case 'advent': {
			const day = adventDay(ctx.today);
			if (!day) {
				return reply(
					ctx.today.slice(5, 7) === '12'
						? 'Der Adventskalender ist für dieses Jahr vorbei.'
						: 'Der Adventskalender geht erst am 1. Dezember los.'
				);
			}
			const kid = ctx.activeMember ?? ctx.voiceSpeaker;
			if (!kid) return reply('Wessen Türchen? Melde dich bitte erst an.');
			const text = await openAdventDoor(family.id, kid.id, Number(ctx.today.slice(0, 4)), day);
			return text
				? reply(`Türchen ${day} für ${kid.displayName}: ${text}`)
				: reply(`Hinter Türchen ${day} ist für dich heute nichts – frag mal deine Eltern!`);
		}
		case 'hunt': {
			const turn = await huntTurn(family.id, null);
			if (!turn) return reply('Gerade läuft keine Schatzsuche.');
			return reply(turn.say, turn.done ? {} : { pending: { need: 'hunt' } });
		}
		case 'wichtel': {
			// Nur angemeldet: das Los ist geheim
			const me = ctx.activeMember;
			if (!me) return reply('Dein Los ist geheim – melde dich bitte erst an.');
			const round = await latestWichtel(family.id);
			const to = round ? nameOf(ctx, round.pairs[me.id]) : null;
			if (!to) return reply('Du machst beim Wichteln gerade nicht mit.');
			return reply(`Psst, ${me.displayName}: Du beschenkst ${to.displayName}.`);
		}
		case 'whereis': {
			const away = await listAbsences(family.id, today, today);
			const parents = ctx.members.filter((m) => m.role === 'parent');
			let target = intent.memberId
				? (ctx.members.find((m) => m.id === intent.memberId) ?? null)
				: null;
			if (!target && intent.word) {
				const word = intent.word;
				const named = parents.filter((p) => p.displayName.toLowerCase().includes(word));
				const gone = parents.filter((p) => away.some((a) => a.memberId === p.id));
				target = named.length === 1 ? named[0] : gone.length === 1 ? gone[0] : null;
			}
			const spoken = intent.word
				? intent.word === 'mama'
					? 'Mama'
					: 'Papa'
				: (target?.displayName ?? '');
			if (!target) {
				return reply(
					`Heute ist niemand als unterwegs eingetragen${spoken ? ` – ${spoken} ist bestimmt bald da` : ''}.`
				);
			}
			const absence = away.find((a) => a.memberId === target.id) ?? null;
			return reply(
				whereIsText(spoken, absence, today) ??
					`${spoken} ist heute nicht als unterwegs eingetragen.`
			);
		}
		case 'gifts.missing': {
			const parent = ctx.voiceSpeaker?.role === 'parent' ? ctx.voiceSpeaker : ctx.activeMember;
			if (!parent || !mayActByVoice(parent, ctx.activeMember, ctx.voiceSpeaker, ctx.activeVia)) {
				return reply('Das verrate ich nur angemeldeten Eltern.');
			}
			if (parent.role !== 'parent') {
				return reply('Das verrate ich nur angemeldeten Eltern.');
			}
			const people = ctx.members;
			const gifts = await listGifts(family.id);
			return reply(
				giftsMissingText(
					gifts.map((g) => ({
						for: people.find((p) => p.id === g.forMemberId)?.displayName ?? g.forName ?? '?',
						title: g.title,
						status: g.status
					}))
				)
			);
		}
		case 'rules': {
			const all = (await listRules(family.id)).filter(
				(r) => r.status === 'active' && (!r.validFrom || r.validFrom <= today)
			);
			const pick = intent.topic ? all.filter((r) => r.topic === intent.topic) : all;
			if (pick.length === 0) {
				return reply(
					intent.topic
						? `Zum Thema ${topicLabel(intent.topic)} steht im Regelbuch nichts.`
						: 'Im Regelbuch steht noch nichts. Mama und Papa können Regeln in der App aufschreiben.'
				);
			}
			const said = pick.slice(0, 5).map((r) => {
				const author = ctx.members.find((m) => m.id === r.authorId)?.displayName;
				return `${topicLabel(r.topic)}: ${r.text.replace(/[.!\s]+$/, '')}${author ? `, sagt ${author}` : ''}.`;
			});
			const more = pick.length > 5 ? ` Und ${pick.length - 5} weitere in der App.` : '';
			return reply(`${said.join(' ')}${more}`);
		}

		case 'tally': {
			const child = ctx.members.find((m) => m.id === intent.memberId);
			if (!child) return reply('Für wen soll ich das notieren?');
			const { id, count: n } = await addTally(
				family.id,
				child.id,
				intent.label,
				today,
				speaker?.id ?? null
			);
			const undoId = await record(
				ctx,
				speaker ?? ctx.activeMember,
				'rules',
				`Strichliste: ${child.displayName}, ${intent.label}`,
				{ type: 'tally.remove', tallyId: id }
			);
			return reply(
				`Notiert: ${child.displayName}, ${intent.label}. Diese Woche ${n === 1 ? 'das erste Mal' : `${n} Mal`}.`,
				{ undoId }
			);
		}

		case 'undo': {
			// „Falsch“ bei der Lernwörter-Abfrage heißt „noch üben“
			const drill = await getDrill(ctx.deviceId);
			if (drill?.session.mode === 'words') {
				return reply(await selfCheckDrill(family.id, ctx.deviceId, false));
			}
			const last = await lastVoiceChange(family.id, ctx.deviceId);
			if (!last) {
				return reply(
					`Hier gibt es nichts zurückzunehmen – das geht nur in den ersten ${UNDO_MINUTES} Minuten. Alles Ältere steht in der App unter Mehr, Änderungsprotokoll.`
				);
			}
			try {
				await undoChange(family, last.id, null);
			} catch (e) {
				if (e instanceof FormError) return reply(`Das ging nicht: ${e.message}`);
				throw e;
			}
			return reply(`Okay, zurückgenommen: ${last.summary}.`);
		}

		case 'company': {
			const who = speaker ?? ctx.activeMember;
			const parent =
				who?.role === 'parent' &&
				mayActByVoice(who, ctx.activeMember, ctx.voiceSpeaker, ctx.activeVia);
			const label = intent.mode === 'party' ? 'Party' : 'Besuch';
			if (!intent.on) {
				// Wieder alles zeigen: nur Eltern (sonst sieht der Besuch gleich alles)
				if (!parent) return reply(`${label} beenden können nur Mama oder Papa.`);
				await setCompany(family, intent.mode, null);
				return reply(
					intent.mode === 'party'
						? 'Party vorbei. Die Kamera ist wieder an.'
						: 'Okay, der Besuch ist weg. Ich zeige wieder alles.'
				);
			}
			const until = companyUntil(intent.mode, family, { time: intent.time, hours: intent.hours });
			await setCompany(family, intent.mode, until);
			const at = timeWords(localTime(until, family.timezone));
			return reply(
				intent.mode === 'party'
					? `Party! Die Kamera ist aus, ich zeige nur Uhr, Timer, Ablauf und Witze – bis ${at}.`
					: `Okay, Besuchsmodus bis ${at}. Ich zeige keine Namen, Medizin, Punkte, Abwesenheiten und Nachrichten.`
			);
		}

		case 'camera': {
			await setCameraOff(ctx.deviceId, family.id, intent.off ? intent.minutes : 0);
			if (!intent.off) return reply('Die Kamera ist wieder an.');
			const hours = intent.minutes / 60;
			return reply(
				`Kamera und Mikro sind ${hours === 1 ? 'eine Stunde' : `${String(hours).replace('.', ',')} Stunden`} aus. Zum Einschalten unten auf „Kamera aus“ tippen.`
			);
		}

		case 'privacy':
			return reply(privacyText(family, { ai: !!ctx.ai }));

		case 'speaker.fix': {
			const target = nameOf(ctx, intent.memberId);
			if (!target) return reply('Wen meinst du?', { understood: false });
			const last = await lastVoiceChange(family.id, ctx.deviceId);
			const undo = last?.undo;
			if (!last || undo?.type !== 'chore.undo' || !undo.choreId) {
				return reply(`Okay, ${target.displayName}. Beim nächsten Mal achte ich auf deine Stimme.`);
			}
			if (last.memberId === target.id) {
				return reply(`Das steht schon bei ${target.displayName}.`);
			}
			try {
				await undoChange(family, last.id, null);
				const result = await completeChore({
					familyId: family.id,
					choreId: undo.choreId,
					actor: target,
					date: undo.day
				});
				await record(ctx, target, 'chores', `${last.summary} (umgebucht)`, {
					type: 'chore.undo',
					completionId: result.completionId,
					choreId: undo.choreId,
					day: undo.day
				});
			} catch (e) {
				if (e instanceof FormError) return reply(`Das ging nicht: ${e.message}`);
				throw e;
			}
			return reply(`Okay, umgebucht: Das zählt jetzt für ${target.displayName}.`);
		}

		// ── P2: Abfragen ─────────────────────────────────────────────────────
		case 'schedule': {
			const who =
				ctx.members.find((m) => m.id === intent.memberId) ??
				(speaker?.role === 'child' ? speaker : null) ??
				(ctx.members.filter((m) => m.role === 'child').length === 1
					? ctx.members.find((m) => m.role === 'child')!
					: null);
			if (!who) return reply('Für wen? Sag zum Beispiel: Was hat Lina morgen für Stunden?');
			const day = addDays(today, intent.day);
			return reply(
				scheduleAnswer(
					who.displayName,
					dayWords(intent.day, today),
					await lessonsFor(family.id, who.id, day)
				)
			);
		}
		case 'departures': {
			const list = await departureBoards(family.id, (speaker ?? ctx.activeMember)?.id ?? null);
			return reply(departuresAnswer(list, new Date()));
		}
		case 'escort.query': {
			const lines = await escortLines(family, ctx.members, addDays(today, intent.day));
			const child = ctx.members.find((m) => m.id === intent.memberId && m.role === 'child');
			return reply(
				escortAnswer(lines, dayWords(intent.day, today), intent.escort, child?.displayName ?? null)
			);
		}
		case 'practice.start': {
			const id =
				intent.memberId ??
				(speaker?.role === 'child' ? speaker.id : null) ??
				(ctx.activeMember?.role === 'child' ? ctx.activeMember.id : null);
			if (!id) return reply('Wer übt denn? Sag zum Beispiel: Ben übt jetzt Klavier.');
			const started = await startPractice(family, id);
			if (!started.minutes) return reply(started.say);
			const timer = await startTimer(
				family.id,
				ctx.deviceId,
				started.minutes * 60,
				started.instrument ? `${started.instrument} üben` : 'Üben'
			);
			return reply(started.say, { timer });
		}
		case 'practice.stop': {
			if (await getDrill(ctx.deviceId)) {
				await endDrill(family.id, ctx.deviceId);
				return reply('Gut gemacht! Üben beendet.');
			}
			const done = await stopPractice(family, null);
			return reply(done?.say ?? 'Gerade übt niemand.');
		}
		case 'practice.query': {
			const who = nameOf(ctx, intent.memberId) ?? speaker;
			if (!who) return askSpeaker();
			return reply(await practiceVoice(family, who.id, who.displayName));
		}
		case 'size.set': {
			if (speaker && speaker.role !== 'parent')
				return reply('Größen tragen am besten Mama oder Papa ein.');
			const saved = await addSize(family, intent.memberId, intent.size, intent.value);
			return reply(sizeSavedText(saved.child.displayName, saved.kind, saved.value));
		}
		case 'size.query': {
			const who = nameOf(ctx, intent.memberId) ?? speaker;
			if (!who) return askSpeaker();
			const entries = (await listSizes(family.id)).filter((s) => s.memberId === who.id);
			return reply(sizesSpeech(who.displayName, entries, intent.size));
		}
		case 'course.query':
			return reply(await coursesVoice(family, intent.memberId));
		case 'escort.early': {
			const who = speaker ?? ctx.activeMember;
			if (who?.role === 'child') return reply('Das sagen am besten Mama oder Papa.');
			return reply(await earlyEnd(family, who ?? null, intent.memberId, intent.day, intent.time));
		}
		case 'escort.cant': {
			if (!speaker) return askSpeaker();
			if (speaker.role === 'child') return reply('Das klären am besten die Erwachsenen.');
			const me = speaker;
			const day = addDays(today, intent.day);
			const lines = (await escortLines(family, ctx.members, day)).filter(
				(l) =>
					l.escortId === me.id &&
					l.status !== 'off' &&
					(!intent.escort || l.kind === intent.escort) &&
					(!intent.memberId || l.childId === intent.memberId)
			);
			const when = dayWords(intent.day, today);
			if (!lines.length) {
				return reply(`${speaker.displayName}, du bist ${when} dafür gar nicht eingetragen.`);
			}
			for (const l of lines) {
				const form = new FormData();
				form.set('memberId', l.childId);
				form.set('day', day);
				form.set('kind', l.kind);
				form.set('action', 'cant');
				await changeEscort(family, speaker, form);
			}
			const what = listJoin(
				lines.map(
					(l) => `${l.child} ${l.kind === 'bring' ? 'bringen' : 'abholen'} um ${timeWords(l.time)}`
				)
			);
			return reply(`Okay, ${what} ist ${when} jetzt offen. Ich frage die anderen Erwachsenen.`);
		}
		case 'deadlines':
			return reply(deadlinesAnswer(await openDeadlines(family.id, ctx.members, today), today));
		case 'dose.last': {
			const person = ctx.members.find((m) => m.id === intent.memberId)?.displayName ?? null;
			const tz = family.timezone;
			return reply(
				lastDoseAnswer(
					await medLines(family.id, ctx.members, today),
					{ med: intent.name, person },
					new Date(),
					(at) => ({ day: localDate(at, tz), time: localTime(at, tz) }),
					today
				)
			);
		}
		case 'missed': {
			const who = speaker ?? ctx.activeMember;
			if (!who) return askSpeaker();
			return reply(missedAnswer(who.displayName, await missedItems(family, who, ctx.members)));
		}
		case 'tell': {
			if (!speaker) return askSpeaker();
			const to = ctx.members.find((m) => m.id === intent.memberId);
			if (!to) return reply('Wem soll ich das sagen?');
			if (to.id === speaker.id) return reply('Das bist du doch selbst. 😄');
			const spoken = to.callName || to.displayName;
			if (to.role === 'child') {
				return reply(
					`${to.displayName} kann ich vom Tablet nichts schicken – sag es ihm oder ihr am besten selbst.`
				);
			}
			if (!intent.text) {
				return reply(
					`Was soll ich ${spoken} sagen? Zum Beispiel: Sag ${spoken}, dass ich später komme.`
				);
			}
			await saveVoiceMessage(family.id, {
				fromMemberId: speaker.id,
				fromDevice: true,
				toMemberId: to.id,
				bytes: new Uint8Array(),
				durationMs: 0,
				text: intent.text
			});
			return reply(`Okay, ich schicke ${spoken}: „${intent.text}“`);
		}
		case 'event.add':
			return eventAddReply(ctx, intent, speaker, reply, askSpeaker);
		case 'picnic.fill':
			return picnicReply(ctx, speaker, reply);
		case 'picnic.enough': {
			if (!speaker || speaker.role === 'child') {
				return reply('Das schauen Mama oder Papa nach – bitte kurz anmelden.');
			}
			return reply(await coverageAnswer(ctx.family));
		}
		case 'picnic.cart': {
			if (!speaker || speaker.role === 'child') {
				return reply('In den Picnic-Korb schauen Mama oder Papa – bitte kurz anmelden.');
			}
			try {
				return reply(basketAnswer(await basketView(ctx.family.id), ctx.family.timezone));
			} catch (e) {
				if (e instanceof FormError) return reply(`Das ging nicht: ${e.message}`);
				return reply('Picnic antwortet gerade nicht. Versuch es bitte später noch einmal.');
			}
		}
		case 'expense.add':
		case 'budget.query':
		case 'bills.open':
		case 'bill.paid':
			return moneyReply(ctx, intent, speaker, reply);
		case 'stock.add':
		case 'stock.query':
		case 'staple.level':
		case 'staple.count':
			return stockReply(ctx, intent, speaker ?? ctx.activeMember ?? null, reply);
		case 'cabinet.query':
			return reply(cabinetAnswer(await listCabinet(family.id), intent.query, today));
		case 'pet.done':
			return reply(
				await petVoiceDone(
					family,
					intent.petId,
					intent.task,
					(speaker ?? ctx.activeMember)?.id ?? null
				)
			);
		case 'pet.query':
			return reply(await petVoiceStatus(family, intent.petId));
		case 'prep.ask':
			return reply(await prepVoiceAsk(family, intent.query, intent.question));
		case 'prep.read':
			return reply(await prepVoiceRead(family, intent.query));
		case 'school.note':
		case 'school.read': {
			// Die Akte ist Elternsache: am Tablet nur, wenn ein Elternteil spricht
			const who = speaker ?? ctx.activeMember;
			if (who?.role !== 'parent') return reply('Die Schulakte ist nur für Mama und Papa.');
			return reply(
				intent.kind === 'school.note'
					? await schoolVoiceNote(family, intent.memberId, intent.text)
					: await schoolVoiceRead(family, intent.memberId)
			);
		}
		case 'back.school': {
			const who =
				ctx.members.find((m) => m.id === intent.memberId) ??
				((speaker ?? ctx.activeMember)?.role === 'child' ? (speaker ?? ctx.activeMember) : null);
			if (!who) return reply('Um wen geht es? Zum Beispiel: Darf Ben wieder in die Schule?');
			const answer = await backToSchoolFor(family, who.id);
			return reply(
				backAnswer(
					who.displayName,
					answer,
					(iso) => ({
						day: localDate(new Date(iso), family.timezone),
						time: localTime(new Date(iso), family.timezone)
					}),
					today
				)
			);
		}
		case 'media.query': {
			const who = speaker ?? ctx.activeMember ?? null;
			if (!family.mediaTime) return reply('Ein Medienzeit-Konto habt ihr nicht eingeschaltet.');
			if (!who) return askSpeaker();
			const accounts = await mediaAccounts(family);
			const mine = accounts.find((a) => a.memberId === who.id);
			if (!mine) {
				return reply(
					who.role === 'parent'
						? listJoin(
								accounts.map(
									(a) =>
										`${ctx.members.find((m) => m.id === a.memberId)?.displayName ?? ''} hat noch ${minutesWords(a.balance)}`
								)
							) + '.'
						: 'Für dich gibt es kein Medienzeit-Konto.'
				);
			}
			if (mine.running) {
				const left = Math.max(
					0,
					Math.ceil((Date.parse(mine.running.endsAt) - Date.now()) / 60_000)
				);
				return reply(`Die Sanduhr läuft noch ${minutesWords(left)}.`);
			}
			return reply(`Diese Woche hast du noch ${minutesWords(mine.balance)} Medienzeit.`);
		}
		case 'proposal': {
			const who = speaker ?? ctx.activeMember ?? null;
			if (!who) {
				return reply('Wer schlägt das vor? Bitte kurz am Tablet anmelden, dann merke ich es mir.');
			}
			if (who.role === 'parent') {
				return reply(
					'Du entscheidest doch selbst! Leg es einfach an – oder frag die Familie mit einer Abstimmung.'
				);
			}
			try {
				await createProposal(family, who, {
					kind: guessKind(intent.text),
					title: intent.text.slice(0, PROPOSAL_TITLE_MAX),
					detail: intent.text.length > PROPOSAL_TITLE_MAX ? intent.text : null,
					points: null
				});
			} catch (e) {
				if (e instanceof FormError) return reply(e.message);
				throw e;
			}
			return reply(
				`Gute Idee, ${who.displayName}! Das entscheiden Mama oder Papa – ich frag sie und sag dir Bescheid.`
			);
		}
		case 'week.brief': {
			const { start, days } = weekStart(today, intent.next);
			const brief = weekBrief(await weekDays(family, ctx.members, ctx.viewer, start, days), today);
			return reply(brief.say, { week: brief.band });
		}
		case 'command': {
			// Von der KI gewählt: Angaben mit denselben Regeln lesen wie gesprochene
			const def = commandById(intent.id);
			const settings = await commandSettings(family.id);
			if (!def || settings.disabled.has(def.id)) {
				return reply('Das habe ich leider nicht verstanden.', { understood: false });
			}
			const who = speaker ?? ctx.voiceSpeaker ?? ctx.activeMember;
			const read = paramsFromAi(def, intent.args, matchOptions(ctx, settings));
			return runCommand(ctx, { id: def.id, ...read }, commandTools(ctx, who, reply));
		}
		case 'unknown':
			return reply(
				'Das habe ich leider nicht verstanden. Frag mich zum Beispiel: Was gibt es heute zu essen?',
				{ understood: false }
			);
	}
}

// ---------------------------------------------------------------------------
// Reste, Angebrochenes und Grundvorrat (P9): darf jeder sagen, wie beim Einkaufszettel

type StockIntent = Extract<
	VoiceIntent,
	{ kind: 'stock.add' | 'stock.query' | 'staple.level' | 'staple.count' }
>;

function untilWords(expiresOn: string, today: string): string {
	const offset = Math.round((Date.parse(expiresOn) - Date.parse(today)) / 86_400_000);
	if (offset < 0) return 'eigentlich schon drüber';
	if (offset <= 6) return `bis ${dayWords(offset, today)}`.replace('bis am ', 'bis ');
	return `bis zum ${dateWords(expiresOn)}`;
}

async function stockReply(
	ctx: Ctx,
	intent: StockIntent,
	who: Member | null,
	reply: Reply
): Promise<VoiceReply> {
	try {
		if (intent.kind === 'stock.query') {
			const rows = await listStock(ctx.family.id, ctx.today);
			if (!rows.length) return reply('Es sind keine Reste und nichts Angebrochenes eingetragen.');
			const parts = rows.slice(0, 5).map((r) => `${r.name} ${untilWords(r.expiresOn, ctx.today)}`);
			return reply(
				`Im Kühlschrank: ${listJoin(parts)}${rows.length > 5 ? ' und mehr' : ''}. Zuerst weg sollte ${rows[0].name}.`
			);
		}
		if (intent.kind === 'stock.add') {
			const item = await addStock(ctx.family, who?.id ?? null, {
				name: intent.name,
				kind: intent.stock
			});
			const undoId = await record(ctx, who, 'shopping', `${item.name} im Vorrat`, {
				type: 'pantry.remove',
				itemId: item.id
			});
			const eat = intent.stock === 'leftover' ? 'aufessen' : 'aufbrauchen';
			return reply(
				`Notiert: ${item.name}, am besten ${untilWords(item.expiresOn, ctx.today)} ${eat}. Ich erinnere daran.`,
				{ undoId }
			);
		}
		const done = await speakStaple(ctx.family, who?.id ?? null, {
			name: intent.name,
			...(intent.kind === 'staple.level' ? { level: intent.level } : { count: intent.count })
		});
		if (!done) {
			return reply(
				`${intent.name} steht noch nicht im Grundvorrat. Leg es einmal unter Vorrat an, dann zähle ich mit.`
			);
		}
		const listed = done.listed ? ` Steht jetzt auf der Liste ${done.listed}.` : '';
		if (intent.kind === 'staple.count') {
			return reply(`Notiert: noch ${intent.count} ${done.name}.${listed}`);
		}
		const state: Record<StapleLevel, string> = {
			full: 'ist wieder voll',
			half: 'ist halb voll',
			low: 'wird knapp',
			empty: 'ist leer'
		};
		return reply(`Okay, ${done.name} ${state[intent.level]}.${listed}`);
	} catch (e) {
		if (e instanceof FormError) return reply(`Das ging nicht: ${e.message}`);
		throw e;
	}
}

// ---------------------------------------------------------------------------
// Haushaltsbuch (P9): Geld bleibt bei den Eltern

type MoneyIntent = Extract<
	VoiceIntent,
	{ kind: 'expense.add' | 'budget.query' | 'bills.open' | 'bill.paid' }
>;

async function moneyReply(
	ctx: Ctx,
	intent: MoneyIntent,
	speaker: Member | null,
	reply: Reply
): Promise<VoiceReply> {
	if (!speaker || speaker.role !== 'parent') {
		return reply('Ums Haushaltsbuch kümmern sich Mama oder Papa – bitte kurz anmelden.');
	}
	if (intent.kind === 'budget.query') {
		return reply(budgetAnswer(await summaryFor(ctx.family)));
	}
	if (intent.kind === 'bills.open') {
		const open = await openBills(ctx.family.id);
		if (!open.length) return reply('Es ist keine Rechnung offen.');
		const parts = open
			.slice(0, 4)
			.map(
				(b) =>
					`${b.payee} über ${euroText(b.amountCents)}${b.dueOn ? `, fällig am ${dateWords(b.dueOn)}` : ''}`
			);
		return reply(
			`${open.length === 1 ? 'Offen ist eine Rechnung' : `Offen sind ${open.length} Rechnungen`}: ${listJoin(parts)}${open.length > 4 ? ' und mehr' : ''}.`
		);
	}
	if (!mayPlan(ctx, speaker)) {
		return reply(
			'Das trage ich nur ein, wenn ich sicher weiß, wer spricht – bitte kurz am Tablet anmelden.'
		);
	}
	if (intent.kind === 'expense.add') {
		let id: string;
		try {
			id = await addExpense(ctx.family, speaker.id, {
				day: ctx.today,
				amountCents: intent.cents,
				store: intent.store,
				source: 'voice'
			});
		} catch (e) {
			if (e instanceof FormError) return reply(`Das ging nicht: ${e.message}`);
			throw e;
		}
		const undoId = await record(
			ctx,
			speaker,
			'money',
			`Ausgabe: ${euroText(intent.cents)} bei ${intent.store}`,
			{ type: 'expense.remove', expenseId: id }
		);
		const sum = await summaryFor(ctx.family);
		return reply(spendingAnswer(intent.store, intent.cents, sum), { undoId });
	}
	const open = await openBills(ctx.family.id);
	if (!open.length) return reply('Es ist keine Rechnung offen.');
	const wanted = fold(intent.query);
	const scored = open
		.map((b) => ({ b, score: wanted ? similarity(fold(b.payee), wanted) : 0 }))
		.sort((a, b) => b.score - a.score);
	const best = scored[0];
	const near =
		!!wanted &&
		(best.score >= 0.6 ||
			fold(best.b.payee).includes(wanted) ||
			wanted.includes(fold(best.b.payee)));
	const hit = near ? best.b : open.length === 1 && !wanted ? open[0] : null;
	if (!hit) {
		return reply(
			`Welche Rechnung meinst du? Offen ${open.length === 1 ? 'ist' : 'sind'}: ${listJoin(open.slice(0, 4).map((b) => b.payee))}.`
		);
	}
	saveOffer(ctx.deviceId, {
		action: 'bill',
		at: Date.now(),
		speakerId: speaker.id,
		billId: hit.id,
		payee: hit.payee
	});
	return reply(
		`Die Rechnung von ${hit.payee} über ${euroText(hit.amountCents)} als bezahlt eintragen? Daumen hoch reicht.`,
		{ pending: { need: 'confirm', action: 'bill' } }
	);
}

// ---------------------------------------------------------------------------
// Essensvorschläge am Tablet: vorlesen und – nur für Eltern – auf Zuruf eintragen

type Reply = (say: string, extra?: Partial<VoiceReply>) => VoiceReply;

/** So viele Tage schlägt das Tablet ohne bestimmten Tag vor */
const SPOKEN_DAYS = 5;
/** So lange gilt ein „Ja“ auf die Rückfrage */
const OFFER_MS = 3 * 60 * 1000;

type Offer =
	| {
			action: 'mealplan';
			at: number;
			speakerId: string;
			picks: { date: string; slot: 'dinner'; title: string }[];
	  }
	| { action: 'mealshop'; at: number; speakerId: string; from: string; to: string; listId: string }
	| {
			action: 'absence';
			at: number;
			speakerId: string;
			childId: string;
			reason: AbsenceReason;
			from: number;
			to: number;
	  }
	| { action: 'event'; at: number; speakerId: string; event: VoiceEvent }
	| {
			action: 'picnic';
			at: number;
			speakerId: string;
			picks: (PicnicPick & { itemId: string })[];
	  }
	| { action: 'bill'; at: number; speakerId: string; billId: string; payee: string };

/** Offene Rückfragen je Tablet – was eingetragen wird, entscheidet der Server, nicht das Tablet */
const offers = new Map<string, Offer>();

function offerFor(deviceId: string, action: Offer['action']): Offer | null {
	const offer = offers.get(deviceId);
	if (!offer || offer.action !== action || Date.now() - offer.at > OFFER_MS) return null;
	return offer;
}

function saveOffer(deviceId: string, offer: Offer) {
	offers.set(deviceId, offer);
	if (offers.size > 500) offers.delete(offers.keys().next().value as string);
}

/** Eltern, die sich am Tablet ausgewiesen haben, dürfen den Plan per Sprache füllen */
function mayPlan(ctx: Ctx, speaker: Member | null): speaker is Member {
	return (
		!!speaker &&
		speaker.role === 'parent' &&
		mayActByVoice(speaker, ctx.activeMember, ctx.voiceSpeaker, ctx.activeVia)
	);
}

async function mealPlanReply(
	ctx: Ctx,
	day: number | null,
	speaker: Member | null,
	reply: Reply
): Promise<VoiceReply> {
	const from = addDays(ctx.today, day ?? 0);
	const to = day === null ? addDays(ctx.today, SPOKEN_DAYS - 1) : from;
	if (day !== null) {
		const [planned] = (await listMeals(ctx.family.id, from, from)).filter(
			(m) => m.slot === 'dinner'
		);
		if (planned) {
			const When = dayWords(day, ctx.today);
			return reply(
				`${When.charAt(0).toUpperCase()}${When.slice(1)} gibt es schon ${planned.title}.`
			);
		}
	}
	let suggestion;
	try {
		suggestion = await suggestMeals(ctx.family, {
			range: { from, to },
			slots: ['dinner'],
			wishes: '',
			useAi: false
		});
	} catch (e) {
		if (!(e instanceof FormError)) throw e;
		if (e.message.startsWith('Im Rezeptbuch')) {
			return reply(
				'In eurem Rezeptbuch steht noch nichts. Legt in der App ein paar Lieblingsgerichte an, dann mache ich Vorschläge.'
			);
		}
		return reply('Für die nächsten Tage ist das Abendessen schon geplant.');
	}
	const list = suggestion.suggestions;
	const said = spokenSuggestions(list, ctx.today);
	if (!mayPlan(ctx, speaker)) {
		return reply(`${said} Eintragen können eure Eltern in der App unter Essensplan.`);
	}
	saveOffer(ctx.deviceId, {
		action: 'mealplan',
		at: Date.now(),
		speakerId: speaker.id,
		picks: list.map((s) => ({ date: s.date, slot: 'dinner', title: s.name }))
	});
	return reply(
		`${said} Soll ich ${list.length === 1 ? 'das' : 'die'} in den Essensplan eintragen?`,
		{ pending: { need: 'confirm', action: 'mealplan' } }
	);
}

/** Antwort auf „Soll ich …?“ – null, wenn der Satz keine Antwort darauf war */
async function confirmReply(
	ctx: Ctx,
	action: Offer['action'],
	answer: 'yes' | 'no' | null,
	reply: Reply
): Promise<VoiceReply | null> {
	const offer = offerFor(ctx.deviceId, action);
	if (!answer) return null;
	offers.delete(ctx.deviceId);
	if (answer === 'no') return reply('Okay, dann trage ich nichts ein.');
	const speaker = offer ? nameOf(ctx, offer.speakerId) : null;
	if (!offer || !speaker || speaker.role !== 'parent') {
		return reply('Das ist mir zu lange her. Frag mich bitte noch einmal.', { understood: false });
	}
	if (offer.action === 'absence') {
		const child = nameOf(ctx, offer.childId);
		let absenceId: string;
		try {
			absenceId = await addAbsenceDays(
				ctx.family,
				speaker,
				offer.childId,
				offer.reason,
				offer.from,
				offer.to
			);
		} catch (e) {
			if (e instanceof FormError) return reply(`Das ging nicht: ${e.message}`);
			throw e;
		}
		const span = spanWords(offer.from, offer.to, ctx.today);
		const undoId = await record(
			ctx,
			speaker,
			'escort',
			`${child?.displayName ?? 'Kind'} fällt aus: ${span}`,
			{ type: 'absence.remove', absenceId }
		);
		return reply(
			`Eingetragen. ${child?.displayName ?? 'Das Kind'} muss ${span} niemand bringen oder abholen.`,
			{ undoId }
		);
	}
	if (offer.action === 'event') {
		const created = await addVoiceEvent(ctx.family, offer.event);
		const undoId = await record(ctx, speaker, 'calendar', `Termin: ${offer.event.title}`, {
			type: 'event.remove',
			eventId: created.id
		});
		return reply(`Eingetragen: ${offer.event.title}.`, { undoId });
	}
	if (offer.action === 'bill') {
		try {
			await markBillPaid(ctx.family, speaker.id, offer.billId);
		} catch (e) {
			if (e instanceof FormError) return reply(`Das ging nicht: ${e.message}`);
			throw e;
		}
		const sum = await summaryFor(ctx.family);
		return reply(
			`Erledigt: ${offer.payee} ist bezahlt und steht im Haushaltsbuch. Diesen Monat sind es damit ${euroText(sum.totalCents)}.`
		);
	}
	if (offer.action === 'picnic') {
		let result: Awaited<ReturnType<typeof fillPicnicCart>>;
		try {
			result = await fillPicnicCart(ctx.family.id, offer.picks);
		} catch (e) {
			if (e instanceof FormError) return reply(`Das ging nicht: ${e.message}`);
			return reply('Picnic antwortet gerade nicht. Versuch es bitte später noch einmal.');
		}
		const done = [...result.added, ...result.skipped];
		for (const p of offer.picks.filter((x) => done.includes(x.name))) {
			await setChecked(ctx.family.id, p.itemId, true);
		}
		const n = result.added.length;
		const skipped = result.skipped.length
			? ` Schon im Korb war: ${listJoin(result.skipped.slice(0, 3))}.`
			: '';
		const cart = result.cart
			? ` Im Korb sind jetzt ${result.cart.totalCount} Artikel für ${euro(result.cart.totalPrice)}.`
			: '';
		const failed = result.failed.length
			? ` Nicht geklappt: ${listJoin(result.failed.slice(0, 3))}.`
			: '';
		return reply(
			`${n === 1 ? 'Eine Sache liegt' : `${n} Sachen liegen`} im Picnic-Korb und ${n === 1 ? 'ist' : 'sind'} von der Liste abgehakt.${skipped}${cart}${failed}`
		);
	}
	if (offer.action === 'mealplan') {
		const { added } = await applySuggestions(ctx.family, offer.picks);
		if (!added) return reply('Die Tage sind inzwischen schon belegt. Ich habe nichts geändert.');
		const done = `Erledigt, ${added === 1 ? 'das Gericht steht' : `${added} Gerichte stehen`} jetzt im Essensplan.`;
		const list = ctx.lists[0];
		if (!list) return reply(done);
		const dates = offer.picks.map((p) => p.date).sort();
		saveOffer(ctx.deviceId, {
			action: 'mealshop',
			at: Date.now(),
			speakerId: speaker.id,
			from: dates[0],
			to: dates.at(-1)!,
			listId: list.id
		});
		return reply(`${done} Soll ich die Zutaten auf die Liste ${list.name} setzen?`, {
			pending: { need: 'confirm', action: 'mealshop' }
		});
	}
	try {
		const { added } = await addIngredientsToList({
			familyId: ctx.family.id,
			listId: offer.listId,
			from: offer.from,
			to: offer.to,
			memberId: speaker.id
		});
		return reply(
			added
				? `${added === 1 ? 'Eine Zutat steht' : `${added} Zutaten stehen`} jetzt auf der Einkaufsliste.`
				: 'Alle Zutaten stehen schon auf der Einkaufsliste.'
		);
	} catch (e) {
		if (e instanceof FormError) return reply('Für diese Gerichte sind keine Zutaten hinterlegt.');
		throw e;
	}
}

// ---------------------------------------------------------------------------
// Fällt aus: „Ben ist heute krank“ – nur Eltern, mit Rückfrage

/** „heute“, „heute und morgen“, „von heute bis Freitag“ */
function spanWords(from: number, to: number, today: string): string {
	if (from === to) return dayWords(from, today);
	if (to === from + 1 && from <= 1) return `${dayWords(from, today)} und ${dayWords(to, today)}`;
	return `von ${dayWords(from, today).replace(/^am /, '')} bis ${dayWords(to, today).replace(/^am /, '')}`;
}

const REASON_WORDS: Record<AbsenceReason, string> = {
	sick: 'krank',
	vacation: 'im Urlaub',
	closed: 'Kita oder Schule zu',
	off: 'frei',
	away: 'unterwegs'
};

/** Wer am Tablet für die Eltern spricht: erkannte Stimme, angemeldete Person oder Genannte */
function parentActing(ctx: Ctx, speaker: Member | null): Member | null {
	const candidates = [ctx.voiceSpeaker, ctx.activeMember, speaker];
	return (
		candidates.find(
			(m): m is Member =>
				!!m &&
				m.role === 'parent' &&
				mayActByVoice(m, ctx.activeMember, ctx.voiceSpeaker, ctx.activeVia)
		) ?? null
	);
}

/** „Ben darf morgen bis 9 schlafen“: Eltern tragen ein, Kinder fragen (P8) */
async function timeExceptionReply(
	ctx: Ctx,
	intent: Extract<VoiceIntent, { kind: 'time.exception' }>,
	speaker: Member | null,
	mentionedIds: string[],
	reply: Reply
): Promise<VoiceReply> {
	const children = ctx.members.filter((m) => m.role === 'child');
	const asker = speaker ?? ctx.voiceSpeaker ?? ctx.activeMember;
	const child =
		mentionedIds.map((id) => children.find((c) => c.id === id)).find(Boolean) ??
		(asker?.role === 'child' ? asker : null) ??
		(children.length === 1 ? children[0] : null);
	if (!child) return reply('Für welches Kind? Zum Beispiel: Ben darf morgen bis 9 schlafen.');
	const parent = parentActing(ctx, speaker);
	const day = addDays(ctx.today, intent.day);
	const when = dayWords(intent.day, ctx.today);
	const clock = clockText(intent.time);
	const what = intent.which === 'wake' ? `bis ${clock} schlafen` : `um ${clock} ins Bett`;
	if (parent) {
		await setException(ctx.family, {
			memberId: child.id,
			day,
			which: intent.which,
			time: intent.time,
			by: parent,
			approved: true
		});
		return reply(
			intent.which === 'wake'
				? `Eingetragen: ${child.displayName} darf ${when} ${what}. Die Ampel wird erst dann grün.`
				: `Eingetragen: ${child.displayName} geht ${when} ${what}.`
		);
	}
	// Ein Kind fragt (für sich): Eltern bekommen eine Mitteilung mit 👍
	if (asker?.id !== child.id) {
		return reply('Das entscheiden Mama oder Papa. Frag sie doch!');
	}
	await setException(ctx.family, {
		memberId: child.id,
		day,
		which: intent.which,
		time: intent.time,
		by: asker,
		approved: false
	});
	return reply(`Ich frage Mama und Papa, ob du ${when} ${what} darfst. Mit Daumen hoch gilt es.`);
}

/** „Was muss Lina morgen mitnehmen?“ – Mitbringliste aus Regeln, Stundenplan und Wetter (P8) */
async function packReply(
	ctx: Ctx,
	intent: Extract<VoiceIntent, { kind: 'pack.query' }>,
	speaker: Member | null,
	mentionedIds: string[],
	reply: Reply
): Promise<VoiceReply> {
	const offset =
		intent.day ?? (Number(localTime(new Date(), ctx.family.timezone).slice(0, 2)) < 12 ? 0 : 1);
	if (offset > 6) return reply('So weit voraus weiß ich das noch nicht.');
	const day = addDays(ctx.today, offset);
	const when = dayWords(offset, ctx.today);
	const [events, weather] = await Promise.all([
		eventsForDays(ctx.family, day, 1, ctx.viewer),
		offset <= 1
			? getWeather(ctx.family.latitude, ctx.family.longitude, ctx.family.timezone)
			: Promise.resolve(null)
	]);
	const view = await morningFor(ctx.family, day, events, weather);
	const asker = speaker ?? ctx.voiceSpeaker ?? ctx.activeMember;
	const named = mentionedIds.find((id) => view.children.some((c) => c.memberId === id));
	const mine = named ?? (view.children.some((c) => c.memberId === asker?.id) ? asker!.id : null);
	const kids = mine ? view.children.filter((c) => c.memberId === mine) : view.children;
	if (!kids.length) return reply(`${upper(when)} muss niemand los – nichts einzupacken.`);
	const name = (id: string) => ctx.members.find((m) => m.id === id)?.displayName ?? '';
	const lines = kids.map((c) => {
		const who = mine && asker?.id === mine && !named ? 'Du' : name(c.memberId);
		if (c.free) return `${who}: frei – ${c.free}.`;
		const things = c.pack.map((p) => p.item);
		const at = c.leaveAt ? ` Los um ${clockText(c.leaveAt)}.` : '';
		return things.length ? `${who}: ${joinList(things)}.${at}` : `${who}: nichts Besonderes.${at}`;
	});
	return reply(`${upper(when)} – ${lines.join(' ')}`);
}

/** Für wen fragt jemand? Genannt, sonst das sprechende oder angemeldete Kind, sonst alle Kinder */
function schoolKids(ctx: Ctx, memberId: string | null, speaker: Member | null): Member[] {
	const kids = ctx.members.filter((m) => m.role === 'child');
	const named = kids.find((k) => k.id === memberId);
	if (named) return [named];
	const self = [speaker, ctx.activeMember].find((m) => m?.role === 'child');
	if (self) return [self];
	return kids;
}

const asWork = (r: { kind: string } & Omit<Work, 'kind'>): Work => ({
	...r,
	kind: r.kind === 'exam' ? 'exam' : 'homework'
});

/** Beim Diktat zeigt die Antwort-Karte das Wort nicht – sie liest es nur vor */
async function drillShown(deviceId: string, say: string): Promise<[string, Partial<VoiceReply>]> {
	const drill = await getDrill(deviceId);
	if (drill?.session.mode !== 'diktat' || !/Schreib: /.test(say)) return [say, {}];
	const { index, tasks } = drill.session.round;
	return [
		say,
		{ show: `✏️ Wort ${index + 1} von ${tasks.length} – hör gut zu und schreib es auf.` }
	];
}

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Fieber notieren, Verlauf vorlesen, Medizin abhaken (P7) */
async function healthReply(
	ctx: Ctx,
	intent: Extract<VoiceIntent, { kind: 'symptom' | 'symptom.history' | 'dose.give' }>,
	speaker: Member | null,
	mentionedIds: string[],
	reply: Reply
): Promise<VoiceReply> {
	const mentioned = mentionedIds.map((id) => ctx.members.find((m) => m.id === id));
	// Erwähnte Kinder zuerst („Mama, Lina hat Fieber“)
	const named = mentioned.find((m) => m?.role === 'child') ?? mentioned.find(Boolean);
	const children = ctx.members.filter((m) => m.role === 'child');
	const person =
		named ?? speaker ?? ctx.activeMember ?? (children.length === 1 ? children[0] : null);
	if (!person) return reply('Für wen? Sag es bitte mit Namen, zum Beispiel: Lina hat 38,5 Fieber.');
	const tz = ctx.family.timezone;

	if (intent.kind === 'symptom.history') {
		const log = await symptomLog(ctx.family, person.id, 3);
		return reply(spokenSummary(log, person.displayName, tz, ctx.today));
	}

	if (intent.kind === 'symptom') {
		await addSymptom(ctx.family, {
			memberId: person.id,
			temperature: intent.temperature,
			text: intent.text,
			createdBy: (speaker ?? ctx.activeMember)?.id ?? null
		});
		const what = [
			intent.temperature !== null
				? formatTemperature(intent.temperature).replace(' °C', ' Grad')
				: null,
			intent.text
		]
			.filter(Boolean)
			.join(', ');
		const high = intent.temperature !== null && intent.temperature >= 385;
		return reply(
			`Notiert: ${person.displayName}, ${what}, um ${localTime(new Date(), tz)}.` +
				(high && person.role === 'child'
					? ` Wenn ${person.displayName} morgen zu Hause bleibt, sag: ${person.displayName} ist morgen krank.`
					: '')
		);
	}

	// Medizin abhaken: Eltern oder Gäste (Oma, Babysitterin), wie am Tablet
	const giver =
		parentActing(ctx, speaker) ?? (ctx.activeMember?.role === 'guest' ? ctx.activeMember : null);
	if (!giver)
		return reply('Medizin tragen Mama, Papa oder der Gast am Tablet ein – bitte erst anmelden.');
	const { medications, doses } = await dosesToday(ctx.family);
	const spoken = tokenize(intent.name);
	const candidates = medications.filter((m) => titleScore(m.name, spoken) >= 1);
	const med =
		candidates.find((m) => m.memberId === person.id) ??
		(candidates.length === 1 && !named ? candidates[0] : undefined);
	if (!med)
		return reply(`Ich finde kein ${intent.name} für ${person.displayName}, das heute dran ist.`);
	// Feste Zeiten: die nächstliegende offene Uhrzeit
	const now = localTime(new Date(), tz);
	const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3));
	const open = med.times
		.filter((t) => !doses.some((d) => d.medicationId === med.id && d.time === t))
		.sort((a, b) => Math.abs(minutes(a) - minutes(now)) - Math.abs(minutes(b) - minutes(now)));
	if (!med.asNeeded && !open.length) return reply(`${med.name} ist heute schon ganz abgehakt.`);
	const result = await giveDose(ctx.family, {
		medicationId: med.id,
		time: med.asNeeded ? null : open[0],
		givenBy: giver.id
	});
	const owner = ctx.members.find((m) => m.id === med.memberId)?.displayName ?? '';
	if (typeof result === 'object') {
		return reply(`Achtung: ${result.warning} Ich habe nichts eingetragen.`);
	}
	if (result !== 'ok') return reply(`${med.name} war schon abgehakt.`);
	return reply(
		med.asNeeded
			? `Eingetragen: ${owner} hat ${med.name} um ${now} bekommen.`
			: `Abgehakt: ${med.name} für ${owner} (${open[0]}).`
	);
}

/** „Lina geht heute nicht zum Schwimmen“: nur diese Person, nur dieser Termin */
async function eventSkipReply(
	ctx: Ctx,
	intent: Extract<VoiceIntent, { kind: 'event.skip' }>,
	speaker: Member | null,
	mentionedIds: string[],
	reply: Reply
): Promise<VoiceReply> {
	const person =
		mentionedIds.map((id) => ctx.members.find((m) => m.id === id)).find(Boolean) ?? speaker;
	if (!person) return reply('Wer denn? Sag es bitte mit Namen.');
	const parent = parentActing(ctx, speaker);
	if (!parent && speaker?.id !== person.id) {
		return reply('Das sagen bitte Mama oder Papa – oder die Person selbst.');
	}
	const day = addDays(ctx.today, intent.day);
	const spoken = tokenize(intent.title);
	const found = (await eventsForDays(ctx.family, day, 1, ctx.viewer))
		.filter((e) => e.memberIds.includes(person.id))
		.map((e) => ({ e, score: titleScore(e.title, spoken) }))
		.filter((x) => x.score > 0)
		.sort((a, b) => b.score - a.score)[0]?.e;
	const when = dayWords(intent.day, ctx.today);
	if (!found) {
		return reply(
			`Ich finde ${when} keinen Termin „${intent.title}“ mit ${person.displayName}. Eintragen kannst du ihn im Kalender.`
		);
	}
	await skipEvent({
		familyId: ctx.family.id,
		eventId: found.id,
		memberId: person.id,
		skip: !intent.back,
		actorId: (parent ?? speaker)?.id ?? null
	});
	return reply(
		intent.back
			? `Okay, ${person.displayName} ist ${when} bei „${found.title}“ wieder dabei.`
			: `Okay, ${person.displayName} fällt ${when} bei „${found.title}“ aus. Steht so im Kalender.`
	);
}

async function absenceReply(
	ctx: Ctx,
	intent: Extract<VoiceIntent, { kind: 'absence' | 'absence.end' }>,
	speaker: Member | null,
	mentionedIds: string[],
	reply: Reply
): Promise<VoiceReply> {
	const children = ctx.members.filter((m) => m.role === 'child');
	const named = mentionedIds
		.map((id) => children.find((c) => c.id === id))
		.find((c) => c !== undefined);
	// „Ich bin krank“ vom Kind selbst, sonst das einzige Kind
	const child =
		named ??
		(speaker?.role === 'child' ? speaker : null) ??
		(children.length === 1 ? children[0] : null);
	if (!child)
		return reply('Für welches Kind? Sag es bitte mit Namen, zum Beispiel: Ben ist heute krank.');
	const parent = parentActing(ctx, speaker);
	if (!parent) {
		return reply(
			intent.kind === 'absence' && intent.reason === 'sick'
				? `Oh nein, gute Besserung, ${child.displayName}! Eintragen können das Mama oder Papa – am Tablet unter Familie, Fällt aus.`
				: 'Das tragen Mama oder Papa ein – am Tablet unter Familie, Fällt aus, oder in der App.'
		);
	}
	if (intent.kind === 'absence.end') {
		const changed = await endAbsence(ctx.family, child.id);
		return reply(
			changed
				? `Schön! Ab heute gilt für ${child.displayName} wieder der Wochenplan fürs Bringen und Abholen.`
				: `Für ${child.displayName} war nichts eingetragen.`
		);
	}
	saveOffer(ctx.deviceId, {
		action: 'absence',
		at: Date.now(),
		speakerId: parent.id,
		childId: child.id,
		reason: intent.reason,
		from: intent.from,
		to: intent.to
	});
	const span = spanWords(intent.from, intent.to, ctx.today);
	const wish = intent.reason === 'sick' ? ' Gute Besserung!' : '';
	const what =
		intent.reason === 'closed'
			? `bei ${child.displayName} ist ${span} Kita oder Schule zu`
			: `${child.displayName} ist ${span} ${REASON_WORDS[intent.reason]}`;
	return reply(`Soll ich eintragen: ${what}? Dann muss niemand bringen oder abholen.${wish}`, {
		pending: { need: 'confirm', action: 'absence' }
	});
}

/** Wem das Tablet gerade antwortet: wer spricht, sonst wer angemeldet ist */
function listenerOf(ctx: Ctx, speaker: Member | null): Listener | null {
	const m = speaker ?? ctx.activeMember;
	if (!m) return null;
	return { name: m.displayName, child: m.role === 'child', age: ageOn(m.birthday, ctx.today) };
}

/** Zuletzt erzählte Witze je Familie – damit es nicht immer derselbe ist */
const jokes = new Map<string, string[]>();
function recentJokes(familyId: string): string[] {
	return jokes.get(familyId) ?? [];
}
function rememberJoke(familyId: string, joke: string) {
	jokes.set(familyId, [joke, ...recentJokes(familyId)].slice(0, 10));
	if (jokes.size > 500) jokes.delete(jokes.keys().next().value as string);
}

// ---------------------------------------------------------------------------

/** Stundenvorhersage (AM-05) und Kurzfrist-Unwetter (JJ-17) */
async function hourlyText(
	family: Family,
	intent: Extract<
		VoiceIntent,
		{ kind: 'weather.when' | 'weather.rain' | 'weather.dry' | 'weather.storm' }
	>
): Promise<string> {
	const weather = await getWeather(family.latitude, family.longitude, family.timezone);
	if (!weather?.hours.length)
		return 'Ich kenne das Wetter gerade nicht. In der App kann man einen Ort einstellen.';
	const now = new Date();
	const nowLocal = `${localDate(now, family.timezone)}T${localTime(now, family.timezone)}`;
	const today = nowLocal.slice(0, 10);
	const at = (h: Hour) =>
		`${h.time.slice(0, 10) === today ? '' : 'morgen '}gegen ${Number(h.time.slice(11, 13))} Uhr`;
	switch (intent.kind) {
		case 'weather.storm': {
			const storm = stormSoon(weather.hours, nowLocal);
			return storm ? stormSay(storm) : 'In den nächsten Stunden ist kein Unwetter in Sicht.';
		}
		case 'weather.rain': {
			if (intent.stop) {
				const stop = rainStops(weather.hours, nowLocal);
				if (stop === null) return 'Gerade regnet es nicht.';
				if (stop === 'later') return 'Ein Ende ist noch nicht in Sicht – es bleibt nass.';
				return `Der Regen hört ${at(stop)} auf.`;
			}
			const next = nextRain(weather.hours, nowLocal);
			if (!next) return 'In den nächsten zwei Tagen sieht es trocken aus.';
			return next.time.slice(0, 13) === nowLocal.slice(0, 13)
				? 'Es regnet gerade oder gleich.'
				: `Regen kommt ${at(next)}, mit ${next.rainProb ?? 50} Prozent Wahrscheinlichkeit.`;
		}
		case 'weather.dry': {
			const win = dryWindow(weather.hours, nowLocal);
			if (!win)
				return 'In den nächsten zwei Tagen finde ich kein trockenes Fenster von drei Stunden.';
			const end = Number(win.end.time.slice(11, 13)) + 1;
			return `Trocken ist es ${at(win.start)} bis ${end} Uhr – das reicht zum Mähen oder für die Wäsche draußen.`;
		}
		case 'weather.when': {
			const day = addDays(today, intent.day);
			const when = intent.day === 1 ? 'Morgen' : 'Heute';
			if (intent.hour !== null) {
				const h = hourAt(weather.hours, day, intent.hour);
				if (!h) return 'Für diese Uhrzeit habe ich keine Vorhersage.';
				return isWet(h)
					? `${when} um ${intent.hour} Uhr regnet es wahrscheinlich, ${h.rainProb ?? 50} Prozent, ${h.temp} Grad.`
					: `${when} um ${intent.hour} Uhr bleibt es wohl trocken, ${h.temp} Grad.`;
			}
			const part = intent.part ?? 'nachmittags';
			const sum = partSummary(weather.hours, day, part);
			if (!sum) return 'Dafür habe ich keine Vorhersage.';
			const word = part.replace(/s$/, '');
			const label = `${when} ${word.charAt(0).toUpperCase()}${word.slice(1)}`;
			return sum.firstWet
				? `${label} regnet es wahrscheinlich, ab etwa ${Number(sum.firstWet.time.slice(11, 13))} Uhr, bei ${sum.temp} Grad.`
				: `${label} bleibt es wohl trocken, bei ${sum.temp} Grad.`;
		}
	}
}

async function weatherText(family: Family, day: number): Promise<string> {
	const weather = await getWeather(family.latitude, family.longitude, family.timezone);
	if (!weather)
		return 'Ich kenne das Wetter gerade nicht. In der App kann man einen Ort einstellen.';
	if (day >= weather.days.length)
		return `So weit reicht die Vorhersage noch nicht. Ich kenne das Wetter bis ${dayWords(weather.days.length - 1, todayFor(family))}.`;
	const d = weather.days[day];
	const rain = d && d.precipitationProbability !== null && d.precipitationProbability >= 50;
	if (day === 0) {
		const now = `Gerade ist es ${weather.current.label.toLowerCase()} bei ${Math.round(weather.current.temperature)} Grad.`;
		const today = d ? ` Heute werden es bis zu ${Math.round(d.tempMax)} Grad.` : '';
		const jacket = weather.current.temperature < 12 || rain ? ' Nimm lieber eine Jacke mit.' : '';
		return `${now}${today}${rain ? ' Es regnet wahrscheinlich.' : ''}${jacket}`;
	}
	if (!d) return 'Für diesen Tag habe ich noch keine Vorhersage.';
	const when = dayWords(day, todayFor(family));
	return `${when.charAt(0).toUpperCase()}${when.slice(1)}: ${d.label}, ${Math.round(d.tempMin)} bis ${Math.round(d.tempMax)} Grad.${rain ? ' Wahrscheinlich regnet es.' : ''}`;
}

async function mealText(ctx: Ctx, day: number, slot: MealSlot | null): Promise<string> {
	const date = addDays(ctx.today, day);
	const meals = await mealsOn(ctx.family.id, date);
	const when = dayWords(day, ctx.today);
	const When = when.charAt(0).toUpperCase() + when.slice(1);
	const label = (s: MealSlot) => (s === 'lunch' ? 'Mittag' : 'Abend');
	if (slot) {
		const meal = meals.find((m) => m.slot === slot);
		return meal
			? `${When} ${label(slot)} gibt es ${meal.title}.`
			: `Für ${when} ${label(slot)} ist noch nichts geplant.`;
	}
	if (day === 0) {
		const next = nextMeal(meals, currentSlot(hourIn(new Date(), ctx.family.timezone)));
		return next
			? `Heute ${label(next.slot)} gibt es ${next.title}.`
			: 'Für heute ist kein Essen mehr geplant.';
	}
	if (meals.length === 0) return `Für ${when} ist noch nichts geplant.`;
	const parts = meals.map((m) => `${m.slot === 'lunch' ? 'mittags' : 'abends'} ${m.title}`);
	return `${When} gibt es ${listJoin(parts)}.`;
}

const WASTE_ARTICLES: Record<string, string> = {
	rest: 'der Restmüll',
	bio: 'die Biotonne',
	paper: 'das Altpapier',
	plastic: 'der Gelbe Sack',
	glass: 'das Altglas',
	bulky: 'der Sperrmüll'
};

function wasteName(p: Pickup) {
	return p.type !== 'other' ? WASTE_ARTICLES[p.type] : pickupLabel(p);
}

async function wasteText(ctx: Ctx, type: Pickup['type'] | null): Promise<string> {
	const pickups = (await pickupsBetween(ctx.family.id, ctx.today, addDays(ctx.today, 28))).filter(
		(p) => !type || p.type === type
	);
	if (pickups.length === 0) {
		return type
			? `In den nächsten vier Wochen ist keine Abholung für ${WASTE_TYPES[type].label} eingetragen.`
			: 'In den nächsten vier Wochen ist keine Müllabholung eingetragen.';
	}
	const first = pickups[0].date;
	const sameDay = pickups.filter((p) => p.date === first);
	const days = dayNumber(first) - dayNumber(ctx.today);
	const when = days <= 6 ? dayWords(days, ctx.today) : `am ${dateWords(first)}`;
	const When = when.charAt(0).toUpperCase() + when.slice(1);
	const names = listJoin(sameDay.map(wasteName));
	const verb = sameDay.length === 1 ? 'kommt' : 'kommen';
	const tip = days === 1 ? ' Heute Abend also rausstellen!' : '';
	const duty = dutySentence(
		await dutiesFor(
			ctx.family.id,
			sameDay.map((p) => p.type),
			first
		)
	);
	return `${When} ${verb} ${names}.${tip}${duty ? ` ${duty}` : ''}`;
}

function choreListText(ctx: Ctx, speaker: Member | null): string {
	if (speaker) {
		const mine = ctx.board.filter((c) =>
			c.slots.some((s) => !s.done && (s.memberId === speaker.id || s.memberId === null))
		);
		if (mine.length === 0) return `Super, ${speaker.displayName}! Du hast heute alles erledigt.`;
		return `${speaker.displayName}, heute ist noch offen: ${listJoin(byUrgency(mine).slice(0, 6).map(spokenChore))}.`;
	}
	const counts = new Map<string, number>();
	let anyone = 0;
	for (const c of ctx.board)
		for (const s of c.slots) {
			if (s.done) continue;
			if (s.memberId) counts.set(s.memberId, (counts.get(s.memberId) ?? 0) + 1);
			else anyone++;
		}
	if (counts.size === 0 && anyone === 0) return 'Heute sind alle Aufgaben erledigt. Super!';
	const parts = [...counts].map(([id, n]) => {
		const name = nameOf(ctx, id)?.displayName ?? 'Jemand';
		return `${name} hat noch ${n === 1 ? 'eine Aufgabe' : `${n} Aufgaben`}`;
	});
	if (anyone)
		parts.push(`${anyone === 1 ? 'eine Aufgabe kann' : `${anyone} Aufgaben kann`} jeder machen`);
	return `${listJoin(parts)}.`;
}

async function countdownReply(
	ctx: Ctx,
	intent: Extract<VoiceIntent, { kind: 'countdown' }>,
	speaker: Member | null,
	reply: (say: string, extra?: Partial<VoiceReply>) => VoiceReply,
	askSpeaker: () => VoiceReply
): Promise<VoiceReply> {
	const { target } = intent;
	const today = ctx.today;
	const days = (date: string) => dayNumber(date) - dayNumber(today);

	if (target.kind === 'birthday') {
		const person = target.memberId ? nameOf(ctx, target.memberId) : speaker;
		if (!person) return askSpeaker();
		const self = person.id === speaker?.id;
		if (!person.birthday) {
			return reply(
				self
					? 'Deinen Geburtstag kenne ich noch nicht. Mama oder Papa können ihn in der App eintragen.'
					: `${person.displayName}s Geburtstag kenne ich noch nicht.`
			);
		}
		const on = nextOccurrence({ date: person.birthday, kind: 'birthday' }, today)!;
		const n = days(on);
		const years = Number(on.slice(0, 4)) - Number(person.birthday.slice(0, 4));
		if (n === 0)
			return reply(
				self
					? `Heute ist dein Geburtstag! Herzlichen Glückwunsch, ${person.displayName}!`
					: `Heute hat ${person.displayName} Geburtstag!`
			);
		const title = self ? 'zu deinem Geburtstag' : `zu ${person.displayName}s Geburtstag`;
		const age =
			years > 0 && years < 120
				? ` Dann ${self ? 'wirst du' : `wird ${person.displayName}`} ${years}.`
				: '';
		if (n === 1) return reply(`Morgen! Nur noch einmal schlafen ${title}.${age}`);
		return reply(`Noch ${n}-mal schlafen ${title}. Das ist am ${dateWords(on)}.${age}`);
	}

	if (target.kind === 'special') {
		const c = (await listCountdowns(ctx.family.id)).find((x) => `countdown:${x.id}` === target.key);
		if (!c) return reply('Diesen Countdown gibt es nicht mehr.');
		const on = nextOccurrence(c, today);
		if (!on) return reply(`${c.title} ist schon vorbei.`);
		return reply(sleepsUntil(days(on), c.title, on));
	}

	if (target.kind === 'holiday') {
		const h = HOLIDAYS.find((x) => x.title === target.title)!;
		const on = nextHoliday(h, today);
		return reply(sleepsUntil(days(on), h.title, on));
	}

	// Was kommt als Nächstes?
	const upcoming = upcomingDays(await specialSources(ctx.family.id), today, 400);
	const holidays = HOLIDAYS.map((h) => ({ title: h.title, on: nextHoliday(h, today) }));
	const next = [
		...upcoming.map((u) => ({
			title: u.kind === 'birthday' ? `${u.title}s Geburtstag` : u.title,
			on: u.on
		})),
		...holidays
	].sort((a, b) => a.on.localeCompare(b.on))[0];
	return reply(sleepsUntil(days(next.on), next.title, next.on));
}

// ---------------------------------------------------------------------------
// Termin per Sprache und Picnic-Korb (P2)

function cap(text: string) {
	return text.charAt(0).toUpperCase() + text.slice(1);
}

function euro(cents: number) {
	return `${(cents / 100).toFixed(2).replace('.', ',')} Euro`;
}

async function eventAddReply(
	ctx: Ctx,
	intent: Extract<VoiceIntent, { kind: 'event.add' }>,
	speaker: Member | null,
	reply: Reply,
	askSpeaker: () => VoiceReply
): Promise<VoiceReply> {
	if (!speaker) return askSpeaker();
	if (!intent.title) {
		return reply('Wie heißt der Termin? Sag zum Beispiel: Trag Freitag um 15 Uhr Zahnarzt ein.');
	}
	const event: VoiceEvent = {
		title: intent.title,
		day: addDays(ctx.today, intent.day),
		time: intent.time,
		memberIds: intent.memberIds
	};
	const when = `${dayWords(intent.day, ctx.today)}${event.time ? ` um ${timeWords(event.time)}` : ''}`;
	const names = event.memberIds
		.map((id) => ctx.members.find((m) => m.id === id)?.displayName)
		.filter(Boolean) as string[];
	const forWhom = names.length ? ` für ${listJoin(names)}` : '';
	// Kinder und Gäste wünschen sich etwas – die Eltern entscheiden
	if (speaker.role !== 'parent') {
		await requestEvent(ctx.family, speaker, event, null);
		return reply(`Ich frage eure Eltern, ob ${event.title} ${when} eingetragen wird.`);
	}
	if (!mayActByVoice(speaker, ctx.activeMember, ctx.voiceSpeaker, ctx.activeVia)) {
		return reply(
			`${speaker.displayName}, sag mir bitte erst mit deiner Stimme oder PIN, dass du es bist.`
		);
	}
	// Termin eines anderen Erwachsenen: der entscheidet selbst
	const other = ctx.members.find(
		(m) => event.memberIds.includes(m.id) && m.role !== 'child' && m.id !== speaker.id
	);
	if (other) {
		await requestEvent(ctx.family, speaker, event, other);
		return reply(
			`Das betrifft ${other.displayName} – ich frage nach, ob ${event.title} ${when} passt.`
		);
	}
	const clashes = await eventClashes(ctx.family, event, ctx.viewer);
	const clash = clashes.length
		? ` Achtung, da ist schon ${listJoin(clashes.slice(0, 2).map((c) => `${c.title} um ${timeWords(c.time)}`))}.`
		: '';
	saveOffer(ctx.deviceId, { action: 'event', at: Date.now(), speakerId: speaker.id, event });
	return reply(`${cap(when)}: ${event.title}${forWhom}.${clash} Soll ich das eintragen?`, {
		pending: { need: 'confirm', action: 'event' }
	});
}

async function picnicReply(ctx: Ctx, speaker: Member | null, reply: Reply): Promise<VoiceReply> {
	if (!mayPlan(ctx, speaker)) {
		return reply('Den Picnic-Korb füllen Mama oder Papa – sie müssen sich dafür kurz anmelden.');
	}
	const account = await getPicnicAccount(ctx.family.id);
	if (!account || account.pending2fa) {
		return reply('Picnic ist noch nicht verbunden. Das geht in der App unter Einkaufen.');
	}
	const list = ctx.lists[0];
	const open = list ? (await listItems(ctx.family.id, list.id)).filter((i) => !i.checked) : [];
	if (!list || !open.length) return reply('Auf der Einkaufsliste steht gerade nichts.');
	// Kinderwünsche nicht einfach mitbestellen – die bestätigen die Eltern in der App
	const childIds = new Set(ctx.members.filter((m) => m.role === 'child').map((m) => m.id));
	const wishes = open.filter((i) => i.addedByMemberId && childIds.has(i.addedByMemberId));
	const items = open.filter((i) => !wishes.includes(i));
	const wishText = wishes.length
		? ` Wünsche der Kinder (${listJoin(wishes.slice(0, 3).map((i) => i.name))}) lege ich nicht dazu – die könnt ihr in der App mitbestellen.`
		: '';
	if (!items.length) return reply(`Auf der Liste stehen nur Wünsche der Kinder.${wishText}`);
	let matches: Awaited<ReturnType<typeof picnicMatches>>;
	try {
		matches = await picnicMatches(ctx.family.id, items);
	} catch {
		return reply('Picnic antwortet gerade nicht. Versuch es bitte später noch einmal.');
	}
	const picks: (PicnicPick & { itemId: string })[] = [];
	const missing: string[] = [];
	for (const item of items.slice(0, matches.length)) {
		const m = matches.find((x) => x.itemId === item.id);
		const product = m?.options.find((o) => o.id === m.chosen) ?? null;
		if (!product) {
			missing.push(item.name);
			continue;
		}
		const count = Math.max(1, Math.min(9, parseInt(item.quantity ?? '', 10) || 1));
		picks.push({ itemId: item.id, name: item.name, count, product });
	}
	if (!picks.length) {
		return reply(`Für die Liste habe ich bei Picnic leider nichts gefunden.${wishText}`);
	}
	const total = picks.reduce((sum, p) => sum + (p.product.priceCents ?? 0) * p.count, 0);
	saveOffer(ctx.deviceId, { action: 'picnic', at: Date.now(), speakerId: speaker.id, picks });
	const miss = missing.length
		? ` Nicht gefunden: ${listJoin(missing.slice(0, 3))}${missing.length > 3 ? ' und mehr' : ''}.`
		: '';
	return reply(
		`Für ${picks.length} von ${picks.length + missing.length} Sachen habe ich etwas bei Picnic gefunden, zusammen etwa ${euro(total)}.${miss}${wishText} Soll ich das in den Korb legen? Daumen hoch reicht.`,
		{ pending: { need: 'confirm', action: 'picnic' } }
	);
}

/** Abfragen, die nur lesen: eine erkannte Aktion aus dem Register geht vor */
const QUERY_KINDS: ReadonlySet<VoiceIntent['kind']> = new Set([
	'navigate',
	'meal',
	'mealplan',
	'agenda',
	'countdown',
	'points',
	'deadlines',
	'schedule',
	'homework',
	'help',
	'missed',
	'departures',
	'whereis'
]);

// ---------------------------------------------------------------------------
// Befehlsregister: Werkzeuge für die Ausführung und Nachfragen

function commandTools(ctx: Ctx, speaker: Member | null, reply: Reply): CommandTools {
	return {
		reply,
		record: (who, kind, summary, undo) => record(ctx, who, kind, summary, undo),
		parent: parentActing(ctx, speaker),
		speaker
	};
}

async function commandAnswer(
	ctx: Ctx,
	pending: Extract<VoicePending, { need: 'params' }>,
	transcript: string,
	reply: Reply
): Promise<VoiceReply | null> {
	const def = commandById(pending.id);
	if (!def) return null;
	if (/^\s*(abbrechen|vergiss es|nichts|stopp?)\W*$/i.test(transcript)) {
		return reply('Okay, abgebrochen.');
	}
	const settings = await commandSettings(ctx.family.id);
	const required = (def.params ?? []).filter((p) => !p.optional).map((p) => p.name);
	const before = required.filter((n) => pending.params[n] === undefined);
	const filled = fillMissing(def, pending.params, before, transcript, matchOptions(ctx, settings));
	// Nichts davon beantwortet: der Satz zählt neu
	if (filled.missing.length === before.length) return null;
	const speaker =
		nameOf(ctx, pending.speakerId ?? undefined) ?? ctx.voiceSpeaker ?? ctx.activeMember;
	return runCommand(ctx, { id: def.id, ...filled }, commandTools(ctx, speaker, reply));
}
