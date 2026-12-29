/**
 * Kinder-Selbstständig-Modus (P16): Wenn alle Eltern krank sind, führt das Tablet die Kinder
 * kindgerecht durch den Tag – Schritt für Schritt je Tageszeit, mit Notfall-Kontakt.
 */

export type Selfcare = {
	parents: string[];
	meal: string | null;
	contact: { name: string; phone: string } | null;
};

export function selfcareTitle(parents: string[]): string {
	const who =
		parents.length > 1
			? `${parents.slice(0, -1).join(', ')} und ${parents.at(-1)} sind`
			: `${parents[0] ?? 'Mama'} ist`;
	return `${who} krank – heute helft ihr mit!`;
}

/** Was gerade dran ist (Minuten seit Mitternacht) */
export function selfcareStep(nowMin: number, meal: string | null): string {
	if (nowMin < 10 * 60) {
		return 'Anziehen, Zähne putzen, Frühstück: Brot, Müsli oder Obst. Bitte leise sein.';
	}
	if (nowMin < 14 * 60) {
		return `Mittagessen: ${meal ?? 'Brot, Rohkost und Obst'}. Fragt, ob jemand Tee oder Wasser braucht.`;
	}
	if (nowMin < 18 * 60) {
		return 'Ruhig spielen oder Hausaufgaben – und ab und zu Wasser bringen.';
	}
	return 'Abendbrot, Zähne putzen, Schlafanzug – heute früh ins Bett.';
}

export function selfcareContact(contact: Selfcare['contact']): string {
	return contact ? `Im Notfall: ${contact.name} (${contact.phone}) oder 112` : 'Im Notfall: 112';
}
