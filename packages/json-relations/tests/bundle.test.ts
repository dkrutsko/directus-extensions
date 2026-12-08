import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

// The guards of the bundle which a script can check: the styles of the components name no colour of their own, so
// every theme works, and no comment reaches the bundle, which every Data Studio page loads.

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const COMPONENTS = ['interface.vue', 'options.vue', 'display.vue', 'app/drag-handle.vue'];
const BUNDLE = fileURLToPath(new URL('../dist/app.js', import.meta.url));

/** The style blocks of a component: what is between its `<style>` tags. */
const stylesOf = (component: string) => [...read(`../src/${component}`).matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((match) => match[1]!).join('\n');

// A colour written out: a hex colour, one of the functions which make a colour, or a name where a colour goes.
const LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix)\(/i;
const NAMED =
	/(?:^|[\s;{])(?:color|background(?:-color)?|border(?:-color)?|outline(?:-color)?|fill|stroke)\s*:\s*(?:[^;]*\s)?(?:white|black|red|green|blue|gray|grey|orange|yellow|purple)\b/i;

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

		test(`${component}: the styles are scoped`, () => {
			expect(read(`../src/${component}`)).toMatch(/<style scoped>/);
			expect(read(`../src/${component}`)).not.toMatch(/<style>/);
		});
	}

	test('the checks themselves tell a written colour and a named one from a token', () => {
		expect('color: #ff0000;').toMatch(LITERAL);
		expect('background: rgb(0 0 0 / 50%);').toMatch(LITERAL);
		expect(' color: red;').toMatch(NAMED);
		expect(' outline: 2px solid var(--theme--primary);').not.toMatch(NAMED);
		expect(' background-color: var(--theme--primary);').not.toMatch(LITERAL);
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
