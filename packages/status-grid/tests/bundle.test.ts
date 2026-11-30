import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

// The guards of the bundle which a script can check: the styles of the components name no colour of their own, so
// every theme works, and no comment reaches the bundle, which every page of the Data Studio loads.

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

// The components which have styles, and the one which has none: the drawer of a link is the app's own, as it is.
const COMPONENTS = ['interface.vue', 'cells.vue'];
const UNSTYLED = ['drawer.vue'];
const BUNDLE = fileURLToPath(new URL('../dist/index.js', import.meta.url));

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

/** A style block cut in two: the rules of forced-colours mode, and everything else. */
function cut(css: string): { forced: string; rest: string } {
	const start = css.indexOf('@media (forced-colors: active)');
	if (start < 0) return { forced: '', rest: css };

	// The block ends at the brace which closes the one the media query opens.
	let depth = 0;
	let end = css.indexOf('{', start);

	for (; end < css.length; end++) {
		if (css[end] === '{') depth++;
		if (css[end] === '}' && --depth === 0) break;
	}

	return { forced: css.slice(start, end + 1), rest: css.slice(0, start) + css.slice(end + 1) };
}

// The properties which can hold a colour, and the words their values may hold beside lengths and the tokens.
const BORDER = 'border(?:-(?:top|bottom|block|inline)(?:-(?:start|end))?)?(?:-color)?';
const PAINTED = new RegExp(`^(?:color|background(?:-color|-image)?|${BORDER}|outline(?:-color)?|box-shadow|text-shadow|fill|stroke)$`);
const PLAIN_WORDS = ['solid', 'dashed', 'dotted', 'none', 'transparent', 'inherit', 'currentcolor'];
const SYSTEM_COLORS = ['canvas', 'canvastext', 'highlight', 'highlighttext', 'graytext', 'linktext', 'buttonface', 'buttontext', 'field', 'fieldtext'];

// A colour written out: a hex colour, or one of the functions which make a colour.
const LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i;

/**
 * The words of a value which are neither a token of the theme, a custom property of the component, a variable of
 * the app with its fallback, a function nor a length.
 */
function wordsOf(value: string): string[] {
	const bare = value
		.replace(/var\(--theme--[a-z0-9-]+\)/g, ' ')
		.replace(/var\(--sg-[a-z-]+(?:, -?[a-z0-9]+)?\)/g, ' ')
		.replace(/var\(--[a-z-]+, -?[a-z0-9]+\)/g, ' ')
		.replace(/\bcalc\(/g, ' ');

	return (bare.match(/[a-z][a-z-]*/gi) ?? []).map((word) => word.toLowerCase()).filter((word) => !/^(?:px|rem|em|ms|s|deg)$/.test(word));
}

describe('the styles of the components', () => {
	test('every component is one of those which are checked here, or one which has no styles to check', () => {
		const components = readdirSync(fileURLToPath(new URL('../src', import.meta.url))).filter((file) => file.endsWith('.vue'));

		// A new component has to be put on one of the two lists, or its styles would go unchecked.
		expect(components.sort()).toEqual([...COMPONENTS, ...UNSTYLED].sort());

		for (const component of UNSTYLED) expect(read(`../src/${component}`), component).not.toMatch(/<style/);
	});

	for (const component of COMPONENTS) {
		test(`${component}: no comment, which the build would keep in the bundle`, () => {
			const css = styleOf(component);

			expect(css).not.toContain('/*');
			expect(css).not.toContain('*/');
			expect(css).not.toMatch(/^\s*\/\//m);
		});

		test(`${component}: no colour but the tokens of the theme, and the system colours only under forced colours`, () => {
			const { forced, rest } = cut(styleOf(component));

			expect(forced, 'the rules of forced-colours mode').not.toBe('');
			expect(rest).not.toMatch(LITERAL);
			expect(forced).not.toMatch(LITERAL);

			const painted = declarationsOf(rest).filter(([property]) => PAINTED.test(property));
			expect(painted.length).toBeGreaterThan(3);

			for (const [property, value] of painted) {
				for (const word of wordsOf(value)) expect(PLAIN_WORDS, `${property}: ${value}`).toContain(word);
			}

			// Under forced colours the system colours stand in, and nothing else does.
			const systemic = declarationsOf(forced).filter(([property]) => PAINTED.test(property));
			expect(systemic.length).toBeGreaterThan(1);

			for (const [property, value] of systemic) {
				for (const word of wordsOf(value)) expect([...PLAIN_WORDS, ...SYSTEM_COLORS], `${property}: ${value}`).toContain(word);
			}

			// A system colour outside that block would paint a status grid in it for everyone.
			for (const [property, value] of declarationsOf(rest)) {
				for (const word of wordsOf(value)) expect(SYSTEM_COLORS, `${property}: ${value}`).not.toContain(word);
			}
		});
	}

	test('the cells, the swatches of the legend and the wheel keep the colours of their states under forced colours', () => {
		const rules = (css: string) => css.replace(/\s+/g, ' ');

		// These colours are what a status grid says. Left to the mode, every cell would be drawn in the one colour of text.
		expect(rules(cut(styleOf('cells.vue')).forced)).toMatch(/\.sg-svg \{[^}]*forced-color-adjust: none;/);
		expect(rules(cut(styleOf('interface.vue')).forced)).toMatch(/\.sg-swatch, \.sg-wheel svg \{[^}]*forced-color-adjust: none;/);
		expect(rules(cut(styleOf('cells.vue')).forced)).toMatch(/\.sg-ring \{[^}]*stroke: Highlight;/);
	});

	test('the cells and the swatches ask for their colours in print, and nothing else does', () => {
		// A browser leaves backgrounds out of a print, and with them what an SVG is filled with unless it asks.
		const asks = (component: string) => declarationsOf(styleOf(component)).filter(([property]) => property === 'print-color-adjust');

		expect(asks('cells.vue')).toEqual([['print-color-adjust', 'exact']]);
		expect(asks('interface.vue')).toEqual([['print-color-adjust', 'exact']]);
		expect(styleOf('cells.vue').replace(/\s+/g, ' ')).toMatch(/@media print \{ \.sg-svg \{ print-color-adjust: exact; \} \}/);
		expect(styleOf('interface.vue').replace(/\s+/g, ' ')).toMatch(/@media print \{ \.sg-swatch \{ print-color-adjust: exact; \} \}/);
	});

	test('the checks themselves tell a written colour and a named one from a token', () => {
		expect('color: #ff0000;').toMatch(LITERAL);
		expect('background: rgb(0 0 0 / 50%);').toMatch(LITERAL);
		expect('background-color: var(--theme--primary);').not.toMatch(LITERAL);
		expect(wordsOf('var(--theme--border-width) solid var(--theme--form--field--input--border-color)')).toEqual(['solid']);
		expect(wordsOf('1px solid red')).toEqual(['solid', 'red']);
		expect(wordsOf('calc(50% + var(--sg-arrow, 0px) - 5px)')).toEqual([]);
		expect(wordsOf('var(--fast, 125ms) var(--transition, ease)')).toEqual([]);
		expect(wordsOf('1px solid CanvasText')).toEqual(['solid', 'canvastext']);
		expect(PAINTED.test('border-top-color')).toBe(true);
		expect(PAINTED.test('border-bottom-width')).toBe(false);
		expect(PAINTED.test('stroke-width')).toBe(false);
		expect(declarationsOf('.a {\n\tcolor: red;\n\ttransition:\n\t\tcolor 150ms ease-out,\n\t\tinset 150ms ease-out;\n}')).toEqual([
			['color', 'red'],
			['transition', 'color 150ms ease-out, inset 150ms ease-out'],
		]);
		expect(cut('.a { color: red; } @media (forced-colors: active) { .a { color: Canvas; } } .b { color: blue; }')).toEqual({
			forced: '@media (forced-colors: active) { .a { color: Canvas; } }',
			rest: '.a { color: red; }  .b { color: blue; }',
		});
	});
});

describe('the built bundle', () => {
	test('holds no comment, from the styles, the templates or anywhere else', (context) => {
		if (!existsSync(BUNDLE)) {
			console.warn('dist/index.js is not there, so the bundle was not checked for comments. Run `npm run build` first.');
			context.skip();
			return;
		}

		const bundle = readFileSync(BUNDLE, 'utf8');

		expect(bundle.length).toBeGreaterThan(10_000);
		expect(bundle.match(/\/\*|<!--/g) ?? []).toEqual([]);
	});

	test('imports nothing but vue and the extensions SDK', (context) => {
		if (!existsSync(BUNDLE)) {
			context.skip();
			return;
		}

		const bundle = readFileSync(BUNDLE, 'utf8');
		const imported = [...bundle.matchAll(/\bfrom\s*["']([^"']+)["']/g)].map((match) => match[1]!);

		expect(imported.length).toBeGreaterThan(0);
		expect([...new Set(imported)].sort()).toEqual(['@directus/extensions-sdk', 'vue']);
	});
});
