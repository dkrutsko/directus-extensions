import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

// The guards of the bundle which a script can check: the styles of the components name no colour of their own, so
// every theme works, and no comment reaches the bundle, which every Data Studio page loads.

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const COMPONENTS = ['interface.vue', 'row.vue', 'display.vue'];
const BUNDLE = fileURLToPath(new URL('../dist/app.js', import.meta.url));

/** The style blocks of a component: what is between its `<style>` tags. */
const stylesOf = (component: string) => [...read(`../src/${component}`).matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((match) => match[1]!).join('\n');

// A colour written out: a hex colour, one of the functions which make a colour, or a name where a colour goes.
const LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix)\(/i;
const NAMED =
	/(?:^|[\s;{])(?:color|background(?:-color)?|border(?:-color)?|outline(?:-color)?|fill|stroke)\s*:\s*(?:[^;]*\s)?(?:white|black|red|green|blue|gray|grey|orange|yellow|purple)\b/i;

// A class the styles name: ours start with `ir-` (the list and its rows) or `ird-` (the display), beside the two roots.
const CLASS = /\.(-?[_a-z][\w-]*)/gi;
const OWN = /^(?:ir-|ird-|inline-repeater(?:-display)?$)/;

describe('the styles of the components', () => {
	for (const component of COMPONENTS) {
		test(`${component}: no comment, which the build would keep in the bundle`, () => {
			const css = stylesOf(component);

			expect(css).not.toBe('');
			expect(css).not.toContain('/*');
			expect(css).not.toMatch(/^\s*\/\//m);
		});

		test(`${component}: no colour but the tokens of the theme`, () => {
			const css = stylesOf(component);

			expect(css).not.toMatch(LITERAL);
			expect(css).not.toMatch(NAMED);
			expect(css).toContain('var(--theme--');
		});

		test(`${component}: the styles are scoped, and name only classes of our own`, () => {
			expect(read(`../src/${component}`)).toMatch(/<style scoped>/);
			expect(read(`../src/${component}`)).not.toMatch(/<style>/);

			// A number with a fraction is no class.
			const classes = [
				...stylesOf(component)
					.replace(/\d\.\d/g, '')
					.matchAll(CLASS),
			].map((match) => match[1]!);
			expect(classes.filter((name) => !OWN.test(name))).toEqual([]);
		});

		test(`${component}: a variable of the app which is no token of the theme has a fallback`, () => {
			const used = [...stylesOf(component).matchAll(/var\((--[\w-]+)([^)]*)\)/g)].filter((match) => !match[1]!.startsWith('--theme--'));
			expect(used.filter((match) => !match[2]!.includes(',')).map((match) => match[1])).toEqual([]);
		});
	}

	// The states which only a colour would tell apart: a dragged row and where it lands, a full field, a dimmed one.
	for (const component of ['interface.vue', 'row.vue']) {
		test(`${component}: has rules for a contrast theme of the system, in system colours`, () => {
			const forced = stylesOf(component).match(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/);

			expect(forced).not.toBeNull();
			expect(forced![1]).toMatch(/\b(?:Highlight|GrayText|CanvasText)\b/);
			expect(forced![1]).not.toContain('var(--theme--primary)');
		});
	}

	test('row.vue: nothing moves for those who ask for less motion', () => {
		const reduced = stylesOf('row.vue').match(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/);

		expect(reduced).not.toBeNull();
		for (const name of ['.ir-row', '.ir-chevron', '.ir-sliding', '.ir-expand-enter-active', '.ir-expand-leave-active']) expect(reduced![1]).toContain(name);
		expect(reduced![1]).toContain('transition: none');
	});

	test('the checks themselves tell a written colour and a named one from a token', () => {
		expect('color: #ff0000;').toMatch(LITERAL);
		expect('background: rgb(0 0 0 / 50%);').toMatch(LITERAL);
		expect(' color: red;').toMatch(NAMED);
		expect(' outline: 2px solid var(--theme--primary);').not.toMatch(NAMED);
		expect(' color: GrayText;').not.toMatch(NAMED);
		expect(' background-color: var(--theme--primary);').not.toMatch(LITERAL);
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
		// An import statement, and not the word "from" in a text of the interface.
		const imports = [...bundle.matchAll(/\bimport\s*(?:\{[^}]*\}\s*from\s*)?["']([^"']+)["']/g)].map((match) => match[1]!);

		expect(bundle.length).toBeGreaterThan(10_000);
		expect(bundle.match(/\/\*/g) ?? []).toEqual([]);
		expect([...new Set(imports)].sort()).toEqual(['@directus/extensions-sdk', 'vue']);
	});
});
