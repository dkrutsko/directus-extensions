// Browser tests of the Status Grid interface in the sandbox Directus (see ../../../sandbox/README.md): a field whose
// form is in a drawer. The app keeps the clicks and the focus of the page inside an open drawer, and the selection
// wheel is drawn outside it, at the end of the page.
import { expect, openItem, test } from '../../../sandbox/support/fixtures.ts';

// The page of a test, as the fixture's own helper takes it.
type Page = Parameters<typeof openItem>[0];

const BOARDS = 'sandbox_status_grid_boards';
const RACKS = 'sandbox_status_grid_racks';

const STATES = [
	{ name: 'ok', label: 'Healthy', color: '#2ECDA7' },
	{ name: 'warn', label: 'Degraded', color: '#FFA439' },
	{ name: 'down', label: 'Down', color: '#E35169' },
];

let rack: number;

test.beforeAll(async ({ api }) => {
	await api.drop(RACKS, BOARDS);

	await api.post('/collections', {
		collection: BOARDS,
		meta: { icon: 'grid_view' },
		schema: {},
		fields: [
			{ field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } },
			{ field: 'title', type: 'string', schema: {}, meta: { interface: 'input' } },
			{
				field: 'cells',
				type: 'json',
				schema: {},
				meta: { interface: 'status-grid', special: ['cast-json'], options: { states: STATES, cellSize: 40, gap: 6 } },
			},
		],
	});

	// A rack names its board, and the field which does opens the board in a drawer.
	await api.post('/collections', {
		collection: RACKS,
		meta: { icon: 'storage' },
		schema: {},
		fields: [
			{ field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } },
			{ field: 'board', type: 'integer', schema: {}, meta: { interface: 'select-dropdown-m2o', special: ['m2o'], options: { template: '{{title}}' } } },
		],
	});

	await api.post('/relations', { collection: RACKS, field: 'board', related_collection: BOARDS });

	const spare = (await api.post(`/items/${BOARDS}`, { title: 'Spare board', cells: { cells: ['ok'] } })).id;

	// Four cells: three with a state, the second with a tooltip, and one which leads to the other board.
	const board = (
		await api.post(`/items/${BOARDS}`, {
			title: 'Board 1',
			cells: { cells: ['ok', { use: 'ok', tip: 'Slot 2' }, 'ok', { use: 'ok', link: { collection: BOARDS, id: String(spare) } }] },
		})
	).id;

	rack = (await api.post(`/items/${RACKS}`, { board })).id;
});

test.afterAll(async ({ api }) => {
	await api.drop(RACKS, BOARDS);
});

const drawers = (page: Page) => page.locator('#dialog-outlet .v-drawer');
const field = (page: Page) => drawers(page).first().locator('.field[data-field="cells"] .status-grid');
const cell = (page: Page, index: number) => field(page).locator(`.sg-cell[data-index="${index}"]`);
const wheel = (page: Page) => page.getByRole('menu', { name: /: the brush$/ });
const legend = (page: Page) => field(page).locator('.sg-legend li');

/** Opens the rack, and its board in the drawer of the field which names it. */
async function open(page: Page) {
	await openItem(page, RACKS, rack);
	await page.locator('main .field[data-field="board"] i[data-icon="edit"]').click();
	await expect(field(page).locator('.sg-cell')).toHaveCount(4);
	await page.waitForLoadState('networkidle');
}

/**
 * Whether the drawer holds the focus of the page: with the focus on a cell, a link outside the drawer is asked to take
 * it, and the answer is whether the focus is in the drawer all the same.
 */
async function trapped(page: Page) {
	await cell(page, 0).focus();

	return page.evaluate(() => {
		const outside = Array.from(document.querySelectorAll<HTMLElement>('a[href]')).find((link) => !link.closest('#dialog-outlet'));
		if (!outside) throw new Error('the page has no link outside the drawer');

		outside.focus();
		return document.querySelector('#dialog-outlet')?.contains(document.activeElement) ?? false;
	});
}

/**
 * A point on the disc of the open wheel which is on none of its choices: near its rim, at the first angle where
 * nothing but the disc is there.
 */
async function bare(page: Page) {
	return page.locator('.sg-wheel').evaluate(async (disc) => {
		// The wheel opens at a part of its size and grows: it is measured once it has stopped.
		await Promise.all(disc.getAnimations().map((animation) => animation.finished));

		const box = disc.getBoundingClientRect();
		const radius = box.width / 2;

		for (let turn = 0; turn < 72; turn++) {
			const x = box.left + radius + Math.cos((turn * Math.PI) / 36) * (radius - 4);
			const y = box.top + radius + Math.sin((turn * Math.PI) / 36) * (radius - 4);
			if (document.elementFromPoint(x, y) === disc) return { x, y };
		}

		throw new Error('every point near the rim of the wheel is on a choice');
	});
}

test('in a drawer the wheel takes a click: a choice is the brush, and the drawer stays', async ({ page }) => {
	await open(page);

	await cell(page, 0).click({ button: 'right' });
	await expect(wheel(page)).toBeVisible();
	await wheel(page).getByRole('menuitemradio', { name: 'Down' }).click();
	await expect(wheel(page)).toBeHidden();
	await expect(field(page).locator('.sg-key.sg-picked')).toHaveText('Down0');

	await cell(page, 0).click();
	await expect(legend(page)).toHaveText(['Healthy3', 'Degraded0', 'Down1']);

	// The middle of the wheel puts the brush away, and a click beside the wheel closes it and does nothing else.
	const from = await cell(page, 2).boundingBox();
	await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
	await page.mouse.down();
	await expect(wheel(page)).toBeVisible();
	await page.mouse.up();
	await wheel(page).getByRole('menuitem', { name: 'No brush' }).click();
	await expect(field(page).locator('.sg-picked')).toHaveCount(0);

	await cell(page, 1).click({ button: 'right' });
	await expect(wheel(page)).toBeVisible();
	await page.mouse.click(5, 5);
	await expect(wheel(page)).toBeHidden();
	await expect(page.locator('.sg-veil')).toHaveCount(0);
	await expect(drawers(page)).toHaveCount(1);
	await expect(legend(page)).toHaveText(['Healthy3', 'Degraded0', 'Down1']);
});

test('in a drawer the wheel takes the keys, Escape closes the wheel alone, and the drawer holds the focus again', async ({ page }) => {
	await open(page);
	expect(await trapped(page), 'the drawer holds the focus before the wheel opens').toBe(true);

	await cell(page, 0).focus();
	await page.keyboard.press('Enter');
	await expect(wheel(page).getByRole('menuitem', { name: 'No brush' })).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowRight');
	await expect(wheel(page).getByRole('menuitemradio', { name: 'Degraded' })).toBeFocused();

	// A press on the wheel beside its choices takes the focus nowhere: Escape is still the wheel's, not the drawer's.
	const spot = await bare(page);
	await page.mouse.click(spot.x, spot.y);
	await expect(wheel(page).getByRole('menuitemradio', { name: 'Degraded' })).toBeFocused();

	await page.keyboard.press('Escape');
	await expect(wheel(page)).toBeHidden();
	await expect(drawers(page)).toHaveCount(1);
	await expect(cell(page, 0)).toBeFocused();
	expect(await trapped(page), 'the drawer holds the focus once the wheel has closed').toBe(true);

	// Enter picks, and the brush paints with the keys.
	await cell(page, 0).focus();
	await page.keyboard.press('Alt+ArrowDown');
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('Enter');
	await expect(wheel(page)).toBeHidden();
	await expect(field(page).locator('.sg-key.sg-picked')).toHaveText('Healthy4');
	await expect(cell(page, 0)).toBeFocused();
	expect(await trapped(page), 'the drawer holds the focus once a choice was picked').toBe(true);

	// With a brush Escape on a cell puts it away, and the drawer stays.
	await cell(page, 0).focus();
	await page.keyboard.press('Escape');
	await expect(field(page).locator('.sg-picked')).toHaveCount(0);
	await expect(drawers(page)).toHaveCount(1);
});

test('in a drawer Enter with Control or the Command key applies the drawer, and paints nothing on the way', async ({ page, api }) => {
	const board = (await api.get(`/items/${RACKS}/${rack}`)).board;
	const before = (await api.get(`/items/${BOARDS}/${board}`)).cells;

	await open(page);

	// A change which is wanted: the second cell is painted. Then the focus is on the first, with the brush.
	await field(page).locator('button.sg-key', { hasText: 'Down' }).click();
	await cell(page, 1).click();
	await expect(legend(page)).toHaveText(['Healthy3', 'Degraded0', 'Down1']);
	await cell(page, 0).focus();

	await page.keyboard.press('ControlOrMeta+Enter');
	await expect(drawers(page)).toHaveCount(0);
	await page.keyboard.press('ControlOrMeta+s');

	// What is saved is the one cell which was painted. The cell which had the focus is as it was.
	const states = async () =>
		(await api.get(`/items/${BOARDS}/${board}`)).cells.cells.map((entry: string | { use: string }) => (typeof entry === 'string' ? entry : entry.use));

	try {
		await expect.poll(states).toEqual(['ok', 'down', 'ok', 'ok']);
	} finally {
		await api.patch(`/items/${BOARDS}/${board}`, { cells: before });
	}
});

test('in a drawer a cell shows its tooltip, and a link to an item opens a second drawer over the first', async ({ page }) => {
	await open(page);

	await cell(page, 0).hover();
	await cell(page, 1).hover();
	await expect(page.locator('.sg-tip')).toHaveText('Slot 2');

	await cell(page, 3).click();
	await expect(drawers(page)).toHaveCount(2);
	await expect(drawers(page).last().locator('.field[data-field="title"] input')).toHaveValue('Spare board');

	await page.keyboard.press('Escape');
	await expect(drawers(page)).toHaveCount(1);
	await expect(field(page).locator('.sg-cell')).toHaveCount(4);
});
