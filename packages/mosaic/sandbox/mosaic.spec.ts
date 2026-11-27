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

test('a read-only field is a picture which takes no click, and a value which is not a mosaic is a notice', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const fixed = field(page, 'fixed');
	await expect(fixed.getByRole('img', { name: 'Fixed: 2 cells. 1 Healthy, 1 Down' })).toBeVisible();
	await fixed.locator('.ms-cell[data-index="0"]').click();
	await expect(fixed.locator('.ms-legend li')).toHaveText(['Healthy1', 'Degraded0', 'Down1']);
	await expect(fixed.locator('.ms-cell[tabindex]')).toHaveCount(0);

	await expect(field(page, 'broken')).toHaveText('Cell 1: there is no shared cell "nope".');
});
