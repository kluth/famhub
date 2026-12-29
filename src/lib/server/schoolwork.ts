/**
 * Hausaufgaben und Klassenarbeiten (P13b): eintragen (auch vom Wochenplan-Foto), Lernplan abhaken,
 * per Sprache abfragen und erledigen, nachmittags einmal erinnern.
 */
import { and, asc, eq, isNull } from 'drizzle-orm';
import { db } from './db/index.js';
import { families, schoolWork, type Family, type Member } from './db/schema.js';
import { FormError, raw, str } from './validation.js';
import { publish } from './events.js';
import { listFamilyMembers } from './families.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { readPhoto } from './photo-ai.js';
import { hourIn } from '#lib/time.js';
import {
	daysUntil,
	examPlan,
	isWorkKind,
	openWork,
	parseWeekPlan,
	replan,
	sameSubject,
	SUBJECT_MAX,
	TITLE_MAX,
	todayStep,
	WEEKPLAN_SCHEMA,
	WEEKPLAN_SYSTEM,
	weekPlanPrompt,
	workName,
	type WeekPlanItem,
	type Work,
	type WorkKind
} from '#lib/schoolwork.js';

export type SchoolWorkRow = typeof schoolWork.$inferSelect;
const MAX_OPEN = 200;

const mayEdit = (by: Member, memberId: string) => by.role === 'parent' || by.id === memberId;

export async function listSchoolWork(familyId: string, memberId?: string) {
	const where = memberId
		? and(eq(schoolWork.familyId, familyId), eq(schoolWork.memberId, memberId))
		: eq(schoolWork.familyId, familyId);
	return db.select().from(schoolWork).where(where).orderBy(asc(schoolWork.dueOn));
}

const asWork = (r: SchoolWorkRow): Work & SchoolWorkRow => ({ ...r, kind: r.kind as WorkKind });

async function getWork(familyId: string, id: string) {
	const [row] = await db
		.select()
		.from(schoolWork)
		.where(and(eq(schoolWork.familyId, familyId), eq(schoolWork.id, id)));
	return row ?? null;
}

function validDate(v: string, today: string) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T12:00:00Z`))) {
		throw new FormError('Bitte ein gültiges Datum wählen.', 'dueOn');
	}
	if (daysUntil(v, today) < -30) throw new FormError('Das Datum liegt zu weit zurück.', 'dueOn');
	return v;
}

async function insertWork(
	family: Family,
	by: Member,
	memberId: string,
	item: WeekPlanItem,
	today: string
) {
	await db.insert(schoolWork).values({
		familyId: family.id,
		memberId,
		kind: item.kind,
		subject: item.subject,
		title: item.title,
		dueOn: item.dueOn,
		plan: item.kind === 'exam' ? examPlan(today, item.dueOn) : [],
		createdBy: by.id
	});
}

async function checkMember(family: Family, by: Member, memberId: string) {
	const people = await listFamilyMembers(family.id);
	if (!people.some((p) => p.id === memberId)) throw new FormError('Person nicht gefunden.');
	if (!mayEdit(by, memberId)) throw new FormError('Das dürfen nur Eltern oder das Kind selbst.');
	const open = await db
		.select({ id: schoolWork.id })
		.from(schoolWork)
		.where(and(eq(schoolWork.familyId, family.id), isNull(schoolWork.doneAt)));
	if (open.length >= MAX_OPEN)
		throw new FormError('Schon sehr viel offen – erst Erledigtes abhaken.');
}

/** Eintrag anlegen oder ändern; bei einer Arbeit mit neuem Datum wird der Lernplan neu verteilt */
export async function saveSchoolWork(family: Family, by: Member, form: FormData) {
	const today = todayFor(family);
	const id = raw(form, 'id');
	const kind = raw(form, 'kind');
	if (!isWorkKind(kind)) throw new FormError('Bitte Hausaufgabe oder Klassenarbeit wählen.');
	const memberId = raw(form, 'memberId') || by.id;
	const subject = str(form, 'subject', { label: 'Fach', max: SUBJECT_MAX, optional: true });
	const title = str(form, 'title', { label: 'Was', max: TITLE_MAX, optional: true });
	if (!subject && !title) throw new FormError('Bitte Fach oder Aufgabe eintragen.', 'title');
	const dueOn = validDate(raw(form, 'dueOn'), today);
	if (id) {
		const old = await getWork(family.id, id);
		if (!old || !mayEdit(by, old.memberId)) throw new FormError('Eintrag nicht gefunden.');
		const plan =
			kind !== 'exam' ? [] : old.dueOn === dueOn ? old.plan : replan(old.plan, today, dueOn);
		await db
			.update(schoolWork)
			.set({ kind, subject, title, dueOn, plan, remindedOn: null })
			.where(eq(schoolWork.id, old.id));
	} else {
		await checkMember(family, by, memberId);
		await insertWork(family, by, memberId, { kind, subject, title, dueOn }, today);
	}
	publish(family.id, 'learn');
}

/** Vorschläge vom Wochenplan-Foto (werden erst nach dem Prüfen gespeichert) */
export async function scanWeekPlan(family: Family, photo: File | null) {
	const today = todayFor(family);
	const items = parseWeekPlan(
		await readPhoto(family, photo, WEEKPLAN_SYSTEM, WEEKPLAN_SCHEMA, weekPlanPrompt(today)),
		today
	);
	if (!items.length) {
		throw new FormError(
			'Auf dem Foto habe ich keine Hausaufgaben oder Arbeiten gefunden.',
			'photo'
		);
	}
	return items;
}

/** Geprüfte Vorschläge übernehmen: pick=0,2,… mit kind_0, subject_0, title_0, dueOn_0 */
export async function acceptWeekPlan(family: Family, by: Member, form: FormData) {
	const today = todayFor(family);
	const memberId = raw(form, 'memberId');
	await checkMember(family, by, memberId);
	const picks = form.getAll('pick').map(String).slice(0, 20);
	if (!picks.length) throw new FormError('Bitte mindestens einen Eintrag auswählen.');
	const existing = (await listSchoolWork(family.id, memberId)).filter((w) => !w.doneAt);
	let added = 0;
	for (const i of picks) {
		if (!/^\d{1,2}$/.test(i)) continue;
		const kind = raw(form, `kind_${i}`);
		const subject = raw(form, `subject_${i}`).trim().slice(0, SUBJECT_MAX);
		const title = raw(form, `title_${i}`).replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX);
		const dueOn = raw(form, `dueOn_${i}`);
		if (!isWorkKind(kind) || (!subject && !title)) continue;
		validDate(dueOn, today);
		// Schon eingetragen (zweimal fotografiert)? Dann nicht doppelt
		const twin = existing.some(
			(w) =>
				w.kind === kind && w.dueOn === dueOn && sameSubject(w.subject, subject) && w.title === title
		);
		if (twin) continue;
		await insertWork(family, by, memberId, { kind, subject, title, dueOn }, today);
		added++;
	}
	publish(family.id, 'learn');
	return added;
}

export async function toggleSchoolWork(family: Family, by: Member, id: string) {
	const old = await getWork(family.id, id);
	if (!old || !mayEdit(by, old.memberId)) throw new FormError('Eintrag nicht gefunden.');
	await db
		.update(schoolWork)
		.set({ doneAt: old.doneAt ? null : new Date() })
		.where(eq(schoolWork.id, old.id));
	publish(family.id, 'learn');
	return !old.doneAt;
}

/** Lernplan-Schritt abhaken (auch am Tablet, ohne Anmeldung: nur der Plan, nichts sonst) */
export async function togglePlanStep(familyId: string, id: string, day: string) {
	const old = await getWork(familyId, id);
	if (!old || old.kind !== 'exam') throw new FormError('Klassenarbeit nicht gefunden.');
	if (!old.plan.some((s) => s.day === day)) throw new FormError('Diesen Lerntag gibt es nicht.');
	const plan = old.plan.map((s) => (s.day === day ? { ...s, done: !s.done } : s));
	await db.update(schoolWork).set({ plan }).where(eq(schoolWork.id, old.id));
	publish(familyId, 'learn');
	return plan.find((s) => s.day === day)!.done;
}

export async function removeSchoolWork(family: Family, by: Member, id: string) {
	const old = await getWork(family.id, id);
	if (!old || !mayEdit(by, old.memberId)) throw new FormError('Eintrag nicht gefunden.');
	await db.delete(schoolWork).where(eq(schoolWork.id, old.id));
	publish(family.id, 'learn');
}

/** Offene Einträge je Kind fürs Tablet */
export async function openSchoolWork(family: Family) {
	const today = todayFor(family);
	return openWork((await listSchoolWork(family.id)).map(asWork), today);
}

/** Sprache: „Mathe-Hausaufgabe fertig“ – die nächste offene Hausaufgabe in dem Fach */
export async function finishHomeworkBySubject(
	family: Family,
	memberId: string,
	subject: string | null
): Promise<string> {
	const today = todayFor(family);
	const open = openWork((await listSchoolWork(family.id, memberId)).map(asWork), today).filter(
		(w) => w.kind === 'homework' && (!subject || sameSubject(w.subject, subject))
	);
	if (!open.length) {
		return subject
			? `Ich finde keine offene Hausaufgabe in ${subject}.`
			: 'Ich finde keine offene Hausaufgabe.';
	}
	if (!subject && open.length > 1) {
		return `Welche? Offen sind: ${open
			.slice(0, 4)
			.map((w) => workName(w))
			.join(', ')}. Sag zum Beispiel „Mathe-Hausaufgabe fertig“.`;
	}
	await db.update(schoolWork).set({ doneAt: new Date() }).where(eq(schoolWork.id, open[0].id));
	publish(family.id, 'learn');
	const rest = open.length - 1;
	return `Super, ${workName(open[0])} ist abgehakt.${rest ? ` Noch ${rest} in ${subject}.` : ''}`;
}

/** Nachmittags einmal: Lernschritt für heute und Hausaufgaben für morgen ans Kind (und die Eltern) */
export const REMIND_FROM_HOUR = 15;

export async function schoolWorkTick(now = new Date()) {
	const rows = await db
		.select({ w: schoolWork, timezone: families.timezone })
		.from(schoolWork)
		.innerJoin(families, eq(families.id, schoolWork.familyId))
		.where(isNull(schoolWork.doneAt));
	for (const { w, timezone } of rows) {
		if (hourIn(now, timezone) < REMIND_FROM_HOUR) continue;
		const today = todayFor({ timezone }, now);
		if (w.remindedOn === today) continue;
		const work = asWork(w);
		const d = daysUntil(w.dueOn, today);
		const step = w.kind === 'exam' ? todayStep(work.plan, today) : null;
		const body =
			w.kind === 'homework' && d === 1
				? `${workName(work)} ist morgen fällig.`
				: step && !step.done
					? `Lernplan für die ${workName(work)}: ${step.step}.`
					: w.kind === 'exam' && d === 1
						? `Morgen ist die ${workName(work)}. Viel Erfolg!`
						: null;
		if (!body) continue;
		const [claimed] = await db
			.update(schoolWork)
			.set({ remindedOn: today })
			.where(and(eq(schoolWork.id, w.id), isNull(schoolWork.doneAt)))
			.returning({ id: schoolWork.id });
		if (!claimed) continue;
		notify(
			{ familyId: w.familyId, memberIds: [w.memberId] },
			{
				kind: 'orga',
				title: w.kind === 'exam' ? '📝 Klassenarbeit' : '📚 Hausaufgabe',
				body,
				url: '/app/hausaufgaben',
				tag: `schoolwork-${w.id}`
			}
		);
	}
}

/** Am Tablet abhaken (Familiengerät, ohne Anmeldung – nur erledigt/offen) */
export async function setWorkDone(familyId: string, id: string, done: boolean) {
	const old = await getWork(familyId, id);
	if (!old) throw new FormError('Eintrag nicht gefunden.');
	await db
		.update(schoolWork)
		.set({ doneAt: done ? new Date() : null })
		.where(eq(schoolWork.id, old.id));
	publish(familyId, 'learn');
	return workName(asWork(old));
}
