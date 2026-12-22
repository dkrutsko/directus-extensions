// The smoke test of the demo of the Inline Repeater (../demo/demo.mjs): the sandbox builds it from its definition,
// every field of its forms draws what its value and options ask for (rows, the text of an empty list, or a notice),
// and every value in the table of the display's collection is drawn by the display.
// ../../../sandbox/README.md, "Demos", has how demos work.
import { checkDemo } from '../../../sandbox/support/demo.ts';
import { expect, test } from '../../../sandbox/support/fixtures.ts';

test('the demo builds, every field draws its rows, and every column of the table the display', async ({ page, api }) => {
	// The interface draws its box for an empty or a wrong value too, so a check of the box alone would pass on a demo
	// none of whose rows are drawn: every field which holds rows must draw a row.
	await checkDemo(page, api, 'inline-repeater', {
		interfaces: { 'inline-repeater': '.inline-repeater > .ir-list > .ir-row' },
		displays: { 'inline-repeater': '.inline-repeater-display' },
		fields: {
			ingredients: '.inline-repeater > .v-notice:has-text("No ingredients yet")',
			empty: '.inline-repeater > .v-notice:has-text("No items")',
			not_a_list: '.inline-repeater > .v-notice.warning:has-text("not compatible")',
			no_sub_fields: '.inline-repeater > .v-notice.warning:has-text("no visible fields")',
		},
	});

	// The table of the display, which `checkDemo` left open: each column by its own options.
	const cell = (name: string, column: number) =>
		page
			.locator('main .v-table tbody tr.table-row')
			.filter({ has: page.getByText(name, { exact: true }) })
			.locator('td.cell:not(.select)')
			.nth(column);
	await expect(cell('Coast path', 1).locator('.ird-line')).toHaveText('Harbour · one night, Lighthouse · two nights, Old quarry · one night');
	await expect(cell('Coast path', 1).locator('.ird-more')).toHaveText('+2 more');
	await expect(cell('Canal loop', 2).locator('.display-labels')).toHaveText('In Progress');
	await expect(cell('Coast path', 3)).toHaveText('5 Items');
	await expect(cell('Coast path', 4).locator('.ird-more')).toHaveText('+4 more');
	await expect(cell('Coast path', 5).locator('.ird-line')).toHaveText('Harbour, Lighthouse, Old quarry, Ferry, Island');
	await expect(cell('Canal loop', 6).locator('.ird-line')).toHaveText('Lock · a morning, Mill · one night');
	await expect(cell('Not planned yet', 1).locator('.null')).toHaveCount(1);

	// Back in the form of the interface, with its groups open. The rows of the demo say what they are there to show:
	// the one without its email address is marked, the sorted fields are shown as they are stored, the read-only
	// field has nothing to change it with, and the one over its limit says so.
	await page.goto('/admin/content/demo_inline_repeater');
	await page.locator('main .v-form .field').first().waitFor();
	const closed = page.locator('main .group-detail > .toggle-btn:has(.v-divider:not(.active))');
	while ((await closed.count()) > 0) await closed.first().click();

	const field = (key: string) => page.locator(`main .field[data-field="${key}"]`);
	await expect(field('contacts').locator('.ir-mark')).toHaveCount(1);
	await expect(field('hours').locator('.ir-summary').first()).toHaveText('Saturday: 08:00 to 13:00');
	await expect(field('hours').locator('.ir-handle')).toHaveCount(0);
	await expect(field('read_only').locator('.ir-row')).toHaveCount(3);
	await expect(field('read_only').locator('.ir-remove, .ir-add')).toHaveCount(0);
	await expect(field('podium').locator('.ir-add')).toHaveCount(0);
	await expect(field('podium').locator('.ir-all')).toHaveCount(1);
	await expect(field('errands').locator('.ir-add')).toHaveCount(1);
	await expect(field('errands').locator('.ir-all')).toHaveCount(0);
	await expect(field('walks').locator('.ir-row')).toHaveCount(3);
	await expect(field('walks').locator('.ir-all')).toHaveCount(0);
	await expect(field('podium').locator('.ir-count.ir-full')).toHaveText('3 of 3');
	await expect(field('shortlist').locator('.ir-count:not(.ir-full)')).toHaveText('2 of 5');
	await expect(field('agenda').locator('.ir-panel')).toHaveCount(1);
	await expect(field('packing').locator('.ir-panel')).toHaveCount(2);
	await expect(field('briefing').locator('.ir-panel')).toHaveCount(1);
	await expect(field('briefing').locator('.ir-row').first().locator('.ir-panel')).toHaveCount(1);
	await expect(field('prices').locator('.ir-summary')).toHaveText(['.85 · Stamp', '1.20 · Postcard', '12 · Poster', '100 · Framed print']);
	await expect(field('prices').locator('.ir-handle')).toHaveCount(0);
	await expect(field('crew').locator('.ir-row')).toHaveCount(3);
	await expect(field('crew').locator('.ir-count.ir-full')).toHaveText('3 of 2');
	await expect(field('crew').locator('.ir-add')).toHaveCount(0);
	await expect(field('purchases').locator('.ir-summary')).toHaveText('4 × Seed trays');
	await expect(field('venues').locator('.ir-summary')).toHaveText(['Town hall · Ashford', 'Old station · Welby']);
	await expect(field('mixed').locator('.ir-row')).toHaveCount(4);
	await expect(field('mixed').locator('.ir-toggle.ir-fixed')).toHaveCount(3);
	await expect(field('podium').locator('.ir-more')).toHaveCount(3);
});
