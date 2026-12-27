/**
 * Fieber und Beschwerden (P7): per Sprache oder in der App notiert, zusammen mit den gegebenen
 * Medikamenten als Verlauf für den Kinderarzt.
 */
import { and, desc, eq, gte } from 'drizzle-orm';
import { db } from './db/index.js';
import { medicationDoses, medications, members, symptomNotes, type Family } from './db/schema.js';
import { FormError, raw, str } from './validation.js';
import { publish } from './events.js';
import { formatTemperature, parseTemperature } from '#lib/health.js';
import { localTime, zonedToUtc } from '#lib/time.js';
import { todayFor } from './today.js';
import { addDays } from '#lib/chores/schedule.js';

const UUID = /^[0-9a-f-]{36}$/i;
export const SYMPTOM_DAYS = 14;

export type SymptomEntry = {
	id: string | null;
	memberId: string;
	at: Date;
	kind: 'temperature' | 'note' | 'dose';
	temperature: number | null;
	text: string;
};

export async function addSymptom(
	family: Pick<Family, 'id'>,
	input: {
		memberId: string;
		temperature: number | null;
		text: string | null;
		createdBy: string | null;
		at?: Date;
	}
) {
	if (input.temperature === null && !input.text) {
		throw new FormError('Bitte eine Temperatur oder Beschwerden angeben.', 'temperature');
	}
	const [member] = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.id, input.memberId), eq(members.familyId, family.id)));
	if (!member) throw new FormError('Für wen?', 'memberId');
	await db.insert(symptomNotes).values({
		familyId: family.id,
		memberId: member.id,
		temperature: input.temperature,
		text: input.text?.slice(0, 200) || null,
		createdBy: input.createdBy,
		...(input.at ? { at: input.at } : {})
	});
	publish(family.id, 'health');
}

/** Formular: Person, Temperatur „38,5“, Beschwerden, optional Uhrzeit heute */
export async function addSymptomFromForm(
	family: Pick<Family, 'id' | 'timezone'>,
	form: FormData,
	createdBy: string,
	now = new Date()
) {
	const tempText = raw(form, 'temperature').trim();
	const temperature = tempText ? parseTemperature(tempText) : null;
	if (tempText && temperature === null) {
		throw new FormError('Temperatur bitte wie „38,5“ (34 bis 43 °C).', 'temperature');
	}
	const text = str(form, 'text', { label: 'Beschwerden', max: 200, optional: true }) || null;
	const time = raw(form, 'time').trim();
	let at: Date | undefined;
	if (time) {
		if (!/^\d{2}:\d{2}$/.test(time)) throw new FormError('Uhrzeit bitte wie „07:30“.', 'time');
		at = zonedToUtc(todayFor(family, now), time, family.timezone);
		if (at > now) at = new Date(at.getTime() - 86_400_000);
	}
	await addSymptom(family, { memberId: raw(form, 'memberId'), temperature, text, createdBy, at });
}

export async function removeSymptom(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(symptomNotes)
		.where(and(eq(symptomNotes.id, id), eq(symptomNotes.familyId, familyId)));
	publish(familyId, 'health');
}

/** Notizen und gegebene Medikamente der letzten Tage, neueste zuerst */
export async function symptomLog(
	family: Pick<Family, 'id' | 'timezone'>,
	memberId: string | null,
	days = SYMPTOM_DAYS,
	now = new Date()
): Promise<SymptomEntry[]> {
	const since = zonedToUtc(addDays(todayFor(family, now), -(days - 1)), '00:00', family.timezone);
	const who = (col: typeof symptomNotes.memberId | typeof medications.memberId) =>
		memberId ? [eq(col, memberId)] : [];
	const [notes, doses] = await Promise.all([
		db
			.select()
			.from(symptomNotes)
			.where(
				and(
					eq(symptomNotes.familyId, family.id),
					gte(symptomNotes.at, since),
					...who(symptomNotes.memberId)
				)
			)
			.orderBy(desc(symptomNotes.at))
			.limit(200),
		db
			.select({
				memberId: medications.memberId,
				name: medications.name,
				dose: medications.dose,
				givenAt: medicationDoses.givenAt
			})
			.from(medicationDoses)
			.innerJoin(medications, eq(medications.id, medicationDoses.medicationId))
			.where(
				and(
					eq(medicationDoses.familyId, family.id),
					gte(medicationDoses.givenAt, since),
					...who(medications.memberId)
				)
			)
			.orderBy(desc(medicationDoses.givenAt))
			.limit(200)
	]);
	const entries: SymptomEntry[] = [
		...notes.map((n) => ({
			id: n.id,
			memberId: n.memberId,
			at: n.at,
			kind: n.temperature !== null ? ('temperature' as const) : ('note' as const),
			temperature: n.temperature,
			text: [n.temperature !== null ? formatTemperature(n.temperature) : null, n.text]
				.filter(Boolean)
				.join(' · ')
		})),
		...doses.map((d) => ({
			id: null,
			memberId: d.memberId,
			at: d.givenAt,
			kind: 'dose' as const,
			temperature: null,
			text: `💊 ${d.name}${d.dose ? ` (${d.dose})` : ''}`
		}))
	];
	return entries.sort((a, b) => b.at.getTime() - a.at.getTime());
}

/** Zum Vorlesen oder Mitnehmen: „Sa 27.12. 08:10 38,5 °C · …“, älteste zuerst */
export function doctorText(
	entries: SymptomEntry[],
	name: string,
	timeZone: string,
	limit = 40
): string {
	const day = new Intl.DateTimeFormat('de-DE', {
		timeZone,
		weekday: 'short',
		day: '2-digit',
		month: '2-digit'
	});
	const lines = entries
		.slice(0, limit)
		.reverse()
		.map((e) => `${day.format(e.at)} ${localTime(e.at, timeZone)}  ${e.text}`);
	return lines.length ? `Verlauf ${name}:\n${lines.join('\n')}` : `Für ${name} ist nichts notiert.`;
}

/** Kurz zum Vorlesen: die letzten Temperaturen und das letzte Medikament */
export function spokenSummary(
	entries: SymptomEntry[],
	name: string,
	timeZone: string,
	today: string
) {
	const when = (d: Date) => {
		const local = new Intl.DateTimeFormat('sv-SE', { timeZone }).format(d);
		const prefix =
			local === today ? '' : local === addDays(today, -1) ? 'gestern ' : `am ${local.slice(8)}. `;
		return `${prefix}um ${localTime(d, timeZone)}`;
	};
	const temps = entries.filter((e) => e.temperature !== null).slice(0, 3);
	const dose = entries.find((e) => e.kind === 'dose');
	const note = entries.find((e) => e.kind === 'note');
	if (!temps.length && !dose && !note)
		return `Für ${name} ist in den letzten Tagen nichts notiert.`;
	const parts: string[] = [];
	if (temps.length) {
		parts.push(
			`${name}: ` +
				temps
					.map((t) => `${when(t.at)} ${formatTemperature(t.temperature!).replace(' °C', ' Grad')}`)
					.join(', ')
		);
	} else parts.push(`${name}: keine Temperatur notiert`);
	if (dose) parts.push(`zuletzt ${dose.text.replace('💊 ', '')} ${when(dose.at)}`);
	if (note) parts.push(`notiert: ${note.text}`);
	return parts.join('. ') + '.';
}
