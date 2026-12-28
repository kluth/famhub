import { fail } from '@sveltejs/kit';

/** Kleine Helfer zum Auslesen und Prüfen von Formularfeldern. */

export class FormError extends Error {
	constructor(
		message: string,
		public readonly field?: string
	) {
		super(message);
	}
}

export function str(
	form: FormData,
	name: string,
	opts: { min?: number; max?: number; label?: string; optional?: boolean } = {}
): string {
	const raw = form.get(name);
	const value = typeof raw === 'string' ? raw.trim() : '';
	const label = opts.label ?? name;
	const min = opts.min ?? (opts.optional ? 0 : 1);
	const max = opts.max ?? 200;
	if (value.length < min) {
		throw new FormError(
			min <= 1 ? `${label} fehlt.` : `${label} muss mindestens ${min} Zeichen haben.`,
			name
		);
	}
	if (value.length > max)
		throw new FormError(`${label} darf höchstens ${max} Zeichen haben.`, name);
	return value;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function email(form: FormData, name = 'email'): string {
	const value = str(form, name, { label: 'E-Mail', max: 254 }).toLowerCase();
	if (!EMAIL_PATTERN.test(value))
		throw new FormError('Bitte eine gültige E-Mail-Adresse angeben.', name);
	return value;
}

export function password(form: FormData, name = 'password'): string {
	const raw = form.get(name);
	const value = typeof raw === 'string' ? raw : '';
	if (value.length < 10)
		throw new FormError('Das Passwort muss mindestens 10 Zeichen haben.', name);
	if (value.length > 256) throw new FormError('Das Passwort ist zu lang.', name);
	return value;
}

export function optionalNumber(
	form: FormData,
	name: string,
	opts: { min: number; max: number; label: string }
): number | null {
	const raw = form.get(name);
	const value = typeof raw === 'string' ? raw.trim().replace(',', '.') : '';
	if (value === '') return null;
	const n = Number(value);
	if (!Number.isFinite(n) || n < opts.min || n > opts.max) {
		throw new FormError(`${opts.label} muss zwischen ${opts.min} und ${opts.max} liegen.`, name);
	}
	return n;
}

/** Wandelt einen FormError in eine 400-Antwort um; alle anderen Fehler (auch redirect) werden weitergeworfen. */
export function formFail(e: unknown, values?: Record<string, string>) {
	if (e instanceof FormError) return fail(400, { error: e.message, field: e.field, values });
	throw e;
}

/** Nur relative, eigene Pfade als Weiterleitungsziel zulassen (kein Open Redirect). */
export function safeRedirectTarget(target: string | null | undefined, fallback = '/app'): string {
	if (!target || !target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) {
		return fallback;
	}
	return target;
}

/** Rohwert eines Formularfelds als String (Dateien und fehlende Felder ergeben ''). */
export function raw(form: FormData, name: string): string {
	const value = form.get(name);
	return typeof value === 'string' ? value : '';
}

/** „Gültig ab/bis“ (P15): leer = immer; bis nicht vor ab */
export function parseValidity(form: FormData) {
	const validFrom = raw(form, 'validFrom') || null;
	const validUntil = raw(form, 'validUntil') || null;
	const DATE = /^\d{4}-\d{2}-\d{2}$/;
	if ((validFrom && !DATE.test(validFrom)) || (validUntil && !DATE.test(validUntil))) {
		throw new FormError('Bitte ein gültiges Datum.', 'validFrom');
	}
	if (validFrom && validUntil && validUntil < validFrom) {
		throw new FormError('„Gültig bis“ liegt vor „gültig ab“.', 'validFrom');
	}
	return { validFrom, validUntil };
}
