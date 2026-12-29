/**
 * Ausflugs-Assistent (P11): Zielort finden, Wetter dort, Packliste mit Vorlagen,
 * Notizen fürs nächste Mal.
 */
import { and, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { outings, type Family } from './db/schema.js';
import { FormError } from './validation.js';
import { publish } from './events.js';
import { getWeather, searchLocation } from './weather.js';
import { addDays } from '#lib/chores/schedule.js';
import {
	NEXT_TIME_MAX,
	PACK_TEMPLATES,
	addPackItems,
	isPackTemplate,
	nextOuting,
	packSpeech,
	resetPack,
	suggestTemplates,
	togglePack,
	weatherFor,
	weatherLine,
	weatherPackHints,
	type PackItem
} from '#lib/outing-assist.js';

const UUID = /^[0-9a-f-]{36}$/i;

async function getOuting(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [row] = await db
		.select()
		.from(outings)
		.where(and(eq(outings.id, id), eq(outings.familyId, familyId)));
	return row ?? null;
}

async function mustOuting(familyId: string, id: string) {
	const o = await getOuting(familyId, id);
	if (!o) throw new FormError('Ausflug nicht gefunden.');
	return o;
}

export async function outingDetail(
	family: Pick<Family, 'id' | 'timezone'>,
	id: string,
	today: string
) {
	const o = await getOuting(family.id, id);
	if (!o) return null;
	let weather: { line: string; hints: string[]; missing: string[] } | null = null;
	let weatherNote: string | null = null;
	if (o.latitude !== null && o.longitude !== null) {
		const forecast = await getWeather(o.latitude, o.longitude, family.timezone);
		const day = forecast ? weatherFor(forecast.days, o.startOn, today) : null;
		if (day) {
			const hints = weatherPackHints(day);
			const have = new Set(o.packing.map((p) => p.text.toLowerCase()));
			weather = {
				line: weatherLine(o.geoLabel ?? o.place ?? o.title, day, today, addDays(today, 1)),
				hints,
				missing: hints.filter((h) => !have.has(h.toLowerCase()))
			};
		} else {
			weatherNote = forecast
				? 'Das Wetter gibt es etwa eine Woche vorher.'
				: 'Der Wetterdienst antwortet gerade nicht.';
		}
	}
	return { outing: o, weather, weatherNote, suggested: suggestTemplates(o.title, o.place) };
}

/** Zielort suchen (Open-Meteo-Ortssuche) und fürs Wetter merken */
export async function locateOuting(familyId: string, id: string, query: string) {
	const o = await mustOuting(familyId, id);
	const q = query.trim().slice(0, 80);
	if (q.length < 2) throw new FormError('Bitte einen Ort eingeben.', 'where');
	let found;
	try {
		[found] = await searchLocation(q);
	} catch {
		throw new FormError('Die Ortssuche antwortet gerade nicht. Bitte später nochmal.', 'where');
	}
	if (!found) throw new FormError(`„${q}“ nicht gefunden – vielleicht mit Stadt?`, 'where');
	const label = [found.name, found.region].filter(Boolean).join(', ');
	await db
		.update(outings)
		.set({ latitude: found.latitude, longitude: found.longitude, geoLabel: label })
		.where(eq(outings.id, o.id));
	publish(familyId, 'together');
	return label;
}

async function savePacking(familyId: string, id: string, packing: PackItem[]) {
	await db.update(outings).set({ packing }).where(eq(outings.id, id));
	publish(familyId, 'together');
}

/** Vorlage oder eigene Zeilen (eine je Zeile oder mit Komma) zur Packliste */
export async function addPacking(familyId: string, id: string, template: string, lines: string) {
	const o = await mustOuting(familyId, id);
	const add = isPackTemplate(template)
		? PACK_TEMPLATES[template].items
		: lines.split(/[\n,;]/).map((l) => l.trim());
	if (!add.some(Boolean)) throw new FormError('Bitte etwas zum Einpacken eingeben.', 'items');
	const next = addPackItems(o.packing, add);
	await savePacking(familyId, o.id, next);
	return next.length - o.packing.length;
}

export async function togglePacking(familyId: string, id: string, index: number) {
	const o = await mustOuting(familyId, id);
	if (!Number.isInteger(index) || index < 0 || index >= o.packing.length) return;
	await savePacking(familyId, o.id, togglePack(o.packing, index));
}

export async function removePacking(familyId: string, id: string, index: number) {
	const o = await mustOuting(familyId, id);
	if (!Number.isInteger(index) || index < 0 || index >= o.packing.length) return;
	await savePacking(
		familyId,
		o.id,
		o.packing.filter((_, i) => i !== index)
	);
}

/** Nach dem Ausflug: alles wieder offen – die Liste bleibt fürs nächste Mal */
export async function resetPacking(familyId: string, id: string) {
	const o = await mustOuting(familyId, id);
	await savePacking(familyId, o.id, resetPack(o.packing));
}

export async function saveNextTime(familyId: string, id: string, text: string) {
	const o = await mustOuting(familyId, id);
	const note = text.trim().slice(0, NEXT_TIME_MAX) || null;
	await db.update(outings).set({ nextTime: note }).where(eq(outings.id, o.id));
	publish(familyId, 'together');
}

/** Sprache: „Was müssen wir für den Ausflug einpacken?“ */
export async function outingPackVoice(family: Pick<Family, 'id' | 'timezone'>, today: string) {
	const list = await db.select().from(outings).where(eq(outings.familyId, family.id));
	const o = nextOuting(list, today);
	if (!o) return packSpeech(null, null);
	const detail = await outingDetail(family, o.id, today);
	return packSpeech(o, detail?.weather?.line ?? null);
}
