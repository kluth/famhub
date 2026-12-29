/** Eigene Routinen aus Bausteinen: anlegen, aus Vorlage, Bausteine ordnen (nur Eltern) */
import { and, asc, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { routines } from './db/schema.js';
import { publish } from './events.js';
import { FormError, raw, str } from './validation.js';
import {
	MAX_ROUTINES,
	MAX_STEPS,
	parsePhrases,
	parseStep,
	readSteps,
	templateByKey,
	type RoutineStep
} from '#lib/routines.js';

const UUID = /^[0-9a-f-]{36}$/i;

export type RoutineRow = typeof routines.$inferSelect & { steps: RoutineStep[] };

export async function listRoutines(familyId: string): Promise<RoutineRow[]> {
	const rows = await db
		.select()
		.from(routines)
		.where(eq(routines.familyId, familyId))
		.orderBy(asc(routines.createdAt));
	return rows.map((r) => ({ ...r, steps: readSteps(r.steps) }));
}

async function getRoutine(familyId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Routine nicht gefunden.');
	const [r] = await db
		.select()
		.from(routines)
		.where(and(eq(routines.familyId, familyId), eq(routines.id, id)));
	if (!r) throw new FormError('Routine nicht gefunden.');
	return { ...r, steps: readSteps(r.steps) };
}

async function ensureRoom(familyId: string) {
	const n = (await listRoutines(familyId)).length;
	if (n >= MAX_ROUTINES) throw new FormError(`Höchstens ${MAX_ROUTINES} Routinen.`);
}

function icon(form: FormData) {
	return [...raw(form, 'icon').trim()].slice(0, 2).join('') || '⚡';
}

export async function createRoutine(familyId: string, form: FormData) {
	await ensureRoom(familyId);
	const name = str(form, 'name', { label: 'Name', max: 40 });
	const phrases = parsePhrases(raw(form, 'phrases'));
	const [r] = await db
		.insert(routines)
		.values({ familyId, name, icon: icon(form), phrases: phrases.length ? phrases : [name] })
		.returning({ id: routines.id });
	publish(familyId, 'family');
	return r.id;
}

export async function createFromTemplate(familyId: string, key: string) {
	const t = templateByKey(key);
	if (!t) throw new FormError('Diese Vorlage gibt es nicht.');
	await ensureRoom(familyId);
	const [r] = await db
		.insert(routines)
		.values({ familyId, name: t.name, icon: t.icon, phrases: t.phrases, steps: t.steps })
		.returning({ id: routines.id });
	publish(familyId, 'family');
	return r.id;
}

export async function updateRoutine(familyId: string, form: FormData) {
	const r = await getRoutine(familyId, raw(form, 'id'));
	const name = str(form, 'name', { label: 'Name', max: 40 });
	const phrases = parsePhrases(raw(form, 'phrases'));
	if (!phrases.length) throw new FormError('Bitte mindestens einen Satz zum Auslösen eintragen.');
	await db
		.update(routines)
		.set({
			name,
			icon: icon(form),
			phrases,
			enabled: form.get('enabled') === 'on',
			parentsOnly: form.get('parentsOnly') === 'on',
			onTablet: form.get('onTablet') === 'on'
		})
		.where(eq(routines.id, r.id));
	publish(familyId, 'family');
}

export async function deleteRoutine(familyId: string, id: string) {
	const r = await getRoutine(familyId, id);
	await db.delete(routines).where(eq(routines.id, r.id));
	publish(familyId, 'family');
}

async function saveSteps(familyId: string, id: string, steps: RoutineStep[]) {
	await db.update(routines).set({ steps }).where(eq(routines.id, id));
	publish(familyId, 'family');
}

export async function addStep(familyId: string, form: FormData) {
	const r = await getRoutine(familyId, raw(form, 'id'));
	if (r.steps.length >= MAX_STEPS) throw new FormError(`Höchstens ${MAX_STEPS} Bausteine.`);
	const step = parseStep({
		kind: raw(form, 'kind'),
		text: raw(form, 'text'),
		items: raw(form, 'items'),
		minutes: raw(form, 'minutes'),
		page: raw(form, 'page'),
		together: raw(form, 'together')
	});
	if (typeof step === 'string') throw new FormError(step);
	await saveSteps(familyId, r.id, [...r.steps, step]);
}

function stepIndex(form: FormData, length: number) {
	const i = Number(raw(form, 'index'));
	if (!Number.isInteger(i) || i < 0 || i >= length) throw new FormError('Baustein nicht gefunden.');
	return i;
}

export async function removeStep(familyId: string, form: FormData) {
	const r = await getRoutine(familyId, raw(form, 'id'));
	const i = stepIndex(form, r.steps.length);
	await saveSteps(
		familyId,
		r.id,
		r.steps.filter((_, k) => k !== i)
	);
}

export async function moveStep(familyId: string, form: FormData) {
	const r = await getRoutine(familyId, raw(form, 'id'));
	const i = stepIndex(form, r.steps.length);
	const j = raw(form, 'dir') === 'up' ? i - 1 : i + 1;
	if (j < 0 || j >= r.steps.length) return;
	const steps = [...r.steps];
	[steps[i], steps[j]] = [steps[j], steps[i]];
	await saveSteps(familyId, r.id, steps);
}

/** Baustein gleichzeitig mit dem davor – oder wieder danach */
export async function toggleTogether(familyId: string, form: FormData) {
	const r = await getRoutine(familyId, raw(form, 'id'));
	const i = stepIndex(form, r.steps.length);
	if (i === 0) throw new FormError('Der erste Baustein hat keinen davor.');
	const steps = r.steps.map((s, k) => {
		if (k !== i) return s;
		const { together, ...rest } = s;
		return together ? rest : { ...rest, together: true };
	}) as RoutineStep[];
	await saveSteps(familyId, r.id, steps);
	return !r.steps[i].together;
}

export async function markRun(id: string) {
	await db.update(routines).set({ lastRunAt: new Date() }).where(eq(routines.id, id));
}
