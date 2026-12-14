import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

// The guards of the bundle which a script can check: the styles of the components name no colour of their own, so
// every theme works, read nothing of the app without a fallback, and no comment reaches the bundle, which every
// page of the Data Studio loads.

const SOURCE = fileURLToPath(new URL('../src/', import.meta.url));
const BUNDLE = fileURLToPath(new URL('../dist/index.js', import.meta.url));

const COMPONENTS = readdirSync(SOURCE).filter((name) => name.endsWith('.vue'));

/** The style block of a component: what is between its `<style>` tags. */
function styles(name: string): string {
	const blocks = [...readFileSync(SOURCE + name, 'utf8').matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((match) => match[1]!);

	expect(blocks, `${name} has one style block`).toHaveLength(1);
	return blocks[0]!;
}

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

/** The declarations of a piece of CSS, each as its property and its value. A value may run over several lines. */
const declarationsOf = (css: string) =>
	[...css.matchAll(/(?:^|[{;])\s*([a-z-]+)\s*:\s*([^;{}]+);/gm)].map((match) => [match[1]!, match[2]!.replace(/\s+/g, ' ').trim()] as const);

// The properties which can hold a colour, and the words their values may hold beside lengths and the tokens.
// `--v-icon-color` and `--v-icon-color-hover` are the colours of an icon, which the app's icon reads; `--cp-check`
// is the pattern behind a colour which is not solid.
const BORDER = 'border(?:-(?:block|inline)(?:-(?:start|end))?)?(?:-color)?';
const PAINTED = new RegExp(
	`^(?:color|background(?:-color|-image)?|${BORDER}|outline(?:-color)?|box-shadow|text-shadow|fill|stroke|--v-icon-color(?:-hover)?|--cp-check)$`,
);
const PLAIN_WORDS = ['solid', 'dashed', 'dotted', 'none', 'transparent', 'inherit', 'currentcolor', 'inset'];
const SYSTEM_COLORS = ['canvas', 'canvastext', 'highlight', 'highlighttext', 'graytext', 'linktext', 'buttonface', 'buttontext', 'field', 'fieldtext'];

// The variables of the app which the styles read, each with a fallback, and the ones they set for a component of
// the app to read.
const APP_READ = [
	'--fast',
	'--transition',
	'--focus-ring-color',
	'--focus-ring-offset-invert',
	'--focus-ring-width',
	'--form-column-max-width',
	'--v-card-padding',
];
const APP_SET = ['--focus-ring-offset', '--v-icon-color', '--v-icon-color-hover', '--v-button-min-width'];

// A colour written out: a hex colour, or one of the functions which make a colour.
const LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i;

/**
 * The words of a value which are neither a token of the theme, a custom property of the picker, a variable of the
 * app with its fallback, a function nor a length.
 */
function wordsOf(value: string): string[] {
	const bare = value
		.replace(/var\(--theme--[a-z0-9-]+\)/g, ' ')
		.replace(/var\(--cp-[a-z-]+\)/g, ' ')
		.replace(/var\(--[a-z-]+,[^()]*\)/g, ' ')
		.replace(/\b(?:calc|conic-gradient)\(/g, ' ');

	return (bare.match(/[a-z][a-z-]*/gi) ?? []).map((word) => word.toLowerCase()).filter((word) => !/^(?:px|rem|em|ms|s|deg)$/.test(word));
}

/** The variables a piece of CSS reads which are neither the theme's nor the picker's, and whether each has a fallback. */
const foreignOf = (css: string) =>
	[...css.matchAll(/var\((--[a-z0-9-]+)\s*(,)?/g)]
		.filter((match) => !/^--(?:theme--|cp-)/.test(match[1]!))
		.map((match) => ({ name: match[1]!, fallback: match[2] === ',' }));

describe('the styles of the components', () => {
	test('are those of eight components', () => {
		expect(COMPONENTS.sort()).toEqual(['compare.vue', 'contrast.vue', 'hex.vue', 'interface.vue', 'picker.vue', 'plane.vue', 'scrub.vue', 'swatches.vue']);
	});

	test.each(COMPONENTS)('%s has no comment, which the build would keep in the bundle', (name) => {
		const css = styles(name);

		expect(css).not.toContain('/*');
		expect(css).not.toContain('*/');
		expect(css).not.toMatch(/^\s*\/\//m);
	});

	test.each(COMPONENTS)('%s names no colour but the tokens of the theme, and the system colours only under forced colours', (name) => {
		const { forced, rest } = cut(styles(name));

		expect(forced, 'the rules of forced-colours mode').not.toBe('');
		expect(rest).not.toMatch(LITERAL);
		expect(forced).not.toMatch(LITERAL);

		// Every word of everything which is painted is one which names no colour.
		const painted = declarationsOf(rest).filter(([property]) => PAINTED.test(property));
		expect(painted.length).toBeGreaterThan(1);

		for (const [property, value] of painted) {
			for (const word of wordsOf(value)) expect(PLAIN_WORDS, `${property}: ${value}`).toContain(word);
		}

		// Under forced colours the system colours stand in, and nothing else does: the browser would take a token of
		// the theme away.
		const systemic = declarationsOf(forced).filter(([property]) => PAINTED.test(property));
		expect(systemic.length).toBeGreaterThan(0);

		for (const [property, value] of systemic) {
			expect(value, `${property}: ${value}`).not.toContain('--theme--');
			for (const word of wordsOf(value)) expect([...PLAIN_WORDS, ...SYSTEM_COLORS], `${property}: ${value}`).toContain(word);
		}

		// A system colour outside that block would paint with it for everyone.
		for (const [property, value] of declarationsOf(rest)) {
			for (const word of wordsOf(value)) expect(SYSTEM_COLORS, `${property}: ${value}`).not.toContain(word);
		}
	});

	test.each(COMPONENTS)("%s reads no variable but the theme's, its own, and the app's with a fallback", (name) => {
		const css = styles(name);

		for (const { name: variable, fallback } of foreignOf(css)) {
			expect(APP_READ, variable).toContain(variable);
			expect(fallback, `${variable} has a fallback`).toBe(true);
		}

		// What it sets is its own, or what a component of the app reads.
		const set = declarationsOf(css)
			.map(([property]) => property)
			.filter((property) => property.startsWith('--') && !property.startsWith('--cp-'));

		for (const property of set) expect(APP_SET, property).toContain(property);
	});

	test.each(COMPONENTS)('%s is scoped, and its classes start with the prefix of the package', (name) => {
		const source = readFileSync(SOURCE + name, 'utf8');
		expect(source).toMatch(/<style scoped>/);

		const classes = [...styles(name).matchAll(/\.([a-z][a-z0-9-]*)/g)].map((match) => match[1]!);
		const foreign = classes.filter((item) => !item.startsWith('cp-') && item !== 'v-card');

		expect(foreign, 'classes of the style block').toEqual([]);
	});

	test('the colour in the box of the field asks to be printed, and nothing else does', () => {
		const all = COMPONENTS.flatMap((name) => declarationsOf(styles(name)).filter(([property]) => property.endsWith('print-color-adjust')));
		const swatch = /\.cp-open-color \{([^}]*)\}/.exec(styles('interface.vue'))?.[1] ?? '';

		expect(declarationsOf(swatch)).toContainEqual(['print-color-adjust', 'exact']);
		expect(declarationsOf(swatch)).toContainEqual(['-webkit-print-color-adjust', 'exact']);
		expect(all).toHaveLength(2);
	});

	test('what moves stands still for somebody who asks for less motion', () => {
		for (const name of COMPONENTS) {
			const css = styles(name);
			if (!declarationsOf(css).some(([property]) => property === 'transition' || property === 'transition-property')) continue;

			expect(css, name).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^@]*transition: none;/);
		}
	});

	test('the checks themselves tell a written colour and a named one from a token', () => {
		expect('color: #ff0000;').toMatch(LITERAL);
		expect('background: rgb(0 0 0 / 50%);').toMatch(LITERAL);
		expect('background-color: var(--theme--primary);').not.toMatch(LITERAL);
		expect('conic-gradient(var(--theme--background) 25%, var(--theme--background-accent) 0)').not.toMatch(LITERAL);
		expect(wordsOf('var(--theme--border-width) solid var(--theme--form--field--input--border-color)')).toEqual(['solid']);
		expect(wordsOf('1px solid red')).toEqual(['solid', 'red']);
		expect(wordsOf('var(--focus-ring-width, 2px) solid var(--focus-ring-color, var(--theme--primary))')).toEqual(['solid']);
		expect(wordsOf('inset 0 0 0 var(--theme--border-width) var(--cp-ink)')).toEqual(['inset']);
		expect(wordsOf('conic-gradient(var(--theme--background) 25%, tomato 0) 0 0 / 12px 12px')).toEqual(['tomato']);
		expect(wordsOf('2px solid Highlight')).toEqual(['solid', 'highlight']);
		expect(PAINTED.test('border-inline-start-color')).toBe(true);
		expect(PAINTED.test('border-radius')).toBe(false);
		expect(foreignOf('a { width: var(--form-column-max-width, 300px); color: var(--theme--primary); gap: var(--cp-gap); top: var(--other); }')).toEqual([
			{ name: '--form-column-max-width', fallback: true },
			{ name: '--other', fallback: false },
		]);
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
	test('holds no comment, and imports nothing but Vue and the extensions SDK', (context) => {
		if (!existsSync(BUNDLE)) {
			console.warn('dist/index.js is not there: the bundle was not checked. Run `npm run build` first.');
			context.skip();
			return;
		}

		const bundle = readFileSync(BUNDLE, 'utf8');

		expect(bundle.length).toBeGreaterThan(5_000);
		expect(bundle.match(/\/\*/g) ?? []).toEqual([]);

		const imports = [...bundle.matchAll(/\bfrom\s*["']([^"']+)["']/g)].map((match) => match[1]!);
		expect([...new Set(imports)].sort()).toEqual(['@directus/extensions-sdk', 'vue']);
	});
});
