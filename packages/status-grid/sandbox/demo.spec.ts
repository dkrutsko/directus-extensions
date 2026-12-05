// The smoke test of the demo of the Status Grid (../demo/demo.mjs): the sandbox builds it from its definition, and every
// field of its form draws its cells, or for the one value which breaks the format on purpose the notice. ../../../sandbox/README.md, "Demos", has how demos work.
import { checkDemo } from '../../../sandbox/support/demo.ts';
import { expect, test } from '../../../sandbox/support/fixtures.ts';

test('the demo builds, and every field draws a status grid', async ({ page, api }) => {
	// The box of the interface is there for a value which is refused too, so a check of the box alone would pass on a
	// demo whose values are all rejected: every field must draw its cells, but for the one which is broken on purpose.
	await checkDemo(page, api, 'status-grid', { interfaces: { 'status-grid': '.sg-svg' }, fields: { broken: '.sg-error-title' } });

	// A link to an item is offered only when its collection exists and may be read: the disks are there. The field
	// is in a group which starts closed.
	await page.goto('/admin/content/demo_status_grid');
	await page.locator('main .v-form .field').first().waitFor();

	const closed = page.locator('main .group-detail > .toggle-btn:has(.v-divider:not(.active))');
	while ((await closed.count()) > 0) await closed.first().click();

	// Three cells of the state whose row names an item, and four of five cells which each have a link of their own.
	await expect(page.locator('main .field[data-field="linked_state"] .sg-cell.sg-linked')).toHaveCount(3);
	await expect(page.locator('main .field[data-field="linked"] .sg-cell.sg-linked')).toHaveCount(4);

	// The item of a state opens in the drawer.
	await page.locator('main .field[data-field="linked_state"] .sg-cell.sg-linked').first().click();
	await expect(page.locator('#dialog-outlet .v-drawer .field[data-field="name"] input')).toHaveValue('Spare');
});
