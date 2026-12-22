import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

// The guards of the bundle which a script can check: the styles of the components name no colour of their own, so
// every theme works, and no comment reaches the bundle, which every Data Studio page loads.

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const COMPONENTS = ['interface.vue', 'row.vue', 'display.vue'];
const BUNDLE = fileURLToPath(new URL('../dist/app.js', import.meta.url));

/**
 * The modules a piece of code asks for, however it is written: `import "x"`, `import a, * as b, { c } from "x"`,
 * `import("x")` and `export … from "x"`. The word "from" alone will not do: the code holds it too, as in `Array.from`.
 */
const importsOf = (code: string) =>
	[
		...code.matchAll(/\bimport\s*(?:[\w$\s,*]*(?:\{[^}]*\})?[\w$\s,*]*\bfrom\s*|\(\s*)?["']([^"']+)["']/g),
		...code.matchAll(/\bexport\s*(?:\*|\{[^}]*\})[\w$\s]*\bfrom\s*["']([^"']+)["']/g),
	].map((match) => match[1]!);

/** The style block of a component: what is between its `<style>` tags. */
function styleOf(component: string): string {
	const source = read(`../src/${component}`);
	const blocks = [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((match) => match[1]!);

	expect(blocks, `${component} has one style block`).toHaveLength(1);
	return blocks[0]!;
}

/** The declarations of a piece of CSS, as pairs of property and value. A value may run over several lines. */
const declarationsOf = (css: string) =>
	[...css.matchAll(/(?:^|[{;])\s*([a-z-]+)\s*:\s*([^;{}]+);/gm)].map((match) => [match[1]!, match[2]!.replace(/\s+/g, ' ').trim()] as const);

/** The rules of a piece of CSS which has no media query in it, as pairs of selectors and declarations. */
const rulesOf = (css: string) =>
	[...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
		(rule) => [rule[1]!.split(',').map((selector) => selector.trim()), declarationsOf(`{${rule[2]!}}`)] as const,
	);

/** A style block cut in two: what is inside the braces of the media query `query`, and everything else. */
function cut(css: string, query: string): { inside: string; rest: string } {
	const start = css.indexOf(`@media (${query})`);
	if (start < 0) return { inside: '', rest: css };

	// The block ends at the brace which closes the one the media query opens.
	const open = css.indexOf('{', start);
	let depth = 0;
	let end = open;

	for (; end < css.length; end++) {
		if (css[end] === '{') depth++;
		if (css[end] === '}' && --depth === 0) break;
	}

	return { inside: css.slice(open + 1, end), rest: css.slice(0, start) + css.slice(end + 1) };
}

// The properties which can hold a colour, the app's own among them, and the words their values may hold beside
// lengths and the tokens.
const PAINTED =
	/^(?:color|background(?:-color|-image)?|border(?:-(?:block|inline)(?:-(?:start|end))?)?(?:-color)?|outline(?:-color)?|box-shadow|text-shadow|fill|stroke|--v-icon-color)$/;
const PLAIN_WORDS = ['solid', 'dashed', 'dotted', 'none', 'transparent', 'inherit', 'currentcolor', 'important'];
const SYSTEM_COLORS = ['canvas', 'canvastext', 'highlight', 'highlighttext', 'graytext', 'linktext', 'buttonface', 'buttontext', 'field', 'fieldtext'];

// A colour written out: a hex colour, or one of the functions which make a colour.
const LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i;

/**
 * The words of a value which are neither a token of the theme, a function nor
 * a length. What a variable falls back to is among them: a colour written
 * there is a colour all the same. A variable which is no token of the theme
 * and has no fallback leaves its own name behind, which is no word a value
 * may hold.
 */
function wordsOf(value: string): string[] {
	const bare = value
		.replace(/var\(--theme--[a-z0-9-]+\)/g, ' ')
		.replace(/var\(--[a-z0-9-]+\s*,/g, ' ')
		.replace(/\bcalc\(/g, ' ');

	return (bare.match(/[a-z][a-z-]*/gi) ?? []).map((word) => word.toLowerCase()).filter((word) => !/^(?:px|rem|em|ms|s|deg|fr)$/.test(word));
}

// A class the styles name: ours start with `ir-` (the list and its rows) or `ird-` (the display), beside the two roots.
const CLASS = /\.(-?[_a-z][\w-]*)/gi;
const OWN = /^(?:ir-|ird-|inline-repeater(?:-display)?$)/;

// The states which only a colour would tell apart are in these two: a dragged row and where it lands, a full field
// and a dimmed one.
const FORCED = ['interface.vue', 'row.vue'];

describe('the styles of the components', () => {
	for (const component of COMPONENTS) {
		test(`${component}: no comment, which the build would keep in the bundle`, () => {
			const css = styleOf(component);

			expect(css).not.toContain('/*');
			expect(css).not.toContain('*/');
			expect(css).not.toMatch(/^\s*\/\//m);
		});

		test(`${component}: no colour but the tokens of the theme, and the system colours only under forced colours`, () => {
			const { inside: forced, rest } = cut(styleOf(component), 'forced-colors: active');

			expect(rest).not.toMatch(LITERAL);
			expect(forced).not.toMatch(LITERAL);

			const painted = declarationsOf(rest).filter(([property]) => PAINTED.test(property));
			expect(painted.length).toBeGreaterThan(0);

			for (const [property, value] of painted) {
				for (const word of wordsOf(value)) expect(PLAIN_WORDS, `${property}: ${value}`).toContain(word);
				if (wordsOf(value).every((word) => ['solid', 'dashed', 'dotted', 'important'].includes(word)))
					expect(value, `${property}: ${value}`).toContain('var(--theme--');
			}

			// A system colour outside the rules for forced colours would paint in it for everyone.
			for (const [property, value] of declarationsOf(rest)) {
				for (const word of wordsOf(value)) expect(SYSTEM_COLORS, `${property}: ${value}`).not.toContain(word);
			}

			if (!FORCED.includes(component)) {
				expect(forced).toBe('');
				return;
			}

			// Under forced colours the system colours stand in, and nothing else does: no token of the theme either,
			// which the browser would take away again.
			const systemic = declarationsOf(forced).filter(([property]) => PAINTED.test(property));
			expect(systemic.length).toBeGreaterThan(0);

			for (const [property, value] of systemic) {
				expect(value, `${property}: ${value}`).not.toContain('--theme--');
				expect(
					wordsOf(value).some((word) => SYSTEM_COLORS.includes(word)),
					`${property}: ${value}`,
				).toBe(true);
				for (const word of wordsOf(value)) expect([...PLAIN_WORDS, ...SYSTEM_COLORS], `${property}: ${value}`).toContain(word);
			}
		});

		test(`${component}: the styles are scoped, and name only classes of our own`, () => {
			expect(read(`../src/${component}`)).toMatch(/<style scoped>/);

			// A number with a fraction is no class.
			const classes = [
				...styleOf(component)
					.replace(/\d\.\d/g, '')
					.matchAll(CLASS),
			].map((match) => match[1]!);
			expect(classes.filter((name) => !OWN.test(name))).toEqual([]);
		});

		test(`${component}: a variable of the app which is no token of the theme has a fallback`, () => {
			const used = [...styleOf(component).matchAll(/var\((--[\w-]+)([^)]*)\)/g)].filter((match) => !match[1]!.startsWith('--theme--'));
			expect(used.filter((match) => !match[2]!.includes(',')).map((match) => match[1])).toEqual([]);
		});

		test(`${component}: whatever moves stands still for those who ask for less motion`, () => {
			const { inside: forced, rest: unforced } = cut(styleOf(component), 'forced-colors: active');
			const { inside: reduced, rest } = cut(unforced, 'prefers-reduced-motion: reduce');
			const sets = (wanted: (value: string) => boolean) => (css: string) =>
				rulesOf(css)
					.filter(([, declarations]) => declarations.some(([property, value]) => /^(?:transition|animation)$/.test(property) && wanted(value)))
					.flatMap(([selectors]) => selectors)
					.sort();

			expect(sets(() => true)(forced)).toEqual([]);

			// Every selector which sets a transition or an animation is named again where there is to be none.
			const moving = sets((value) => value !== 'none')(rest);
			expect(sets((value) => value === 'none')(reduced)).toEqual(moving);
			expect(sets((value) => value !== 'none')(reduced)).toEqual([]);
		});
	}

	test('the checks themselves tell a written colour and a named one from a token', () => {
		expect('color: #ff0000;').toMatch(LITERAL);
		expect('background: rgb(0 0 0 / 50%);').toMatch(LITERAL);
		expect('background-color: var(--theme--primary);').not.toMatch(LITERAL);
		expect(wordsOf('1px dashed var(--theme--foreground-subdued)')).toEqual(['dashed']);
		expect(wordsOf('1px solid red')).toEqual(['solid', 'red']);
		expect(wordsOf('transform var(--fast, 125ms) var(--transition, ease)')).toEqual(['transform', 'ease']);
		expect(wordsOf('var(--theme--border-width) solid var(--focus-ring-color, red)')).toEqual(['solid', 'red']);
		expect(wordsOf('var(--theme--primary, blue)')).toEqual(['blue']);
		expect(wordsOf('1px solid var(--border-normal)')).toEqual(['solid', 'var', 'border-normal']);
		expect(wordsOf('calc(var(--theme--border-width) * -2)')).toEqual([]);
		expect(wordsOf('Highlight !important')).toEqual(['highlight', 'important']);
		expect(PAINTED.test('--v-icon-color')).toBe(true);
		expect(PAINTED.test('border-block-start')).toBe(true);
		expect(PAINTED.test('border-radius')).toBe(false);
		expect(declarationsOf('.a {\n\tcolor: red;\n\ttransition:\n\t\ttransform 150ms ease-out,\n\t\tborder-radius 150ms ease-out;\n}')).toEqual([
			['color', 'red'],
			['transition', 'transform 150ms ease-out, border-radius 150ms ease-out'],
		]);
		expect(rulesOf('.a,\n.b > .c {\n\tcolor: red;\n}\n.d { top: 0; }')).toEqual([
			[['.a', '.b > .c'], [['color', 'red']]],
			[['.d'], [['top', '0']]],
		]);
		expect(cut('.a { color: red; }\n@media (forced-colors: active) {\n\t.a { color: Highlight; }\n}\n.b { top: 0; }', 'forced-colors: active')).toEqual({
			inside: '\n\t.a { color: Highlight; }\n',
			rest: '.a { color: red; }\n\n.b { top: 0; }',
		});
	});
});

describe('the components', () => {
	test('options.vue has no styles of its own: it is one stock form', () => {
		expect(read('../src/options.vue')).not.toMatch(/<style/);
	});

	test('no template has a comment, which the build would keep in the bundle', () => {
		for (const component of [...COMPONENTS, 'options.vue']) {
			const template = read(`../src/${component}`).match(/<template>([\s\S]*)<\/template>/);
			expect(template![1], component).not.toContain('<!--');
		}
	});
});

describe('the built bundle', () => {
	test('holds no comment, and imports only vue and the extensions SDK', (context) => {
		if (!existsSync(BUNDLE)) {
			console.warn('dist/app.js is not there: the bundle was not checked. Run `npm run build` first.');
			context.skip();
			return;
		}

		const bundle = readFileSync(BUNDLE, 'utf8');

		expect(bundle.length).toBeGreaterThan(10_000);
		expect(bundle.match(/\/\*/g) ?? []).toEqual([]);
		expect([...new Set(importsOf(bundle))].sort()).toEqual(['@directus/extensions-sdk', 'vue']);
	});

	test('the check finds an import however it is written', () => {
		expect(importsOf('import{ref as e}from"vue";import"a";import b from"b";import*as c from"c";import d,{e}from"d";')).toEqual(['vue', 'a', 'b', 'c', 'd']);
		expect(importsOf('const f=await import("f");export{g}from"g";export*from"h";')).toEqual(['f', 'g', 'h']);
		expect(importsOf('Array.from(",");const text="Remove the row from "links"";')).toEqual([]);
	});
});
