// The smoke test of the demo of the Status Grid (../demo/demo.mjs): the sandbox builds it from its definition, and every
// field of its form draws a status grid. ../../../sandbox/README.md, "Demos", has how demos work.
import { checkDemo } from '../../../sandbox/support/demo.ts';
import { test } from '../../../sandbox/support/fixtures.ts';

test('the demo builds, and every field draws a status grid', async ({ page, api }) => {
	await checkDemo(page, api, 'status-grid', { interfaces: { 'status-grid': '.status-grid' } });
});
