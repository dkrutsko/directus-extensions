// The smoke test of the demo of the Inline Repeater (../demo/demo.mjs): the sandbox builds it from its definition, and
// every field of its form draws what its value and options ask for: rows, the text of an empty list, or a notice.
// ../../../sandbox/README.md, "Demos", has how demos work.
import { checkDemo } from '../../../sandbox/support/demo.ts';
import { expect, test } from '../../../sandbox/support/fixtures.ts';

test('the demo builds, and every field draws its rows', async ({ page, api }) => {
	// The interface draws its box for an empty or a wrong value too, so a check of the box alone would pass on a demo
	// none of whose rows are drawn: every field which holds rows must draw a row.
	await checkDemo(page, api, 'inline-repeater', {
		interfaces: { 'inline-repeater': '.inline-repeater > .ir-list > .ir-row' },
		fields: {
			ingredients: '.inline-repeater > .v-notice:has-text("No ingredients yet")',
			empty: '.inline-repeater > .v-notice:has-text("No items")',
			not_a_list: '.inline-repeater > .v-notice.warning:has-text("not compatible")',
			no_sub_fields: '.inline-repeater > .v-notice.warning:has-text("no visible fields")',
		},
	});

	// The rows of the demo say what they are there to show: the one without its email address is marked, the sorted
	// field is shown as it is stored, and the read-only field has nothing to change it with.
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
});
