/**
 * Erinnerungen aufs Handy: Morgen-Erinnerungen („Nicht vergessen“) und dringende Aufgaben.
 * Reine Regeln – Versand in server/reminder-push.ts.
 */

/** Uhrzeit „HH:MM“ in einer Zeitzone */
export function clockIn(date: Date, timeZone: string): string {
	return new Intl.DateTimeFormat('en-GB', {
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23',
		timeZone
	}).format(date);
}

/** Eingestellte Uhrzeit erreicht? `null` heißt: aus */
export function pushDue(clock: string, at: string | null): boolean {
	return at !== null && /^\d{2}:\d{2}$/.test(at) && clock >= at;
}

/** Uhrzeit aus dem Formular: leer = aus, sonst „HH:MM“ */
export function parsePushTime(value: string): string | null | undefined {
	const v = value.trim();
	if (v === '') return null;
	const m = /^(\d{1,2}):(\d{2})$/.exec(v);
	if (!m) return undefined;
	const h = Number(m[1]);
	const min = Number(m[2]);
	if (h > 23 || min > 59) return undefined;
	return `${String(h).padStart(2, '0')}:${m[2]}`;
}

type Person = { id: string; role: string };

/**
 * Wer bekommt die Nachricht? Für ein Kind auch die Eltern (Kinder haben oft kein Handy),
 * für einen Erwachsenen nur er selbst, ohne Person alle.
 */
export function pushAudience(memberIds: readonly string[], people: readonly Person[]): string[] {
	if (!memberIds.length) return [];
	const parents = people.filter((p) => p.role === 'parent').map((p) => p.id);
	const kids = memberIds.some((id) => people.find((p) => p.id === id)?.role !== 'parent');
	return [...new Set([...memberIds, ...(kids ? parents : [])])];
}

/** „📌 Nicht vergessen“ – „🎒 Turnbeutel (Ben)“ */
export function notePush(
	note: { icon: string; text: string; memberId: string | null },
	names: ReadonlyMap<string, string>
): { title: string; body: string } {
	const who = note.memberId ? names.get(note.memberId) : null;
	return {
		title: '📌 Nicht vergessen',
		body: `${note.icon} ${note.text}${who ? ` (${who})` : ''}`
	};
}

/** „❗ Heute dringend“ bzw. „❗ Noch offen und dringend“ */
export function urgentPush(
	chore: { icon: string; title: string },
	who: readonly string[],
	again: boolean
): { title: string; body: string } {
	return {
		title: again ? '❗ Noch offen und dringend' : '❗ Heute dringend',
		body: `${chore.icon} ${chore.title}${who.length ? ` – ${who.join(', ')}` : ''}`
	};
}
