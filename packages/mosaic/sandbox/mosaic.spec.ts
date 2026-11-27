// Browser tests of the Mosaic interface in the sandbox Directus (see ../../../sandbox/README.md).
import { expect, openItem, test } from '../../../sandbox/support/fixtures.ts';

// The page of a test, as the fixture's own helper takes it.
type Page = Parameters<typeof openItem>[0];

const COLLECTION = 'sandbox_mosaic';

const STATES = [
	{ name: 'ok', label: 'Healthy', color: '#2ECDA7' },
	{ name: 'warn', label: 'Degraded', color: '#FFA439', pattern: 'stripes', accent: '#172940' },
	{ name: 'down', label: 'Down', color: '#E35169' },
];

const mosaic = (field: string, options: object, meta: object = {}) => ({
	field,
	type: 'json',
	schema: {},
	meta: { interface: 'mosaic', special: ['cast-json'], options: { states: STATES, ...options }, ...meta },
});

let id: number;

test.beforeAll(async ({ api }) => {
	await api.drop(COLLECTION);

	await api.post('/collections', {
		collection: COLLECTION,
		meta: { icon: 'grid_view' },
		schema: {},
		fields: [
			{ field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } },
			mosaic('cells', { shape: 'hexagon' }),
			mosaic('fresh', { shape: 'circle', cellCount: 6 }),
			mosaic('brush', { paint: true, wheel: false }),
			mosaic('both', { paint: true }),
			mosaic('fixed', {}, { readonly: true }),
			mosaic('broken', {}),
		],
	});

	id = (
		await api.post(`/items/${COLLECTION}`, {
			cells: { version: 1, stamp: 'kept', data: { cells: ['ok', 'warn', null, { use: 'down', tip: 'Rack 4' }, { color: '#6644FF' }] } },
			fixed: { version: 1, data: { cells: ['ok', 'down'] } },
			broken: { version: 1, data: { cells: ['nope'] } },
		})
	).id;
});

const field = (page: Page, name: string) => page.locator(`main .field[data-field="${name}"] .mosaic`);

test('draws a cell for every entry which is not empty, and a legend with the count of each state', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const cells = field(page, 'cells');
	await expect(cells.locator('.ms-cell')).toHaveCount(4);
	await expect(cells.locator('.ms-legend li')).toHaveText(['Healthy1', 'Degraded1', 'Down1']);
	await expect(cells.getByRole('button', { name: 'Cell 4 of 5: Rack 4' })).toBeVisible();
});

test('a click moves a cell to its next state, Shift with a click to the one before, and the value is saved', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const cells = field(page, 'cells');
	await cells.locator('.ms-cell[data-index="0"]').click();
	await expect(cells.locator('.ms-legend li')).toHaveText(['Healthy0', 'Degraded2', 'Down1']);

	await cells.locator('.ms-cell[data-index="3"]').click({ modifiers: ['Shift'] });
	// The last cell is written out, so it has no state to change. It says so (`aria-disabled`), and Playwright would
	// wait for it to be enabled: the click is forced to prove that it changes nothing.
	await cells.locator('.ms-cell[data-index="4"]').click({ force: true });
	await page.keyboard.press('ControlOrMeta+s');

	await expect
		.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).cells)
		.toEqual({ version: 1, stamp: 'kept', data: { cells: ['warn', 'warn', null, { use: 'warn', tip: 'Rack 4' }, { color: '#6644FF' }] } });
});

test('the keys move between the cells and change them', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { cells: { version: 1, data: { columns: 2, cells: ['ok', 'ok', 'ok', 'ok'] } } });
	await openItem(page, COLLECTION, id);

	const cells = field(page, 'cells');
	await cells.locator('.ms-cell[data-index="0"]').focus();
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowDown');
	await expect(cells.locator('.ms-cell[data-index="3"]')).toBeFocused();
	await expect(cells.locator('.ms-ring')).toBeVisible();

	await page.keyboard.press('Enter');
	await page.keyboard.press('Shift+Space');
	await page.keyboard.press('Space');
	await page.keyboard.press('Home');
	await page.keyboard.press('Shift+Enter');
	await page.keyboard.press('ControlOrMeta+s');

	await expect.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).cells.data.cells).toEqual(['down', 'ok', 'ok', 'warn']);
});

test('an empty field draws the cells of its options, and the first click stores them', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const fresh = field(page, 'fresh');
	await expect(fresh.locator('.ms-cell')).toHaveCount(6);

	await fresh.locator('.ms-cell[data-index="2"]').click();
	await page.keyboard.press('ControlOrMeta+s');

	await expect.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).fresh).toEqual({ version: 1, data: { cells: ['ok', 'ok', 'warn', 'ok', 'ok', 'ok'] } });
});

// Where a cell is in the window: its middle. The pointer is put on the cell first, which waits until the cell is
// what a press there would hit: right after the page opens, the app's own veil is still fading over the form.
async function middle(page: Page, name: string, index: number) {
	const cell = field(page, name).locator(`.ms-cell[data-index="${index}"]`);
	await cell.hover();
	const box = await cell.boundingBox();
	if (!box) throw new Error(`cell ${index} of ${name} is not drawn`);
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const wheel = (page: Page) => page.getByRole('menu', { name: /: the brush$/ });
const legend = (page: Page, name: string) => field(page, name).locator('.ms-legend li');

test('a long press opens the wheel, which waits for a click; a choice is the brush, and a click gives it to a cell', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { cells: { version: 1, data: { cells: ['ok', 'ok', 'ok', 'ok', 'ok', 'ok'] } } });
	await openItem(page, COLLECTION, id);

	const cells = field(page, 'cells');
	const from = await middle(page, 'cells', 1);

	// The press opens the wheel and changes nothing, and so does letting go: the pointer is free again.
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await expect(wheel(page)).toBeVisible();
	await page.mouse.up();
	await expect(wheel(page)).toBeVisible();
	await expect(wheel(page).getByRole('menuitemradio')).toHaveCount(3);
	await expect(legend(page, 'cells')).toHaveText(['Healthy6', 'Degraded0', 'Down0']);

	await wheel(page).getByRole('menuitemradio', { name: 'Down' }).hover();
	await expect(page.locator('.ms-wheel-label')).toHaveText('Down');
	await wheel(page).getByRole('menuitemradio', { name: 'Down' }).click();
	await expect(wheel(page)).toBeHidden();

	// The legend shows the brush, and no cell has changed yet.
	await expect(cells.locator('.ms-key.ms-picked')).toHaveText('Down0');
	await expect(cells).toHaveClass(/ms-brush/);

	// A click gives a cell the brush, and a second click on it changes nothing: with a brush nothing steps on.
	await cells.locator('.ms-cell[data-index="1"]').click();
	await cells.locator('.ms-cell[data-index="1"]').click();
	await cells.locator('.ms-cell[data-index="4"]').click();
	await expect(legend(page, 'cells')).toHaveText(['Healthy4', 'Degraded0', 'Down2']);

	// With a brush a long press still opens the wheel, between the cells too, with the brush marked. Its middle puts
	// the brush away.
	const frame = await cells.locator('.ms-frame').boundingBox();
	const beside = { x: frame!.x + 420, y: frame!.y + 12 };

	await page.mouse.move(beside.x, beside.y);
	await page.mouse.down();
	await expect(wheel(page).getByRole('menuitemradio', { name: 'Down' })).toHaveAttribute('aria-checked', 'true');
	await page.mouse.up();
	await wheel(page).getByRole('menuitem', { name: 'No brush' }).click();
	await expect(wheel(page)).toBeHidden();
	await expect(cells.locator('.ms-picked')).toHaveCount(0);

	// With a brush a right click puts it away and opens nothing, on a cell and beside the cells.
	await cells.locator('button.ms-key', { hasText: 'Degraded' }).click();
	await page.mouse.click(beside.x, beside.y, { button: 'right' });
	await expect(cells.locator('.ms-picked')).toHaveCount(0);
	await expect(wheel(page)).toBeHidden();

	await cells.locator('button.ms-key', { hasText: 'Degraded' }).click();
	await cells.locator('.ms-cell[data-index="2"]').click({ button: 'right' });
	await expect(cells.locator('.ms-picked')).toHaveCount(0);
	await expect(wheel(page)).toBeHidden();

	// So does Escape on a cell, which stays in the form: the page is still the item's.
	await cells.locator('button.ms-key', { hasText: 'Degraded' }).click();
	await cells.locator('.ms-cell[data-index="0"]').click();
	await page.keyboard.press('Escape');
	await expect(cells.locator('.ms-picked')).toHaveCount(0);
	await expect(legend(page, 'cells')).toHaveText(['Healthy3', 'Degraded1', 'Down2']);

	// Without a brush a click steps on again.
	await cells.locator('.ms-cell[data-index="1"]').click();
	await page.keyboard.press('ControlOrMeta+s');
	await expect.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).cells.data.cells).toEqual(['warn', 'ok', 'ok', 'ok', 'down', 'ok']);
});

test('the wheel closes as a menu does, and the keys and the legend pick the brush as well', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { cells: { version: 1, data: { cells: ['ok', 'ok', 'ok', { color: '#6644FF' }] } } });
	await openItem(page, COLLECTION, id);

	const cells = field(page, 'cells');
	const first = cells.locator('.ms-cell[data-index="0"]');

	await first.click({ button: 'right' });
	await expect(wheel(page)).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(wheel(page)).toBeHidden();
	await expect(first).toBeFocused();

	// A click anywhere else closes it, and does nothing to what is there: the corner holds the logo, a link.
	await first.click({ button: 'right' });
	await page.mouse.click(5, 5);
	await expect(wheel(page)).toBeHidden();
	await expect(page).toHaveURL(new RegExp(`/content/${COLLECTION}/${id}$`));

	// A right click on the cells beside an open wheel opens a new one there, with its animation: the old one is
	// not moved, it is gone.
	await first.click({ button: 'right' });
	const old = await page.locator('.ms-wheel').elementHandle();
	const before = await page.locator('.ms-wheel').boundingBox();
	const frame = await cells.locator('.ms-frame').boundingBox();
	await page.mouse.click(frame!.x + 400, frame!.y + 12, { button: 'right' });
	await expect(wheel(page)).toBeVisible();
	expect(await old!.evaluate((element) => element.isConnected)).toBe(false);
	expect((await page.locator('.ms-wheel').boundingBox())!.x).toBeGreaterThan(before!.x);
	expect(await page.locator('.ms-wheel').evaluate((element) => getComputedStyle(element).animationName)).not.toBe('none');

	// So does a long press there: the open wheel is gone the moment the press begins, and a new one opens when the
	// press has been held. Letting go leaves it open.
	const second = await page.locator('.ms-wheel').elementHandle();
	await page.mouse.move(frame!.x + 200, frame!.y + 12);
	await page.mouse.down();
	await expect(page.locator('.ms-wheel')).toBeHidden();
	await expect(wheel(page)).toBeVisible();
	expect(await second!.evaluate((element) => element.isConnected)).toBe(false);
	await page.mouse.up();
	await page.waitForTimeout(500);
	await expect(wheel(page)).toBeVisible();

	// A press beside the cells takes the wheel away at once too, and no long press brings one back there.
	await page.mouse.move(5, 5);
	await page.mouse.down();
	await expect(page.locator('.ms-wheel')).toBeHidden();
	await page.waitForTimeout(600);
	await page.mouse.up();
	await expect(page.locator('.ms-veil')).toHaveCount(0);
	await expect(page).toHaveURL(new RegExp(`/content/${COLLECTION}/${id}$`));

	// A right click beside the cells closes it as well.
	await first.click({ button: 'right' });
	await page.mouse.click(5, 5, { button: 'right' });
	await expect(wheel(page)).toBeHidden();
	await expect(legend(page, 'cells')).toHaveText(['Healthy3', 'Degraded0', 'Down0']);

	// The keys: Alt with Down opens it on the middle, the arrows go round, Enter picks, and Enter gives the brush.
	await first.focus();
	await page.keyboard.press('Alt+ArrowDown');
	await expect(wheel(page).getByRole('menuitem', { name: 'No brush' })).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowRight');
	await expect(wheel(page).getByRole('menuitemradio', { name: 'Degraded' })).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(wheel(page)).toBeHidden();
	await expect(first).toBeFocused();
	await page.keyboard.press('Enter');
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('Space');
	await expect(legend(page, 'cells')).toHaveText(['Healthy1', 'Degraded2', 'Down0']);

	// The legend: a click on the brush puts it away, a click on another state takes that one.
	await cells.locator('.ms-key.ms-picked').click();
	await expect(cells.locator('.ms-picked')).toHaveCount(0);
	await cells.locator('button.ms-key', { hasText: 'Down' }).click();
	await cells.locator('.ms-cell[data-index="2"]').click();
	await expect(legend(page, 'cells')).toHaveText(['Healthy0', 'Degraded2', 'Down1']);

	// A cell which is written out has no state: the brush leaves it alone.
	await cells.locator('.ms-cell[data-index="3"]').click({ force: true });
	await expect(cells.locator('.ms-cell')).toHaveCount(4);
	await expect(legend(page, 'cells')).toHaveText(['Healthy0', 'Degraded2', 'Down1']);
});

test('a drag paints the cells it crosses, where the paintbrush is on: with the state of the first, or with the brush', async ({ page, api }) => {
	const start = ['down', 'ok', 'ok', 'ok', { use: 'ok', locked: true }, 'ok', null, 'ok'];
	const value = { version: 1, data: { columns: 8, cells: start } };
	await api.patch(`/items/${COLLECTION}/${id}`, { brush: value, cells: value, both: value });
	await openItem(page, COLLECTION, id);

	const drag = async (name: string, from: number, to: number) => {
		const begin = await middle(page, name, from);
		const end = await middle(page, name, to);

		await page.mouse.move(begin.x, begin.y);
		await page.mouse.down();
		await page.mouse.move(end.x, end.y, { steps: 4 });
		await page.mouse.up();
	};

	// Without a brush the cells take the state of the first, which is not stepped on. The locked cell and the empty
	// place are passed over. The field without the paintbrush is left as it was: its press ended on another cell,
	// which is no click either.
	await drag('brush', 0, 7);
	await drag('cells', 0, 7);
	await expect(legend(page, 'brush')).toHaveText(['Healthy1', 'Degraded0', 'Down6']);
	await expect(legend(page, 'cells')).toHaveText(['Healthy6', 'Degraded0', 'Down1']);
	await expect(wheel(page)).toBeHidden();

	// With a brush the drag paints with it, the first cell included.
	await field(page, 'both').locator('button.ms-key', { hasText: 'Degraded' }).click();
	await drag('both', 0, 3);
	await expect(legend(page, 'both')).toHaveText(['Healthy3', 'Degraded4', 'Down0']);

	await page.keyboard.press('ControlOrMeta+s');
	await expect
		.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).brush.data.cells)
		.toEqual(['down', 'down', 'down', 'down', { use: 'ok', locked: true }, 'down', null, 'down']);
	expect((await api.get(`/items/${COLLECTION}/${id}`)).both.data.cells).toEqual(['warn', 'warn', 'warn', 'warn', { use: 'ok', locked: true }, 'ok', null, 'ok']);
});

test('without the wheel a long press is a click, and there is no brush', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { brush: { version: 1, data: { cells: ['ok', 'ok'] } } });
	await openItem(page, COLLECTION, id);

	const at = await middle(page, 'brush', 1);
	await page.mouse.move(at.x, at.y);
	await page.mouse.down();
	await page.waitForTimeout(700);
	await page.mouse.up();

	await expect(wheel(page)).toBeHidden();
	await expect(legend(page, 'brush')).toHaveText(['Healthy1', 'Degraded1', 'Down0']);

	// No wheel, so no brush: the legend is only a legend.
	await expect(field(page, 'brush').locator('button.ms-key')).toHaveCount(0);
});

test('a read-only field is a picture which takes no click, and a value which is not a mosaic is a notice', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const fixed = field(page, 'fixed');
	await expect(fixed.getByRole('img', { name: 'Fixed: 2 cells. 1 Healthy, 1 Down' })).toBeVisible();
	await fixed.locator('.ms-cell[data-index="0"]').click();
	await fixed.locator('.ms-cell[data-index="0"]').click({ button: 'right' });
	await expect(wheel(page)).toBeHidden();
	await expect(fixed.locator('.ms-legend li')).toHaveText(['Healthy1', 'Degraded0', 'Down1']);
	await expect(fixed.locator('.ms-cell[tabindex]')).toHaveCount(0);

	await expect(field(page, 'broken')).toHaveText('Cell 1: there is no shared cell "nope".');
});
