// Browser tests of the Status Grid interface in the sandbox Directus (see ../../../sandbox/README.md): the options
// form, the themes, a field which a condition makes read-only, more choices than the wheel shows, and the presses
// and values which once went wrong.
import { expect, openItem, test } from '../../../sandbox/support/fixtures.ts';

// The page of a test, as the fixture's own helper takes it.
type Page = Parameters<typeof openItem>[0];

const COLLECTION = 'sandbox_status_grid_guards';

const STATES = [
	{ name: 'ok', label: 'Healthy', color: '#2ECDA7' },
	{ name: 'warn', label: 'Degraded', color: '#FFA439', pattern: 'stripes', accent: '#172940' },
	{ name: 'down', label: 'Down', color: '#E35169' },
];

// Sixty-one states: one more than the wheel shows.
const CROWD = Array.from({ length: 61 }, (_, index) => ({
	name: `n${index + 1}`,
	label: `Number ${index + 1}`,
	color: index % 2 === 0 ? '#2ECDA7' : '#6644FF',
}));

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
			grid('press', { cellSize: 40, gap: 6 }),
			grid('wide', {}),
			grid('crowd', { cellSize: 32, legend: false, states: CROWD }),
			grid('twice', { cellSize: 40 }),
			grid('deep', {}),
			grid('plain', {}),
			{ field: 'locked', type: 'boolean', schema: { default_value: false }, meta: { interface: 'boolean' } },
			grid('gated', { cellSize: 40, gap: 6, resize: true }, { conditions: [{ name: 'Locked', rule: { locked: { _eq: true } }, readonly: true }] }),
			// For the options form alone: a shape which cannot be staggered, cells which can be resized, and no tooltip.
			grid('honey', { shape: 'hexagon', resize: true }),
			grid('quiet', { tooltip: false }),
			grid('split', { states: [{ name: 'half', label: 'Half', color: '#2ECDA7', pattern: 'split' }] }),
		],
	});

	id = (
		await api.post(`/items/${COLLECTION}`, {
			press: { cells: ['ok', 'ok', 'ok', { use: 'ok', tip: 'Rack 4' }] },
			wide: { cells: Array.from({ length: 36 }, () => 'ok') },
			crowd: { cells: ['n1', 'n2', 'n3'] },
			twice: { choices: ['ok', 'ok', 'warn', 'ok'], cells: ['ok', 'ok'] },
			deep: { cells: [{ color: { type: 'solid', colors: [[['#111111']]] } }] },
			plain: { cells: ['ok', { color: null }] },
			gated: { cells: ['ok', 'ok'] },
		})
	).id;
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

// Where a cell is in the window: its middle. The pointer is put on the cell first, which scrolls the field into
// view and waits until the cell is what a press there would hit.
async function middle(page: Page, name: string, index: number) {
	const target = cell(page, name, index);
	await target.hover();
	const box = await target.boundingBox();
	if (!box) throw new Error(`cell ${index} of ${name} is not drawn`);
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Sends a cell the events of a pointer which the test cannot press itself: one whose release never comes, and the
 * press of a mouse with Control on a Mac, which the browser follows with a request for its menu. What is returned
 * says whether the cell kept that menu away.
 */
async function send(page: Page, name: string, index: number, events: ('down' | 'control-down' | 'menu' | 'up')[]) {
	const at = await middle(page, name, index);

	return cell(page, name, index).evaluate(
		(target, { at, events }) => {
			const where = { clientX: at.x, clientY: at.y, bubbles: true, cancelable: true, composed: true };
			let kept = false;

			for (const event of events) {
				if (event === 'down')
					target.dispatchEvent(new PointerEvent('pointerdown', { ...where, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1 }));
				if (event === 'control-down')
					target.dispatchEvent(
						new PointerEvent('pointerdown', { ...where, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, ctrlKey: true }),
					);
				if (event === 'menu') kept = !target.dispatchEvent(new MouseEvent('contextmenu', { ...where, button: 0, ctrlKey: true }));
				if (event === 'up')
					window.dispatchEvent(new PointerEvent('pointerup', { ...where, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 0 }));
			}

			return kept;
		},
		{ at, events },
	);
}

test('the settings of a field show the options which count, by the names of the app where it has them', async ({ page }) => {
	const option = (name: string) => page.locator(`.v-drawer .field[data-field="${name}"]`);
	const settings = async (name: string) => {
		await page.goto(`/admin/settings/data-model/${COLLECTION}/${name}`);
		await page.locator('.v-drawer .v-tab', { hasText: 'Interface' }).click();
		await expect(option('shape')).toBeVisible();
	};

	// Squares, no resizing: the staggering is offered, the sensitivity and the step are not.
	await settings('press');
	for (const name of [
		'shape',
		'staggered',
		'cellSize',
		'gap',
		'columns',
		'cellCount',
		'states',
		'legend',
		'tooltip',
		'prefix',
		'suffix',
		'background',
		'paint',
		'resize',
		'min',
		'max',
	]) {
		await expect(option(name), name).toBeVisible();
	}
	await expect(option('sensitivity')).toBeHidden();
	await expect(option('step')).toBeHidden();

	await expect(option('prefix').locator('.field-name')).toContainText('Prefix');
	await expect(option('suffix').locator('.field-name')).toContainText('Suffix');
	await expect(option('min').locator('.field-name')).toContainText('Minimum Value');
	await expect(option('max').locator('.field-name')).toContainText('Maximum Value');
	await expect(option('tooltip').locator('.field-name')).toContainText('Tooltip');

	// What stands in pairs stands side by side, each on its side.
	const pairs = [
		['legend', 'tooltip'],
		['prefix', 'suffix'],
		['background', 'paint'],
		['min', 'max'],
	];

	for (const [left, right] of pairs) {
		const one = await option(left!).boundingBox();
		const other = await option(right!).boundingBox();

		expect(one!.y, `${left} beside ${right}`).toBeCloseTo(other!.y, 0);
		expect(one!.x, `${left} left of ${right}`).toBeLessThan(other!.x);
	}

	// Hexagons have one arrangement, and cells which can be resized have a sensitivity and a step.
	await settings('honey');
	await expect(option('staggered')).toBeHidden();
	await expect(option('sensitivity')).toBeVisible();
	await expect(option('step')).toBeVisible();
	await expect(option('step').locator('input')).toHaveAttribute('placeholder', 'Automatic');

	const resize = await option('resize').boundingBox();
	const sensitivity = await option('sensitivity').boundingBox();
	expect(resize!.y).toBeCloseTo(sensitivity!.y, 0);
	expect(resize!.x).toBeLessThan(sensitivity!.x);

	// Without a tooltip there is no text around a size, and what follows keeps its side.
	await settings('quiet');
	await expect(option('prefix')).toBeHidden();
	await expect(option('suffix')).toBeHidden();

	const background = await option('background').boundingBox();
	const paint = await option('paint').boundingBox();
	expect(background!.y).toBeCloseTo(paint!.y, 0);
	expect(background!.x).toBeLessThan(paint!.x);
});

test('a row of the states shows the angle for a pattern which has a direction, and spells a color as the app does', async ({ page }) => {
	await page.goto(`/admin/settings/data-model/${COLLECTION}/split`);
	await page.locator('.v-drawer .v-tab', { hasText: 'Interface' }).click();
	await page.locator('.v-drawer .field[data-field="states"] .v-list-item', { hasText: 'half' }).click();

	// The row opens in a drawer of its own, over the one of the field.
	const row = (name: string) => page.locator(`.v-drawer .field[data-field="${name}"]`).last();

	await expect(row('angle')).toBeVisible();
	await expect(row('color').locator('.field-name')).toContainText('Primary Color');
	await expect(row('accent').locator('.field-name')).toContainText('Secondary Color');
	await expect(row('accent').locator('.type-note')).toHaveText('The other color of a pattern. Empty: a faint tint of the primary one.');
	await expect(row('minScale')).toBeVisible();
	await expect(row('maxScale')).toBeVisible();
	await expect(row('reserved')).toBeVisible();
});

test('the interface has a picture in the picker of a new field', async ({ page }) => {
	await page.goto(`/admin/settings/data-model/${COLLECTION}/+`);
	await page.locator('.v-drawer').getByText('Status Grid', { exact: true }).waitFor();

	const tile = page.locator('.v-drawer .interface', { hasText: 'Status Grid' });
	await expect(tile.locator('svg path')).toHaveCount(3);
});

test('in the dark theme the cells keep the colours of their states, and what is the page follows the theme', async ({ page }) => {
	await open(page);

	const look = () =>
		field(page, 'plain').evaluate((root) => {
			const fill = (index: number) => {
				const used = root.querySelector(`.sg-cell[data-index="${index}"]`)!.getAttribute('href')!;
				return getComputedStyle(document.querySelector(`${used} path`)!).fill;
			};

			return {
				state: fill(0),
				neutral: fill(1),
				box: getComputedStyle(root).backgroundColor,
				text: getComputedStyle(root.querySelector('.sg-legend')!).color,
			};
		});

	const light = await look();
	await page.emulateMedia({ colorScheme: 'dark' });
	await expect.poll(async () => (await look()).box).not.toBe(light.box);
	const dark = await look();

	// The colour of a state is the user's, in any theme. A cell without one is in a grey of the theme.
	expect(dark.state).toBe('rgb(46, 205, 167)');
	expect(light.state).toBe('rgb(46, 205, 167)');
	expect(dark.neutral).not.toBe(light.neutral);
	expect(dark.text).not.toBe(light.text);

	// The tooltip is the page turned round, in both.
	await middle(page, 'press', 0);
	await cell(page, 'press', 3).hover();
	const tip = page.locator('.sg-tip');
	await expect(tip).toHaveText('Rack 4');
	const colours = await tip.evaluate((node) => ({
		text: getComputedStyle(node).color,
		paper: getComputedStyle(node).backgroundColor,
		page: getComputedStyle(document.body).backgroundColor,
	}));
	expect(colours.text).toBe(colours.page);
	expect(colours.paper).not.toBe(colours.page);
});

test('under forced colours the cells and the legend keep the colours of their states', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	await open(page);

	const fills = await field(page, 'press').evaluate((root) => {
		const used = root.querySelector('.sg-cell[data-index="0"]')!.getAttribute('href')!;
		const svg = root.querySelector('.sg-svg')!;
		const swatch = root.querySelector('.sg-swatch')!;

		return {
			cell: getComputedStyle(document.querySelector(`${used} path`)!).fill,
			cells: getComputedStyle(svg).forcedColorAdjust,
			swatch: getComputedStyle(swatch).forcedColorAdjust,
		};
	});

	expect(fills).toEqual({ cell: 'rgb(46, 205, 167)', cells: 'none', swatch: 'none' });
});

test('a field which a condition makes read-only loses its brush and takes no click, and gets both back', async ({ page }) => {
	await open(page);

	const gated = field(page, 'gated');
	await key(page, 'gated', 'Down').click();
	await expect(gated.locator('button.sg-key.sg-picked')).toHaveText('Down0');
	await expect(gated.locator('.sg-cell[role="button"]')).toHaveCount(2);

	await page.locator('main .field[data-field="locked"] .v-checkbox').click();

	// A reading: no button in the legend, no button among the cells, and a click paints nothing.
	await expect(gated.locator('button.sg-key')).toHaveCount(0);
	await expect(gated.locator('.sg-cell[role="button"]')).toHaveCount(0);
	await expect(gated.getByRole('img', { name: 'Gated: 2 cells. 2 Healthy' })).toBeVisible();
	await cell(page, 'gated', 0).click();
	await expect(legend(page, 'gated')).toHaveText(['Healthy2', 'Degraded0', 'Down0']);

	// Neither does a drag resize.
	const from = await middle(page, 'gated', 1);
	await page.mouse.down();
	await page.mouse.move(from.x - 40, from.y + 40, { steps: 6 });
	await page.mouse.up();
	await expect(gated.locator('.sg-look')).toHaveCount(0);

	// Unlocked again, the brush which was picked is the brush again.
	await page.locator('main .field[data-field="locked"] .v-checkbox').click();
	await expect(gated.locator('button.sg-key.sg-picked')).toHaveText('Down0');
	await cell(page, 'gated', 0).click();
	await expect(legend(page, 'gated')).toHaveText(['Healthy1', 'Degraded0', 'Down1']);
});

test('with more choices than the wheel shows, the legend picks the brush, whatever its option says', async ({ page }) => {
	await open(page);

	const crowd = field(page, 'crowd');

	// The legend is turned off for this field. It is listed all the same: nothing else could pick a brush.
	await expect(crowd.locator('button.sg-key')).toHaveCount(61);
	await expect(crowd.locator('.sg-cell[role="button"]')).toHaveCount(3);

	// There is no wheel: not for a right click, and not for a long press.
	const at = await middle(page, 'crowd', 0);
	await cell(page, 'crowd', 0).click({ button: 'right' });
	await page.mouse.move(at.x, at.y);
	await page.mouse.down();
	await page.waitForTimeout(600);
	await page.mouse.up();
	await expect(wheel(page)).toHaveCount(0);

	await key(page, 'crowd', 'Number 61').click();
	await cell(page, 'crowd', 0).click();
	await expect(key(page, 'crowd', 'Number 61')).toHaveText('Number 611');
	await expect(crowd.locator('button.sg-key', { hasText: /^Number 1\d$/ }).first()).toBeVisible();

	// With a brush, a right click puts it away as it does anywhere.
	await cell(page, 'crowd', 1).click({ button: 'right' });
	await expect(crowd.locator('button.sg-key.sg-picked')).toHaveCount(0);
});

test('a choice which the value names more than once is offered once', async ({ page }) => {
	await open(page);

	await middle(page, 'twice', 0);
	await cell(page, 'twice', 0).click({ button: 'right' });
	await expect(wheel(page).getByRole('menuitemradio')).toHaveCount(2);
	await expect(wheel(page).getByRole('menuitemradio', { name: 'Healthy' })).toHaveCount(1);
	await expect(field(page, 'twice').locator('button.sg-key')).toHaveCount(2);
});

test('a value which holds a list where a color belongs is a notice, and the form is whole', async ({ page }) => {
	await open(page);

	await expect(field(page, 'deep')).toHaveText('Cell 1: "colors" must hold hex colors or theme variables.');
	await expect(field(page, 'press').locator('.sg-cell')).toHaveCount(4);
});

test('a click with Control, which on a Mac asks for the menu, is a right click: it paints nothing', async ({ page }) => {
	await open(page);

	// Without a brush it opens the wheel, as the other button does, and keeps the menu of the browser away.
	expect(await send(page, 'press', 0, ['control-down', 'menu', 'up'])).toBe(true);
	await expect(wheel(page)).toBeVisible();
	await wheel(page).getByRole('menuitemradio', { name: 'Down' }).click();
	await expect(field(page, 'press').locator('button.sg-key.sg-picked')).toHaveText('Down0');

	// With a brush it puts the brush away, and the cell is not painted when the button comes up.
	expect(await send(page, 'press', 1, ['control-down', 'menu', 'up'])).toBe(true);
	await expect(field(page, 'press').locator('button.sg-key.sg-picked')).toHaveCount(0);
	await expect(legend(page, 'press')).toHaveText(['Healthy4', 'Degraded0', 'Down0']);
});

test('a press whose release is never told ends with the next move, and paints nothing on the way', async ({ page }) => {
	await open(page);

	await key(page, 'press', 'Down').click();

	// The button goes down on the first cell and its release is lost. The pointer then wanders over the others
	// with the button up.
	await send(page, 'press', 0, ['down']);
	for (const index of [1, 2, 3]) {
		const at = await middle(page, 'press', index);
		await page.mouse.move(at.x, at.y, { steps: 4 });
	}

	await expect(legend(page, 'press')).toHaveText(['Healthy4', 'Degraded0', 'Down0']);

	// The press is over: the next one is a click like any other.
	await cell(page, 'press', 2).click();
	await expect(legend(page, 'press')).toHaveText(['Healthy3', 'Degraded0', 'Down1']);
});

test('a press beside the wheel which a scroll closes opens no new wheel', async ({ page }) => {
	await open(page);

	const first = await middle(page, 'wide', 0);
	const far = await middle(page, 'wide', 17);
	await page.mouse.click(first.x, first.y, { button: 'right' });
	await expect(wheel(page)).toBeVisible();

	// Held on the cells beside the wheel, the press would open a new one after a moment. The page scrolls first:
	// whatever holds the form and can scroll is moved by a few pixels, as a wheel or a key would move it.
	await page.mouse.move(far.x, far.y);
	await page.mouse.down();
	await field(page, 'wide').evaluate((root) => {
		for (let holder = root.parentElement; holder; holder = holder.parentElement) {
			if (holder.scrollHeight > holder.clientHeight && getComputedStyle(holder).overflowY !== 'visible') {
				holder.scrollBy(0, 4);
				return;
			}
		}

		throw new Error('nothing around the field scrolls');
	});
	await expect(wheel(page)).toHaveCount(0);
	await page.waitForTimeout(700);
	await expect(wheel(page)).toHaveCount(0);
	await page.mouse.up();
	await expect(wheel(page)).toHaveCount(0);
});

test('an arrow with Control is left to the browser, and the tooltip goes when the window changes its size', async ({ page }) => {
	await open(page);

	const focused = () => page.evaluate(() => document.activeElement?.getAttribute('data-index') ?? null);

	await middle(page, 'press', 0);
	await cell(page, 'press', 0).focus();
	await page.keyboard.press('ArrowRight');
	expect(await focused()).toBe('1');
	await page.keyboard.press('Control+ArrowRight');
	await page.keyboard.press('Meta+ArrowRight');
	expect(await focused()).toBe('1');

	// The keys have brought up the tooltip of the last cell.
	await page.keyboard.press('End');
	await expect(page.locator('.sg-tip')).toHaveText('Rack 4');
	await page.setViewportSize({ width: 1000, height: 700 });
	await expect(page.locator('.sg-tip')).toHaveCount(0);
});
