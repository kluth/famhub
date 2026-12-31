/**
 * Stylesheets für alte Browser (Fernseher ab etwa 2021, Chromium 76 aufwärts).
 *
 * Tailwind v4 baut für Chrome 111+: Kaskadenebenen (@layer, Chrome 99), oklch/color-mix
 * (111), Bereichs-Media-Queries (104), :where/:is (88), translate/scale (104) … Ältere
 * Browser verwerfen solche Regeln komplett – die Seite wäre ohne Farben und Layout.
 *
 * Hier entsteht aus jedem fertigen Stylesheet eine `.legacy.css`-Fassung, die nur alte
 * Browser laden (static/legacy.js tauscht die Links aus). Moderne Browser bekommen
 * unverändert die Originale.
 */
import { transform, type CustomAtRules, type Visitor } from 'lightningcss';

/** Ältester Browser, für den umgebaut wird (Samsung-Fernseher 2021: Chromium 76) */
export const LEGACY_TARGETS = {
	chrome: 76 << 16,
	safari: (13 << 16) | (1 << 8),
	firefox: 78 << 16
};

/** Pseudoklassen, die Chromium 76 nicht kennt – ein Selektor damit macht die ganze Liste ungültig */
const UNKNOWN_PSEUDO =
	/::?(?:file-selector-button|has\(|dir\(|user-invalid|user-valid|popover-open|modal|open\b|details-content|marker|-moz-|-ms-|host\b|host\(|state\(|picker)/;

/** Inhalt einer Klammer ab Position `open` (zeigt auf „(“); liefert Ende-Index nach „)“ */
function closing(text: string, open: number): number {
	let depth = 0;
	let quote = '';
	for (let i = open; i < text.length; i++) {
		const c = text[i];
		if (quote) {
			if (c === '\\') i++;
			else if (c === quote) quote = '';
		} else if (c === '"' || c === "'") quote = c;
		else if (c === '(' || c === '[') depth++;
		else if (c === ')' || c === ']') {
			depth--;
			if (depth === 0) return i + 1;
		}
	}
	return text.length;
}

/** An Trennzeichen auf oberster Ebene teilen (nicht in Klammern oder Anführungszeichen) */
export function splitTop(text: string, sep: string): string[] {
	const parts: string[] = [];
	let depth = 0;
	let quote = '';
	let start = 0;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (quote) {
			if (c === '\\') i++;
			else if (c === quote) quote = '';
		} else if (c === '"' || c === "'") quote = c;
		else if (c === '(' || c === '[') depth++;
		else if (c === ')' || c === ']') depth--;
		else if (depth === 0 && (sep === ' ' ? /\s/.test(c) : c === sep)) {
			parts.push(text.slice(start, i));
			start = i + 1;
		}
	}
	parts.push(text.slice(start));
	return parts.map((p) => p.trim()).filter((p) => p !== '');
}

/** Alle Vorkommen von `name(` durch fn(inhalt) ersetzen – von hinten nach vorn, innere zuerst */
function replaceCalls(text: string, name: string, fn: (inner: string) => string): string {
	let out = text;
	let cursor = out.length;
	while (cursor > 0) {
		const at = out.lastIndexOf(name + '(', cursor - 1);
		if (at < 0 || (at > 0 && /[\w-]/.test(out[at - 1]))) {
			if (at < 0) break;
			cursor = at;
			continue;
		}
		const end = closing(out, at + name.length);
		out = out.slice(0, at) + fn(out.slice(at + name.length + 1, end - 1)) + out.slice(end);
		cursor = at;
	}
	return out;
}

/** Werte der Custom Properties aus :root/:host (Designfarben von Tailwind und FamHub) */
export function rootVariables(css: string): Map<string, string> {
	const vars = new Map<string, string>();
	const block = /(?:^|[}\s;])(?::root|:host)[^{]*\{([^}]*)\}/g;
	for (const m of css.matchAll(block)) {
		for (const decl of splitTop(m[1], ';')) {
			const colon = decl.indexOf(':');
			if (!decl.startsWith('--') || colon < 0) continue;
			const name = decl.slice(0, colon).trim();
			if (!vars.has(name)) vars.set(name, decl.slice(colon + 1).trim());
		}
	}
	return vars;
}

/** var(--x) auflösen, soweit der Wert bekannt ist (rekursiv, mit Rückfallwert) */
function resolveVars(value: string, vars: Map<string, string>, depth = 0): string {
	if (depth > 8) return value;
	return replaceCalls(value, 'var', (inner) => {
		const [name, ...fallback] = splitTop(inner, ',');
		const known = vars.get(name.trim());
		if (known !== undefined) return resolveVars(known, vars, depth + 1);
		if (fallback.length) return resolveVars(fallback.join(','), vars, depth + 1);
		return `var(${inner})`;
	});
}

/**
 * color-mix() mit Variablen kann Lightning CSS nicht ausrechnen. Bekannte Farben einsetzen;
 * was offen bleibt (currentcolor, Variablen pro Element), wird zur ersten Farbe.
 */
export function resolveColorMix(css: string, vars: Map<string, string>): string {
	return replaceCalls(css, 'color-mix', (inner) => {
		const resolved = resolveVars(inner, vars);
		if (!resolved.includes('var(') && !/currentcolor/i.test(resolved)) {
			return `color-mix(${resolved})`;
		}
		return firstColor(resolved);
	});
}

/** Erste Farbe aus den Argumenten von color-mix (ohne Prozentangabe) */
function firstColor(args: string): string {
	const parts = splitTop(args, ',');
	const color = splitTop(parts[1] ?? 'currentcolor', ' ').filter((p) => !/^[\d.]+%$/.test(p));
	return color.join(' ') || 'currentcolor';
}

/** Selektorliste für alte Browser: :where/:is auflösen, Unbekanntes weglassen */
export function legacySelectors(prelude: string): string | null {
	const out: string[] = [];
	const queue = splitTop(prelude, ',');
	for (let guard = 0; queue.length && guard < 5000; guard++) {
		let sel = queue.shift()!.replace(/:focus-visible/g, ':focus');
		const m = /:(where|is|matches|-webkit-any)\(/.exec(sel);
		if (m) {
			const open = m.index + m[0].length - 1;
			const end = closing(sel, open);
			const options = splitTop(sel.slice(open + 1, end - 1), ',');
			const before = sel.slice(0, m.index);
			const after = sel.slice(end);
			for (const opt of options) queue.push(before + opt + after);
			continue;
		}
		sel = sel.trim();
		if (!sel || UNKNOWN_PSEUDO.test(sel)) continue;
		if (!out.includes(sel)) out.push(sel);
	}
	return out.length ? out.join(',') : null;
}

/** translate/scale/rotate (Chrome 104) als transform schreiben */
function individualTransforms(decl: string): string {
	const m = /^(translate|scale|rotate):(.*?)(!important)?$/s.exec(decl);
	if (!m) return decl;
	const parts = splitTop(m[2], ' ');
	if (!parts.length || parts[0] === 'none') return 'transform:none' + (m[3] ?? '');
	if (m[1] === 'rotate' && parts.length > 1) return decl;
	return `transform:${m[1]}(${parts.join(',')})${m[3] ?? ''}`;
}

/** Durch alle Regeln gehen und Selektoren sowie Deklarationen anpassen (auf minifiziertem CSS) */
export function rewriteRules(css: string): string {
	let out = '';
	let i = 0;
	while (i < css.length) {
		const brace = css.indexOf('{', i);
		const close = css.indexOf('}', i);
		if (brace < 0 || (close >= 0 && close < brace)) {
			// Deklarationen bis zum Ende des Blocks
			const end = close < 0 ? css.length : close;
			out += rewriteDeclarations(css.slice(i, end)) + (close < 0 ? '' : '}');
			i = end + 1;
			continue;
		}
		const prelude = css.slice(i, brace);
		const start = Math.max(prelude.lastIndexOf(';'), prelude.lastIndexOf('}')) + 1;
		const head = prelude.slice(start);
		out += rewriteDeclarations(prelude.slice(0, start));
		if (head.trim().startsWith('@')) {
			out += head + '{';
			i = brace + 1;
			continue;
		}
		const selectors = legacySelectors(head);
		if (selectors === null) {
			// Ganze Regel überspringen
			i = blockEnd(css, brace);
			continue;
		}
		out += selectors + '{';
		i = brace + 1;
	}
	return out;
}

/** Index nach der schließenden „}“ des Blocks, der bei `open` beginnt */
function blockEnd(css: string, open: number): number {
	let depth = 0;
	for (let i = open; i < css.length; i++) {
		if (css[i] === '{') depth++;
		else if (css[i] === '}' && --depth === 0) return i + 1;
	}
	return css.length;
}

/** Farbraum-Angabe in Verläufen („to top in oklab“, Chrome 111) weglassen */
const INTERPOLATION =
	/\s*\bin\s+(?:oklab|oklch|srgb-linear|srgb|lab|lch|hsl|hwb|display-p3|xyz)(?:\s+(?:shorter|longer|increasing|decreasing)\s+hue)?/g;

function rewriteDeclarations(block: string): string {
	if (!block.includes(':')) return block;
	return splitTop(block, ';')
		.map((d) => {
			let out = individualTransforms(d).replace(/(\d)[dsl]v([hwib]|min|max)\b/g, '$1v$2');
			if (/gradient/.test(out) && /\bin\s+(?:ok|srgb|lab|lch|hsl|hwb|display|xyz)/.test(out)) {
				out = out
					.replace(INTERPOLATION, '')
					.replace(/^(--tw-gradient-position:)\s*$/, '$1to bottom');
			}
			return out;
		})
		.join(';');
}

/**
 * Kaskadenebenen auflösen (Chrome 99): „@layer a, b;“ weg, „@layer x { … }“ auspacken.
 * Tailwind schreibt die Blöcke in Ebenenreihenfolge, die Reihenfolge bleibt also erhalten.
 */
export function flattenLayers(css: string): string {
	let out = css;
	for (let guard = 0; guard < 1000; guard++) {
		const m = /@layer\s*[\w.-]*(?:\s*,\s*[\w.-]+)*\s*([;{])/.exec(out);
		if (!m) break;
		if (m[1] === ';') {
			out = out.slice(0, m.index) + out.slice(m.index + m[0].length);
			continue;
		}
		const open = m.index + m[0].length - 1;
		const end = blockEnd(out, open);
		out = out.slice(0, m.index) + out.slice(open + 1, end - 1) + out.slice(end);
	}
	return out;
}

/** Ein Stylesheet in die Fassung für alte Browser umwandeln */
export function legacyCss(css: string, filename = 'style.css'): string {
	const flat = flattenLayers(css);
	const vars = rootVariables(flat);
	const mixed = resolveColorMix(flat, vars);
	const visitor: Visitor<CustomAtRules> = {
		Rule: {
			// Ersatzwerte für @property gelten auch hier; moderne Farbvarianten weglassen
			supports: (rule) => {
				const cond = JSON.stringify(rule.value.condition);
				if (cond.includes('hyphens') || cond.includes('moz-orient')) return rule.value.rules;
				if (cond.includes('color-mix') || cond.includes('lab(')) return [];
				return undefined;
			},
			property: () => [],
			// Container-Abfragen (Chrome 105) kennen alte Browser nicht – Grundgrößen gelten
			container: () => []
		}
	};
	const { code } = transform({
		filename,
		code: Buffer.from(mixed),
		minify: true,
		targets: LEGACY_TARGETS,
		errorRecovery: true,
		visitor
	});
	return rewriteRules(code.toString());
}
