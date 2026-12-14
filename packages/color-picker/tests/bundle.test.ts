import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

// The guards of the bundle which a script can check: the styles of the components name no colour of their own, so
// every theme works, and no comment reaches the bundle, which every page of the Data Studio loads.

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

/** The values of the declarations of a piece of CSS. A value may run over several lines. */
const valuesOf = (css: string) => [...css.matchAll(/(?:^|[{;])\s*[a-z-]+\s*:\s*([^;{}]+);/gm)].map((match) => match[1]!.replace(/\s+/g, ' ').trim());

// A colour written out: a hex colour, or one of the functions which make a colour.
const LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i;

// The names CSS has for colours which someone might type, and the colours of the system.
const NAMED = /\b(?:white|black|red|green|blue|gray|grey|silver|yellow|orange|purple|pink)\b/i;
const SYSTEM = /\b(?:Canvas|CanvasText|Highlight|HighlightText|GrayText|LinkText|ButtonFace|ButtonText|Field|FieldText)\b/;

describe('the styles of the components', () => {
	test('are those of four components', () => {
		expect(COMPONENTS.sort()).toEqual(['interface.vue', 'picker.vue', 'plane.vue', 'scrub.vue']);
	});

	test.each(COMPONENTS)('%s has no comment, which the build would keep in the bundle', (name) => {
		const css = styles(name);

		expect(css).not.toContain('/*');
		expect(css).not.toContain('*/');
		expect(css).not.toMatch(/^\s*\/\//m);
	});

	test.each(COMPONENTS)('%s names no colour but the tokens of the theme, and the system colours only under forced colours', (name) => {
		const { forced, rest } = cut(styles(name));

		expect(rest).not.toMatch(LITERAL);
		expect(forced).not.toMatch(LITERAL);

		for (const value of valuesOf(rest)) {
			// What is left of a value once the tokens of the theme and the properties of the picker are taken out.
			const bare = value.replace(/var\(--theme--[a-z0-9-]+\)/g, ' ').replace(/var\(--cp-[a-z-]+\)/g, ' ');

			expect(bare, value).not.toMatch(NAMED);
			expect(bare, value).not.toMatch(SYSTEM);
		}

		for (const value of valuesOf(forced)) expect(value, value).not.toMatch(NAMED);
	});

	test.each(COMPONENTS)('%s is scoped, and its classes start with the prefix of the package', (name) => {
		const source = readFileSync(SOURCE + name, 'utf8');
		expect(source).toMatch(/<style scoped>/);

		const classes = [...styles(name).matchAll(/\.([a-z][a-z0-9-]*)/g)].map((match) => match[1]!);
		const foreign = classes.filter((item) => !item.startsWith('cp-') && item !== 'v-card');

		expect(foreign, 'classes of the style block').toEqual([]);
	});

	test('the checks themselves tell a written colour and a named one from a token', () => {
		expect('color: #ff0000;').toMatch(LITERAL);
		expect('background: rgb(0 0 0 / 50%);').toMatch(LITERAL);
		expect('background-color: var(--theme--primary);').not.toMatch(LITERAL);
		expect('conic-gradient(var(--theme--background) 25%, var(--theme--background-accent) 0)').not.toMatch(LITERAL);
		expect('1px solid red').toMatch(NAMED);
		expect('2px solid var(--theme--primary)').not.toMatch(NAMED);
		expect('outline-color: Highlight').toMatch(SYSTEM);
		expect(valuesOf('.a {\n\tcolor: red;\n\ttransition:\n\t\tcolor 150ms ease-out,\n\t\tinset 150ms ease-out;\n}')).toEqual([
			'red',
			'color 150ms ease-out, inset 150ms ease-out',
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
