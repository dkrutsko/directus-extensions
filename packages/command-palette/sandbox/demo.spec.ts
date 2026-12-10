// The smoke test of the demo of the Command Palette (../demo/demo.mjs): the sandbox builds it from its definition, and
// on its page the palette opens, has a command and finds a hut by three letters. ../../../sandbox/README.md, "Demos", has
// how demos work.
import { checkDemo } from '../../../sandbox/support/demo.ts';
import { expect, test } from '../../../sandbox/support/fixtures.ts';
import { palette, visit } from './support.ts';

test('the demo builds, and on its page the palette opens, lists a command and finds a hut by three letters', async ({ page, api }) => {
	// The palette is no field: the form of the demo is checked for its two stock inputs.
	await checkDemo(page, api, 'command-palette', { fields: { name: 'input', description: 'input' } });

	const { input, rows, row, found, open } = palette(page);
	await visit(page, '/content/demo_command_palette');
	await expect(page.locator('main .v-table tbody tr')).toHaveCount(12);

	await open();
	await expect(row('Copy API URL')).toBeVisible();

	// The huts which were found are the group named by the collection, under whatever commands fit the letters.
	await input.fill('haz');
	await expect(found('Command Palette')).toHaveText(['Hazel Ridge']);

	// From the search of the collection, a hut is found by a word of its description, and opened.
	await input.fill('search command');
	await row('Search Command Palette…').click();
	await input.fill('waterfall');
	await expect(rows).toHaveText(['Dipper Cabin']);
	await page.keyboard.press('Enter');
	await page.waitForURL(/\/admin\/content\/demo_command_palette\/\d+$/);
	await expect(page.locator('main .field[data-field="name"] input')).toHaveValue('Dipper Cabin');
});
