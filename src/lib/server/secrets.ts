/**
 * „Geheim vor …“ und Privates (P4): wer was sieht – in der App, am Tablet, für die KI.
 * Die Regeln selbst stehen in `#lib/presence.ts` (`canSee`).
 */
import type { Device, Family, Member } from './db/schema.js';
import type { Viewer } from '#lib/calendar/filters.js';
import { ageOn } from '#lib/start-view.js';
import { todayFor } from './today.js';
import { raw } from './validation.js';

/** So lange gilt eine Anwesenheits-Meldung der Kamera */
const PRESENCE_TTL_MS = 2 * 60_000;
/** Ab diesem Alter dürfen Kinder Privates anlegen */
export const PRIVATE_FROM_AGE = 10;

/** Wer steht gerade vor diesem Tablet? Für „Geheim vor …“ am Tablet. */
export function kioskViewer(
	device: Pick<Device, 'activeMemberId' | 'activeMemberExpiresAt' | 'presence'>,
	family: Pick<Family, 'visitorsUntil' | 'partyUntil'>,
	now = new Date()
): Viewer {
	const activeId =
		device.activeMemberId && device.activeMemberExpiresAt && device.activeMemberExpiresAt > now
			? device.activeMemberId
			: null;
	const fresh =
		device.presence && now.getTime() - new Date(device.presence.at).getTime() < PRESENCE_TTL_MS
			? device.presence
			: null;
	const present = [...new Set([...(fresh?.ids ?? []), ...(activeId ? [activeId] : [])])];
	const company =
		(family.visitorsUntil && family.visitorsUntil > now) ||
		(family.partyUntil && family.partyUntil > now);
	return { kind: 'kiosk', activeId, present, strangers: Boolean(fresh?.strangers || company) };
}

/** Darf diese Person „Nur für mich“ anlegen? Eltern immer, Kinder ab 10. */
export function mayKeepPrivate(
	member: Pick<Member, 'role' | 'birthday'>,
	family: Pick<Family, 'timezone'>
) {
	if (member.role === 'parent') return true;
	if (member.role !== 'child') return false;
	const age = ageOn(member.birthday, todayFor(family));
	return age !== null && age >= PRIVATE_FROM_AGE;
}

/**
 * Formularfelder `hiddenFrom` (Häkchen je Person) und `private` („Nur für mich“).
 * Niemand kann etwas vor sich selbst verstecken; unbekannte Personen fallen weg.
 */
export function parseSecret(
	form: FormData,
	opts: {
		me: Pick<Member, 'id' | 'role' | 'birthday'>;
		memberIds: readonly string[];
		family: Pick<Family, 'timezone'>;
		allowPrivate?: boolean;
	}
) {
	const hiddenFrom = [
		...new Set(
			form
				.getAll('hiddenFrom')
				.filter((v): v is string => typeof v === 'string')
				.filter((id) => id !== opts.me.id && opts.memberIds.includes(id))
		)
	];
	const privateTo =
		opts.allowPrivate && raw(form, 'private') === 'on' && mayKeepPrivate(opts.me, opts.family)
			? opts.me.id
			: null;
	return { hiddenFrom, privateTo };
}
