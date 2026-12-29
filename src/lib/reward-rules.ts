/**
 * Belohnungen je Kind und Alter (P18): Eine Belohnung kann nur für bestimmte Kinder gelten oder
 * erst ab einem Alter. Mit 0 Punkten ist sie ein Privileg – man darf es einfach. Reine Logik.
 */
import { ageOn } from './start-view.js';

export type RewardRule = { memberIds: string[]; minAge: number | null; cost: number };
export type RewardViewer = { id: string; role: string; birthday: string | null } | null;

export function isPrivilege(r: Pick<RewardRule, 'cost'>): boolean {
	return r.cost === 0;
}

/** Gilt die Belohnung für diese Person? (Ohne Alter: nur ohne Altersgrenze.) */
export function rewardFits(
	r: RewardRule,
	who: { id: string; birthday: string | null },
	today: string
): boolean {
	if (r.memberIds.length && !r.memberIds.includes(who.id)) return false;
	if (r.minAge === null) return true;
	const age = ageOn(who.birthday, today);
	return age !== null && age >= r.minAge;
}

/**
 * Was sieht wer? Eltern und Gäste alles, Kinder nur das, was für sie gilt; ohne angemeldete
 * Person nur Belohnungen ohne Einschränkung.
 */
export function rewardsFor<T extends RewardRule>(
	list: T[],
	viewer: RewardViewer,
	today: string
): T[] {
	if (!viewer) return list.filter((r) => !r.memberIds.length && r.minAge === null);
	if (viewer.role !== 'child') return list;
	return list.filter((r) => rewardFits(r, viewer, today));
}

/** „nur Lina, Ben · ab 12“ – kurz für die Elternansicht */
export function rewardScope(r: RewardRule, names: (id: string) => string): string {
	const parts: string[] = [];
	if (r.memberIds.length) parts.push(`nur ${r.memberIds.map(names).filter(Boolean).join(', ')}`);
	if (r.minAge !== null) parts.push(`ab ${r.minAge}`);
	return parts.join(' · ');
}
