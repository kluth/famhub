import { describe, expect, it } from 'vitest';
import {
	flattenLayers,
	legacyCss,
	legacySelectors,
	resolveColorMix,
	rewriteRules,
	rootVariables,
	splitTop
} from './legacy-css';

describe('Stylesheets für alte Browser', () => {
	it('teilt nur auf oberster Ebene', () => {
		expect(splitTop('a, b(c, d), "e,f"', ',')).toEqual(['a', 'b(c, d)', '"e,f"']);
		expect(splitTop('var(--x) calc(1px + 2px)', ' ')).toEqual(['var(--x)', 'calc(1px + 2px)']);
	});

	it('löst Kaskadenebenen in Reihenfolge auf', () => {
		const css = '@layer theme, base;@layer base{a{color:red}}@layer utilities{.p{padding:0}}b{x:y}';
		expect(flattenLayers(css)).toBe('a{color:red}.p{padding:0}b{x:y}');
	});

	it('setzt bekannte Farben in color-mix ein, Unbekanntes wird zur ersten Farbe', () => {
		const vars = rootVariables(':root,:host{--accent:#7ee0a8;--ref:var(--accent)}');
		expect(vars.get('--ref')).toBe('var(--accent)');
		expect(resolveColorMix('a{b:color-mix(in srgb, var(--ref) 35%, transparent)}', vars)).toBe(
			'a{b:color-mix(in srgb, #7ee0a8 35%, transparent)}'
		);
		expect(resolveColorMix('a{b:color-mix(in oklab, currentcolor 50%, transparent)}', vars)).toBe(
			'a{b:currentcolor}'
		);
		expect(resolveColorMix('a{b:color-mix(in oklab, var(--nope) 50%, red)}', vars)).toBe(
			'a{b:var(--nope)}'
		);
	});

	it('löst :where/:is auf und lässt unbekannte Selektoren weg', () => {
		expect(legacySelectors(':where(.a>:not(:last-child))')).toBe('.a>:not(:last-child)');
		expect(legacySelectors('x:is(.a,.b) y')).toBe('x.a y,x.b y');
		expect(legacySelectors('*,::after,::file-selector-button')).toBe('*,::after');
		expect(legacySelectors('.a:has(b)')).toBeNull();
		expect(legacySelectors('.btn:focus-visible')).toBe('.btn:focus');
	});

	it('schreibt translate/scale als transform, dvh als vh, entfernt Regeln ohne Selektor', () => {
		expect(rewriteRules('.a{translate:var(--x) var(--y);min-height:100dvh}')).toBe(
			'.a{transform:translate(var(--x),var(--y));min-height:100vh}'
		);
		expect(rewriteRules('.s{scale:1.05}.n{translate:none}')).toBe(
			'.s{transform:scale(1.05)}.n{transform:none}'
		);
		expect(rewriteRules('.k:has(x){color:red}.ok{color:blue}')).toBe('.ok{color:blue}');
		expect(rewriteRules('@media (min-width:1px){.k:has(x){a:b}.o{c:d}}')).toBe(
			'@media (min-width:1px){.o{c:d}}'
		);
	});

	it('macht aus Tailwind-CSS etwas, das Chromium 76 versteht', () => {
		const css = [
			'@layer theme{:root,:host{--color-accent:oklch(80% .12 155)}}',
			'@layer base{*,::after,::file-selector-button{box-sizing:border-box}}',
			'@layer utilities{',
			'.bg-a{background:color-mix(in srgb, var(--color-accent) 35%, transparent)}',
			'@supports (color:color-mix(in lab, red, red)){.bg-a{background:color-mix(in oklab, var(--color-accent) 35%, transparent)}}',
			'.inset-0{inset:0}.px-4{padding-inline:1rem}',
			'@media (width>=40rem){.sm\\:flex{display:flex}}',
			'.grad{--tw-gradient-position:to top in oklab}',
			':where(.space-y-2>:not(:last-child)){margin-block-end:.5rem}',
			'}',
			'@property --tw-x{syntax:"*";inherits:false}',
			'@layer properties{@supports ((-webkit-hyphens:none)) and (not (margin-trim:block)){*{--tw-x:0}}}'
		].join('');
		const out = legacyCss(css);
		for (const modern of [
			'@layer',
			'oklch(',
			'color-mix(',
			':where(',
			'width>=',
			'@property',
			'in oklab',
			'file-selector'
		]) {
			expect(out, modern).not.toContain(modern);
		}
		expect(out).toContain('box-sizing:border-box');
		expect(out).toContain('min-width:40rem');
		expect(out).toMatch(/\.inset-0\{top:0;bottom:0;left:0;right:0\}|\.inset-0\{inset:0\}/);
		expect(out).toContain('--tw-gradient-position:to top');
		expect(out).toContain('--tw-x:0');
		expect(out).toMatch(/\.bg-a\{background:#[0-9a-f]{8}\}/);
	});
});
