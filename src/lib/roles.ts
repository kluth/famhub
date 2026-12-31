/**
 * Rollen und Anmeldearten: was Gäste dürfen und warum Eltern am Tablet mehr als ein Gesicht
 * brauchen. Läuft im Browser und auf dem Server.
 */

/** Wie jemand am Tablet angemeldet ist */
export type SignInVia = 'pin' | 'tap' | 'face' | 'voice' | 'face+voice' | 'phone';
export const SIGN_IN_VIA: SignInVia[] = ['pin', 'tap', 'face', 'voice', 'face+voice', 'phone'];
export const isSignInVia = (v: unknown): v is SignInVia =>
	typeof v === 'string' && (SIGN_IN_VIA as string[]).includes(v);

type RoleLike = { role: 'parent' | 'child' | 'guest' };

/**
 * Elternaktionen am Tablet: nie mit dem Gesicht allein – ein Foto der Mama reicht sonst. PIN,
 * Handy, Stimme oder Gesicht plus Stimme genügen.
 */
export function parentMayAct(member: RoleLike | null | undefined, via: string | null | undefined) {
	return !!member && member.role === 'parent' && via !== 'face';
}

export const FACE_ONLY_TEXT =
	'Am Gesicht allein ändere ich nichts für Eltern – bitte PIN eingeben oder kurz etwas sagen.';

/** Höchstens so lange gilt ein Gastzugang am Stück */
export const MAX_GUEST_DAYS = 90;

/** Gast noch gültig? (Ohne Ablaufdatum: kein Gast) */
export function guestActive(member: { role: string; guestUntil?: Date | null }, now: Date) {
	return member.role !== 'guest' || (!!member.guestUntil && member.guestUntil > now);
}

/**
 * Was Gäste in der App öffnen dürfen: Übersicht, Kalender lesen, Einkauf, Pinnwand, Bringen &
 * Abholen, Abendroutine, Medizin, Sprachnachrichten. Alles andere (Geld, Fristen, Briefe,
 * Mitglieder, Einstellungen …) bleibt zu.
 */
const GUEST_PATHS = [
	'/app/calendar',
	'/app/shopping',
	'/app/board',
	'/app/escort',
	'/app/evening',
	'/app/health',
	'/app/messages',
	'/app/notifications',
	'/app/more',
	'/app/groessen',
	'/app/durchsage',
	'/app/fernbedienung',
	'/app/uebernachtung',
	'/app/no-family'
];

export function guestMayOpen(path: string) {
	if (path === '/app' || path === '/app/') return true;
	if (path.startsWith('/app/calendar/papierkorb')) return false;
	if (path.startsWith('/app/health/babysitter')) return false;
	return GUEST_PATHS.some((p) => path === p || path.startsWith(p + '/'));
}

export const roleLabel = (role: string) =>
	role === 'parent' ? 'Elternteil' : role === 'guest' ? 'Gast' : 'Kind';

/**
 * Was Kinder mit eigenem Handy öffnen dürfen (P18): eigene Termine sehen, Aufgaben, Pinnwand,
 * Abholung, Abendroutine, Wunschzettel, Nachrichten, Wer ist dran, Besondere Tage. Termine
 * anlegen, Einstellungen, Geld und alles der Eltern bleibt zu.
 */
const CHILD_PATHS = [
	'/app/fotokalender',
	'/app/meilensteine',
	'/app/ich',
	'/app/groessen',
	'/app/lernheft',
	'/app/freunde',
	'/app/calendar',
	'/app/chores',
	'/app/board',
	'/app/escort',
	'/app/evening',
	'/app/wishes',
	'/app/messages',
	'/app/notifications',
	'/app/turns',
	'/app/countdowns',
	'/app/durchsage',
	'/app/fernbedienung',
	'/app/uebernachtung',
	'/app/more',
	// Teilen → FamHub: Klassenchat an die Eltern weitergeben, Pinnwand
	'/app/share',
	'/app/no-family'
];
const CHILD_CLOSED = [
	'/app/calendar/new',
	'/app/calendar/settings',
	'/app/calendar/abos',
	'/app/calendar/papierkorb',
	'/app/calendar/google'
];

export function childMayOpen(path: string) {
	if (path === '/app' || path === '/app/') return true;
	if (CHILD_CLOSED.some((p) => path === p || path.startsWith(p + '/'))) return false;
	return CHILD_PATHS.some((p) => path === p || path.startsWith(p + '/'));
}

/** Darf diese Rolle den Pfad in der App öffnen? Eltern: alles */
export function mayOpen(role: string, path: string) {
	if (role === 'guest') return guestMayOpen(path);
	if (role === 'child') return childMayOpen(path);
	return true;
}
