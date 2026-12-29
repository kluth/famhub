/** Kochassistent am Tablet (P10) – ein Rezept je Tablet, Schritt für Schritt */
import { and, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { cookSessions, dishes, type Member } from './db/schema.js';
import { publish } from './events.js';
import { FormError } from './validation.js';
import { amountAnswer, cookView, stepSpeech } from '#lib/cooking.js';
import { dishIngredients } from '#lib/recipes/dish.js';

/** Nach so langer Pause gilt die Koch-Runde als beendet */
const STALE_MS = 6 * 3_600_000;

export async function getCook(deviceId: string, now = new Date()) {
	const [row] = await db
		.select({ session: cookSessions, dish: dishes })
		.from(cookSessions)
		.innerJoin(dishes, eq(dishes.id, cookSessions.dishId))
		.where(eq(cookSessions.deviceId, deviceId));
	if (!row || now.getTime() - row.session.updatedAt.getTime() > STALE_MS) return null;
	return row;
}

export async function startCook(
	familyId: string,
	deviceId: string,
	dishId: string,
	portions: number,
	kids: boolean
) {
	const [dish] = await db
		.select()
		.from(dishes)
		.where(and(eq(dishes.id, dishId), eq(dishes.familyId, familyId)));
	if (!dish) throw new FormError('Gericht nicht gefunden.');
	if (!dish.steps.length)
		throw new FormError('Für dieses Gericht ist keine Zubereitung hinterlegt.');
	const p = Math.max(1, Math.min(30, Math.round(portions) || dish.servings || 4));
	const values = { step: 0, portions: p, kids, approved: [] as number[], updatedAt: new Date() };
	await db
		.insert(cookSessions)
		.values({ deviceId, familyId, dishId, ...values })
		.onConflictDoUpdate({ target: cookSessions.deviceId, set: { dishId, ...values } });
	publish(familyId, 'meals');
	return stepSpeech(cookView(dish.steps, 0, kids, []));
}

export async function endCook(familyId: string, deviceId: string) {
	await db.delete(cookSessions).where(eq(cookSessions.deviceId, deviceId));
	publish(familyId, 'meals');
}

const NONE = 'Gerade wird nicht gekocht. Öffne am Tablet ein Rezept und tippe auf „Kochen“.';

/** „weiter“ (+1), „zurück“ (−1), „nochmal“ (0) */
export async function moveCook(familyId: string, deviceId: string, delta: number) {
	const cook = await getCook(deviceId);
	if (!cook) return NONE;
	const { session, dish } = cook;
	const current = cookView(dish.steps, session.step, session.kids, session.approved);
	// Im Kinder-Kochmodus geht es an einem gesperrten Schritt nicht vorbei
	if (delta > 0 && current.locked) return stepSpeech(current);
	if (delta > 0 && session.step >= dish.steps.length - 1) {
		return 'Das war der letzte Schritt – guten Appetit! Sag „Kochen beenden“, wenn ihr fertig seid.';
	}
	const step = Math.max(0, Math.min(dish.steps.length - 1, session.step + delta));
	await db
		.update(cookSessions)
		.set({ step, updatedAt: new Date() })
		.where(eq(cookSessions.deviceId, deviceId));
	publish(familyId, 'meals');
	return stepSpeech(cookView(dish.steps, step, session.kids, session.approved));
}

/** Ein Erwachsener gibt den gefährlichen Schritt frei („Ich helfe“) */
export async function approveCook(familyId: string, deviceId: string, by: Member | null) {
	const cook = await getCook(deviceId);
	if (!cook) return NONE;
	const { session, dish } = cook;
	if (by?.role !== 'parent')
		return 'Das bestätigt bitte ein Erwachsener – zum Beispiel: „Ich bin Mama, ich helfe.“';
	const approved = [...new Set([...session.approved, session.step])];
	await db
		.update(cookSessions)
		.set({ approved, updatedAt: new Date() })
		.where(eq(cookSessions.deviceId, deviceId));
	publish(familyId, 'meals');
	return `Danke, ${by.displayName}! ${stepSpeech(cookView(dish.steps, session.step, session.kids, approved))}`;
}

export async function cookAmount(deviceId: string, item: string) {
	const cook = await getCook(deviceId);
	if (!cook) return NONE;
	const { session, dish } = cook;
	return amountAnswer(
		dishIngredients(dish.ingredients, dish.servings, session.portions),
		item,
		session.portions
	);
}

export async function setCookPortions(familyId: string, deviceId: string, portions: number) {
	await db
		.update(cookSessions)
		.set({ portions: Math.max(1, Math.min(30, portions)), updatedAt: new Date() })
		.where(eq(cookSessions.deviceId, deviceId));
	publish(familyId, 'meals');
}
