/** Ideen-Glas (JJ-19): eigene Ideen der Familie plus mitgelieferte, gezogen nach Wetter und Alter */
import { and, asc, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { boredomIdeas, families, type Family, type Member } from './db/schema.js';
import { publish } from './events.js';
import { FormError, raw, str } from './validation.js';
import { getWeather } from './weather.js';
import { ageOn, DEFAULT_IDEAS, ideaSay, outsideOk, pickIdea, type Idea } from '#lib/boredom.js';
import { localTime } from '#lib/time.js';

const UUID = /^[0-9a-f-]{36}$/i;
export const MAX_IDEAS = 100;
/** Zuletzt gezogene Ideen je Familie (nur im Speicher) */
const recent: Record<string, string[]> = {};

export async function familyIdeas(familyId: string) {
	return db
		.select()
		.from(boredomIdeas)
		.where(eq(boredomIdeas.familyId, familyId))
		.orderBy(asc(boredomIdeas.createdAt));
}

export async function ideasFor(family: Pick<Family, 'id' | 'boredomDefaults'>): Promise<Idea[]> {
	const own = (await familyIdeas(family.id)).map((i) => ({
		id: i.id,
		text: i.text,
		place: i.place,
		minAge: i.minAge
	}));
	return family.boredomDefaults ? [...own, ...DEFAULT_IDEAS] : own;
}

export async function addIdea(familyId: string, form: FormData) {
	const text = str(form, 'text', { label: 'Idee', max: 160 });
	const place = raw(form, 'place');
	if (place !== 'inside' && place !== 'outside' && place !== 'any') {
		throw new FormError('Bitte wählen, wo die Idee passt.', 'place');
	}
	const minAge = Number(raw(form, 'minAge') || '0');
	if (!Number.isInteger(minAge) || minAge < 0 || minAge > 18) {
		throw new FormError('Bitte ein Alter von 0 bis 18 angeben.', 'minAge');
	}
	if ((await familyIdeas(familyId)).length >= MAX_IDEAS) {
		throw new FormError('Das Glas ist voll – bitte erst alte Ideen herausnehmen.');
	}
	await db.insert(boredomIdeas).values({ familyId, text, place, minAge });
	publish(familyId, 'together');
}

export async function removeIdea(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(boredomIdeas)
		.where(and(eq(boredomIdeas.id, id), eq(boredomIdeas.familyId, familyId)));
	publish(familyId, 'together');
}

export async function setDefaults(familyId: string, on: boolean) {
	await db.update(families).set({ boredomDefaults: on }).where(eq(families.id, familyId));
	publish(familyId, 'together');
}

/** „Mir ist langweilig“: eine passende Idee als Satz */
export async function drawIdea(
	family: Family,
	who: Member | null,
	today: string,
	now = new Date()
) {
	const [ideas, weather] = await Promise.all([
		ideasFor(family),
		getWeather(family.latitude, family.longitude, family.timezone).catch(() => null)
	]);
	const hour = Number(localTime(now, family.timezone).slice(0, 2));
	const outside = outsideOk(weather?.current ?? null, hour);
	const idea = pickIdea(ideas, {
		outside,
		age: ageOn(who?.birthday, today),
		recent: recent[family.id] ?? []
	});
	if (idea) recent[family.id] = [...(recent[family.id] ?? []), idea.id].slice(-5);
	return ideaSay(idea, outside);
}
