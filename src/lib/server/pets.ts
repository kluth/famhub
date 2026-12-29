/**
 * Haustiere (P20c): Tagesablauf mit „erledigt“, Vorsorge (Impfung, Entwurmung), Tierarzt und
 * Tiersitter-Zettel. Haustiere sind keine Personen: keine Anmeldung, keine Begrüßung, keine Ansage.
 */
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import { families, members, noticeLog, petCare, petDone, pets, type Family } from './db/schema.js';
import { FormError, raw, str } from './validation.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { listContacts } from './health.js';
import { isValidDate } from '#lib/special-days.js';
import { hourIn, localTime } from '#lib/time.js';
import {
	CARE_SUGGESTIONS,
	ROUTINE_SUGGESTIONS,
	dueSlots,
	isPetSpecies,
	matchSlot,
	nextCare,
	parseRoutine,
	petCareState,
	sitterSheet,
	slotFromKey,
	slotKey,
	type PetSpecies
} from '#lib/pets.js';

const UUID = /^[0-9a-f-]{36}$/i;
const MAX_PETS = 10;

async function once(familyId: string, key: string) {
	const [fresh] = await db
		.insert(noticeLog)
		.values({ familyId, key })
		.onConflictDoNothing()
		.returning();
	return !!fresh;
}

const speciesOf = (s: string): PetSpecies => (isPetSpecies(s) ? s : 'andere');

function petInput(form: FormData) {
	const species = raw(form, 'species');
	if (!isPetSpecies(species)) throw new FormError('Bitte eine Tierart wählen.', 'species');
	const birthday = raw(form, 'birthday').trim() || null;
	if (birthday && !isValidDate(birthday))
		throw new FormError('Bitte ein gültiges Datum.', 'birthday');
	return {
		name: str(form, 'name', { label: 'Name', max: 30 }),
		species,
		birthday,
		chip: str(form, 'chip', { label: 'Chip', max: 40, optional: true }) || null,
		vetName: str(form, 'vetName', { label: 'Tierarzt', max: 80, optional: true }) || null,
		vetPhone: str(form, 'vetPhone', { label: 'Telefon', max: 40, optional: true }) || null,
		notes: str(form, 'notes', { label: 'Hinweise', max: 800, optional: true }) || null
	};
}

/** Neues Tier – mit Vorschlägen für Tagesablauf und Vorsorge je Tierart */
export async function addPet(familyId: string, form: FormData) {
	const input = petInput(form);
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(pets)
		.where(eq(pets.familyId, familyId));
	if (n >= MAX_PETS) throw new FormError(`Höchstens ${MAX_PETS} Tiere.`);
	const [pet] = await db
		.insert(pets)
		.values({
			familyId,
			...input,
			routine: ROUTINE_SUGGESTIONS[input.species].map((l) => slotKey(parseRoutine(l)[0]))
		})
		.returning({ id: pets.id });
	await db.insert(petCare).values(
		CARE_SUGGESTIONS[input.species].map((c) => ({
			petId: pet.id,
			title: c.title,
			months: c.months
		}))
	);
	publish(familyId, 'health');
	return input.name;
}

async function petOf(familyId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Tier nicht gefunden.');
	const [p] = await db
		.select()
		.from(pets)
		.where(and(eq(pets.id, id), eq(pets.familyId, familyId)));
	if (!p) throw new FormError('Tier nicht gefunden.');
	return p;
}

export async function updatePet(familyId: string, form: FormData) {
	const pet = await petOf(familyId, raw(form, 'id'));
	const routine = parseRoutine(raw(form, 'routine')).map(slotKey);
	await db
		.update(pets)
		.set({ ...petInput(form), routine })
		.where(eq(pets.id, pet.id));
	publish(familyId, 'health');
}

export async function removePet(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db.delete(pets).where(and(eq(pets.id, id), eq(pets.familyId, familyId)));
	publish(familyId, 'health');
}

export async function addPetCare(familyId: string, form: FormData) {
	const pet = await petOf(familyId, raw(form, 'petId'));
	const title = str(form, 'title', { label: 'Was', max: 60 });
	const lastOn = raw(form, 'lastOn').trim() || null;
	const dueOn = raw(form, 'dueOn').trim() || null;
	if (lastOn && !isValidDate(lastOn)) throw new FormError('Bitte ein gültiges Datum.', 'lastOn');
	if (dueOn && !isValidDate(dueOn)) throw new FormError('Bitte ein gültiges Datum.', 'dueOn');
	const mText = raw(form, 'months').trim();
	const months = mText ? Number(mText) : null;
	if (months !== null && (!Number.isInteger(months) || months < 1 || months > 60)) {
		throw new FormError('Abstand bitte in Monaten (1–60).', 'months');
	}
	await db.insert(petCare).values({ petId: pet.id, title, lastOn, months, dueOn });
	publish(familyId, 'health');
}

/** Heute erledigt (Impfung gemacht …): zuletzt = heute, fester Termin entfällt */
export async function petCareDone(familyId: string, id: string, today: string) {
	if (!UUID.test(id)) throw new FormError('Nicht gefunden.');
	await db
		.update(petCare)
		.set({ lastOn: today, dueOn: null })
		.where(
			and(
				eq(petCare.id, id),
				inArray(
					petCare.petId,
					db.select({ id: pets.id }).from(pets).where(eq(pets.familyId, familyId))
				)
			)
		);
	publish(familyId, 'health');
}

export async function removePetCare(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(petCare)
		.where(
			and(
				eq(petCare.id, id),
				inArray(
					petCare.petId,
					db.select({ id: pets.id }).from(pets).where(eq(pets.familyId, familyId))
				)
			)
		);
	publish(familyId, 'health');
}

/** Füttern/Gassi abhaken (oder zurücknehmen) */
export async function togglePetSlot(
	family: Pick<Family, 'id' | 'timezone'>,
	petId: string,
	slot: string,
	memberId: string | null,
	done: boolean
) {
	const pet = await petOf(family.id, petId);
	const parsed = slotFromKey(slot);
	if (!parsed || !pet.routine.includes(slotKey(parsed)))
		throw new FormError('Nicht im Tagesablauf.');
	const day = todayFor(family);
	if (done) {
		await db
			.insert(petDone)
			.values({ petId: pet.id, day, slot: slotKey(parsed), memberId })
			.onConflictDoNothing();
	} else {
		await db
			.delete(petDone)
			.where(
				and(eq(petDone.petId, pet.id), eq(petDone.day, day), eq(petDone.slot, slotKey(parsed)))
			);
	}
	publish(family.id, 'health');
	return { name: pet.name, task: parsed.task };
}

export async function petsOverview(family: Pick<Family, 'id' | 'timezone'>, now = new Date()) {
	const today = todayFor(family, now);
	const list = await db
		.select()
		.from(pets)
		.where(eq(pets.familyId, family.id))
		.orderBy(asc(pets.createdAt));
	const ids = list.map((p) => p.id);
	const [care, done, people] = await Promise.all([
		ids.length
			? db.select().from(petCare).where(inArray(petCare.petId, ids)).orderBy(asc(petCare.createdAt))
			: Promise.resolve([]),
		ids.length
			? db
					.select()
					.from(petDone)
					.where(and(inArray(petDone.petId, ids), eq(petDone.day, today)))
			: Promise.resolve([]),
		db
			.select({ id: members.id, displayName: members.displayName })
			.from(members)
			.where(eq(members.familyId, family.id))
	]);
	const time = localTime(now, family.timezone);
	return {
		today,
		pets: list.map((p) => {
			const species = speciesOf(p.species);
			const routine = parseRoutine(p.routine.join('\n'));
			const doneHere = done.filter((d) => d.petId === p.id);
			return {
				...p,
				species,
				routine: routine.map((s) => {
					const d = doneHere.find((x) => x.slot === slotKey(s));
					return {
						...s,
						key: slotKey(s),
						done: !!d,
						by: d?.memberId ? (people.find((m) => m.id === d.memberId)?.displayName ?? null) : null
					};
				}),
				due: dueSlots(
					routine,
					doneHere.map((d) => d.slot),
					time
				).map((s) => ({ ...s, key: slotKey(s) })),
				care: care
					.filter((c) => c.petId === p.id)
					.map((c) => ({ ...c, next: nextCare(c), state: petCareState(c, today) }))
			};
		})
	};
}

/** Kurz für die Fokus-Karten am Tablet */
export async function petsDue(family: Pick<Family, 'id' | 'timezone'>) {
	const o = await petsOverview(family);
	return o.pets.flatMap((p) =>
		p.due.map((s) => ({ petId: p.id, name: p.name, species: p.species, ...s }))
	);
}

export async function sitterFor(family: Pick<Family, 'id' | 'timezone'>, id: string) {
	if (!UUID.test(id)) return null;
	const o = await petsOverview(family);
	const p = o.pets.find((x) => x.id === id);
	if (!p) return null;
	const contacts = (await listContacts(family.id)).filter((c) => c.kind === 'parent');
	return {
		name: p.name,
		text: sitterSheet({
			name: p.name,
			species: p.species,
			routine: p.routine,
			notes: p.notes,
			vetName: p.vetName,
			vetPhone: p.vetPhone,
			chip: p.chip,
			care: p.care.map((c) => ({ title: c.title, next: c.next })),
			contacts: contacts.map((c) => ({ name: c.name, phone: c.phone }))
		})
	};
}

/** Vorsorge fällig (Impfung, Entwurmung): einmal an die Eltern, tagsüber */
export async function sendPetNotices(now = new Date()) {
	const fams = await db
		.select({ id: families.id, timezone: families.timezone })
		.from(families)
		.where(sql`exists (select 1 from ${pets} where ${pets.familyId} = ${families.id})`);
	for (const family of fams) {
		const hour = hourIn(now, family.timezone);
		if (hour < 9 || hour >= 20) continue;
		const o = await petsOverview(family, now);
		for (const p of o.pets) {
			for (const c of p.care) {
				if (c.state !== 'due' || !c.next) continue;
				const key = `pet:${c.id}:${c.next}`;
				if (!(await once(family.id, key))) continue;
				notify(
					{ familyId: family.id, onlyParents: true },
					{
						kind: 'health',
						title: `🐾 ${p.name}: ${c.title}`,
						body: 'Ist wieder dran – Termin beim Tierarzt machen.',
						url: '/app/tiere',
						tag: key
					}
				);
			}
		}
	}
}

/** Sprache: „Bello ist gefüttert“ – den passenden offenen Eintrag abhaken */
export async function petVoiceDone(
	family: Pick<Family, 'id' | 'timezone'>,
	petId: string,
	task: string | null,
	memberId: string | null,
	now = new Date()
): Promise<string> {
	const o = await petsOverview(family, now);
	const p = o.pets.find((x) => x.id === petId);
	if (!p) return 'Das Tier kenne ich nicht.';
	const slot = matchSlot(
		p.routine,
		p.routine.filter((s) => s.done).map((s) => s.key),
		task,
		localTime(now, family.timezone)
	);
	if (!slot) {
		return task
			? `${task} bei ${p.name} ist heute schon erledigt – oder steht nicht im Tagesablauf.`
			: `Bei ${p.name} ist heute alles erledigt.`;
	}
	await togglePetSlot(family, p.id, slotKey(slot), memberId, true);
	return `Danke! ${p.name}: ${slot.task} (${slot.time}) ist abgehakt.`;
}

/** Sprache: „Hat jemand Bello gefüttert?“ */
export async function petVoiceStatus(
	family: Pick<Family, 'id' | 'timezone'>,
	petId: string | null
): Promise<string> {
	const o = await petsOverview(family);
	const list = petId ? o.pets.filter((p) => p.id === petId) : o.pets;
	if (!list.length) return 'Ich kenne noch kein Tier – eintragen geht in der App unter Haustiere.';
	return list
		.map((p) => {
			const done = p.routine.filter((s) => s.done);
			const due = p.due.map((s) => `${s.task} (${s.time})`);
			const doneText = done.length
				? `erledigt: ${done.map((s) => `${s.task}${s.by ? ` von ${s.by}` : ''}`).join(', ')}`
				: 'heute noch nichts abgehakt';
			return `${p.name}: ${doneText}${due.length ? `. Jetzt dran: ${due.join(', ')}` : ''}.`;
		})
		.join(' ');
}

export function listPetNames(familyId: string) {
	return db.select({ id: pets.id, name: pets.name }).from(pets).where(eq(pets.familyId, familyId));
}
