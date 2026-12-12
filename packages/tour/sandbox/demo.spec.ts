// The smoke test of the demo of the Tour (../demo/demo.mjs): the sandbox builds it from its definition, and every
// Tour field of its forms draws its button, or the notice of a tour without steps. ../../../sandbox/README.md,
// "Demos", has how demos work.
//
// The second form of the demo has a tour which starts by itself. It dims the page and changes nothing in it, so the
// check of what the form draws goes through with the tour running.
import { checkDemo } from '../../../sandbox/support/demo.ts';
import { test } from '../../../sandbox/support/fixtures.ts';

test('the demo builds, and every field draws a button to start its tour', async ({ page, api }) => {
	await checkDemo(page, api, 'tour', { interfaces: { tour: '.tour-start' }, fields: { empty: '.tour-empty' } });
});
