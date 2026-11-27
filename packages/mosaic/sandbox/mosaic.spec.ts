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

const wheel = (page: Page) => page.getByRole('menu', { name: /the state of cell/ });

test('a long press opens the wheel, and letting go on a choice picks it', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { cells: { version: 1, data: { cells: ['ok', 'ok', 'ok', 'ok', 'ok', 'ok'] } } });
	await openItem(page, COLLECTION, id);

	const cells = field(page, 'cells');
	const from = await middle(page, 'cells', 1);

	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await expect(wheel(page)).toBeVisible();
	await expect(wheel(page).getByRole('menuitemradio')).toHaveCount(3);
	await expect(wheel(page).getByRole('menuitemradio', { name: 'Healthy' })).toHaveAttribute('aria-checked', 'true');

	const down = await wheel(page).getByRole('menuitemradio', { name: 'Down' }).boundingBox();
	await page.mouse.move(down!.x + down!.width / 2, down!.y + down!.height / 2, { steps: 5 });
	await expect(page.locator('.ms-wheel-label')).toHaveText('Down');
	await page.mouse.up();

	await expect(wheel(page)).toBeHidden();
	await expect(cells.locator('.ms-legend li')).toHaveText(['Healthy5', 'Degraded0', 'Down1']);

	// Let go at once, and the wheel stays for a click. The cell is not stepped on by the press which opened it.
	const other = await middle(page, 'cells', 4);
	await page.mouse.move(other.x, other.y);
	await page.mouse.down();
	await expect(wheel(page)).toBeVisible();
	await page.mouse.up();
	await expect(wheel(page)).toBeVisible();
	await wheel(page).getByRole('menuitemradio', { name: 'Degraded' }).click();
	await expect(wheel(page)).toBeHidden();

	await page.keyboard.press('ControlOrMeta+s');
	await expect.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).cells.data.cells).toEqual(['ok', 'down', 'ok', 'ok', 'warn', 'ok']);
});

test('the wheel opens with a right click and with the keys, and closes without a choice', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { cells: { version: 1, data: { cells: ['ok', 'ok', 'ok', { color: '#6644FF' }] } } });
	await openItem(page, COLLECTION, id);

	const cells = field(page, 'cells');

	await cells.locator('.ms-cell[data-index="0"]').click({ button: 'right' });
	await expect(wheel(page)).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(wheel(page)).toBeHidden();
	await expect(cells.locator('.ms-cell[data-index="0"]')).toBeFocused();

	// A click outside the wheel closes it too, and changes nothing.
	await cells.locator('.ms-cell[data-index="0"]').click({ button: 'right' });
	await page.mouse.click(5, 5);
	await expect(wheel(page)).toBeHidden();

	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('Alt+ArrowDown');
	await expect(wheel(page).getByRole('menuitemradio', { name: 'Healthy' })).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('Enter');
	await expect(wheel(page)).toBeHidden();
	await expect(cells.locator('.ms-legend li')).toHaveText(['Healthy2', 'Degraded0', 'Down1']);

	// A cell which is written out has no state to pick, so it has no wheel.
	await cells.locator('.ms-cell[data-index="3"]').click({ button: 'right', force: true });
	await expect(wheel(page)).toBeHidden();
});

test('a drag paints the cells it crosses in the state of the first, where the paintbrush is on', async ({ page, api }) => {
	const start = ['down', 'ok', 'ok', 'ok', { use: 'ok', locked: true }, 'ok', null, 'ok'];
	await api.patch(`/items/${COLLECTION}/${id}`, { brush: { version: 1, data: { columns: 8, cells: start } }, cells: { version: 1, data: { columns: 8, cells: start } } });
	await openItem(page, COLLECTION, id);

	for (const name of ['brush', 'cells']) {
		const from = await middle(page, name, 0);
		const to = await middle(page, name, 7);

		await page.mouse.move(from.x, from.y);
		await page.mouse.down();
		await page.mouse.move(to.x, to.y, { steps: 4 });
		await page.mouse.up();
	}

	// The locked cell and the empty place are passed over, and the first cell is not stepped on. The field without
	// the paintbrush is left as it was: its press ended on another cell, which is no click either.
	await expect(field(page, 'brush').locator('.ms-legend li')).toHaveText(['Healthy1', 'Degraded0', 'Down6']);
	await expect(field(page, 'cells').locator('.ms-legend li')).toHaveText(['Healthy6', 'Degraded0', 'Down1']);
	await expect(wheel(page)).toBeHidden();

	await page.keyboard.press('ControlOrMeta+s');
	await expect
		.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).brush.data.cells)
		.toEqual(['down', 'down', 'down', 'down', { use: 'ok', locked: true }, 'down', null, 'down']);
});

test('without the wheel a long press is a click', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { brush: { version: 1, data: { cells: ['ok', 'ok'] } } });
	await openItem(page, COLLECTION, id);

	const at = await middle(page, 'brush', 1);
	await page.mouse.move(at.x, at.y);
	await page.mouse.down();
	await page.waitForTimeout(700);
	await page.mouse.up();

	await expect(wheel(page)).toBeHidden();
	await expect(field(page, 'brush').locator('.ms-legend li')).toHaveText(['Healthy1', 'Degraded1', 'Down0']);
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
