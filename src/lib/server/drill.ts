/**
 * Lern-Übungen (P13): Listen je Kind, laufende Übung je Tablet (Einmaleins, Diktat,
 * Lernwörter), Blatt-Korrektur per Foto.
 */
import { and, asc, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { drillSessions, drillSets, members, type Family, type Member } from './db/schema.js';
import { FormError, raw, str } from './validation.js';
import { publish } from './events.js';
import { listFamilyMembers } from './families.js';
import {
	answerRound,
	feedback,
	isPracticeKind,
	kindFor,
	nextTricky,
	parseRows,
	parseWords,
	roundDone,
	roundSpeech,
	taskSpeech,
	timesRound,
	wordsRound,
	PRACTICE_MODES,
	type PracticeMode,
	type Round
} from '#lib/drill.js';

const UUID = /^[0-9a-f-]{36}$/i;
const MAX_SETS = 30;
/** Nach so langer Pause gilt eine Übung als beendet */
const STALE_MS = 30 * 60_000;

export function listDrillSets(familyId: string) {
	return db
		.select()
		.from(drillSets)
		.where(eq(drillSets.familyId, familyId))
		.orderBy(asc(drillSets.createdAt));
}

async function getSet(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [row] = await db
		.select()
		.from(drillSets)
		.where(and(eq(drillSets.id, id), eq(drillSets.familyId, familyId)));
	return row ?? null;
}

/** Eltern für alle Kinder, Kinder für sich selbst */
function mayEdit(by: Member, memberId: string) {
	return by.role === 'parent' || by.id === memberId;
}

export async function saveDrillSet(family: Pick<Family, 'id'>, by: Member, form: FormData) {
	const id = raw(form, 'id');
	const kind = raw(form, 'kind');
	if (!isPracticeKind(kind)) throw new FormError('Bitte Lernwörter oder Einmaleins wählen.');
	const memberId = raw(form, 'memberId') || by.id;
	const people = await listFamilyMembers(family.id);
	if (!people.some((p) => p.id === memberId)) throw new FormError('Person nicht gefunden.');
	if (!mayEdit(by, memberId)) throw new FormError('Das dürfen nur Eltern oder das Kind selbst.');
	const words = kind === 'words' ? parseWords(raw(form, 'words')) : [];
	const rows = kind === 'times' ? parseRows(form.getAll('rows').map(String)) : [];
	if (kind === 'words' && !words.length) throw new FormError('Bitte Wörter eintragen.', 'words');
	if (kind === 'times' && !rows.length) throw new FormError('Bitte mindestens eine Reihe wählen.');
	const title =
		str(form, 'title', { label: 'Name', max: 60, optional: true }) ||
		(kind === 'times' ? `Einmaleins ${rows.join(', ')}` : 'Lernwörter');
	if (id) {
		const old = await getSet(family.id, id);
		if (!old || !mayEdit(by, old.memberId)) throw new FormError('Liste nicht gefunden.');
		await db
			.update(drillSets)
			.set({
				title,
				words,
				rows,
				memberId,
				// Schwierige, die es nicht mehr gibt, fallen raus
				tricky: old.tricky.filter((t) => kind === 'times' || words.includes(t)),
				updatedAt: new Date()
			})
			.where(eq(drillSets.id, old.id));
	} else {
		const all = await listDrillSets(family.id);
		if (all.length >= MAX_SETS) throw new FormError('Schon sehr viele Listen.');
		await db.insert(drillSets).values({ familyId: family.id, memberId, kind, title, words, rows });
	}
	publish(family.id, 'learn');
}

export async function removeDrillSet(family: Pick<Family, 'id'>, by: Member, id: string) {
	const set = await getSet(family.id, id);
	if (!set) return;
	if (!mayEdit(by, set.memberId))
		throw new FormError('Das dürfen nur Eltern oder das Kind selbst.');
	await db.delete(drillSets).where(eq(drillSets.id, set.id));
	publish(family.id, 'learn');
}

export async function getDrill(deviceId: string, now = new Date()) {
	const [row] = await db
		.select({ session: drillSessions, set: drillSets, name: members.displayName })
		.from(drillSessions)
		.innerJoin(drillSets, eq(drillSets.id, drillSessions.setId))
		.innerJoin(members, eq(members.id, drillSets.memberId))
		.where(eq(drillSessions.deviceId, deviceId));
	if (!row || now.getTime() - row.session.updatedAt.getTime() > STALE_MS) return null;
	return row;
}

/** Übung am Tablet starten; liefert die erste Ansage */
export async function startDrill(
	familyId: string,
	deviceId: string,
	setId: string,
	mode: PracticeMode,
	rnd: () => number = Math.random
) {
	const set = await getSet(familyId, setId);
	if (!set) throw new FormError('Liste nicht gefunden.');
	if (kindFor(mode) !== set.kind) throw new FormError('Diese Liste passt nicht zu der Übung.');
	const tasks =
		set.kind === 'times'
			? timesRound(set.rows, set.tricky, rnd)
			: wordsRound(set.words, set.tricky, rnd);
	const round: Round = { tasks, index: 0, wrong: [], right: 0, retry: 0 };
	const values = { setId: set.id, mode, round, hidden: false, note: null, updatedAt: new Date() };
	await db
		.insert(drillSessions)
		.values({ deviceId, familyId, ...values })
		.onConflictDoUpdate({ target: drillSessions.deviceId, set: values });
	publish(familyId, 'learn');
	const intro =
		mode === 'diktat'
			? `Diktat mit ${tasks.length} Wörtern. Hol Stift und Papier. `
			: mode === 'words'
				? `${tasks.length} Lernwörter. Schau dir jedes an, sag „verdecken“, schreib es auf und sag dann „richtig“ oder „falsch“. `
				: `${PRACTICE_MODES.times}, ${tasks.length} Aufgaben. `;
	return intro + taskSpeech(round, mode);
}

async function save(
	familyId: string,
	deviceId: string,
	patch: Partial<typeof drillSessions.$inferInsert>
) {
	await db
		.update(drillSessions)
		.set({ ...patch, updatedAt: new Date() })
		.where(eq(drillSessions.deviceId, deviceId));
	publish(familyId, 'learn');
}

/** Runde vorbei: Schwierige merken, Übung offen lassen (zum Vergleichen) */
async function finish(setId: string, tricky: string[], round: Round) {
	await db
		.update(drillSets)
		.set({ tricky: nextTricky(tricky, round), updatedAt: new Date() })
		.where(eq(drillSets.id, setId));
}

export const NO_DRILL = 'Gerade wird nicht geübt. Sag zum Beispiel „Frag mich das Einmaleins“.';

/** Einmaleins-Antwort (null = „weiß nicht“) */
export async function answerDrill(familyId: string, deviceId: string, given: number | null) {
	const drill = await getDrill(deviceId);
	if (!drill) return NO_DRILL;
	const { session, set } = drill;
	const mode = session.mode as PracticeMode;
	if (roundDone(session.round)) return roundSpeech(session.round, mode);
	if (mode !== 'times') {
		return mode === 'diktat'
			? 'Beim Diktat sag einfach „weiter“, wenn du das Wort geschrieben hast.'
			: 'Sag „richtig“ oder „falsch“, wenn du das Wort verglichen hast.';
	}
	const task = session.round.tasks[session.round.index];
	const fb = feedback(task, given);
	const round = answerRound(session.round, fb.correct);
	await save(familyId, deviceId, { round, note: fb.say });
	if (roundDone(round)) {
		await finish(set.id, set.tricky, round);
		return `${fb.say} ${roundSpeech(round, mode)}`;
	}
	return `${fb.say} ${taskSpeech(round, mode)}`;
}

/** Lernwörter: selbst verglichen – richtig oder noch üben */
export async function selfCheckDrill(familyId: string, deviceId: string, ok: boolean) {
	const drill = await getDrill(deviceId);
	if (!drill) return NO_DRILL;
	const { session, set } = drill;
	const mode = session.mode as PracticeMode;
	if (mode === 'times') return 'Sag einfach die Zahl.';
	if (mode === 'diktat') return 'Beim Diktat sag „weiter“ für das nächste Wort.';
	if (roundDone(session.round)) return roundSpeech(session.round, mode);
	const round = answerRound(session.round, ok);
	const note = ok ? 'Prima!' : 'Kommt gleich nochmal.';
	await save(familyId, deviceId, { round, hidden: false, note });
	if (roundDone(round)) {
		await finish(set.id, set.tricky, round);
		return `${note} ${roundSpeech(round, mode)}`;
	}
	return `${note} ${taskSpeech(round, mode)}`;
}

/** Lernwörter: Wort verdecken / aufdecken */
export async function hideDrill(familyId: string, deviceId: string, hidden: boolean) {
	const drill = await getDrill(deviceId);
	if (!drill || drill.session.mode !== 'words') return NO_DRILL;
	await save(familyId, deviceId, { hidden, note: null });
	return hidden ? 'Verdeckt. Schreib das Wort auf.' : 'Aufgedeckt. Stimmt es?';
}

/** Diktat: „weiter“ (+1) oder „nochmal“ (0) */
export async function stepDrill(familyId: string, deviceId: string, delta: number) {
	const drill = await getDrill(deviceId);
	if (!drill) return NO_DRILL;
	const { session, set } = drill;
	const mode = session.mode as PracticeMode;
	if (roundDone(session.round)) return roundSpeech(session.round, mode);
	if (delta === 0) return taskSpeech(session.round, mode);
	if (mode === 'times') return answerDrill(familyId, deviceId, null);
	if (mode === 'words')
		return session.hidden ? 'Sag „richtig“ oder „falsch“.' : hideDrill(familyId, deviceId, true);
	const round = answerRound(session.round, true);
	await save(familyId, deviceId, { round, note: null });
	if (roundDone(round)) {
		await finish(set.id, set.tricky, round);
		return roundSpeech(round, mode);
	}
	return taskSpeech(round, mode);
}

export async function endDrill(familyId: string, deviceId: string) {
	await db.delete(drillSessions).where(eq(drillSessions.deviceId, deviceId));
	publish(familyId, 'learn');
}

/** Sets einer Art für ein Kind (für „Frag mich das Einmaleins“) */
export async function drillFor(familyId: string, memberId: string | null, mode: PracticeMode) {
	const all = (await listDrillSets(familyId)).filter((s) => s.kind === kindFor(mode));
	const own = memberId ? all.filter((s) => s.memberId === memberId) : [];
	if (own.length) return own.at(-1)!;
	return all.length === 1 ? all[0] : null;
}

/** Diktat-Blatt nach dem Foto: falsche Wörter als „schwierig“ merken */
export async function markSheet(familyId: string, deviceId: string, wrong: string[]) {
	const drill = await getDrill(deviceId);
	if (!drill) return;
	const keep = wrong.filter((w) => drill.set.words.includes(w));
	await db
		.update(drillSets)
		.set({
			tricky: [...new Set([...keep, ...drill.set.tricky])].slice(0, 20),
			updatedAt: new Date()
		})
		.where(eq(drillSets.id, drill.set.id));
	publish(familyId, 'learn');
}
