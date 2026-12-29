import { BELIEFS, cleanBeliefs } from '#lib/surprises.js';
import { error, fail, redirect } from '@sveltejs/kit';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Actions, PageServerLoad, RequestEvent } from './$types';
import { db } from '#lib/server/db/index.js';
import { devices, members } from '#lib/server/db/schema.js';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { hashSecret } from '#lib/server/crypto.js';
import { getFamilyMember } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { FormError, formFail, str, raw } from '#lib/server/validation.js';
import { PIN_PATTERN, isValidAvatar, isValidColor } from '#lib/profile.js';
import { publish } from '#lib/server/events.js';
import { liveKey } from '#lib/live-topics.js';
import { parseBirthday } from '#lib/server/special-days.js';
import { addSamples, clearSamples, levelOf, sampleCounts } from '#lib/server/biometrics.js';
import { requestEnroll } from '#lib/server/enroll.js';
import { speakerModelReady } from '#lib/server/voice/speaker.js';
import { MIN_SAMPLES, parseVectors, type BiometricKind } from '#lib/biometrics.js';
import { todayFor } from '#lib/server/today.js';
import { accessCounts, lockOutMember } from '#lib/server/sessions.js';
import { hasProfile, parseA11y } from '#lib/a11y.js';
import {
	START_PRESETS,
	ageOn,
	defaultPreset,
	parseStartTopics,
	presetOf,
	startView,
	type StartPreset
} from '#lib/start-view.js';

/** Startseite am Tablet: aktuelle Auswahl, Vorlage, und was ohne Einstellung gälte */
function startSettings(
	target: { id: string; role: string; birthday: string | null; startTopics: string[] | null },
	today: string
) {
	const topics = [...startView(target, today).topics];
	return {
		topics,
		custom: target.startTopics !== null,
		preset: presetOf(topics),
		auto: defaultPreset(target, today),
		age: ageOn(target.birthday, today)
	};
}

function kindOf(form: FormData): BiometricKind {
	return form.get('kind') === 'voice' ? 'voice' : 'face';
}

async function loadTarget(event: RequestEvent, familyId: string) {
	const target = await getFamilyMember(familyId, event.params.id);
	if (!target) error(404, 'Mitglied nicht gefunden.');
	return target;
}

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('members'));
	const target = await loadTarget(event, family.id);
	const isParent = member.role === 'parent';
	const isSelf = target.id === member.id;
	const [counts, tablets] = await Promise.all([
		sampleCounts(family.id),
		isParent
			? db
					.select({ id: devices.id, name: devices.name })
					.from(devices)
					.where(and(eq(devices.familyId, family.id), isNull(devices.revokedAt)))
					.orderBy(desc(devices.createdAt))
			: Promise.resolve([])
	]);
	const access = isParent && !isSelf ? await accessCounts(target) : null;
	return {
		/** Handy verloren (P14): Anmeldungen und Push-Geräte dieser Person */
		access: access && (access.sessions || access.push) ? access : null,
		a11yOn: hasProfile(publicMember(target).a11y),
		biometrics: {
			face: counts[target.id]?.face ?? 0,
			voice: counts[target.id]?.voice ?? 0,
			faceLevel: levelOf(family, 'face'),
			voiceLevel: levelOf(family, 'voice'),
			/** Ohne Sprecher-Modell (nur bei eigener Installation ohne Docker) keine Stimme */
			voiceModel: speakerModelReady(),
			min: MIN_SAMPLES,
			tablets
		},
		target: publicMember(target),
		start: startSettings(target, todayFor(family)),
		pinLocked: !!target.pinLockedUntil && target.pinLockedUntil > new Date(),
		voiceByName: target.voiceByName,
		callName: target.callName ?? '',
		beliefs: BELIEFS.map((b) => ({ ...b, on: target.beliefs.includes(b.key) })),
		can: {
			edit: isParent,
			setPin: isParent && (isSelf || target.role === 'child'),
			clearPin: isParent && target.role === 'child' && !!target.pinHash,
			remove: isParent && !isSelf
		}
	};
};

export const actions: Actions = {
	update: async (event) => {
		const { family } = requireParent(event);
		const target = await loadTarget(event, family.id);
		const form = await event.request.formData();
		try {
			const displayName = str(form, 'displayName', { label: 'Name', max: 40 });
			const avatar = str(form, 'avatar', { label: 'Avatar' });
			const color = str(form, 'color', { label: 'Farbe' });
			if (!isValidAvatar(avatar)) throw new FormError('Bitte einen Avatar auswählen.');
			if (!isValidColor(color)) throw new FormError('Bitte eine Farbe auswählen.');
			const birthday = parseBirthday(form);
			const callName = str(form, 'callName', { label: 'Rufname', max: 30, optional: true }) || null;
			await db
				.update(members)
				.set({
					displayName,
					avatar,
					color,
					birthday,
					callName,
					// Vorlese-Modus (P12) nur für Kinder
					readAloud: target.role === 'child' && form.has('readAloud'),
					// Barrierefreiheitsprofil (P14)
					...parseA11y(form)
				})
				.where(eq(members.id, target.id));
			publish(family.id, 'members');
			return { saved: 'Profil gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},

	setPin: async (event) => {
		const { family, member } = requireParent(event);
		const target = await loadTarget(event, family.id);
		if (target.id !== member.id && target.role !== 'child') {
			return fail(403, { error: 'Die PIN anderer Erwachsener kannst du nicht ändern.' });
		}
		const form = await event.request.formData();
		try {
			const pin = str(form, 'pin', { label: 'PIN', max: 6 });
			if (!PIN_PATTERN.test(pin)) throw new FormError('Die PIN muss aus 4–6 Ziffern bestehen.');
			if (pin !== raw(form, 'pinConfirm')) {
				throw new FormError('Die PINs stimmen nicht überein.');
			}
			await db
				.update(members)
				.set({ pinHash: await hashSecret(pin), pinFailedAttempts: 0, pinLockedUntil: null })
				.where(eq(members.id, target.id));
			publish(family.id, 'members');
			return { saved: 'PIN gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},

	/** Kinderglaube: woran das Kind noch glaubt – Tablet und KI verraten es nie */
	beliefs: async (event) => {
		const { family } = requireParent(event);
		const target = await loadTarget(event, family.id);
		const form = await event.request.formData();
		const beliefs = cleanBeliefs(form.getAll('beliefs').map(String));
		await db.update(members).set({ beliefs }).where(eq(members.id, target.id));
		publish(family.id, 'members');
		return { saved: 'Kinderglaube gespeichert.' };
	},

	voice: async (event) => {
		const { family } = requireParent(event);
		const target = await loadTarget(event, family.id);
		const form = await event.request.formData();
		const voiceByName = form.get('voiceByName') === 'on';
		await db.update(members).set({ voiceByName }).where(eq(members.id, target.id));
		publish(family.id, 'members');
		return { saved: 'Sprachsteuerung gespeichert.' };
	},

	/** Startseite am Tablet: Vorlage, automatisch (nach Rolle/Alter) oder eigene Auswahl */
	start: async (event) => {
		const { family } = requireParent(event);
		const target = await loadTarget(event, family.id);
		const form = await event.request.formData();
		const preset = raw(form, 'preset');
		const startTopics =
			preset === 'auto'
				? null
				: preset in START_PRESETS
					? [...START_PRESETS[preset as StartPreset].topics]
					: parseStartTopics(form.getAll('topics').map(String));
		await db.update(members).set({ startTopics }).where(eq(members.id, target.id));
		publish(family.id, 'members');
		return { saved: 'Startseite gespeichert.' };
	},

	/** Merkmale aus der Kamera dieses Geräts speichern (JSON in `vectors`) */
	bioAdd: async (event) => {
		const { family } = requireParent(event);
		const target = await loadTarget(event, family.id);
		const form = await event.request.formData();
		const kind = kindOf(form);
		let raw: unknown = null;
		try {
			const value = form.get('vectors');
			raw = JSON.parse(typeof value === 'string' ? value : '[]');
		} catch {
			// unten als „zu wenige“ behandelt
		}
		const vectors = parseVectors(raw, kind);
		if (vectors.length < MIN_SAMPLES) return fail(400, { error: 'Zu wenige Aufnahmen.' });
		await addSamples(family.id, target.id, kind, vectors);
		publish(family.id, 'members');
		return { saved: kind === 'face' ? 'Gesicht gespeichert.' : 'Stimme gespeichert.' };
	},

	/** Am Tablet einlernen: das Tablet öffnet Kamera bzw. Mikrofon für diese Person */
	bioRemote: async (event) => {
		const { family } = requireParent(event);
		const target = await loadTarget(event, family.id);
		const form = await event.request.formData();
		const kind = kindOf(form);
		const deviceValue = form.get('deviceId');
		const deviceId = typeof deviceValue === 'string' ? deviceValue : '';
		const [tablet] = await db
			.select({ id: devices.id, name: devices.name })
			.from(devices)
			.where(
				and(eq(devices.id, deviceId), eq(devices.familyId, family.id), isNull(devices.revokedAt))
			);
		if (!tablet) return fail(400, { error: 'Bitte ein Tablet auswählen.' });
		requestEnroll(tablet.id, target, kind, Date.now(), form.get('fresh') === 'on');
		publish(family.id, 'enroll');
		return {
			saved:
				kind === 'face'
					? `Am Tablet „${tablet.name}“ geht jetzt die Kamera auf – ${target.displayName} soll hineinschauen.`
					: `Am Tablet „${tablet.name}“ geht jetzt das Mikrofon auf – ${target.displayName} soll die Sätze nachsprechen.`
		};
	},

	bioClear: async (event) => {
		const { family } = requireParent(event);
		const target = await loadTarget(event, family.id);
		const kind = kindOf(await event.request.formData());
		await clearSamples(family.id, target.id, kind);
		publish(family.id, 'members');
		return { saved: kind === 'face' ? 'Gesicht gelöscht.' : 'Stimme gelöscht.' };
	},

	clearPin: async (event) => {
		const { family } = requireParent(event);
		const target = await loadTarget(event, family.id);
		if (target.role !== 'child') return fail(403, { error: 'Eltern brauchen eine PIN.' });
		await db
			.update(members)
			.set({ pinHash: null, pinFailedAttempts: 0, pinLockedUntil: null })
			.where(eq(members.id, target.id));
		publish(family.id, 'members');
		return { saved: 'PIN entfernt.' };
	},

	lockOut: async (event) => {
		const { family, member } = requireParent(event);
		const target = await loadTarget(event, family.id);
		const done = await lockOutMember(family, member, target.id);
		if (!done) return fail(400, { error: 'Hier gibt es nichts abzumelden.' });
		return {
			saved: `${target.displayName} ist überall abgemeldet (${done.sessions} Anmeldungen, ${done.push} Geräte mit Benachrichtigungen).`
		};
	},

	remove: async (event) => {
		const { family, member } = requireParent(event);
		const target = await loadTarget(event, family.id);
		if (target.id === member.id)
			return fail(400, { error: 'Du kannst dich nicht selbst entfernen.' });
		if (target.role === 'parent') {
			const [{ count }] = await db
				.select({ count: sql<number>`count(*)::int` })
				.from(members)
				.where(and(eq(members.familyId, family.id), eq(members.role, 'parent')));
			if (count <= 1) return fail(400, { error: 'Die Familie braucht mindestens ein Elternteil.' });
		}
		await db.delete(members).where(and(eq(members.id, target.id), eq(members.familyId, family.id)));
		publish(family.id, 'members');
		redirect(303, '/app/members');
	}
};
