// Browser tests of the Status Grid interface in the sandbox Directus (see ../../../sandbox/README.md): the options
// form, the themes, a field which a condition makes read-only, more choices than the wheel shows, and the presses
// and values which once went wrong.
import { expect, openItem, test } from '../../../sandbox/support/fixtures.ts';

// The page of a test, as the fixture's own helper takes it.
type Page = Parameters<typeof openItem>[0];

const COLLECTION = 'sandbox_status_grid_guards';
// A collection of its own for the options which are set by hand in the form: its field starts without any.
const FORM = 'sandbox_status_grid_form';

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

// A text of the full length a tooltip can have.
const WORDY =
	'A rack in the far corner of the hall which was moved twice this year and is waiting for its new power supply since the first week of March, and for a second look by whoever is on call that day';

let id: number;

test.beforeAll(async ({ api }) => {
	await api.drop(COLLECTION, FORM);

	await api.post('/collections', {
		collection: FORM,
		meta: { icon: 'grid_view' },
		schema: {},
		fields: [
			{ field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } },
			{ field: 'cells', type: 'json', schema: {}, meta: { interface: 'status-grid', special: ['cast-json'] } },
		],
	});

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
			// Cells which can be painted and resized, for what happens to a drag.
			grid('mixed', { cellSize: 40, gap: 6, resize: true }),
			// A state which its row sets up in full: a scale, both locks and a link, and one which starts from it.
			grid('rows', {
				cellSize: 40,
				gap: 6,
				states: [
					...STATES,
					{ name: 'held', label: 'Held', color: '#6644FF', scale: 50, lockState: true, lockScale: true, link: 'slack://channel?id=C1' },
					{ name: 'kept', use: 'held', label: 'Kept', color: '#3399FF' },
				],
				resize: true,
			}),
			grid('empty', { cellSize: 40, cellCount: 4 }),
			// More rows than the window is high, and more cells in a row than the form is wide.
			// A cell whose tooltip is several lines high, with the tall field under it for the room to scroll.
			grid('wordy', { cellSize: 40, gap: 6 }),
			grid('tall', { cellSize: 40, gap: 6 }),
			grid('broad', { cellSize: 40, gap: 6 }),
			// A cell whose scale is on no step of the field.
			grid('offstep', { cellSize: 40, gap: 6, resize: true }),
			// Cells which are resized and never painted, a field without its legend, and a state the value brings
			// without a text.
			grid('dragged', { cellSize: 40, gap: 6, resize: true, paint: false }),
			grid('hushed', { cellSize: 40, gap: 6, legend: false }),
			grid('named', { cellSize: 40, gap: 6 }),
			// Nothing to draw: no value and no number of cells, no value and no state to draw cells in, and a value
			// whose list is empty.
			grid('unset', {}),
			grid('stateless', { cellCount: 4, states: [] }),
			grid('none', {}),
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
			mixed: { cells: ['ok', 'ok', 'ok', 'ok'] },
			// The value names the states of the field, and changes the label of one of them and nothing else.
			rows: { shared: { kept: { tip: 'Kept back' } }, cells: ['held', 'kept', 'ok'] },
			tall: { columns: 2, cells: Array.from({ length: 60 }, () => 'ok') },
			broad: { columns: 60, cells: Array.from({ length: 60 }, () => 'ok') },
			offstep: { cells: [{ use: 'ok', scale: 33.3 }, 'ok'] },
			dragged: { cells: ['ok', 'ok', 'ok'] },
			hushed: { cells: ['ok', 'ok', 'down'] },
			named: { shared: { spare: { color: '#3399FF' } }, cells: ['spare', { use: 'ok', tip: null }, 'ok'] },
			none: { cells: [] },
			wordy: { cells: [{ use: 'ok', tip: WORDY, link: 'https://status.example.com/racks/4' }, 'ok'] },
		})
	).id;
});

test.afterAll(async ({ api }) => {
	await api.drop(COLLECTION, FORM);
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

	// Without a tooltip the texts around a size are still there: a screen reader is told the size with them.
	await settings('quiet');
	await expect(option('prefix')).toBeVisible();
	await expect(option('suffix')).toBeVisible();

	const background = await option('background').boundingBox();
	const paint = await option('paint').boundingBox();
	expect(background!.y).toBeCloseTo(paint!.y, 0);
	expect(background!.x).toBeLessThan(paint!.x);
});

test('in the settings of a field the note of a half-width option takes two lines at the most, in a row of States too', async ({ page }) => {
	// A field whose every option shows: squares can be staggered, and cells which are resized have a sensitivity and a step.
	await page.goto(`/admin/settings/data-model/${COLLECTION}/gated`);
	await page.locator('.v-drawer .v-tab', { hasText: 'Interface' }).click();
	await expect(page.locator('.v-drawer .field[data-field="step"]')).toBeVisible();

	// The note of each option: how wide its field is in the form, and how many lines the note takes.
	const notes = (drawer: ReturnType<Page['locator']>) =>
		drawer.locator('.field[data-field]').evaluateAll((fields) =>
			fields.flatMap((field) => {
				const note = field.querySelector(':scope > .type-note');
				if (note === null || note.getBoundingClientRect().height === 0) return [];

				const lines = note.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(note).lineHeight);
				return [{ field: field.getAttribute('data-field'), half: /\bhalf\b/.test(field.className), lines: Math.round(lines * 10) / 10 }];
			}),
		);

	const form = (await notes(page.locator('.v-drawer').first())).filter((note) => note.half);
	expect(form.length).toBeGreaterThanOrEqual(15);
	expect(
		form.filter((note) => note.lines > 2.1),
		'notes of more than two lines',
	).toEqual([]);

	// A row of States opens in a drawer of its own. The state with stripes shows the angle as well.
	await page.locator('.v-drawer .field[data-field="states"] .v-list-item', { hasText: 'warn' }).click();
	await expect(page.locator('.v-drawer').last().locator('.field[data-field="linkId"]')).toBeVisible();
	await expect(page.locator('.v-drawer').last().locator('.field[data-field="angle"]')).toBeVisible();

	const row = (await notes(page.locator('.v-drawer').last())).filter((note) => note.half);
	expect(row.length).toBeGreaterThanOrEqual(13);
	expect(
		row.filter((note) => note.lines > 2.1),
		'notes of a row of more than two lines',
	).toEqual([]);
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

	// And everything else a shared cell of a value can say: a scale, a state to start from, both locks and a link.
	for (const name of ['scale', 'use', 'lockState', 'lockScale', 'link', 'linkCollection', 'linkId']) await expect(row(name), name).toBeVisible();
	await expect(row('use').locator('.field-name')).toContainText('Based On');
	await expect(row('lockScale').locator('.field-name')).toContainText('Lock Size');
});

test('options which are set by hand in the form are stored as the interface reads them, and the field draws by them', async ({ page, api }) => {
	const option = (name: string) => page.locator('.v-drawer').first().locator(`.field[data-field="${name}"]`);
	const row = (name: string) => page.locator('.v-drawer').last().locator(`.field[data-field="${name}"]`);
	const choose = (text: string) => page.locator('.v-menu-content .v-list-item', { hasText: text }).click();

	await page.goto(`/admin/settings/data-model/${FORM}/cells`);
	await page.locator('.v-drawer .v-tab', { hasText: 'Interface' }).click();
	await expect(option('shape')).toBeVisible();

	// A state, in a row of States: a name with spaces around it, a colour typed as text, and stripes at an angle.
	await option('states').locator('.actions button').click();
	await row('name').locator('input').fill('  ok ');
	await row('label').locator('input').fill('Healthy');
	await row('color').locator('input:not([type="color"])').fill('#2ECDA7');
	await row('pattern').locator('.v-select').click();
	await choose('Stripes');
	await row('angle').locator('.v-select').click();
	await choose('45°');
	await page.locator('.v-drawer').last().locator('.header-bar i[data-icon="check"]').click();
	await expect(page.locator('.v-drawer')).toHaveCount(1);

	// Cells for an empty field, sizes which can be changed, and text around a size which begins or ends with a space.
	await option('cellCount').locator('input').fill('3');
	await option('resize').locator('.v-checkbox').click();
	await option('prefix').locator('input').fill('Load: ');
	await option('suffix').locator('input').fill(' units');
	await page.locator('.v-drawer').first().locator('.header-bar i[data-icon="check"]').click();
	await expect(page.locator('.v-drawer')).toHaveCount(0);

	// What the form stored: the angle as a number, and every text as it was typed.
	const { options } = (await api.get(`/fields/${FORM}/cells`)).meta;
	expect(options).toMatchObject({ cellCount: 3, resize: true, prefix: 'Load: ', suffix: ' units' });
	expect(options.states).toHaveLength(1);
	expect(options.states[0]).toMatchObject({ name: '  ok ', label: 'Healthy', color: '#2ECDA7', pattern: 'stripes', angle: 45 });

	// The field draws by it: three cells in the state, whose name is taken without its spaces, at their full size.
	const item = (await api.post(`/items/${FORM}`, {})).id;
	await openItem(page, FORM, item);
	await page.waitForLoadState('networkidle');

	const drawn = page.locator('main .field[data-field="cells"] .status-grid');
	await expect(drawn.locator('.sg-cell')).toHaveCount(3);
	await expect(drawn.locator('.sg-legend li')).toHaveText(['Healthy3']);
	await drawn.locator('.sg-cell[data-index="0"]').hover();
	await drawn.locator('.sg-cell[data-index="1"]').hover();
	await expect(page.locator('.sg-tip')).toHaveText('Healthy \u00b7 Load: 100 units');

	// A value names the state without the spaces: with them it would name a state which is not there.
	await api.patch(`/items/${FORM}/${item}`, { cells: { cells: ['ok', 'ok'] } });
	await page.reload();
	await expect(drawn.locator('.sg-cell')).toHaveCount(2);
	await expect(drawn.locator('.sg-legend li')).toHaveText(['Healthy2']);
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
	await expect(crowd.locator('button.sg-key', { hasText: /^Number 1\d$/ }).first()).toHaveText('Number 10');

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

	await expect(field(page, 'deep').locator('.sg-error-detail')).toHaveText('Cell 1: "colors" must hold hex colors or theme variables.');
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

test('with a brush a press which strays within its cell is still a click, and paints the cell', async ({ page }) => {
	await open(page);

	await key(page, 'press', 'Down').click();

	// The cell is 40 pixels wide: ten pixels from its middle are more than a pointer may stray and hold still, and
	// well within the cell.
	const at = await middle(page, 'press', 1);
	await page.mouse.down();
	await page.mouse.move(at.x + 10, at.y + 4, { steps: 5 });
	await page.mouse.up();
	await expect(legend(page, 'press')).toHaveText(['Healthy3', 'Degraded0', 'Down1']);

	// So does one which leaves the cell for the gap beside it and comes back, having crossed no other cell.
	const next = await middle(page, 'press', 2);
	await page.mouse.down();
	await page.mouse.move(next.x + 22, next.y, { steps: 5 });
	await page.mouse.move(next.x + 3, next.y, { steps: 5 });
	await page.mouse.up();
	await expect(legend(page, 'press')).toHaveText(['Healthy2', 'Degraded0', 'Down2']);
});

test('Escape which puts the brush away before a drag has begun ends the press: the drag paints nothing', async ({ page }) => {
	await open(page);

	await key(page, 'press', 'Down').click();

	const first = await middle(page, 'press', 0);
	const third = await middle(page, 'press', 2);
	await page.mouse.move(first.x, first.y);
	await page.mouse.down();
	await page.keyboard.press('Escape');
	await expect(field(page, 'press').locator('.sg-picked')).toHaveCount(0);

	await page.mouse.move(third.x, third.y, { steps: 8 });
	await page.mouse.up();
	await expect(legend(page, 'press')).toHaveText(['Healthy4', 'Degraded0', 'Down0']);
});

test('a press which ends beside the cells takes its tooltip away, and so does a drag which a right click ends', async ({ page }) => {
	await open(page);

	const tip = page.locator('.sg-tip');

	// The pointer comes down a pixel inside the first cell, drifts out of the cells to the left, by less than it may
	// stray and still hold still, and is let go there.
	await middle(page, 'press', 1);
	const box = await cell(page, 'press', 0).boundingBox();
	await page.mouse.move(box!.x + 1, box!.y + box!.height / 2);
	await expect(tip).toHaveText('Healthy');
	await page.mouse.down();
	await page.mouse.move(box!.x - 5, box!.y + box!.height / 2, { steps: 3 });
	await page.mouse.up();
	await expect(tip).toHaveCount(0);

	// Let go on the cell it began on, having strayed as little, it keeps the tooltip.
	await page.mouse.move(box!.x + 12, box!.y + box!.height / 2);
	await expect(tip).toHaveText('Healthy');
	await page.mouse.down();
	await page.mouse.move(box!.x + 16, box!.y + box!.height / 2, { steps: 3 });
	await page.mouse.up();
	await expect(tip).toHaveText('Healthy');

	// A drag which resizes shows the size alone. The other button ends the drag, and the size goes with it: in a
	// field which is not painted there is no wheel to open in its place.
	const from = await middle(page, 'dragged', 1);
	await page.mouse.down();
	await page.mouse.move(from.x - 12, from.y + 12, { steps: 6 });
	await expect(tip).toHaveText(/^\d+%$/);
	await page.mouse.down({ button: 'right' });
	await expect(tip).toHaveCount(0);
	await page.mouse.up({ button: 'right' });
	await page.mouse.up();
	await page.keyboard.press('Escape');
});

test('a key which is held down opens the wheel once and picks once', async ({ page }) => {
	await open(page);

	// Held on a cell without a brush, Enter opens the wheel. The key is told again and again while it is down: the
	// wheel stays, with nothing picked.
	await cell(page, 'press', 0).focus();
	await page.keyboard.down('Enter');
	await page.keyboard.down('Enter');
	await page.keyboard.down('Enter');
	await page.keyboard.up('Enter');
	await expect(wheel(page).getByRole('menuitem', { name: 'No brush' })).toBeFocused();

	// Held in the wheel, Space picks once, and what is told after that reaches the cell and paints nothing.
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowRight');
	await expect(wheel(page).getByRole('menuitemradio', { name: 'Down' })).toBeFocused();
	await page.keyboard.down('Space');
	await expect(wheel(page)).toBeHidden();
	await expect(cell(page, 'press', 0)).toBeFocused();
	await page.keyboard.down('Space');
	await page.keyboard.down('Space');
	await page.keyboard.up('Space');
	await expect(field(page, 'press').locator('button.sg-key.sg-picked')).toHaveText('Down0');
	await expect(legend(page, 'press')).toHaveText(['Healthy4', 'Degraded0', 'Down0']);

	// Pressed anew, it paints.
	await page.keyboard.press('Space');
	await expect(legend(page, 'press')).toHaveText(['Healthy3', 'Degraded0', 'Down1']);
});

test('with the legend off only the brush is listed, while there is one', async ({ page }) => {
	await open(page);

	const hushed = field(page, 'hushed');
	await expect(hushed.locator('.sg-cell')).toHaveCount(3);
	await expect(hushed.locator('.sg-legend')).toHaveCount(0);

	// The wheel picks a brush, and the legend is that one entry: a brush nobody sees would make every click a surprise.
	await middle(page, 'hushed', 1);
	await cell(page, 'hushed', 0).click({ button: 'right' });
	await wheel(page).getByRole('menuitemradio', { name: 'Down' }).click();
	await expect(legend(page, 'hushed')).toHaveText(['Down1']);
	await expect(hushed.locator('button.sg-key.sg-picked')).toHaveCount(1);

	await cell(page, 'hushed', 0).click();
	await expect(legend(page, 'hushed')).toHaveText(['Down2']);

	// Its entry puts it away, and the legend is gone again.
	await hushed.locator('button.sg-key').click();
	await expect(hushed.locator('.sg-legend')).toHaveCount(0);
	await expect(hushed).not.toHaveClass(/sg-brush/);
});

test('a state which a value brings without a text says its name: in the legend, to a screen reader and in its tooltip', async ({ page }) => {
	await open(page);

	const tip = page.locator('.sg-tip');
	await expect(legend(page, 'named')).toHaveText(['Healthy2', 'Degraded0', 'Down0', 'spare1']);
	await expect(cell(page, 'named', 0)).toHaveAttribute('aria-label', 'Cell 1 of 3: spare');

	await middle(page, 'named', 2);
	await cell(page, 'named', 0).hover();
	await expect(tip).toHaveText('spare');

	// A cell which takes the text of its state away says the name of the state, and one which leaves it has it.
	await cell(page, 'named', 1).hover();
	await expect(tip).toHaveText('ok');
	await cell(page, 'named', 2).hover();
	await expect(tip).toHaveText('Healthy');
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

/** The size at which the look of a cell is drawn within its place, from its transform. `null`: the cell fills its place. */
async function shareOf(page: Page, name: string, index: number): Promise<number | null> {
	return field(page, name).evaluate((root, index) => {
		const look = root.querySelector(`.sg-cell[data-index="${index}"] + .sg-look`);
		const scale = look ? /scale\(([^)]+)\)/.exec(look.getAttribute('transform') ?? '') : null;
		return scale ? Number(scale[1]) : null;
	}, index);
}

test('a state takes its scale, its locks and its link from its row, and a value changes one thing of it and keeps the rest', async ({ page }) => {
	await open(page);

	await page.evaluate(() => {
		const asked: unknown[] = [];
		(window as unknown as { asked: unknown[] }).asked = asked;
		window.open = (address?: string | URL) => {
			asked.push(String(address));
			return null;
		};
	});

	// The row gives the cell half its size and a link. The second state starts from the first, with a colour and
	// a label of its own, and the value changes that label alone.
	expect(await shareOf(page, 'rows', 0)).toBe(0.5);
	expect(await shareOf(page, 'rows', 1)).toBe(0.5);
	await expect(legend(page, 'rows')).toHaveText(['Healthy1', 'Degraded0', 'Down0', 'Held1', 'Kept back1']);

	const tip = page.locator('.sg-tip');
	await middle(page, 'rows', 2);
	await cell(page, 'rows', 1).hover();
	await expect(tip).toHaveText('Kept back \u00b7 50% \u00b7 \u2197 slack://channel');

	await cell(page, 'rows', 0).click();
	expect(await page.evaluate(() => (window as unknown as { asked: unknown[] }).asked)).toEqual(['slack://channel?id=C1']);

	// The locks hold: the brush leaves the state alone, and a drag the size.
	// With a brush nothing can be done to the locked cell, which it says, and a click which is aimed at such an
	// element waits for it in vain: the click is made where the cell is.
	await key(page, 'rows', 'Down').click();
	const locked = await cell(page, 'rows', 0).boundingBox();
	await page.mouse.click(locked!.x + locked!.width / 2, locked!.y + locked!.height / 2);
	await cell(page, 'rows', 2).click();
	await expect(legend(page, 'rows')).toHaveText(['Healthy0', 'Degraded0', 'Down1', 'Held1', 'Kept back1']);

	await key(page, 'rows', 'Down').click();
	const from = await middle(page, 'rows', 0);
	await page.mouse.down();
	await page.mouse.move(from.x + 30, from.y - 30, { steps: 6 });
	await page.mouse.up();
	expect(await shareOf(page, 'rows', 0)).toBe(0.5);
});

test('Escape takes a drag back: a cell has the size it had, and the cells the states they had', async ({ page }) => {
	await open(page);

	// A drag which resizes.
	const from = await middle(page, 'mixed', 1);
	await page.mouse.down();
	await page.mouse.move(from.x - 30, from.y + 30, { steps: 8 });
	expect(await shareOf(page, 'mixed', 1)).toBeLessThan(0.7);

	await page.keyboard.press('Escape');
	expect(await shareOf(page, 'mixed', 1)).toBeNull();
	await expect(page.locator('.sg-tip')).toHaveCount(0);

	// The press is over: what the pointer does before it is let go changes nothing.
	await page.mouse.move(from.x - 60, from.y + 60, { steps: 4 });
	await page.mouse.up();
	expect(await shareOf(page, 'mixed', 1)).toBeNull();

	// A drag which paints, and the brush stays the brush.
	await key(page, 'mixed', 'Down').click();
	const first = await middle(page, 'mixed', 0);
	const third = await middle(page, 'mixed', 2);
	await page.mouse.move(first.x, first.y);
	await page.mouse.down();
	await page.mouse.move(third.x, third.y, { steps: 8 });
	await expect(legend(page, 'mixed')).toHaveText(['Healthy1', 'Degraded0', 'Down3']);

	await page.keyboard.press('Escape');
	await expect(legend(page, 'mixed')).toHaveText(['Healthy4', 'Degraded0', 'Down0']);
	await page.mouse.up();
	await expect(field(page, 'mixed').locator('button.sg-key.sg-picked')).toHaveText('Down0');
	await expect(legend(page, 'mixed')).toHaveText(['Healthy4', 'Degraded0', 'Down0']);
});

test('a drag ends when its field turns read-only under it, and keeps what it had done', async ({ page }) => {
	await open(page);

	const from = await middle(page, 'gated', 1);
	await page.mouse.down();
	await page.mouse.move(from.x - 20, from.y + 20, { steps: 6 });
	const before = await shareOf(page, 'gated', 1);
	expect(before).toBeLessThan(0.9);

	// The box is ticked by the page itself, since the pointer is held on the cell: the condition of the field then
	// makes it read-only, in the middle of the drag.
	await page.locator('main .field[data-field="locked"] .v-checkbox').evaluate((box) => (box as HTMLElement).click());
	await expect(field(page, 'gated').locator('.sg-cell[role="button"]')).toHaveCount(0);

	await page.mouse.move(from.x - 60, from.y + 60, { steps: 6 });
	await page.mouse.up();
	expect(await shareOf(page, 'gated', 1)).toBe(before);
});

test('a value which changes under a drag is kept, and the drag is laid over it', async ({ page }) => {
	await open(page);

	await key(page, 'mixed', 'Down').click();
	const first = await middle(page, 'mixed', 0);
	const second = await middle(page, 'mixed', 1);
	const third = await middle(page, 'mixed', 2);

	// The drag paints two cells. Then the keys resize the first one, which the press has focused: a change of the
	// value which is not the drag's. The drag goes on to a third cell.
	await page.mouse.move(first.x, first.y);
	await page.mouse.down();
	await page.mouse.move(second.x, second.y, { steps: 6 });
	await expect(legend(page, 'mixed')).toHaveText(['Healthy2', 'Degraded0', 'Down2']);

	await page.keyboard.press('-');
	await page.keyboard.press('-');
	expect(await shareOf(page, 'mixed', 0)).toBe(0.98);

	await page.mouse.move(third.x, third.y, { steps: 6 });
	await page.mouse.up();

	// Both are there: the three cells of the drag, and the size which the keys gave. Painted onto the value the
	// drag began with, the third cell would have taken that size away again.
	await expect(legend(page, 'mixed')).toHaveText(['Healthy1', 'Degraded0', 'Down3']);
	expect(await shareOf(page, 'mixed', 0)).toBe(0.98);
});

test('a value which changes between a press and the first move of its drag is what the drag begins with', async ({ page }) => {
	await open(page);

	await key(page, 'mixed', 'Down').click();
	const first = await middle(page, 'mixed', 0);
	const second = await middle(page, 'mixed', 1);
	const third = await middle(page, 'mixed', 2);
	const fourth = await middle(page, 'mixed', 3);

	// The button goes down on the first cell and holds still. The keys resize that cell, which the press has
	// focused, and only then does the drag begin.
	await page.mouse.move(first.x, first.y);
	await page.mouse.down();
	await page.keyboard.press('-');
	await page.keyboard.press('-');
	expect(await shareOf(page, 'mixed', 0)).toBe(0.98);

	await page.mouse.move(second.x, second.y, { steps: 6 });
	await page.mouse.up();

	// Both are there. Painted onto the value the press began with, the size would be gone.
	await expect(legend(page, 'mixed')).toHaveText(['Healthy2', 'Degraded0', 'Down2']);
	expect(await shareOf(page, 'mixed', 0)).toBe(0.98);

	// And Escape gives back the value as the keys left it, not as it was when the button went down.
	await page.mouse.move(third.x, third.y);
	await page.mouse.down();
	await page.keyboard.press('-');
	await page.keyboard.press('-');
	await page.mouse.move(fourth.x, fourth.y, { steps: 6 });
	await expect(legend(page, 'mixed')).toHaveText(['Healthy0', 'Degraded0', 'Down4']);

	await page.keyboard.press('Escape');
	await page.mouse.up();
	await expect(legend(page, 'mixed')).toHaveText(['Healthy2', 'Degraded0', 'Down2']);
	expect(await shareOf(page, 'mixed', 2)).toBe(0.98);
});

test('Escape on a drag which resized, where the value changed under it, gives the cell its scale back as it was written', async ({ page, api }) => {
	await open(page);

	// The drag makes the first cell larger. Then the keys go to the second cell and resize that one: a change of
	// the value which is not the drag's.
	const from = await middle(page, 'offstep', 0);
	await page.mouse.down();
	await page.mouse.move(from.x + 30, from.y - 30, { steps: 8 });
	expect(await shareOf(page, 'offstep', 0)).toBeGreaterThan(0.5);

	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('-');
	await page.keyboard.press('-');
	expect(await shareOf(page, 'offstep', 1)).toBe(0.98);

	// The first cell is at 33.3 again, which is on no step of the field, and what the keys did stays.
	await page.keyboard.press('Escape');
	await page.mouse.up();
	expect(await shareOf(page, 'offstep', 0)).toBe(0.333);
	expect(await shareOf(page, 'offstep', 1)).toBe(0.98);

	await page.keyboard.press('ControlOrMeta+s');
	await expect
		.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).offstep)
		.toEqual({
			cells: [
				{ use: 'ok', scale: 33.3 },
				{ use: 'ok', scale: 98 },
			],
		});
});

test('the keys bring the cell they move to into view, in a status grid taller than the window and one wider than the form', async ({ page }) => {
	await open(page);

	const tip = page.locator('.sg-tip');

	/** How far the tooltip stands from the cell it belongs to: sideways from its middle, and up or down from its edge. */
	const apart = async (name: string, index: number) => {
		const [bubble, target] = [await tip.boundingBox(), await cell(page, name, index).boundingBox()];
		if (!bubble || !target) throw new Error('the tooltip or its cell is not drawn');

		const sideways = Math.abs(bubble.x + bubble.width / 2 - (target.x + target.width / 2));
		const beside = Math.min(Math.abs(target.y - (bubble.y + bubble.height)), Math.abs(bubble.y - (target.y + target.height)));
		return { sideways, beside };
	};

	for (const name of ['tall', 'broad']) {
		await cell(page, name, 0).focus();
		await page.keyboard.press('ArrowRight');
		await expect(cell(page, name, 1)).toBeFocused();

		// The last cell is far outside what is seen. The focus goes there, and so do the page, the ring and the tooltip.
		await expect(cell(page, name, 59)).not.toBeInViewport();
		await page.keyboard.press('End');
		await expect(cell(page, name, 59)).toBeFocused();
		await expect(cell(page, name, 59), `the last cell of ${name}`).toBeInViewport({ ratio: 1 });
		await expect(field(page, name).locator('.sg-ring')).toBeInViewport();
		await expect(tip).toHaveText('Healthy');
		await expect.poll(async () => (await apart(name, 59)).sideways, `the tooltip of ${name} is over its cell`).toBeLessThan(2);
		expect((await apart(name, 59)).beside).toBeLessThan(12);

		// And back, a cell at a time and all at once.
		await page.keyboard.press(name === 'tall' ? 'ArrowUp' : 'ArrowLeft');
		await expect(cell(page, name, name === 'tall' ? 57 : 58)).toBeInViewport({ ratio: 1 });
		await page.keyboard.press('Home');
		await expect(cell(page, name, 0), `the first cell of ${name}`).toBeInViewport({ ratio: 1 });
		await expect(tip).toHaveText('Healthy');
		await expect.poll(async () => (await apart(name, 0)).sideways).toBeLessThan(2);
	}
});

test('in a page which is read from right to left the rows run from the right, and the arrow keys with them', async ({ page }) => {
	await open(page);

	const lefts = () =>
		field(page, 'press').evaluate((root) => Array.from(root.querySelectorAll('.sg-cell'), (cell) => Math.round(cell.getBoundingClientRect().left)));
	const focused = () => page.evaluate(() => document.activeElement?.getAttribute('data-index') ?? null);

	const before = await lefts();
	expect(before).toEqual([...before].sort((one, other) => one - other));

	await page.evaluate(() => (document.body.dir = 'rtl'));
	await expect.poll(async () => (await lefts())[0]! > (await lefts())[3]!).toBe(true);

	// The same cells, the other way round, and the first one at the end of the box where the text starts.
	const after = await lefts();
	expect(after).toEqual([...after].sort((one, other) => other - one));

	await cell(page, 'press', 0).focus();
	await page.keyboard.press('ArrowLeft');
	expect(await focused()).toBe('1');
	await page.keyboard.press('ArrowRight');
	expect(await focused()).toBe('0');
	await page.keyboard.press('End');
	expect(await focused()).toBe('3');

	// A click still paints the cell it is on.
	await key(page, 'press', 'Down').click();
	await cell(page, 'press', 3).click();
	await expect(cell(page, 'press', 3)).toHaveAttribute('aria-label', /Cell 4 of 4: Rack 4/);
	await expect(legend(page, 'press')).toHaveText(['Healthy3', 'Degraded0', 'Down1']);

	await page.evaluate(() => (document.body.dir = 'ltr'));
});

test('while the item of a form is loading, its cells take no click', async ({ page }) => {
	// The item is held back for a moment: the form is there, and says that it is loading.
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));

	await page.route(`**/items/${COLLECTION}/${id}*`, async (route) => {
		await held;
		await route.continue();
	});

	await page.goto(`/admin/content/${COLLECTION}/${id}`);

	const empty = field(page, 'empty');
	await expect(empty.locator('.sg-cell')).toHaveCount(4);
	await expect(empty.locator('.sg-cell[role="button"]')).toHaveCount(0);
	await expect(empty.locator('button.sg-key')).toHaveCount(0);

	release();
	await expect(empty.locator('.sg-cell[role="button"]')).toHaveCount(4);
	await expect(empty.locator('button.sg-key')).toHaveCount(3);
});

test('a field with nothing to draw says "No cells": without a value and a number of cells, without a state, and for an empty list', async ({ page }) => {
	await open(page);

	for (const name of ['unset', 'stateless', 'none']) {
		const notice = field(page, name).locator('.v-notice');

		await expect(notice, name).toHaveText('No cells');
		await expect(notice, name).not.toHaveClass(/danger/);
		await expect(field(page, name).locator('.sg-cell, .sg-legend, .sg-error-title'), name).toHaveCount(0);

		// A notice stands without the box of the cells.
		expect(await field(page, name).evaluate((element) => parseFloat(getComputedStyle(element).borderTopWidth)), name).toBe(0);
	}
});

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

test('a press on the wheel between its choices leaves the keys with the wheel, and one on a corner of its square is beside it', async ({ page }) => {
	await open(page);

	await cell(page, 'press', 0).click({ button: 'right' });
	await expect(wheel(page).getByRole('menuitem', { name: 'No brush' })).toBeFocused();

	// On the disc and on none of its choices.
	const spot = await bare(page);

	await page.mouse.click(spot.x, spot.y);
	await expect(wheel(page)).toBeVisible();
	await expect(wheel(page).getByRole('menuitem', { name: 'No brush' })).toBeFocused();

	// The arrows still go round, and Escape still closes the wheel and hands the focus back to the cells.
	await page.keyboard.press('ArrowRight');
	await expect(wheel(page).getByRole('menuitemradio', { name: 'Healthy' })).toBeFocused();
	await page.mouse.click(spot.x, spot.y);
	await page.keyboard.press('Escape');
	await expect(wheel(page)).toBeHidden();
	await expect(cell(page, 'press', 0)).toBeFocused();

	// The wheel is round: a corner of the square around it is past its rim, and a click there is a click beside the
	// wheel, which closes it.
	await cell(page, 'press', 0).click({ button: 'right' });
	await expect(wheel(page)).toBeVisible();

	// The wheel is measured once it has opened in full: while it grows, its square is a smaller one.
	const corner = await page.locator('.sg-wheel').evaluate(async (disc) => {
		await Promise.all(disc.getAnimations().map((animation) => animation.finished));

		const box = disc.getBoundingClientRect();
		const under = document.elementFromPoint(box.left + 4, box.top + 4);
		return { x: box.left + 4, y: box.top + 4, beside: under !== null && under.closest('.sg-wheel') === null && under.closest('.sg-veil') !== null };
	});
	expect(corner.beside, 'the corner of the square is past the rim of the wheel, on the veil').toBe(true);

	await page.mouse.click(corner.x, corner.y);
	await expect(wheel(page)).toBeHidden();
	await expect(page.locator('.sg-veil')).toHaveCount(0);
});

test('the tooltip stands below a cell near the top of the window and where it is too high to stand above, and is moved in from the side of the window', async ({
	page,
}) => {
	await open(page);

	const tip = page.locator('.sg-tip');
	const middleOf = async (name: string, index: number) => {
		const box = (await cell(page, name, index).boundingBox())!;
		return { x: box.x + box.width / 2, y: box.y + box.height / 2, top: box.y, bottom: box.y + box.height };
	};

	// A cell at the very top of the window lies under the bar of the app, where no pointer of a test can get to it:
	// the cell is told of the pointer itself.
	await cell(page, 'tall', 20).evaluate((target) => {
		target.scrollIntoView({ block: 'start' });

		// And a little further, by what scrolls the form: the cell is then cut by the top of the window.
		for (let parent = target.parentElement; parent; parent = parent.parentElement) {
			if (parent.scrollTop > 0) {
				parent.scrollTop += 24;
				break;
			}
		}
	});
	// The form is told of a scroll a frame later, and a scroll takes a tooltip away: it is waited for.
	const settled = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
	await settled();

	const high = await middleOf('tall', 20);
	expect(high.top, 'the cell is near the top of the window').toBeLessThan(48);

	await cell(page, 'tall', 20).dispatchEvent('pointermove', { pointerType: 'mouse', clientX: high.x, clientY: high.y, bubbles: true });
	await expect(tip).toHaveText('Healthy');
	await expect(tip).toHaveClass(/sg-below/);
	expect((await tip.boundingBox())!.y).toBeGreaterThanOrEqual(high.bottom);

	// One further down has its tooltip above it, as everywhere.
	await middle(page, 'tall', 30);
	await expect(tip).not.toHaveClass(/sg-below/);
	const low = await middleOf('tall', 30);
	const above = (await tip.boundingBox())!;
	expect(above.y + above.height).toBeLessThanOrEqual(low.top);

	// A tooltip of several lines has no room above a cell which a short one would fit over: it stands below as
	// well, whole in the window. The cell is right under the bar of the app.
	await cell(page, 'wordy', 0).evaluate((target) => target.scrollIntoView({ block: 'start' }));
	await settled();
	await page.mouse.move(700, 600);

	const wordy = await middleOf('wordy', 0);
	expect(wordy.top, 'a short tooltip would stand above this cell').toBeGreaterThanOrEqual(48);

	await page.mouse.move(wordy.x, wordy.y);
	await expect(tip).toContainText('A rack in the far corner');
	await expect(tip).toHaveClass(/sg-below/);

	const tall = (await tip.boundingBox())!;
	expect(tall.height, 'the tooltip is higher than the room above the cell').toBeGreaterThan(wordy.top - 16);
	expect(tall.y).toBeGreaterThanOrEqual(wordy.bottom);
	expect(tall.y + tall.height).toBeLessThanOrEqual(page.viewportSize()!.height);

	// In a narrow window the form begins at the left edge of the window. The first cell of a row is then nearer to
	// that edge than half its tooltip is wide, where the tooltip is a long one: it is moved in, and its arrow moved
	// back as far, so it still points at the middle of the cell.
	await page.setViewportSize({ width: 800, height: 700 });
	await page.mouse.move(700, 400);
	await expect(tip).toHaveCount(0);

	// The pointer is put on the cell, which may scroll the form and so take the tooltip away, and then once more.
	const at = await middle(page, 'rows', 0);
	await page.mouse.move(700, 400);
	await page.mouse.move(at.x, at.y);
	await expect(tip).toContainText('Held');

	await expect(async () => {
		const bubble = (await tip.boundingBox())!;
		const arrow = Number.parseFloat(await tip.evaluate((element) => getComputedStyle(element).getPropertyValue('--sg-arrow')));

		expect(bubble.width / 2, 'the tooltip is wider than the cell is far from the edge').toBeGreaterThan(at.x - 8);
		expect(bubble.x).toBeGreaterThanOrEqual(8 - 0.5);
		expect(arrow).toBeLessThan(0);
		expect(Math.abs(bubble.x + bubble.width / 2 + arrow - at.x)).toBeLessThanOrEqual(1);
	}).toPass();
});
