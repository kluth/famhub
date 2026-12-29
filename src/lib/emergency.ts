/**
 * Notfall-Betreuung (P16): Text der Anfrage und WhatsApp-Link – ohne Datenbank, gut testbar.
 */

export const MAX_RECIPIENTS = 8;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isTime(v: string): boolean {
	return TIME.test(v);
}

/** Deutsche Nummern für wa.me: Ziffern, 0049/0 → 49 */
export function waNumber(phone: string): string | null {
	let digits = phone.replace(/[^\d+]/g, '');
	if (digits.startsWith('+')) digits = digits.slice(1);
	else if (digits.startsWith('00')) digits = digits.slice(2);
	else if (digits.startsWith('0')) digits = `49${digits.slice(1)}`;
	return /^\d{8,15}$/.test(digits) ? digits : null;
}

/** Die Nachricht, die per WhatsApp/SMS rausgeht */
export function requestText(r: {
	family: string;
	children: string[];
	when: string;
	from: string;
	to: string;
	message: string | null;
	url: string;
}): string {
	const kids =
		r.children.length > 1
			? `${r.children.slice(0, -1).join(', ')} und ${r.children.at(-1)}`
			: (r.children[0] ?? 'die Kinder');
	const lines = [
		`Hallo, hier ${r.family}. Kannst du ${r.when} von ${r.from} bis ${r.to} Uhr auf ${kids} aufpassen?`
	];
	if (r.message) lines.push(r.message);
	lines.push(`Bitte kurz zu- oder absagen: ${r.url}`);
	return lines.join('\n');
}

export function waLink(phone: string | null, text: string): string {
	const number = phone ? waNumber(phone) : null;
	return `https://wa.me/${number ?? ''}?text=${encodeURIComponent(text)}`;
}

/** Freie Zeilen „Name, Telefon“ oder „Name 0171 …“ */
export function parseRecipientLines(text: string): { name: string; phone: string | null }[] {
	return text
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean)
		.map((line) => {
			const m = /^(.*?)[,;:]?\s*(\+?[\d][\d\s/()-]{5,})$/.exec(line);
			const name = (m ? m[1] : line).trim().slice(0, 40);
			return { name, phone: m ? m[2].trim().slice(0, 30) : null };
		})
		.filter((r) => r.name.length > 0);
}
