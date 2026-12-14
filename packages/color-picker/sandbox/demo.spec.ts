// The smoke test of the demo of the Color Picker (../demo/demo.mjs): the sandbox builds it from its definition,
// and every field of its form draws the box with its colour. ../../../sandbox/README.md, "Demos", has how demos
// work.
import { checkDemo } from '../../../sandbox/support/demo.ts';
import { test } from '../../../sandbox/support/fixtures.ts';

test('the demo builds, and every field draws a color picker', async ({ page, api }) => {
	await checkDemo(page, api, 'color-picker', { interfaces: { 'color-picker': '.color-picker .cp-open' } });
});
