/**
 * Durchsicht (P15): Was mit dem Alter der Kinder mitwachsen sollte (Alters-Check) und was seit
 * Wochen nicht mehr greift (Aufräum-Assistent). Nur Vorschläge – entscheiden tun die Eltern.
 */

/** So lange nicht genutzt, dann schlägt FamHub Archivieren vor */
export const STALE_DAYS = 56;
/** Alters-Check: so viele Tage um den Geburtstag herum sichtbar */
export const AGE_CHECK_BEFORE = 7;
export const AGE_CHECK_AFTER = 21;

const dayNum = (d: string) => Math.round(Date.parse(`${d}T12:00:00Z`) / 86_400_000);

/** Richtwerte fürs Zubettgehen an Schultagen, nach Alter */
export function bedtimeGuide(age: number): string | null {
	if (age < 4) return null;
	if (age <= 5) return '19:00';
	if (age <= 7) return '19:30';
	if (age <= 9) return '20:00';
	if (age <= 11) return '20:30';
	if (age <= 13) return '21:00';
	if (age <= 15) return '21:30';
	return null;
}

/** Geburtstag dieses Jahres (29.2. → 28.2. in Nicht-Schaltjahren) */
function birthdayIn(year: number, birthday: string): string {
	const md = birthday.slice(5);
	const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
	return `${year}-${md === '02-29' && !leap ? '02-28' : md}`;
}

/** Steht ein Geburtstag an oder war er gerade? Dann: welches Alter, an welchem Tag */
export function birthdayWindow(
	birthday: string | null,
	today: string
): { age: number; day: string } | null {
	if (!birthday || !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) return null;
	const year = Number(today.slice(0, 4));
	for (const y of [year - 1, year, year + 1]) {
		const day = birthdayIn(y, birthday);
		const diff = dayNum(day) - dayNum(today);
		if (diff <= AGE_CHECK_BEFORE && diff >= -AGE_CHECK_AFTER) {
			return { age: y - Number(birthday.slice(0, 4)), day };
		}
	}
	return null;
}

export type AgeSuggestion = {
	key: 'bedtime' | 'voice' | 'beliefs' | 'own-phone' | 'rewards';
	text: string;
	/** Direkt übernehmbar (z. B. neue Schlafenszeit) */
	value?: string;
};

export type ChildForCheck = {
	displayName: string;
	birthday: string | null;
	bedtime: string | null;
	voiceByName: boolean;
	beliefs: string[];
	hasAccount: boolean;
};

/** Vorschläge zum Geburtstag – nur, was sich wirklich ändern könnte */
export function ageSuggestions(child: ChildForCheck, age: number): AgeSuggestion[] {
	const out: AgeSuggestion[] = [];
	const guide = bedtimeGuide(age);
	if (guide && child.bedtime && child.bedtime < guide) {
		out.push({
			key: 'bedtime',
			text: `Schlafenszeit ${child.bedtime} – üblich mit ${age} sind etwa ${guide} Uhr.`,
			value: guide
		});
	}
	if (age >= 8 && !child.voiceByName) {
		out.push({
			key: 'voice',
			text: `${child.displayName} könnte am Tablet per Sprache mit Namen abhaken (ohne PIN).`
		});
	}
	if (age >= 8 && child.beliefs.length) {
		out.push({
			key: 'beliefs',
			text: `Noch aktuell, woran ${child.displayName} glaubt (${child.beliefs.join(', ')})?`
		});
	}
	if (age >= 10 && !child.hasAccount) {
		out.push({
			key: 'own-phone',
			text: `Ein eigener Zugang aufs Handy für ${child.displayName}? Dann kommen Aufgaben und Stundenplan direkt an.`
		});
	}
	if (age % 2 === 0 && age >= 6) {
		out.push({ key: 'rewards', text: 'Belohnungen und Punkte noch passend fürs Alter?' });
	}
	return out;
}

export type StaleCandidate = {
	kind: 'chore' | 'reward' | 'rule';
	id: string;
	title: string;
	reason: string;
};

/** Aufräum-Kandidaten: seit 8 Wochen nicht genutzt (und mindestens so alt) */
export function staleItems(
	today: string,
	items: {
		kind: StaleCandidate['kind'];
		id: string;
		title: string;
		created: string;
		lastUsed: string | null;
		reviewOn?: string | null;
	}[],
	kept: Set<string> = new Set()
): StaleCandidate[] {
	const out: StaleCandidate[] = [];
	for (const item of items) {
		if (kept.has(`${item.kind}:${item.id}`)) continue;
		if (item.kind === 'rule') {
			if (item.reviewOn && item.reviewOn <= today) {
				out.push({ ...item, reason: 'Wiedervorlage ist fällig' });
			}
			continue;
		}
		if (dayNum(today) - dayNum(item.created) < STALE_DAYS) continue;
		if (item.lastUsed && dayNum(today) - dayNum(item.lastUsed) < STALE_DAYS) continue;
		const verb = item.kind === 'chore' ? 'erledigt' : 'eingelöst';
		out.push({
			...item,
			reason: item.lastUsed ? `seit 8 Wochen nicht ${verb}` : `noch nie ${verb}`
		});
	}
	return out;
}
