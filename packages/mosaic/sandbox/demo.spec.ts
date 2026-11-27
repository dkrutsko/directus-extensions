// The smoke test of the demo of the Mosaic (../demo/demo.mjs): the sandbox builds it from its definition, and every
// field of its form draws a mosaic. ../../../sandbox/README.md, "Demos", has how demos work.
import { checkDemo } from '../../../sandbox/support/demo.ts';
import { test } from '../../../sandbox/support/fixtures.ts';

test('the demo builds, and every field draws a mosaic', async ({ page, api }) => {
	await checkDemo(page, api, 'mosaic', { interfaces: { mosaic: '.mosaic' } });
});
