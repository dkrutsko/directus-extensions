// Browser tests of the Status Grid interface in the sandbox Directus (see ../../../sandbox/README.md).
import { expect, openItem, test } from '../../../sandbox/support/fixtures.ts';

// The page of a test, as the fixture's own helper takes it.
type Page = Parameters<typeof openItem>[0];

const COLLECTION = 'sandbox_status_grid';

const STATES = [
	{ name: 'ok', label: 'Healthy', color: '#2ECDA7' },
	{ name: 'warn', label: 'Degraded', color: '#FFA439', pattern: 'stripes', accent: '#172940' },
	{ name: 'down', label: 'Down', color: '#E35169' },
];

const grid = (field: string, options: object, meta: object = {}) => ({
	field,
	type: 'json',
	schema: {},
	meta: { interface: 'status-grid', special: ['cast-json'], options: { states: STATES, ...options }, ...meta },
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
			grid('cells', { shape: 'hexagon' }),
			grid('fresh', { shape: 'circle', cellCount: 6 }),
			grid('both', {}),
			grid('plain', { paint: false }),
			grid('sizes', { resize: true, cellSize: 40, gap: 6 }),
			grid('sized', { resize: true, cellSize: 40, gap: 6, prefix: 'Load: ', suffix: ' units' }),
			grid('quiet', { resize: true, cellSize: 40, gap: 6, tooltip: false }),
			grid('ranged', {
				resize: true,
				cellSize: 40,
				gap: 6,
				min: 50,
				max: 500,
				step: 25,
				suffix: ' GB',
				states: [...STATES, { name: 'held', label: 'Held', color: '#2ECDA7', minScale: 275, maxScale: 387.5 }],
			}),
			grid('backed', {
				resize: true,
				cellSize: 40,
				gap: 6,
				background: '#DDDDDD',
				states: [...STATES, { name: 'lit', label: 'Lit', color: '#2ECDA7', background: '#FFEEAA' }],
			}),
			grid('seven', {
				shape: 'hexagon',
				cellSize: 64,
				states: ['#2ECDA7', '#FFA439', '#E35169', '#3399FF', '#6644FF', '#A259D9', '#27B5B0'].map((color, index) => ({
					name: `s${index + 1}`,
					label: `State ${index + 1}`,
					color,
				})),
			}),
			grid('many', { cellSize: 64, states: [] }),
			grid('looks', {
				cellSize: 40,
				states: [
					{ name: 'upright', label: 'Upright', color: '#2ECDA7', pattern: 'split', accent: '#172940', angle: 90 },
					{ name: 'flat', label: 'Flat', color: '#2ECDA7', pattern: 'stripes', accent: '#172940', angle: 0 },
					{ name: 'board', label: 'Board', color: '#2ECDA7', pattern: 'checker', accent: '#172940' },
					{ name: 'ring', label: 'Ring', color: '#6644FF', pattern: 'hollow', accent: '#FFA439' },
				],
			}),
			grid('flat', { shape: 'flat-hexagon', cellSize: 30, columns: 3 }),
			grid('kept', { states: [...STATES, { name: 'lost', label: 'Lost', color: '#888888', reserved: true }] }),
			grid('fixed', {}, { readonly: true }),
			grid(
				'based',
				{
					states: [
						{ name: 'ok', color: '#2ECDA7' },
						{ name: 'spare', use: 'ok' },
					],
				},
				{ readonly: true },
			),
			grid('broken', {}),
		],
	});

	id = (
		await api.post(`/items/${COLLECTION}`, {
			cells: { stamp: 'kept', cells: ['ok', 'warn', null, { use: 'down', tip: 'Rack 4' }, { color: '#6644FF' }] },
			flat: { cells: ['ok', 'ok', 'ok', 'ok', 'ok', 'ok'] },
			kept: { cells: ['ok', 'lost', 'ok'] },
			quiet: { cells: ['ok', { use: 'warn', tip: 'Rack 2' }] },
			ranged: {
				cells: [
					'held',
					{ use: 'held', scale: 320 },
					{ use: 'held', scale: 95 },
					{ use: 'ok', scale: 95 },
					{ use: 'held', minScale: 320, maxScale: 320 },
				],
			},
			backed: {
				cells: [
					'ok',
					{ use: 'ok', scale: 50 },
					{ use: 'lit', scale: 50 },
					{ use: 'ok', scale: 50, background: '#112233' },
					{ use: 'ok', scale: 50, background: null },
					{ use: 'ok', scale: 0 },
					{ color: '#6644FF', scale: 50 },
					{ color: { type: 'hollow', colors: '#6644FF' } },
					{ color: '#6644FF80' },
				],
			},
			seven: { cells: ['s1', 's2', 's3'] },
			many: {
				shared: Object.fromEntries(
					Array.from({ length: 23 }, (_, index) => [`n${index + 1}`, { color: index % 2 === 0 ? '#2ECDA7' : '#6644FF', tip: `Number ${index + 1}` }]),
				),
				cells: ['n1', 'n2', 'n3'],
			},
			looks: {
				cells: [
					'upright',
					'flat',
					'board',
					'ring',
					{ color: { type: 'split', colors: ['#2ECDA7', '#172940'], angle: 135 } },
					{ color: { type: 'split', colors: ['#2ECDA7', '#172940'] } },
					{ color: { type: 'checker', colors: '#6644FF' } },
				],
			},
			fixed: { cells: ['ok', 'down'] },
			based: { cells: ['spare'] },
			broken: { cells: ['nope'] },
		})
	).id;
});

test.afterAll(async ({ api }) => {
	await api.drop(COLLECTION);
});

// Opens the item and waits until the form has come to rest: a wheel and a tooltip go when the page scrolls, as it
// does while a form which has just opened is still laid out.
async function open(page: Page) {
	await openItem(page, COLLECTION, id);
	await page.waitForLoadState('networkidle');
}

const field = (page: Page, name: string) => page.locator(`main .field[data-field="${name}"] .status-grid`);
const cell = (page: Page, name: string, index: number) => field(page, name).locator(`.sg-cell[data-index="${index}"]`);
const wheel = (page: Page) => page.getByRole('menu', { name: /: the brush$/ });
const legend = (page: Page, name: string) => field(page, name).locator('.sg-legend li');
const key = (page: Page, name: string, label: string) => field(page, name).locator('button.sg-key', { hasText: label });

// Where a cell is in the window: its middle. The pointer is put on the cell first, which waits until the cell is
// what a press there would hit: right after the page opens, the app's own veil is still fading over the form.
async function middle(page: Page, name: string, index: number) {
	const target = cell(page, name, index);
	await target.hover();
	const box = await target.boundingBox();
	if (!box) throw new Error(`cell ${index} of ${name} is not drawn`);
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('draws a cell for every entry which is not empty, and a legend with the count of each state', async ({ page }) => {
	await open(page);

	const cells = field(page, 'cells');
	await expect(cells.locator('.sg-cell')).toHaveCount(4);
	await expect(cells.locator('.sg-legend li')).toHaveText(['Healthy1', 'Degraded1', 'Down1']);
	// A cell says which of the cells it is: the empty place before it is no cell, and is not counted.
	await expect(cells.getByRole('button', { name: 'Cell 3 of 4: Rack 4' })).toBeVisible();
});

test('a click changes nothing without a brush, and gives a cell the brush with one; the value is saved', async ({ page, api }) => {
	await open(page);

	// No brush: clicks, with Shift or without, are no change.
	await cell(page, 'cells', 0).click();
	await cell(page, 'cells', 1).click({ modifiers: ['Shift'] });
	await expect(legend(page, 'cells')).toHaveText(['Healthy1', 'Degraded1', 'Down1']);
	await expect(wheel(page)).toBeHidden();

	await key(page, 'cells', 'Degraded').click();
	await cell(page, 'cells', 0).click();
	await cell(page, 'cells', 3).click();
	// The last cell is written out, so it has no state to change. It says so (`aria-disabled`), and Playwright would
	// wait for it to be enabled: the click is forced to prove that it changes nothing.
	await cell(page, 'cells', 4).click({ force: true });
	await expect(legend(page, 'cells')).toHaveText(['Healthy0', 'Degraded3', 'Down0']);
	await page.keyboard.press('ControlOrMeta+s');

	await expect
		.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).cells)
		.toEqual({ stamp: 'kept', cells: ['warn', 'warn', null, { use: 'warn', tip: 'Rack 4' }, { color: '#6644FF' }] });
});

test('the keys move between the cells, open the wheel where there is no brush, and paint with one', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { cells: { columns: 2, cells: ['ok', 'ok', 'ok', 'ok'] } });
	await open(page);

	const cells = field(page, 'cells');
	await cell(page, 'cells', 0).focus();
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowDown');
	await expect(cell(page, 'cells', 3)).toBeFocused();
	await expect(cells.locator('.sg-ring')).toBeVisible();

	// The focus is shown in the shape of the cell and by nothing else: the app's own ring, a box, is not drawn.
	const outlined = () => page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
	expect(await outlined()).toBe('none');

	// Without a brush Enter opens the wheel, on its middle. The arrows go round, and Enter picks.
	await page.keyboard.press('Enter');
	await expect(wheel(page).getByRole('menuitem', { name: 'No brush' })).toBeFocused();
	expect(await outlined()).toBe('none');
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowRight');
	await expect(wheel(page).getByRole('menuitemradio', { name: 'Down' })).toBeFocused();
	expect(await outlined()).toBe('none');
	await page.keyboard.press('Enter');
	await expect(wheel(page)).toBeHidden();
	await expect(cell(page, 'cells', 3)).toBeFocused();

	// With the brush Enter and Space paint.
	await page.keyboard.press('Enter');
	await page.keyboard.press('Home');
	await page.keyboard.press('Space');
	await page.keyboard.press('ControlOrMeta+s');

	await expect.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).cells.cells).toEqual(['down', 'ok', 'ok', 'down']);
});

test('the keys of the wheel pick the state they are on, also after the pointer has come and gone', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { cells: { columns: 2, cells: ['ok', 'ok', 'ok', 'ok'] } });
	await open(page);

	const hub = wheel(page).getByRole('menuitem', { name: 'No brush' });
	const state = (name: string) => wheel(page).getByRole('menuitemradio', { name });
	const label = page.locator('.sg-wheel-label');

	// With Control or the Command key, Enter is not the grid's: no wheel opens.
	await cell(page, 'cells', 0).focus();
	await page.keyboard.press('ControlOrMeta+Enter');
	await expect(wheel(page)).toBeHidden();

	await page.keyboard.press('Alt+ArrowDown');
	await expect(hub).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowRight');
	await expect(state('Degraded')).toBeFocused();
	await expect(state('Degraded')).toHaveClass(/sg-on/);
	await expect(label).toHaveText('Degraded');

	// The pointer crosses the middle: it is lit while the pointer is on it, and the light goes back to the keys.
	await hub.hover();
	await expect(hub).toHaveClass(/sg-on/);
	await expect(label).toHaveText('No brush');

	const box = (await wheel(page).boundingBox())!;
	await page.mouse.move(box.x + 3, box.y + 3);
	await expect(hub).not.toHaveClass(/sg-on/);
	await expect(state('Degraded')).toHaveClass(/sg-on/);
	await expect(label).toHaveText('Degraded');

	await page.keyboard.press('Enter');
	await expect(wheel(page)).toBeHidden();
	await expect(key(page, 'cells', 'Degraded')).toHaveClass(/sg-picked/);

	// While the pointer rests on a state, the keys count from there, and take the light with them.
	await page.keyboard.press('Alt+ArrowDown');
	await expect(state('Degraded')).toBeFocused();
	await state('Healthy').hover();
	await expect(label).toHaveText('Healthy');
	await page.keyboard.press('ArrowRight');
	await expect(state('Degraded')).toBeFocused();
	await expect(label).toHaveText('Degraded');
	await page.keyboard.press('ArrowRight');
	await expect(state('Down')).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(key(page, 'cells', 'Down')).toHaveClass(/sg-picked/);
});

test('the Tab key goes from what is before a field to its first cell and stops on nothing between, and a reading is no stop at all', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { cells: { columns: 2, cells: ['ok', 'ok', 'ok', 'ok'] } });
	await open(page);

	// What has the focus: the cell by its number, the field it is in, or what else it is.
	const focused = () =>
		page.evaluate(() => {
			const element = document.activeElement;
			const grid = element?.closest('.status-grid') ?? null;

			return {
				tag: element?.tagName.toLowerCase() ?? null,
				cell: element?.getAttribute('data-index') ?? null,
				field: grid?.closest('.field')?.getAttribute('data-field') ?? null,
			};
		});

	// Back from the first cell with Shift and Tab: the focus leaves the status grid in one step, and does not stop
	// on the drawing the cells are in. Tab again, and it is on the cell, with its ring and its tooltip.
	await cell(page, 'cells', 0).focus();
	await page.keyboard.press('Shift+Tab');
	expect(await focused()).toMatchObject({ field: null });
	expect((await focused()).tag).not.toBe('svg');

	await page.keyboard.press('Tab');
	expect(await focused()).toEqual({ tag: 'use', cell: '0', field: 'cells' });
	await expect(field(page, 'cells').locator('.sg-ring')).toBeVisible();
	await expect(page.locator('.sg-tip')).toHaveText('Healthy');

	// On through the legend and out of the field: the cells are one stop, whatever their number.
	await page.keyboard.press('Tab');
	expect(await focused()).toMatchObject({ tag: 'button', field: 'cells' });

	// A field which is a reading has nothing the Tab key stops on: from the last button of the field before it, the
	// keys pass its picture and the pictures after it.
	await field(page, 'kept').locator('button.sg-key').last().focus();
	const stops: Awaited<ReturnType<typeof focused>>[] = [];

	for (let count = 0; count < 8; count++) {
		await page.keyboard.press('Tab');
		stops.push(await focused());
	}

	expect(stops.filter((stop) => stop.tag === 'svg' || stop.tag === 'use')).toEqual([]);
	expect(stops.filter((stop) => stop.field === 'fixed' || stop.field === 'based')).toEqual([]);
});

test('in the wheel the arrows go round both ways, Home and End jump to the first and the last state, and Tab, a window which loses the focus and a right click beside it close it', async ({
	page,
	api,
}) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { cells: { columns: 2, cells: ['ok', 'ok', 'ok', 'ok'] } });
	await open(page);

	const state = (name: string) => wheel(page).getByRole('menuitemradio', { name });
	const first = cell(page, 'cells', 0);

	await first.focus();
	await page.keyboard.press('Alt+ArrowDown');
	await expect(wheel(page).getByRole('menuitem', { name: 'No brush' })).toBeFocused();
	await page.keyboard.press('End');
	await expect(state('Down')).toBeFocused();
	await page.keyboard.press('Home');
	await expect(state('Healthy')).toBeFocused();

	// The arrows go round both ways and through the middle: back from the first state to the button, on back to
	// the last state, and forward from the last one to the button again. Up is Left, and Down is Right.
	const hub = wheel(page).getByRole('menuitem', { name: 'No brush' });

	await page.keyboard.press('ArrowLeft');
	await expect(hub).toBeFocused();
	await page.keyboard.press('ArrowUp');
	await expect(state('Down')).toBeFocused();
	await page.keyboard.press('ArrowLeft');
	await expect(state('Degraded')).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(state('Down')).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await expect(hub).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(state('Healthy')).toBeFocused();

	// Tab closes the wheel and picks nothing: the focus is back on the cell, and has not gone on from there.
	await page.keyboard.press('Tab');
	await expect(wheel(page)).toBeHidden();
	await expect(first).toBeFocused();
	await expect(field(page, 'cells').locator('.sg-picked')).toHaveCount(0);

	// So does the window when it loses the focus, as when another window is brought to the front.
	await page.keyboard.press('Alt+ArrowDown');
	await expect(wheel(page)).toBeVisible();
	await page.evaluate(() => window.dispatchEvent(new Event('blur')));
	await expect(wheel(page)).toBeHidden();
	await expect(page.locator('.sg-veil')).toHaveCount(0);

	// With a brush, a right click on the cells beside the open wheel closes it and puts the brush away, as a right
	// click does without a wheel. It opens no new one.
	await key(page, 'cells', 'Down').click();
	await first.focus();
	await page.keyboard.press('Alt+ArrowDown');
	await expect(state('Down')).toBeFocused();

	const frame = (await field(page, 'cells').locator('.sg-frame').boundingBox())!;
	await page.mouse.click(frame.x + 400, frame.y + 12, { button: 'right' });
	await expect(wheel(page)).toBeHidden();
	await expect(page.locator('.sg-veil')).toHaveCount(0);
	await expect(field(page, 'cells').locator('.sg-picked')).toHaveCount(0);
});

test('an empty field draws the cells of its options, and the first cell which is painted stores them', async ({ page, api }) => {
	await open(page);

	await expect(field(page, 'fresh').locator('.sg-cell')).toHaveCount(6);

	await key(page, 'fresh', 'Degraded').click();
	await cell(page, 'fresh', 2).click();
	await page.keyboard.press('ControlOrMeta+s');

	await expect.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).fresh).toEqual({ cells: ['ok', 'ok', 'warn', 'ok', 'ok', 'ok'] });
});

test('a long press opens the wheel, which waits for a click; a choice is the brush, and a click gives it to a cell', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { cells: { cells: ['ok', 'ok', 'ok', 'ok', 'ok', 'ok'] } });
	await open(page);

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
	await expect(page.locator('.sg-wheel-label')).toHaveText('Down');
	await wheel(page).getByRole('menuitemradio', { name: 'Down' }).click();
	await expect(wheel(page)).toBeHidden();

	// The legend shows the brush, and no cell has changed yet.
	await expect(cells.locator('.sg-key.sg-picked')).toHaveText('Down0');
	await expect(cells).toHaveClass(/sg-brush/);

	// A click gives a cell the brush, and a second click on it changes nothing.
	await cell(page, 'cells', 1).click();
	await cell(page, 'cells', 1).click();
	await cell(page, 'cells', 4).click();
	await expect(legend(page, 'cells')).toHaveText(['Healthy4', 'Degraded0', 'Down2']);

	// With a brush a long press still opens the wheel, between the cells too, with the brush marked. Its middle puts
	// the brush away.
	const frame = await cells.locator('.sg-frame').boundingBox();
	const beside = { x: frame!.x + 420, y: frame!.y + 12 };

	await page.mouse.move(beside.x, beside.y);
	await page.mouse.down();
	await expect(wheel(page).getByRole('menuitemradio', { name: 'Down' })).toHaveAttribute('aria-checked', 'true');
	await page.mouse.up();
	await wheel(page).getByRole('menuitem', { name: 'No brush' }).click();
	await expect(wheel(page)).toBeHidden();
	await expect(cells.locator('.sg-picked')).toHaveCount(0);

	// With a brush a right click puts it away and opens nothing, on a cell and beside the cells.
	await key(page, 'cells', 'Degraded').click();
	await page.mouse.click(beside.x, beside.y, { button: 'right' });
	await expect(cells.locator('.sg-picked')).toHaveCount(0);
	await expect(wheel(page)).toBeHidden();

	await key(page, 'cells', 'Degraded').click();
	await cell(page, 'cells', 2).click({ button: 'right' });
	await expect(cells.locator('.sg-picked')).toHaveCount(0);
	await expect(wheel(page)).toBeHidden();

	// So does Escape on a cell, which stays in the form: the page is still the item's.
	await key(page, 'cells', 'Degraded').click();
	await cell(page, 'cells', 0).click();
	await page.keyboard.press('Escape');
	await expect(cells.locator('.sg-picked')).toHaveCount(0);
	await expect(legend(page, 'cells')).toHaveText(['Healthy3', 'Degraded1', 'Down2']);

	// Without a brush a click is no change again.
	await cell(page, 'cells', 1).click();
	await page.keyboard.press('ControlOrMeta+s');
	await expect.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).cells.cells).toEqual(['warn', 'down', 'ok', 'ok', 'down', 'ok']);
});

test('the wheel closes as a menu does, and the keys and the legend pick the brush as well', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { cells: { cells: ['ok', 'ok', 'ok', { color: '#6644FF' }] } });
	await open(page);

	const cells = field(page, 'cells');
	const first = cell(page, 'cells', 0);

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
	const old = await page.locator('.sg-wheel').elementHandle();
	const before = await page.locator('.sg-wheel').boundingBox();
	const frame = await cells.locator('.sg-frame').boundingBox();
	await page.mouse.click(frame!.x + 400, frame!.y + 12, { button: 'right' });
	await expect(wheel(page)).toBeVisible();
	expect(await old!.evaluate((element) => element.isConnected)).toBe(false);
	expect((await page.locator('.sg-wheel').boundingBox())!.x).toBeGreaterThan(before!.x);
	expect(await page.locator('.sg-wheel').evaluate((element) => getComputedStyle(element).animationName)).not.toBe('none');

	// So does a long press there: the open wheel is gone the moment the press begins, and a new one opens when the
	// press has been held. Letting go leaves it open.
	const second = await page.locator('.sg-wheel').elementHandle();
	await page.mouse.move(frame!.x + 200, frame!.y + 12);
	await page.mouse.down();
	await expect(page.locator('.sg-wheel')).toBeHidden();
	await expect(wheel(page)).toBeVisible();
	expect(await second!.evaluate((element) => element.isConnected)).toBe(false);
	await page.mouse.up();
	await page.waitForTimeout(500);
	await expect(wheel(page)).toBeVisible();

	// A press beside the cells takes the wheel away at once too, and no long press brings one back there.
	await page.mouse.move(5, 5);
	await page.mouse.down();
	await expect(page.locator('.sg-wheel')).toBeHidden();
	await page.waitForTimeout(600);
	await page.mouse.up();
	await expect(page.locator('.sg-veil')).toHaveCount(0);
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
	await cells.locator('.sg-key.sg-picked').click();
	await expect(cells.locator('.sg-picked')).toHaveCount(0);
	await key(page, 'cells', 'Down').click();
	await cell(page, 'cells', 2).click();
	await expect(legend(page, 'cells')).toHaveText(['Healthy0', 'Degraded2', 'Down1']);

	// A cell which is written out has no state: the brush leaves it alone.
	await cell(page, 'cells', 3).click({ force: true });
	await expect(cells.locator('.sg-cell')).toHaveCount(4);
	await expect(legend(page, 'cells')).toHaveText(['Healthy0', 'Degraded2', 'Down1']);
});

test('a drag paints the cells it crosses with the brush, and changes nothing without one', async ({ page, api }) => {
	const start = ['down', 'ok', 'ok', 'ok', { use: 'ok', lockState: true }, 'ok', null, { use: 'ok', lockScale: true }];
	const value = { columns: 8, cells: start };
	await api.patch(`/items/${COLLECTION}/${id}`, { cells: value, both: value });
	await open(page);

	const drag = async (name: string, from: number, to: number) => {
		const begin = await middle(page, name, from);
		const end = await middle(page, name, to);

		await page.mouse.move(begin.x, begin.y);
		await page.mouse.down();
		await page.mouse.move(end.x, end.y, { steps: 4 });
		await page.mouse.up();
	};

	// Without a brush a drag is no change, and no long press either.
	await drag('cells', 0, 7);
	await expect(legend(page, 'cells')).toHaveText(['Healthy6', 'Degraded0', 'Down1']);
	await expect(wheel(page)).toBeHidden();

	// With a brush the drag paints with it, the first cell included. The cell whose state is locked and the empty
	// place are passed over; the one whose size alone is locked is painted.
	await key(page, 'both', 'Degraded').click();
	await drag('both', 0, 7);
	await expect(legend(page, 'both')).toHaveText(['Healthy1', 'Degraded6', 'Down0']);

	await page.keyboard.press('ControlOrMeta+s');
	await expect
		.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).both.cells)
		.toEqual(['warn', 'warn', 'warn', 'warn', { use: 'ok', lockState: true }, 'warn', null, { use: 'warn', lockScale: true }]);
	expect((await api.get(`/items/${COLLECTION}/${id}`)).cells.cells).toEqual(start);
});

test('a drag resizes a cell where the option is on, the keys do too, and with a brush the drag paints', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { sizes: { cells: ['ok', 'ok', { use: 'ok', lockScale: true }, { use: 'ok', lockState: true }] } });
	await open(page);

	const sizes = field(page, 'sizes');

	// The pointer moves in equal steps. The first one leaves the place the press began on, which does not count;
	// the others resize by a hundredth for every pixel, at the sensitivity of 1.
	const pull = async (index: number, x: number, y: number, steps: number) => {
		const from = await middle(page, 'sizes', index);

		await page.mouse.move(from.x, from.y);
		await page.mouse.down();
		await page.mouse.move(from.x + x, from.y + y, { steps });
		await page.mouse.up();
	};

	// To the left by 60 in five steps: 48 count, so the cell is at 0.52. It is drawn as a look within its place.
	await pull(0, -60, 0, 5);
	await expect(sizes.locator('.sg-look')).toHaveCount(1);
	await expect(sizes.locator('.sg-look')).toHaveAttribute('transform', /scale\(0\.52\)$/);
	await expect(sizes.getByRole('button', { name: 'Cell 1 of 4: Healthy, 52%' })).toBeVisible();

	// Down by 30 in three steps: 20 count. Up from the full size is no change, and a cell whose size is locked is
	// not resized. One whose state alone is locked is: to the left by 20 in two steps, 10 count.
	await pull(1, 0, 30, 3);
	await pull(3, 0, -40, 4);
	await pull(2, -60, 0, 5);
	await expect(sizes.locator('.sg-look')).toHaveCount(2);
	await pull(3, -20, 0, 2);
	await expect(sizes.locator('.sg-look')).toHaveCount(3);
	await expect(wheel(page)).toBeHidden();

	// The place of a smaller cell still takes the pointer: a second drag from its middle, up, makes it larger.
	await pull(1, 0, -20, 2);

	// Page Up and Page Down resize the cell which has the focus, by ten steps, which is a tenth here.
	await cell(page, 'sizes', 0).focus();
	await page.keyboard.press('PageUp');
	await page.keyboard.press('PageDown');
	await page.keyboard.press('PageDown');

	// With a brush a drag paints, and resizes nothing. A click paints the cell whose size is locked, and leaves the
	// one whose state is locked.
	await key(page, 'sizes', 'Down').click();
	const begin = await middle(page, 'sizes', 0);
	const end = await middle(page, 'sizes', 1);
	await page.mouse.move(begin.x, begin.y);
	await page.mouse.down();
	await page.mouse.move(end.x, end.y, { steps: 4 });
	await page.mouse.up();
	await cell(page, 'sizes', 2).click();
	await cell(page, 'sizes', 3).click();
	await expect(legend(page, 'sizes')).toHaveText(['Healthy1', 'Degraded0', 'Down3']);

	await page.keyboard.press('ControlOrMeta+s');
	await expect
		.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).sizes.cells)
		.toEqual([
			{ use: 'down', scale: 42 },
			{ use: 'down', scale: 90 },
			{ use: 'down', lockScale: true },
			{ use: 'ok', lockState: true, scale: 90 },
		]);
});

test('a cell shows its own tooltip at once, and only where it has a text', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { cells: { cells: ['ok', 'warn', null, { use: 'down', tip: 'Rack 4' }, { color: '#6644FF' }] } });
	await open(page);

	const tip = page.locator('.sg-tip');

	// No tooltip of the browser: a cell has no title.
	await expect(field(page, 'cells').locator('title')).toHaveCount(0);

	await cell(page, 'cells', 3).hover();
	await expect(tip).toHaveText('Rack 4');
	// The build gives the name of the animation an ending of its own.
	expect(await tip.evaluate((element) => getComputedStyle(element).animationName)).toMatch(/^sg-tip-(?!below)/);

	// It stands above its cell, with an arrow under its middle which points down at the cell.
	const box = await tip.boundingBox();
	const under = await cell(page, 'cells', 3).boundingBox();
	expect(box!.y + box!.height).toBeLessThanOrEqual(under!.y);

	const arrow = await tip.evaluate((element) => {
		const style = getComputedStyle(element, '::after');
		return { top: style.borderTopWidth, bottom: style.borderBottomWidth, left: parseFloat(style.left), width: element.getBoundingClientRect().width };
	});
	expect(arrow.top).toBe('5px');
	expect(arrow.bottom).toBe('0px');
	expect(arrow.left + 5).toBeCloseTo(arrow.width / 2, 0);
	expect(box!.x + box!.width / 2).toBeCloseTo(under!.x + under!.width / 2, 0);

	// Another cell has another tooltip, a new element, so the animation plays again.
	const old = await tip.elementHandle();
	await cell(page, 'cells', 0).hover();
	await expect(tip).toHaveText('Healthy');
	expect(await old!.evaluate((element) => element.isConnected)).toBe(false);

	// A cell without a text has none, and neither has the room beside the cells.
	await cell(page, 'cells', 4).hover({ force: true });
	await expect(tip).toHaveCount(0);
	await cell(page, 'cells', 1).hover();
	await expect(tip).toHaveText('Degraded');
	await legend(page, 'cells').first().hover();
	await expect(tip).toHaveCount(0);

	// A press which does not move leaves it where it is.
	await cell(page, 'cells', 1).hover();
	await expect(tip).toHaveCount(1);
	const held = await tip.elementHandle();
	await page.mouse.down();
	await page.mouse.up();
	await expect(tip).toHaveText('Degraded');
	expect(await held!.evaluate((element) => element.isConnected)).toBe(true);

	// A read-only field has tooltips as well. The first cell brings the field into view, which is a scroll, and a
	// scroll takes a tooltip away.
	await cell(page, 'fixed', 0).hover();
	await cell(page, 'fixed', 1).hover();
	await expect(tip).toHaveText('Down');
});

test('a press which does not move changes nothing to look at', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { sized: { cells: ['ok', { use: 'warn', scale: 50, tip: 'Rack 2' }, { color: '#6644FF' }] } });
	await open(page);

	for (const name of ['sized', 'cells']) {
		const target = cell(page, name, 0);
		const look = () =>
			target.evaluate((element) => {
				const style = getComputedStyle(element);
				const box = getComputedStyle(element.closest('.status-grid')!);
				const tips = Array.from(document.querySelectorAll('.sg-tip'), (tip) => tip.textContent);
				return { opacity: style.opacity, cursor: style.cursor, border: box.borderTopColor, tips };
			});

		// The pointer on the cell: the cell is lit, and the box has taken the colour of its hover, which it fades to.
		await middle(page, name, 0);
		await field(page, name).evaluate((box) => Promise.all(box.getAnimations().map((animation) => animation.finished)));
		const before = await look();
		expect(before.opacity).toBe('0.7');
		expect(before.cursor).toBe(name === 'sized' ? 'nesw-resize' : 'auto');
		expect(before.tips).toHaveLength(1);

		for (let round = 0; round < 2; round++) {
			await page.mouse.down();
			await page.waitForTimeout(250);
			expect(await look()).toEqual(before);
			await page.mouse.up();
			await page.waitForTimeout(250);
			expect(await look()).toEqual(before);
		}
	}
});

test('the tooltip says the size of a cell where sizes say something, and the size alone while a drag resizes', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { sized: { cells: ['ok', { use: 'warn', scale: 50, tip: 'Rack 2' }, { color: '#6644FF' }] } });
	await open(page);

	const tip = page.locator('.sg-tip');
	const sized = field(page, 'sized');

	// The text of the cell, then its size between the prefix and the suffix of the options. A cell without a text
	// says its size alone.
	await cell(page, 'sized', 0).hover();
	await expect(tip).toHaveText('Healthy \u00b7 Load: 100 units');
	await cell(page, 'sized', 1).hover();
	await expect(tip).toHaveText('Rack 2 \u00b7 Load: 50 units');
	await cell(page, 'sized', 2).hover();
	await expect(tip).toHaveText('Load: 100 units');
	await expect(sized.getByRole('button', { name: 'Cell 2 of 3: Rack 2, Load: 50 units' })).toBeVisible();

	// A drag to the left by 60 in five steps, of which 48 count: the tooltip is the size alone and follows the drag,
	// and the pointer stays the arrow of a resize away from the cell.
	const from = await middle(page, 'sized', 0);
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x - 36, from.y, { steps: 3 });
	await expect(tip).toHaveText('Load: 76 units');
	await page.mouse.move(from.x - 60, from.y, { steps: 2 });
	await expect(tip).toHaveText('Load: 52 units');
	await expect(sized).toHaveClass(/sg-resizing/);
	expect(await sized.locator('.sg-frame').evaluate((element) => getComputedStyle(element).cursor)).toBe('nesw-resize');

	// Let go beside the cells, the tooltip is gone. Back on the cell it says the text and the new size.
	await page.mouse.up();
	await expect(tip).toHaveCount(0);
	await expect(sized).not.toHaveClass(/sg-resizing/);
	await cell(page, 'sized', 0).hover();
	await expect(tip).toHaveText('Healthy \u00b7 Load: 52 units');

	// A drag which ends on its cell leaves the tooltip of that cell: up by 10 and back down by 10.
	const again = await middle(page, 'sized', 1);
	await page.mouse.move(again.x, again.y);
	await page.mouse.down();
	await page.mouse.move(again.x, again.y - 20, { steps: 2 });
	await expect(tip).toHaveText('Load: 60 units');
	await page.mouse.move(again.x, again.y, { steps: 2 });
	await page.mouse.up();
	await expect(tip).toHaveText('Rack 2 \u00b7 Load: 40 units');

	// The keys resize under the tooltip of the cell which has the focus.
	await page.mouse.move(5, 5);
	await cell(page, 'sized', 2).focus();
	await page.keyboard.press('ArrowLeft');
	await expect(tip).toHaveText('Rack 2 \u00b7 Load: 40 units');
	await page.keyboard.press('+');
	await expect(tip).toHaveText('Rack 2 \u00b7 Load: 41 units');
	await page.keyboard.press('PageUp');
	await expect(tip).toHaveText('Rack 2 \u00b7 Load: 51 units');
	await page.keyboard.press('-');
	await expect(tip).toHaveText('Rack 2 \u00b7 Load: 50 units');
});

test('a field without the tooltip shows none, not for the pointer, the keys or a drag which resizes', async ({ page }) => {
	await open(page);

	const tip = page.locator('.sg-tip');
	const quiet = field(page, 'quiet');

	await cell(page, 'quiet', 1).hover();
	await page.waitForTimeout(200);
	await expect(tip).toHaveCount(0);

	// A drag still resizes: to the left by 60 in five steps, of which 48 count.
	const from = await middle(page, 'quiet', 0);
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x - 60, from.y, { steps: 5 });
	await expect(quiet.locator('.sg-look')).toHaveAttribute('transform', /scale\(0\.52\)$/);
	await expect(tip).toHaveCount(0);
	await page.mouse.up();

	await page.mouse.move(5, 5);
	await cell(page, 'quiet', 1).focus();
	await page.keyboard.press('ArrowLeft');
	await expect(quiet.locator('.sg-ring')).toBeVisible();
	await expect(tip).toHaveCount(0);

	// What the tooltip would say is still what a screen reader is told.
	await expect(quiet.getByRole('button', { name: 'Cell 2 of 2: Rack 2, 100%' })).toBeVisible();
});

test('a split and stripes are turned by their angle, a checkerboard and a filled hollow cell are drawn', async ({ page }) => {
	await open(page);

	const looks = field(page, 'looks');
	await expect(looks.locator('.sg-cell')).toHaveCount(7);

	// Each of the seven cells has a look of its own: the same split at three angles is three looks.
	const tiles = looks.locator('.sg-svg defs > g');
	await expect(tiles).toHaveCount(7);

	// What the second colour of a look covers, by the box of its part of the drawing in its own measures: 40 wide.
	const second = (index: number) =>
		tiles
			.nth(index)
			.locator('path')
			.nth(1)
			.evaluate((path) => path.getAttribute('d')!);

	// Upright: the right half. Its part begins on the line down the middle.
	expect(await second(0)).toBe('M0 80L0 -80L80 -80L80 80Z');
	// Flat stripes: every line of them runs from left to right.
	expect(
		(await second(1))
			.split('M')
			.filter(Boolean)
			.every((line) => /^-80 (-?[\d.]+)L80 \1$/.test(line)),
	).toBe(true);
	// The board of a square has four rows and columns, eight of its fields in the second colour.
	expect((await second(2)).split('M').filter(Boolean)).toHaveLength(8);

	// The hollow cell is filled with its second colour, within a line of its first.
	const ring = await tiles
		.nth(3)
		.locator('path')
		.first()
		.evaluate((path) => ({ fill: getComputedStyle(path).fill, stroke: getComputedStyle(path).stroke, opacity: getComputedStyle(path).fillOpacity }));
	expect(ring).toEqual({ fill: 'rgb(255, 164, 57)', stroke: 'rgb(102, 68, 255)', opacity: '1' });

	// A checkerboard of one colour, which was not written as a list: the cell in a tint of the colour, and over it
	// the eight fields of the first colour.
	const single = await tiles
		.nth(6)
		.locator('path')
		.evaluateAll((paths) =>
			paths.map((path) => ({
				fill: getComputedStyle(path).fill,
				opacity: getComputedStyle(path).fillOpacity,
				fields: path.getAttribute('d')!.split('M').length - 1,
			})),
		);
	expect(single).toEqual([
		{ fill: 'rgb(102, 68, 255)', opacity: '0.15', fields: 1 },
		{ fill: 'rgb(102, 68, 255)', opacity: '1', fields: 8 },
	]);

	// The legend and the wheel draw the same looks.
	await expect(legend(page, 'looks')).toHaveText(['Upright1', 'Flat1', 'Board1', 'Ring1']);
});

// Where the choices of the open wheel and the button in its middle stand in the window, and how wide a choice is
// drawn: the look of a cell, scaled.
async function laidOut(page: Page, cellSize: number) {
	// The wheel opens at a part of its size and grows: it is measured once it has stopped.
	await page.locator('.sg-wheel').evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));

	const middles = (selector: string) =>
		page.locator(selector).evaluateAll((elements) =>
			elements.map((element) => {
				const box = element.getBoundingClientRect();
				return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
			}),
		);

	const scale = await page.locator('.sg-choice use').first().getAttribute('transform');
	const [hub] = await middles('.sg-hub-disc');

	return { item: Number(/scale\(([\d.]+)\)/.exec(scale ?? '')?.[1]) * cellSize, hub: hub!, choices: await middles('.sg-choice .sg-halo') };
}

test('the choices of the wheel do not overlap, each other or the button in the middle', async ({ page }) => {
	await open(page);

	// Seven hexagons of 64 pixels: each is drawn 44 wide, which is 50.8 from corner to corner. Their middles are
	// further apart than that, and so far from the button, 44 wide, that no corner reaches it.
	await middle(page, 'seven', 0);
	await cell(page, 'seven', 0).click({ button: 'right' });
	await expect(wheel(page).getByRole('menuitemradio')).toHaveCount(7);

	const seven = await laidOut(page, 64);
	const corners = (seven.item * 2) / Math.sqrt(3);
	expect(seven.item).toBeCloseTo(44, 1);
	expect(seven.choices).toHaveLength(7);

	for (const [at, one] of seven.choices.entries()) {
		expect(Math.hypot(one.x - seven.hub.x, one.y - seven.hub.y), `choice ${at} and the button`).toBeGreaterThan(corners / 2 + seven.item / 2);
		for (const other of seven.choices.slice(at + 1)) expect(Math.hypot(one.x - other.x, one.y - other.y), `choice ${at}`).toBeGreaterThan(corners);
	}

	await page.keyboard.press('Escape');
	await expect(wheel(page)).toBeHidden();

	// 23 squares in three rings, every one of them there. A square is its own box: two of them are apart when
	// their middles are a square apart, across or down.
	await middle(page, 'many', 0);
	await cell(page, 'many', 0).click({ button: 'right' });
	await expect(wheel(page).getByRole('menuitemradio')).toHaveCount(23);
	for (const number of [1, 8, 16, 23]) await expect(wheel(page).getByRole('menuitemradio', { name: `Number ${number}`, exact: true })).toBeVisible();

	const many = await laidOut(page, 64);
	expect(many.choices).toHaveLength(23);
	expect(many.item).toBeLessThan(44);

	for (const [at, one] of many.choices.entries()) {
		expect(Math.hypot(one.x - many.hub.x, one.y - many.hub.y), `choice ${at} and the button`).toBeGreaterThan((many.item * Math.SQRT2) / 2 + many.item / 2);
		for (const other of many.choices.slice(at + 1)) {
			expect(Math.max(Math.abs(one.x - other.x), Math.abs(one.y - other.y)), `choices ${at}`).toBeGreaterThan(many.item);
		}
	}

	// The wheel is all in the window.
	const box = (await page.locator('.sg-wheel').boundingBox())!;
	const view = page.viewportSize()!;
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.y).toBeGreaterThanOrEqual(0);
	expect(box.x + box.width).toBeLessThanOrEqual(view.width);
	expect(box.y + box.height).toBeLessThanOrEqual(view.height);
});

test('a cell which is smaller than its place shows its background: that of the field, of its state or its own', async ({ page, api }) => {
	await open(page);

	const backed = field(page, 'backed');
	const fill = (index: number) => cell(page, 'backed', index).evaluate((element) => getComputedStyle(element).fill);

	// A cell at its full size which is not see-through has none drawn: it covers its place.
	expect(await fill(0)).toBe('rgba(0, 0, 0, 0)');
	// A smaller one shows the background of the field, or the one of its state, or its own. `null` takes it away.
	expect(await fill(1)).toBe('rgb(221, 221, 221)');
	expect(await fill(2)).toBe('rgb(255, 238, 170)');
	expect(await fill(3)).toBe('rgb(17, 34, 51)');
	expect(await fill(4)).toBe('rgba(0, 0, 0, 0)');
	// A cell at nothing is its place alone, and a cell which is written out has the background of the field too.
	expect(await fill(5)).toBe('rgb(221, 221, 221)');
	expect(await fill(6)).toBe('rgb(221, 221, 221)');

	// A cell at its full size which is see-through has its background behind it: a pattern of one colour, whose
	// second is a tint, and a colour with an alpha. Its look is drawn over its place at the full size.
	expect(await fill(7)).toBe('rgb(221, 221, 221)');
	expect(await fill(8)).toBe('rgb(221, 221, 221)');
	await expect(backed.locator('.sg-cell[data-index="7"] + .sg-look')).toHaveAttribute('transform', /scale\(1\)$/);
	await expect(backed.locator('.sg-look')).toHaveCount(7);

	// The place is as large as a cell, whatever the size of the look in it.
	const box = (await cell(page, 'backed', 1).boundingBox())!;
	expect(box.width).toBeCloseTo(40, 0);
	expect(box.height).toBeCloseTo(40, 0);

	// A drag takes the first cell below its full size, and its place shows. Back at the full size it is gone.
	const from = await middle(page, 'backed', 0);
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x - 60, from.y, { steps: 5 });
	await page.mouse.up();
	await expect.poll(() => fill(0)).toBe('rgb(221, 221, 221)');

	// The see-through cell keeps its background from the full size down: it does not come in with the first step.
	const tinted = await middle(page, 'backed', 7);
	await page.mouse.move(tinted.x, tinted.y);
	await page.mouse.down();
	await page.mouse.move(tinted.x - 30, tinted.y, { steps: 3 });
	await page.mouse.up();
	await expect(backed.locator('.sg-cell[data-index="7"] + .sg-look')).toHaveAttribute('transform', /scale\(0\.8\)$/);
	expect(await fill(7)).toBe('rgb(221, 221, 221)');

	await page.keyboard.press('ControlOrMeta+s');
	await expect.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).backed.cells[0]).toEqual({ use: 'ok', scale: 52 });
});

test('the scale of a cell is a number in the range of the field: drawn by its share, set on the steps, held by the limits of its state', async ({
	page,
	api,
}) => {
	await open(page);

	const ranged = field(page, 'ranged');
	const tip = page.locator('.sg-tip');
	const drawnAt = (index: number) => ranged.locator(`.sg-cell[data-index="${index}"] + .sg-look`).getAttribute('transform');

	// From 50 to 500. The state "Held" keeps its cells between 275 and 387.5, which is a half and three quarters of
	// the way: a cell of it without a scale, which would be at 500, and one which the value has at 95. A cell of
	// another state is drawn where it is, a tenth of the way.
	expect(await drawnAt(0)).toMatch(/scale\(0\.75\)$/);
	expect(await drawnAt(1)).toMatch(/scale\(0\.6\)$/);
	expect(await drawnAt(2)).toMatch(/scale\(0\.5\)$/);
	expect(await drawnAt(3)).toMatch(/scale\(0\.1\)$/);
	expect(await drawnAt(4)).toMatch(/scale\(0\.6\)$/);

	// The tooltip says the scale itself, with the suffix of the field. The pointer is put on another cell first,
	// which brings the field into view: that is a scroll, and a scroll takes a tooltip away.
	await middle(page, 'ranged', 1);
	await cell(page, 'ranged', 0).hover();
	await expect(tip).toHaveText('Held \u00b7 387.5 GB');
	await cell(page, 'ranged', 2).hover();
	await expect(tip).toHaveText('Held \u00b7 275 GB');
	await cell(page, 'ranged', 3).hover();
	await expect(tip).toHaveText('Healthy \u00b7 95 GB');

	// A drag far to the left stops at the least of the cell, and one far up at the most, which no step is on.
	const from = await middle(page, 'ranged', 1);
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x - 300, from.y, { steps: 6 });
	await expect(tip).toHaveText('275 GB');
	await page.mouse.up();
	expect(await drawnAt(1)).toMatch(/scale\(0\.5\)$/);

	await page.keyboard.press('ControlOrMeta+s');
	await expect.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).ranged.cells[1]).toEqual({ use: 'held', scale: 275 });

	const again = await middle(page, 'ranged', 1);
	await page.mouse.move(again.x, again.y);
	await page.mouse.down();
	await page.mouse.move(again.x, again.y - 300, { steps: 6 });
	await expect(tip).toHaveText('387.5 GB');
	await page.mouse.up();
	expect(await drawnAt(1)).toMatch(/scale\(0\.75\)$/);

	// The keys move on the steps of the field, which are 25 from 50: from 95 the plus key goes to 100, not past
	// it, Page Up ten steps on to 350, and the minus key one back.
	await page.mouse.move(5, 5);
	await cell(page, 'ranged', 3).focus();
	await page.keyboard.press('+');
	await expect(ranged.getByRole('button', { name: 'Cell 4 of 5: Healthy, 100 GB' })).toBeVisible();
	await page.keyboard.press('PageUp');
	await expect(ranged.getByRole('button', { name: 'Cell 4 of 5: Healthy, 350 GB' })).toBeVisible();
	await page.keyboard.press('-');
	await expect(ranged.getByRole('button', { name: 'Cell 4 of 5: Healthy, 325 GB' })).toBeVisible();

	// A cell whose least is its most cannot be resized, and does not look as if it could.
	await expect(cell(page, 'ranged', 4)).not.toHaveClass(/sg-sized/);
	await expect(cell(page, 'ranged', 1)).toHaveClass(/sg-sized/);
	const held = await middle(page, 'ranged', 4);
	await page.mouse.move(held.x, held.y);
	await page.mouse.down();
	await page.mouse.move(held.x - 100, held.y, { steps: 4 });
	await page.mouse.up();
	expect(await drawnAt(4)).toMatch(/scale\(0\.6\)$/);

	await page.keyboard.press('ControlOrMeta+s');
	await expect.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).ranged.cells[3]).toEqual({ use: 'ok', scale: 325 });
});

test('flat hexagons stand in columns, every second one half a row lower', async ({ page }) => {
	await open(page);

	const boxes = await Promise.all([0, 1, 2, 3].map(async (index) => (await cell(page, 'flat', index).boundingBox())!));
	const [first, second, third, fourth] = boxes as [(typeof boxes)[0], (typeof boxes)[0], (typeof boxes)[0], (typeof boxes)[0]];

	// 30 wide between two corners, and lower than wide: the flat sides are at the top and the bottom.
	expect(first.width).toBeCloseTo(30, 0);
	expect(first.height).toBeCloseTo(25.98, 0);

	expect(second.y - first.y).toBeCloseTo((25.98 + 2) / 2, 0);
	expect(third.y).toBeCloseTo(first.y, 0);
	expect(fourth.x).toBeCloseTo(first.x, 0);
	expect(fourth.y - first.y).toBeCloseTo(25.98 + 2, 0);
});

test('a reserved state is listed and never offered as the brush, and a cell in it can be painted over', async ({ page }) => {
	await open(page);

	const kept = field(page, 'kept');
	await expect(legend(page, 'kept')).toHaveText(['Healthy2', 'Degraded0', 'Down0', 'Lost1']);
	await expect(kept.locator('button.sg-key')).toHaveCount(3);
	await expect(kept.locator('button.sg-key', { hasText: 'Lost' })).toHaveCount(0);

	// The pointer is put on the cell first: that scrolls the field into view, and a scroll would close the wheel.
	await middle(page, 'kept', 0);
	await cell(page, 'kept', 0).click({ button: 'right' });
	await expect(wheel(page).getByRole('menuitemradio')).toHaveCount(3);
	await expect(wheel(page).getByRole('menuitemradio', { name: 'Lost' })).toHaveCount(0);
	await wheel(page).getByRole('menuitemradio', { name: 'Down' }).click();

	// The cell which is in the reserved state takes the brush, and the state stays in the legend with no cell.
	await cell(page, 'kept', 1).click();
	await expect(legend(page, 'kept')).toHaveText(['Healthy2', 'Degraded0', 'Down1', 'Lost0']);
});

test('the cells stand in a box with the border of an input, and a notice stands without one', async ({ page }) => {
	await open(page);

	const border = (name: string) =>
		field(page, name).evaluate((element) => {
			const style = getComputedStyle(element);
			return { style: style.borderTopStyle, width: parseFloat(style.borderTopWidth), padding: parseFloat(style.paddingLeft) };
		});

	const boxed = await border('cells');
	expect(boxed.style).toBe('solid');
	expect(boxed.width).toBeGreaterThan(0);
	expect(boxed.padding).toBeGreaterThan(0);

	// The cells keep within the box: its padding is taken from the width they may fill.
	const outer = (await field(page, 'cells').boundingBox())!;
	const inner = (await field(page, 'cells').locator('.sg-svg').boundingBox())!;
	expect(inner.x).toBeGreaterThanOrEqual(outer.x + boxed.padding);
	expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width - boxed.padding);

	expect((await border('broken')).width).toBe(0);
});

test('a field which is not painted takes no brush', async ({ page, api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, { plain: { cells: ['ok', 'ok'] } });
	await open(page);

	const at = await middle(page, 'plain', 1);
	await page.mouse.move(at.x, at.y);
	await page.mouse.down();
	await page.waitForTimeout(700);
	await page.mouse.up();

	await expect(wheel(page)).toBeHidden();
	await expect(legend(page, 'plain')).toHaveText(['Healthy2', 'Degraded0', 'Down0']);

	// No brush: the legend is only a legend, and the cells are a picture.
	await expect(field(page, 'plain').locator('button.sg-key')).toHaveCount(0);
	await expect(field(page, 'plain').locator('.sg-cell[tabindex]')).toHaveCount(0);
});

test('in a read-only field without links nothing can be done: it is a picture; and a value which is not a status grid is a notice', async ({ page }) => {
	await open(page);

	const fixed = field(page, 'fixed');
	await expect(fixed.getByRole('img', { name: 'Fixed: 2 cells. 1 Healthy, 1 Down' })).toBeVisible();
	await cell(page, 'fixed', 0).click();
	await cell(page, 'fixed', 0).click({ button: 'right' });
	await expect(wheel(page)).toBeHidden();
	await expect(fixed.locator('.sg-legend li')).toHaveText(['Healthy1', 'Degraded0', 'Down1']);
	await expect(fixed.locator('.sg-cell[tabindex]')).toHaveCount(0);

	// One cell is "1 cell". And a state without a label is called by its name, also where it is based on another.
	const based = field(page, 'based');
	await expect(based.getByRole('img', { name: 'Based: 1 cell. 1 spare' })).toBeVisible();
	await expect(based.locator('.sg-legend li')).toHaveText(['ok0', 'spare1']);

	await expect(field(page, 'broken').locator('.sg-error-title')).toHaveText('Unable to display this status grid');
	await expect(field(page, 'broken').locator('.sg-error-detail')).toHaveText('Cell 1: there is no shared cell "nope".');
	await expect(field(page, 'broken').locator('.v-notice')).toHaveClass(/danger/);
});
