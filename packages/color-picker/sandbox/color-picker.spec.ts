// Browser tests of the Color Picker interface in the sandbox Directus
// (see ../../../sandbox/README.md).
import { expect, openItem, test } from '../../../sandbox/support/fixtures.ts';
import { ADMIN, BASE_URL } from '../../../sandbox/support/sandbox.ts';

// Playwright is installed in the sandbox, not here: its types are taken from what the fixtures hand out.
type Page = Parameters<typeof openItem>[0];
type Locator = ReturnType<Page['locator']>;

const COLLECTION = 'sandbox_color_picker';

const PRESETS = [
	{ name: 'Harbor', color: '#1F6FEB' },
	{ name: 'Moss', color: '#2DA44E' },
	{ name: 'Shade', color: '#00000066' },
];

const VALUES = {
	plain: '#1F6FEB',
	clear: '#BC4C0099',
	by_red: '#336699',
	by_lock: '#336699',
	by_place: '#336699',
	bare: '#336699',
	switched: '#336699',
	crowd: '#336699',
	at_top: '#336699',
	at_bottom: '#336699',
	at_start: '#336699',
	at_end: '#336699',
	middle: '#336699',
	recall: '#1F6FEB',
	recall_clear: '#BC4C0099',
	recall_bare: '#336699',
	recall_edge: '#336699',
	recall_all: '#336699',
	versus: '#336699',
	versus_clear: '#BC4C0099',
	versus_full: '#336699',
	versus_form: '#336699',
	versus_field: '#336699',
	versus_pick: '#336699',
	versus_raw: '#336699',
	in_drawer: '#336699',
	ground: '#102030',
	locked: '#57606A',
	themed: 'var(--theme--primary)',
	mixed: 'var(--theme--primary-accent)',
	junk: 'not a color',
	named: 'rebeccapurple',
	nearly: '#336699FE',
	empty: null,
	stock: '#2DA44E80',
};

/** Colours to show the contrast with: one more than a field takes. */
const VERSUS = [
	{ name: 'White', color: '#FFFFFF' },
	{ name: 'Black', color: '#000000' },
	{ name: 'Ink', color: '#0B1FA8' },
	{ name: 'Paper', color: '#F6F8FA' },
	{ name: 'Slate', color: '#57606A' },
	{ name: 'Moss', color: '#2DA44E' },
];

/** Presets which differ in their red. */
const shades = (count: number) =>
	Array.from({ length: count }, (_, index) => ({ name: `Shade ${index + 1}`, color: `#${(index * 12).toString(16).padStart(2, '0')}6699` }));

const field = (name: string, meta: object = {}) => ({ field: name, type: 'string', schema: {}, meta: { interface: 'color-picker', ...meta } });

/** The item which no test saves. */
let still: number;

test.beforeAll(async ({ api }) => {
	await api.drop(COLLECTION);

	await api.post('/collections', {
		collection: COLLECTION,
		meta: { icon: 'palette' },
		schema: {},
		fields: [
			{
				field: 'id',
				type: 'integer',
				schema: { is_primary_key: true, has_auto_increment: true },
				meta: { hidden: true },
			},
			field('plain'),
			field('clear', { options: { opacity: true, defaults: false, presets: PRESETS } }),
			field('by_red', { options: { slider: 'red' } }),
			field('by_lock', { options: { input: 'relative' } }),
			field('by_place', { options: { input: 'position' } }),
			// Without the default colours, which a field has unless it turns them off, and with no presets of its own.
			field('bare', { options: { defaults: false } }),
			// Its default colours are turned off in the options form by a test.
			field('switched'),
			// More presets than one line beside the buttons holds.
			field('crowd', { options: { defaults: false, presets: shades(20) } }),
			// Where the picker opens. The two beside the field are half as wide as the form, so there is room beside them.
			field('at_top', { options: { placement: 'top' } }),
			field('at_bottom', { options: { placement: 'bottom' } }),
			field('at_start', { width: 'half', options: { placement: 'start' } }),
			field('at_end', { width: 'half', options: { placement: 'end' } }),
			field('middle', { options: { placement: 'center' } }),
			// The colours which were picked last, four of them: after the default colours, with an opacity, and alone.
			field('recall', { options: { recent: 4 } }),
			field('recall_clear', { options: { opacity: true, recent: 4, defaults: false, presets: PRESETS } }),
			field('recall_bare', { options: { recent: 4, defaults: false } }),
			// After presets which fill a line, and as many as there are after presets which end in the middle of one.
			field('recall_edge', { options: { recent: 4, defaults: false, presets: shades(14) } }),
			field('recall_all', { options: { recent: 28, defaults: false, presets: shades(18) } }),
			// The contrast with white and black, with a third colour where the field takes an opacity, with as many
			// colours as a field may name, and with what a test sets in the options form.
			field('versus', { options: { contrast: VERSUS.slice(0, 2) } }),
			field('versus_clear', { options: { opacity: true, contrast: VERSUS.slice(0, 3) } }),
			field('versus_full', { options: { contrast: VERSUS } }),
			field('versus_form'),
			// The contrast with the colours of other fields of the item: one which holds a colour, one which holds none
			// and has a colour to fall back on, the field itself, one with a default value and one with an opacity. The
			// field stands in a group, which is a form inside the form of the item, and the others outside it. And a
			// field which is given another field to compare with in the options form by a test.
			field('ground'),
			{ ...field('ground_default'), schema: { default_value: '#F6F8FA' } },
			{ field: 'versus_group', type: 'alias', meta: { special: ['alias', 'no-data', 'group'], interface: 'group-detail', options: { start: 'open' } } },
			field('versus_field', {
				group: 'versus_group',
				options: {
					contrast: [
						{ name: 'Ground', field: 'ground' },
						{ name: 'Trim', color: '#D0D7DE', field: 'empty' },
						{ name: 'Self', color: '#000000', field: 'versus_field' },
						{ name: 'Default', field: 'ground_default' },
						{ name: 'Clear', field: 'clear' },
					],
				},
			}),
			field('versus_pick'),
			// The contrast with fields which hold no hex colour: a name, a variable of the theme, and a field which is
			// not there. And a field with an opacity, whose presets are added in a drawer.
			field('versus_raw', {
				options: {
					contrast: [
						{ name: 'Named', field: 'named' },
						{ name: 'Themed', field: 'themed' },
						{ name: 'Gone', field: 'no_such_field' },
					],
				},
			}),
			field('in_drawer', { options: { opacity: true } }),
			field('locked', { readonly: true }),
			field('themed'),
			// Values which are no hex colour: a variable of the theme which is a mix of two colours, a text which is no
			// colour at all, and a name. And a colour one step of its opacity from solid.
			field('mixed'),
			field('junk'),
			field('named'),
			field('nearly', { options: { opacity: true } }),
			field('empty'),
			// A field as the stock Color interface leaves it: its options are ours too, and it has no option for the
			// default colours.
			{ field: 'stock', type: 'string', schema: {}, meta: { interface: 'select-color', options: { opacity: true, presets: PRESETS } } },
		],
	});

	still = (await api.post(`/items/${COLLECTION}`, VALUES)).id;
});

/** An item of its own for a test which saves. */
const fresh = async (api: { post: (path: string, body: unknown) => Promise<{ id: number }> }) => (await api.post(`/items/${COLLECTION}`, VALUES)).id;

const fieldOf = (page: Page, name: string) => page.locator(`#main-content .field[data-field="${name}"]`);
const boxOf = (page: Page, name: string) => fieldOf(page, name).locator('.color-picker input');
const card = (page: Page) => page.locator('#dialog-outlet .cp-card');
const number = (page: Page, name: string) => card(page).locator(`.cp-scrub[data-field="${name}"] input`);
const letter = (page: Page, name: string) => card(page).locator(`.cp-letter[data-field="${name}"]`);
const hex = (page: Page) => card(page).locator('.cp-hex');
const plane = (page: Page) => card(page).locator('.cp-plane-square');
const slider = (page: Page) => card(page).locator('.cp-plane-slider');

/** The dialog of the app slides in for a moment; a place measured in it before it has settled is some pixels off. */
async function settled(page: Page) {
	await expect(card(page)).toBeVisible();
	await expect(page.locator('#dialog-outlet .container.center')).not.toHaveClass(/dialog-enter/);
}

async function open(page: Page, name: string) {
	await fieldOf(page, name).locator('.cp-open').click();
	await settled(page);
}

/** Saves the item. The app does not hear the keys while a dialog is still closing, so that is waited for. */
async function save(page: Page) {
	await expect(card(page)).toHaveCount(0);
	await expect(page.locator('#dialog-outlet .container.center')).toHaveCount(0);
	await page.keyboard.press('ControlOrMeta+s');
}

/** Presses at a place of a control, given as parts of its width and height, and lets go, optionally at another. */
async function press(page: Page, control: Locator, from: [number, number], to?: [number, number]) {
	const box = (await control.boundingBox())!;
	const at = ([x, y]: [number, number]) => [box.x + box.width * x, box.y + box.height * y] as const;

	await page.mouse.move(...at(from));
	await page.mouse.down();
	if (to) await page.mouse.move(...at(to), { steps: 6 });
	await page.mouse.up();
}

/** The background of an element as the browser computes it. */
const background = (locator: Locator) => locator.evaluate((element) => getComputedStyle(element).backgroundColor);

// What the Directus app logs on its own, with or without extensions: the same as the fixture of every test passes over.
const NOISE = /favicon|ResizeObserver loop|auth\/refresh/;

/**
 * Listens to a page which a test opened itself, for another user than the `page` of the fixture has. What it
 * returns fails when that page logged an error or threw, as the fixture does for its own page.
 */
function watched(page: Page) {
	const errors: string[] = [];

	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(`console: ${message.text()} ${message.location().url ?? ''}`);
	});

	page.on('pageerror', (error) => errors.push(`page: ${String(error)}`));

	return () =>
		expect(
			errors.filter((error) => !NOISE.test(error)),
			'errors logged or thrown by the page',
		).toEqual([]);
}

/** How far the colour which the plane painted under its mark is from a colour, summed over red, green and blue. */
const offBy = (control: Locator, color: [number, number, number]) =>
	control.evaluate((element, [r, g, b]) => {
		const canvas = element.querySelector('canvas')!;
		const mark = element.querySelector<HTMLElement>('.cp-plane-mark')!;
		const x = Math.min(canvas.width - 1, Math.round((parseFloat(mark.style.left || '0') / 100) * (canvas.width - 1)));
		const y = Math.min(canvas.height - 1, Math.round((parseFloat(mark.style.top) / 100) * (canvas.height - 1)));
		const [red, green, blue] = canvas.getContext('2d')!.getImageData(x, y, 1, 1).data;

		return Math.abs(red! - r) + Math.abs(green! - g) + Math.abs(blue! - b);
	}, color);

test('the field shows the color and its hex text, and the picker opens on it', async ({ page }) => {
	await openItem(page, COLLECTION, still);

	await expect(boxOf(page, 'plain')).toHaveValue('#1F6FEB');
	await expect.poll(() => background(fieldOf(page, 'plain').locator('.cp-open-color'))).toBe('rgb(31, 111, 235)');
	await expect.poll(() => background(fieldOf(page, 'clear').locator('.cp-open-color'))).toBe('rgba(188, 76, 0, 0.6)');

	await open(page, 'plain');

	await expect(number(page, 'red')).toHaveValue('31');
	await expect(number(page, 'green')).toHaveValue('111');
	await expect(number(page, 'blue')).toHaveValue('235');
	await expect(number(page, 'hue')).toHaveValue('216°');
	await expect(number(page, 'saturation')).toHaveValue('87%');
	await expect(number(page, 'brightness')).toHaveValue('92%');
	await expect(hex(page)).toHaveValue('1F6FEB');

	// A field without the options has no opacity, and starts with hue on the slider.
	await expect(number(page, 'alpha')).toHaveCount(0);
	await expect(letter(page, 'hue')).toHaveAttribute('aria-pressed', 'true');

	// The new colour and the old one are the field's, and the plane painted that colour under its mark.
	await expect.poll(() => background(card(page).locator('.cp-new .cp-solid'))).toBe('rgb(31, 111, 235)');
	await expect.poll(() => background(card(page).locator('.cp-old .cp-solid'))).toBe('rgb(31, 111, 235)');
	expect(await offBy(plane(page), [31, 111, 235])).toBeLessThanOrEqual(12);

	// The plane has the focus, so the arrow keys work at once.
	await expect(plane(page)).toBeFocused();
});

test('a color picked on the plane and the slider is stored when Select is pressed', async ({ page, api }) => {
	const id = await fresh(api);
	await openItem(page, COLLECTION, id);
	await open(page, 'plain');

	// A drag which leaves the plane at its top right corner stops there: the hue at full strength.
	await press(page, plane(page), [0.5, 0.5], [1.5, -0.5]);
	await expect(number(page, 'saturation')).toHaveValue('100%');
	await expect(number(page, 'brightness')).toHaveValue('100%');

	// The middle of the hue slider is cyan.
	await press(page, slider(page), [0.5, 0.5]);
	await expect.poll(async () => Math.abs(parseInt(await number(page, 'hue').inputValue(), 10) - 180)).toBeLessThanOrEqual(2);

	// Nothing reaches the field before Select.
	await expect(boxOf(page, 'plain')).toHaveValue('#1F6FEB');

	const picked = `#${await hex(page).inputValue()}`;
	expect(picked).toMatch(/^#00F[0-9A-F]FF$|^#00FFF[0-9A-F]$/);

	await card(page).locator('.cp-select').click();
	await expect(card(page)).toHaveCount(0);
	await expect(boxOf(page, 'plain')).toHaveValue(picked);

	await save(page);
	await expect.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).plain).toBe(picked);
});

test('Cancel, the cross and Escape leave the field as it was, and a click beside the dialog does not close it', async ({ page }) => {
	await openItem(page, COLLECTION, still);

	await open(page, 'plain');
	await press(page, plane(page), [0.2, 0.2]);
	await expect(hex(page)).not.toHaveValue('1F6FEB');
	await card(page).locator('.cp-cancel').click();
	await expect(card(page)).toHaveCount(0);
	await expect(boxOf(page, 'plain')).toHaveValue('#1F6FEB');

	// The cross of the title bar is Cancel too: it is at the end of the bar, level with the title.
	await open(page, 'plain');
	await press(page, plane(page), [0.4, 0.4]);
	await expect(hex(page)).not.toHaveValue('1F6FEB');

	const cross = card(page).locator('.cp-close');
	await expect(cross).toHaveAttribute('aria-label', 'Cancel');

	const [bar, mark, whole] = [(await card(page).locator('.cp-title span').boundingBox())!, (await cross.boundingBox())!, (await card(page).boundingBox())!];
	expect(Math.abs(bar.y + bar.height / 2 - (mark.y + mark.height / 2))).toBeLessThanOrEqual(1);
	expect(mark.x).toBeGreaterThan(whole.x + whole.width / 2);
	expect(mark.y - whole.y).toBeLessThan(24);

	await cross.click();
	await expect(card(page)).toHaveCount(0);
	await expect(boxOf(page, 'plain')).toHaveValue('#1F6FEB');

	// The picker opens on the field's colour again, not on the one which was given up.
	await open(page, 'plain');
	await expect(hex(page)).toHaveValue('1F6FEB');
	await press(page, plane(page), [0.8, 0.8]);
	await page.keyboard.press('Escape');
	await expect(card(page)).toHaveCount(0);
	await expect(boxOf(page, 'plain')).toHaveValue('#1F6FEB');

	// A colour half picked is not lost to a slip of the pointer.
	await open(page, 'plain');
	await press(page, plane(page), [0.3, 0.3]);
	const picked = await hex(page).inputValue();
	await page.mouse.click(20, 20);
	await expect(card(page)).toBeVisible();
	await expect(hex(page)).toHaveValue(picked);
	await page.keyboard.press('Escape');
	await expect(card(page)).toHaveCount(0);
	await expect(boxOf(page, 'plain')).toHaveValue('#1F6FEB');
});

test('the letters put a component on the slider, and the plane shows the other two', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await open(page, 'plain');

	const expected: [string, string, string][] = [
		['hue', 'Saturation and brightness', 'Hue'],
		['saturation', 'Hue and brightness', 'Saturation'],
		['brightness', 'Hue and saturation', 'Brightness'],
		['red', 'Blue and green', 'Red'],
		['green', 'Blue and red', 'Green'],
		['blue', 'Red and green', 'Blue'],
	];

	for (const [mode, planeName, sliderName] of expected) {
		await letter(page, mode).click();
		await expect(letter(page, mode)).toHaveAttribute('aria-pressed', 'true');
		await expect(card(page).locator('.cp-letter[aria-pressed="true"]')).toHaveCount(1);
		await expect(plane(page)).toHaveAttribute('aria-label', planeName);
		await expect(slider(page)).toHaveAttribute('aria-label', sliderName);

		// The colour did not change, and the plane shows it under its mark.
		await expect(hex(page)).toHaveValue('1F6FEB');
		await expect.poll(() => offBy(plane(page), [31, 111, 235]), { message: `the plane of ${mode}` }).toBeLessThanOrEqual(12);
	}

	// With blue on the slider, the plane is red across and green upwards.
	await press(page, plane(page), [0.5, 0.5], [-0.5, 1.5]);
	await expect(number(page, 'red')).toHaveValue('0');
	await expect(number(page, 'green')).toHaveValue('0');
	await expect(number(page, 'blue')).toHaveValue('235');

	await press(page, slider(page), [0.5, 0.5], [0.5, -0.5]);
	await expect(number(page, 'blue')).toHaveValue('255');
	await expect(hex(page)).toHaveValue('0000FF');
});

test('the slider starts on the component of the option, and on the last one used when the picker opens again', async ({ page }) => {
	await openItem(page, COLLECTION, still);

	await open(page, 'by_red');
	await expect(letter(page, 'red')).toHaveAttribute('aria-pressed', 'true');
	await expect(slider(page)).toHaveAttribute('aria-label', 'Red');
	await expect(slider(page)).toHaveAttribute('aria-valuetext', 'Red 51');

	await letter(page, 'saturation').click();
	await card(page).locator('.cp-cancel').click();
	await expect(card(page)).toHaveCount(0);

	await open(page, 'by_red');
	await expect(letter(page, 'saturation')).toHaveAttribute('aria-pressed', 'true');
});

test('a number is dragged, typed, stepped and put back', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await open(page, 'plain');

	const red = card(page).locator('.cp-scrub[data-field="red"]');
	const width = (await red.boundingBox())!.width;

	// A hundred pixels are thirty steps of red; the drag does not start the typing.
	await press(page, red, [0.1, 0.5], [0.1 + 100 / width, 0.5]);
	await expect(number(page, 'red')).toHaveValue('61');
	await expect(number(page, 'red')).not.toBeFocused();

	// A click starts the typing with the number selected, and the colour follows what is typed.
	await press(page, red, [0.5, 0.5]);
	await expect(number(page, 'red')).toBeFocused();
	await page.keyboard.type('20x0');
	await expect(number(page, 'red')).toHaveValue('200');
	await expect(hex(page)).toHaveValue('C86FEB');

	// More than the range holds stops at its end.
	await page.keyboard.press('ControlOrMeta+a');
	await page.keyboard.type('999');
	await expect(hex(page)).toHaveValue('FF6FEB');

	// Escape puts back the value from before the typing, and only ends the typing: the dialog stays.
	await page.keyboard.press('Escape');
	await expect(card(page)).toBeVisible();
	await expect(number(page, 'red')).toHaveValue('61');
	await expect(number(page, 'red')).toBeFocused();

	// The arrow keys step by one, with Shift by ten, and Enter keeps the value and the dialog.
	await page.keyboard.press('ArrowUp');
	await page.keyboard.press('Shift+ArrowUp');
	await page.keyboard.press('ArrowDown');
	await expect(number(page, 'red')).toHaveValue('71');
	await page.keyboard.press('Enter');
	await expect(card(page)).toBeVisible();
	await expect(hex(page)).toHaveValue('476FEB');

	// The wheel steps the number under the pointer.
	await number(page, 'red').blur();
	await expect(number(page, 'red')).toHaveValue('71');

	const green = card(page).locator('.cp-scrub[data-field="green"]');
	await green.hover();
	await page.mouse.wheel(0, -100);
	await expect(number(page, 'green')).toHaveValue('112');
	await page.waitForTimeout(100);
	await page.mouse.wheel(0, 100);
	await expect(number(page, 'green')).toHaveValue('111');

	// A screen reader is told what the number is, its value and its range.
	await expect(number(page, 'hue')).toHaveAttribute('role', 'spinbutton');
	await expect(number(page, 'hue')).toHaveAttribute('aria-label', 'Hue');
	await expect(number(page, 'hue')).toHaveAttribute('aria-valuemax', '360');
	await expect(number(page, 'saturation')).toHaveAttribute('aria-valuemax', '100');
	await expect(number(page, 'red')).toHaveAttribute('aria-valuenow', '71');
});

test('the hex color is typed, put back and copied', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await openItem(page, COLLECTION, still);
	await open(page, 'plain');

	await hex(page).click();
	await page.keyboard.type('#0f8');
	await expect(hex(page)).toHaveValue('0F8');
	await expect(number(page, 'red')).toHaveValue('0');
	await expect(number(page, 'green')).toHaveValue('255');
	await expect(number(page, 'blue')).toHaveValue('136');

	// Enter writes the colour out in full.
	await page.keyboard.press('Enter');
	await expect(card(page)).toBeVisible();
	await expect(hex(page)).toHaveValue('00FF88');

	// Half a colour changes nothing, three digits are one again, and Escape puts back what was there.
	await page.keyboard.type('1z2');
	await expect(hex(page)).toHaveValue('12');
	await expect(number(page, 'green')).toHaveValue('255');
	await page.keyboard.type('34');
	await expect(hex(page)).toHaveValue('1234');
	await expect(number(page, 'green')).toHaveValue('34');
	await page.keyboard.press('Escape');
	await expect(card(page)).toBeVisible();
	await expect(hex(page)).toHaveValue('00FF88');

	// A field without an opacity holds six digits.
	await page.keyboard.type('123456789');
	await expect(hex(page)).toHaveValue('123456');

	// The button which copies shows the icon of copying, not a sign of its own, and the colour is copied with its #.
	await expect(letter(page, 'hex')).toHaveAttribute('aria-label', 'Copy the hex color');
	await expect(letter(page, 'hex').locator('.v-icon i')).toHaveAttribute('data-icon', 'content_copy');
	await expect(letter(page, 'hex')).not.toContainText('#');

	await letter(page, 'hex').click();
	await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('#123456');
	await expect(letter(page, 'hex')).toHaveClass(/cp-done/);
	await expect(letter(page, 'hex').locator('.v-icon i')).toHaveAttribute('data-icon', 'check');
});

test('a field with an opacity has a fourth number, and stores eight digits for a color which is not solid', async ({ page, api }) => {
	const id = await fresh(api);
	await openItem(page, COLLECTION, id);
	await open(page, 'clear');

	await expect(number(page, 'alpha')).toHaveValue('60%');
	await expect(hex(page)).toHaveValue('BC4C0099');
	await expect.poll(() => background(card(page).locator('.cp-new .cp-clear > span'))).toBe('rgba(188, 76, 0, 0.6)');
	await expect.poll(() => background(card(page).locator('.cp-new .cp-solid'))).toBe('rgb(188, 76, 0)');

	await number(page, 'alpha').focus();
	await page.keyboard.type('25');
	await expect(hex(page)).toHaveValue('BC4C0040');

	// Eight digits typed set the opacity too.
	await hex(page).click();
	await page.keyboard.type('11223380');
	await expect(number(page, 'alpha')).toHaveValue('50%');
	await expect(number(page, 'red')).toHaveValue('17');

	await card(page).locator('.cp-select').click();
	await expect(boxOf(page, 'clear')).toHaveValue('#11223380');

	// The letter A makes the colour solid, and a solid colour is stored with six digits.
	await open(page, 'clear');
	await letter(page, 'alpha').click();
	await expect(number(page, 'alpha')).toHaveValue('100%');
	await expect(hex(page)).toHaveValue('112233');
	await card(page).locator('.cp-select').click();
	await expect(boxOf(page, 'clear')).toHaveValue('#112233');

	await save(page);
	await expect.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).clear).toBe('#112233');
});

test('a field offers the colors of the stock Color interface unless it turns them off', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await open(page, 'plain');

	const presets = card(page).locator('.cp-preset');
	await expect(presets).toHaveCount(9);

	// Named by the app, in the user's language.
	const names = await presets.evaluateAll((list) => list.map((item) => item.getAttribute('aria-label')));
	expect(names).toEqual(['Purple', 'Blue', 'Green', 'Yellow', 'Orange', 'Red', 'Black', 'Gray', 'White']);

	const colors = await presets.evaluateAll((list) => list.map((item) => item.getAttribute('data-color')));
	expect(colors).toEqual(['#6644FF', '#3399FF', '#2ECDA7', '#FFC23B', '#FFA439', '#E35169', '#18222F', '#A2B5CD', '#FFFFFF']);

	await presets.nth(2).click();
	await expect(hex(page)).toHaveValue('2ECDA7');
	await card(page).locator('.cp-cancel').click();
	await expect(card(page)).toHaveCount(0);

	await open(page, 'bare');
	await expect(card(page).locator('.cp-presets')).toHaveCount(0);
});

test('the presets stand in the row of the buttons, which are at its end when the presets take more than a line', async ({ page }) => {
	const rect = async (selector: string) => (await card(page).locator(selector).first().boundingBox())!;
	const middle = (box: { y: number; height: number }) => box.y + box.height / 2;
	const bottom = (box: { y: number; height: number }) => box.y + box.height;
	const lines = () =>
		card(page)
			.locator('.cp-preset')
			.evaluateAll((list) => new Set(list.map((item) => Math.round(item.getBoundingClientRect().top))).size);

	await openItem(page, COLLECTION, still);

	// One line of presets: beside the buttons and centred on them, under the line which parts them from the picker.
	await open(page, 'plain');
	expect(await lines()).toBe(1);

	let [first, last, cancel, select] = [await rect('.cp-preset'), await rect('.cp-preset:last-child'), await rect('.cp-cancel'), await rect('.cp-select')];
	expect(last.x + last.width).toBeLessThan(cancel.x);
	expect(cancel.x + cancel.width).toBeLessThan(select.x);
	expect(Math.abs(middle(first) - middle(cancel))).toBeLessThanOrEqual(1);
	expect(Math.abs(middle(select) - middle(cancel))).toBeLessThanOrEqual(1);
	await expect(card(page).locator('.cp-foot')).not.toHaveCSS('border-top-width', '0px');
	const line = await card(page)
		.locator('.cp-foot')
		.evaluate((element) => getComputedStyle(element).borderTopColor);

	await card(page).locator('.cp-cancel').click();
	await expect(card(page)).toHaveCount(0);

	// Without presets the buttons stand alone, under the same line.
	await open(page, 'bare');
	await expect(card(page).locator('.cp-foot')).not.toHaveCSS('border-top-width', '0px');
	expect(
		await card(page)
			.locator('.cp-foot')
			.evaluate((element) => getComputedStyle(element).borderTopColor),
	).toBe(line);
	const alone = await rect('.cp-select');
	expect(Math.abs(alone.x - select.x)).toBeLessThanOrEqual(1);

	await card(page).locator('.cp-cancel').click();
	await expect(card(page)).toHaveCount(0);

	// Twenty presets: fourteen in a line, and the buttons at the end of the row.
	await open(page, 'crowd');
	expect(await lines()).toBe(2);

	const presets = await rect('.cp-presets');
	[first, last, cancel, select] = [await rect('.cp-preset'), await rect('.cp-preset:last-child'), await rect('.cp-cancel'), await rect('.cp-select')];
	expect(
		await card(page)
			.locator('.cp-preset')
			.evaluateAll((list) => list.filter((item) => item.getBoundingClientRect().top === list[0]!.getBoundingClientRect().top).length),
	).toBe(14);
	expect(presets.x + presets.width).toBeLessThan(cancel.x);
	expect(Math.abs(bottom(select) - bottom(presets))).toBeLessThanOrEqual(1);
	expect(Math.abs(bottom(cancel) - bottom(last))).toBeLessThanOrEqual(1);

	// A picked preset still is one click.
	await card(page).locator('.cp-preset').nth(19).click();
	await expect(hex(page)).toHaveValue('E46699');

	// A narrow window: the app stacks the buttons of a dialog over its width, the main one first. The presets are above.
	await page.setViewportSize({ width: 500, height: 900 });
	await expect.poll(async () => (await rect('.cp-select')).y < (await rect('.cp-cancel')).y).toBe(true);

	[last, cancel, select] = [await rect('.cp-preset:last-child'), await rect('.cp-cancel'), await rect('.cp-select')];
	const foot = await rect('.cp-foot');
	expect(bottom(last)).toBeLessThan(select.y);
	expect(Math.abs(select.width - foot.width)).toBeLessThanOrEqual(1);
	expect(Math.abs(cancel.width - foot.width)).toBeLessThanOrEqual(1);
	expect(await card(page).evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
});

test('the picker opens beside its field where the option says, on another side without room there, and in the middle without room on any', async ({ page }) => {
	const GAP = 8;
	const MARGIN = 16;

	const rectOf = async (locator: Locator) => (await locator.boundingBox())!;
	const anchor = (name: string) => fieldOf(page, name).locator('.color-picker');
	const side = () => card(page).getAttribute('data-side');
	const near = (one: number, other: number) => expect(Math.abs(one - other)).toBeLessThanOrEqual(1);

	/**
	 * Scrolls a field to the top, the middle or the bottom of the form, and opens its picker. The app lays the form
	 * out again after the window changed its size, which can undo a scroll, so the field is scrolled to its place
	 * until it stays there.
	 */
	const openAt = async (name: string, block: 'start' | 'center' | 'end') => {
		let last = Number.NaN;

		await expect
			.poll(async () => {
				await fieldOf(page, name).evaluate((element, where) => element.scrollIntoView({ block: where }), block);

				const { y } = await rectOf(anchor(name));
				const stays = y === last;
				last = y;
				return stays;
			})
			.toBe(true);

		await open(page, name);
		return { field: await rectOf(anchor(name)), box: await rectOf(card(page)) };
	};

	const close = async () => {
		await card(page).locator('.cp-cancel').click();
		await expect(card(page)).toHaveCount(0);
	};

	await page.setViewportSize({ width: 1440, height: 900 });
	await openItem(page, COLLECTION, still);

	// Automatic, which is the default: below the field, starting where it starts. The field takes the whole width
	// of the form, and the picker is as wide.
	let { field: at, box } = await openAt('plain', 'start');
	expect(await side()).toBe('bottom');
	near(box.y, at.y + at.height + GAP);
	near(box.x, at.x);
	near(box.width, at.width);

	// Beside its field the picker leaves the field clear: the dimming of the dialog has a hole there.
	const dimming = () => page.evaluate(() => document.querySelector<HTMLElement>('#dialog-outlet .v-overlay')?.style.clipPath ?? 'no dimming');
	const dimmed = (x: number, y: number) => page.evaluate(([left, top]) => document.elementFromPoint(left!, top!)?.closest('.v-overlay') !== null, [x, y]);

	expect(await dimming()).toMatch(/^path\(evenodd, "M ?0 0/);
	expect(await dimmed(at.x + at.width / 2, at.y + at.height / 2)).toBe(false);
	expect(await dimmed(at.x + at.width / 2, at.y - 30)).toBe(true);

	// The window gets too low for the picker above or below the field, or beside it: the middle. And back.
	await page.setViewportSize({ width: 1440, height: 430 });
	await expect(card(page)).toHaveAttribute('data-side', 'center');
	box = await rectOf(card(page));
	near(box.x + box.width / 2, 1440 / 2);
	near(box.y + box.height / 2, 430 / 2);
	expect(await dimming()).toBe('');

	await page.setViewportSize({ width: 1440, height: 900 });
	await expect(card(page)).toHaveAttribute('data-side', 'bottom');

	// The field moves under the open picker, and the picker moves with it.
	const before = await rectOf(card(page));
	const moved = await anchor('plain').evaluate((element) => {
		for (let parent = element.parentElement; parent; parent = parent.parentElement) {
			const from = parent.scrollTop;
			parent.scrollTop = from + 40;
			if (parent.scrollTop !== from) return parent.scrollTop - from;
		}

		return 0;
	});
	expect(moved).toBeGreaterThan(0);
	await expect.poll(async () => (await rectOf(card(page))).y).toBeCloseTo(before.y - moved, 0);
	await close();

	// Automatic with no room below: above, ending a gap over the field.
	({ field: at, box } = await openAt('crowd', 'end'));
	expect(await side()).toBe('top');
	near(box.y + box.height, at.y - GAP);
	near(box.x, at.x);
	await close();

	// Top, and below when there is no room above.
	({ field: at, box } = await openAt('at_top', 'end'));
	expect(await side()).toBe('top');
	near(box.y + box.height, at.y - GAP);
	await close();

	({ field: at, box } = await openAt('at_top', 'start'));
	expect(await side()).toBe('bottom');
	near(box.y, at.y + at.height + GAP);
	await close();

	// Bottom, and above when there is no room below.
	({ field: at, box } = await openAt('at_bottom', 'start'));
	expect(await side()).toBe('bottom');
	near(box.y, at.y + at.height + GAP);
	await close();

	({ field: at, box } = await openAt('at_bottom', 'end'));
	expect(await side()).toBe('top');
	await close();

	// End, in a window with room beside the form: after the field, its top at the field's, and no lower than the
	// window has room for.
	await page.setViewportSize({ width: 2000, height: 900 });
	({ field: at, box } = await openAt('at_end', 'start'));
	expect(await side()).toBe('right');
	near(box.x, at.x + at.width + GAP);
	near(box.y, at.y);
	await close();

	({ field: at, box } = await openAt('at_end', 'end'));
	expect(await side()).toBe('right');
	near(box.y + box.height, 900 - MARGIN);
	await close();

	// Start has no room before a field at the start of the form: the opposite side.
	({ field: at, box } = await openAt('at_start', 'start'));
	expect(await side()).toBe('right');
	near(box.x, at.x + at.width + GAP);
	await close();

	// In a narrower window there is no room beside the field either: below.
	await page.setViewportSize({ width: 1280, height: 900 });
	({ field: at, box } = await openAt('at_end', 'start'));
	expect(await side()).toBe('bottom');
	near(box.y, at.y + at.height + GAP);
	await close();

	// Center: the middle of the window, wherever the field is.
	({ box } = await openAt('middle', 'start'));
	expect(await side()).toBe('center');
	near(box.x + box.width / 2, 1280 / 2);
	near(box.y + box.height / 2, 900 / 2);

	// The picker works where it is: a preset, and Select.
	await card(page).locator('.cp-preset').first().click();
	await card(page).locator('.cp-select').click();
	await expect(boxOf(page, 'middle')).toHaveValue('#6644FF');
});

test('the presets are one stop of the Tab key, and the arrow keys move among them', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await open(page, 'crowd');

	// Twenty presets: fourteen in the first line and six in the second.
	const dots = card(page).locator('.cp-dot');
	const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim());

	await expect(card(page).locator('.cp-presets')).toHaveAttribute('role', 'toolbar');
	await expect(dots).toHaveCount(20);
	expect(await dots.evaluateAll((list) => list.filter((dot) => (dot as HTMLElement).tabIndex === 0).length)).toBe(1);

	await hex(page).focus();
	await page.keyboard.press('Tab');
	expect(await focused()).toBe('Shade 1');
	await page.keyboard.press('Tab');
	expect(await focused()).toBe('Cancel');
	await page.keyboard.press('Shift+Tab');
	expect(await focused()).toBe('Shade 1');

	const walk: [string, string][] = [
		['ArrowLeft', 'Shade 1'],
		['ArrowRight', 'Shade 2'],
		['ArrowRight', 'Shade 3'],
		['ArrowDown', 'Shade 17'],
		['ArrowDown', 'Shade 17'],
		['ArrowLeft', 'Shade 16'],
		['ArrowLeft', 'Shade 15'],
		['ArrowLeft', 'Shade 14'],
		['ArrowRight', 'Shade 15'],
		['ArrowUp', 'Shade 1'],
		['ArrowUp', 'Shade 1'],
		['End', 'Shade 20'],
		['ArrowRight', 'Shade 20'],
		['ArrowUp', 'Shade 6'],
		['Home', 'Shade 1'],
		['End', 'Shade 20'],
	];

	for (const [key, name] of walk) {
		await page.keyboard.press(key);
		expect(await focused(), `after ${key}`).toBe(name);
	}

	// The Tab key comes back to the swatch the arrows left.
	await page.keyboard.press('Tab');
	expect(await focused()).toBe('Cancel');
	await page.keyboard.press('Shift+Tab');
	expect(await focused()).toBe('Shade 20');

	// Enter picks it, and Escape still is Cancel.
	await page.keyboard.press('Enter');
	await expect(hex(page)).toHaveValue('E46699');
	await page.keyboard.press('Escape');
	await expect(card(page)).toHaveCount(0);
	await expect(boxOf(page, 'crowd')).toHaveValue('#336699');
});

test('the colors picked last are offered again after the presets, as many as a field asks for, in every field which asks for some', async ({ page }) => {
	await openItem(page, COLLECTION, still);

	const recents = card(page).locator('.cp-recent');
	const colors = () => recents.evaluateAll((list) => list.map((dot) => dot.getAttribute('data-color')));

	const close = async () => {
		await card(page).locator('.cp-cancel').click();
		await expect(card(page)).toHaveCount(0);
	};

	const pick = async (name: string, digits: string) => {
		await open(page, name);
		await hex(page).fill(digits);
		await card(page).locator('.cp-select').click();
		await expect(card(page)).toHaveCount(0);
	};

	// Nothing was picked in this browser yet.
	await open(page, 'recall');
	await expect(recents).toHaveCount(0);
	await expect(card(page).locator('.cp-rule')).toHaveCount(0);
	await expect(card(page).locator('.cp-presets')).toHaveAttribute('aria-label', 'Preset Colors');
	await close();

	await pick('recall_clear', '11223380');
	await pick('recall', '445566');
	await pick('recall', '6644FF');

	// The newest first, after the presets and a line. A colour which is a preset of the field is not offered twice,
	// and one with an opacity is solid in a field which takes none.
	await open(page, 'recall');
	expect(await colors()).toEqual(['#445566', '#112233']);
	await expect(card(page).locator('.cp-preset')).toHaveCount(9);
	await expect(card(page).locator('.cp-rule')).toHaveCount(1);
	await expect(card(page).locator('.cp-presets')).toHaveAttribute('aria-label', 'Preset and recent colors');
	await expect(recents.first()).toHaveAttribute('aria-label', 'Recent color #445566');
	expect(
		await card(page)
			.locator('.cp-presets > *')
			.evaluateAll((list) => list.map((item) => item.className.match(/cp-(preset|rule|recent)/)?.[1]).join(' ')),
	).toBe(`${'preset '.repeat(9)}rule recent recent`);

	await recents.nth(1).click();
	await expect(hex(page)).toHaveValue('112233');
	await close();

	// Another field has them too, each as it would store it.
	await open(page, 'recall_clear');
	expect(await colors()).toEqual(['#6644FF', '#445566', '#11223380']);
	await recents.nth(2).click();
	await expect(hex(page)).toHaveValue('11223380');
	await close();

	// A field without presets has only them, and no line.
	await open(page, 'recall_bare');
	expect(await colors()).toEqual(['#6644FF', '#445566', '#112233']);
	await expect(card(page).locator('.cp-preset')).toHaveCount(0);
	await expect(card(page).locator('.cp-rule')).toHaveCount(0);
	await close();

	// A field asks for none unless its option says otherwise: it offers none, and what is picked in it is not
	// remembered.
	await open(page, 'plain');
	await expect(card(page).locator('.cp-preset')).toHaveCount(9);
	await expect(recents).toHaveCount(0);
	await expect(card(page).locator('.cp-rule')).toHaveCount(0);
	await close();

	await open(page, 'bare');
	await expect(card(page).locator('.cp-presets')).toHaveCount(0);
	await hex(page).fill('ABCDEF');
	await card(page).locator('.cp-select').click();
	await expect(boxOf(page, 'bare')).toHaveValue('#ABCDEF');

	await open(page, 'recall_bare');
	expect(await colors()).toEqual(['#6644FF', '#445566', '#112233']);
	await close();

	// A field shows as many as it asks for. More are kept, under one key of the browser's storage.
	for (const digits of ['000001', '000002', '000003']) await pick('recall_bare', digits);

	await open(page, 'recall_bare');
	expect(await colors()).toEqual(['#000003', '#000002', '#000001', '#6644FF']);
	await close();

	await open(page, 'recall_all');
	expect(await colors()).toEqual(['#000003', '#000002', '#000001', '#6644FF', '#445566', '#112233']);
	await close();

	const stored = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([key]) => key.includes('color-picker'))));
	expect(Object.keys(stored)).toEqual(['directus-extension-color-picker:recent']);
	expect(JSON.parse(stored['directus-extension-color-picker:recent']!)).toEqual(['#000003', '#000002', '#000001', '#6644FF', '#445566', '#11223380']);
});

test('the line before the recent colors takes no room: every swatch is in a column of the line above', async ({ page }) => {
	await openItem(page, COLLECTION, still);

	// Thirty colours in the storage of the browser, as the picker writes them.
	await page.evaluate(() => {
		const colors = Array.from({ length: 30 }, (_, index) => `#AA00${(index + 16).toString(16).toUpperCase()}`);
		localStorage.setItem('directus-extension-color-picker:recent', JSON.stringify(colors));
	});

	const row = card(page).locator('.cp-presets');
	const places = () =>
		row.locator('.cp-dot').evaluateAll((list) => list.map((dot) => ({ x: (dot as HTMLElement).offsetLeft, y: (dot as HTMLElement).offsetTop })));
	const rect = async (locator: Locator) => (await locator.boundingBox())!;

	// Eighteen presets and the twenty-eight recent colours which are the most: fourteen in a line.
	await open(page, 'recall_all');
	await expect(row.locator('.cp-preset')).toHaveCount(18);
	await expect(row.locator('.cp-recent')).toHaveCount(28);

	const all = await places();
	const [first] = all as [{ x: number; y: number }];

	expect(all.map((place) => `${(place.x - first.x) / 28}:${(place.y - first.y) / 28}`)).toEqual(
		Array.from({ length: 46 }, (_, index) => `${index % 14}:${Math.floor(index / 14)}`),
	);

	// The line stands in the middle of the gap between the last preset and the first recent colour.
	let [last, rule, next] = [await rect(row.locator('.cp-preset').last()), await rect(row.locator('.cp-rule')), await rect(row.locator('.cp-recent').first())];

	expect(next.x - (last.x + last.width)).toBeCloseTo(8, 1);
	expect(rule.x - (last.x + last.width)).toBeCloseTo(next.x - (rule.x + rule.width), 1);
	expect(rule.x - (last.x + last.width)).toBeGreaterThan(2);
	expect(rule.y).toBeCloseTo(last.y, 1);

	await card(page).locator('.cp-cancel').click();
	await expect(card(page)).toHaveCount(0);

	// Presets which fill a line: the line ends it, and the recent colours begin the next where a line begins.
	await open(page, 'recall_edge');
	await expect(row.locator('.cp-preset')).toHaveCount(14);
	await expect(row.locator('.cp-recent')).toHaveCount(4);

	[last, rule, next] = [await rect(row.locator('.cp-preset').last()), await rect(row.locator('.cp-rule')), await rect(row.locator('.cp-recent').first())];

	expect(rule.y).toBeCloseTo(last.y, 1);
	expect(rule.x).toBeGreaterThan(last.x + last.width);
	expect(next.y - last.y).toBeCloseTo(28, 1);
	expect(next.x).toBeCloseTo((await rect(row.locator('.cp-preset').first())).x, 1);

	// The line is not in the way of the buttons.
	const actions = await rect(card(page).locator('.cp-actions'));
	expect(rule.x + rule.width).toBeLessThan(actions.x);
});

test('a color in another form of CSS is taken when it is pasted into the picker or typed into the field', async ({ page, context, api }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);

	const id = await fresh(api);
	await openItem(page, COLLECTION, id);

	const paste = async (text: string) => {
		await page.evaluate((value) => navigator.clipboard.writeText(value), text);
		await hex(page).focus();
		await page.keyboard.press('ControlOrMeta+a');
		await page.keyboard.press('ControlOrMeta+v');
	};

	await open(page, 'clear');

	await paste('rgb(31, 111, 235)');
	await expect(hex(page)).toHaveValue('1F6FEB');
	await expect(number(page, 'red')).toHaveValue('31');

	await paste('hsl(140 57% 41% / 50%)');
	await expect(hex(page)).toHaveValue('2DA45580');
	await expect(number(page, 'alpha')).toHaveValue('50%');

	await paste('RebeccaPurple');
	await expect(hex(page)).toHaveValue('663399');

	// A hex colour with its `#`, which is one sign more than the box takes when it is typed.
	await paste('  #12345678 ');
	await expect(hex(page)).toHaveValue('12345678');

	// What is no colour by itself, or no colour at all, is not pasted.
	for (const text of ['var(--theme--primary)', 'currentcolor', 'inherit', 'nonsense', 'red; color: blue']) {
		await paste(text);
		await expect(hex(page), text).toHaveValue('12345678');
	}

	// Digits which are not yet a colour are pasted to be typed on.
	await paste('ab');
	await expect(hex(page)).toHaveValue('AB');
	await page.keyboard.type('c');
	await expect(hex(page)).toHaveValue('ABC');
	await expect(number(page, 'red')).toHaveValue('170');

	await card(page).locator('.cp-cancel').click();
	await expect(card(page)).toHaveCount(0);

	// A field without an opacity takes a pasted colour without its own.
	await open(page, 'plain');
	await paste('rgba(31, 111, 235, 0.5)');
	await expect(hex(page)).toHaveValue('1F6FEB');
	await card(page).locator('.cp-cancel').click();
	await expect(card(page)).toHaveCount(0);

	// Typed into the box of the field, such a colour is stored as the hex colour it comes to.
	await boxOf(page, 'plain').fill('hsl(140 57% 41%)');
	await expect.poll(() => background(fieldOf(page, 'plain').locator('.cp-open-color'))).toBe('rgb(45, 164, 85)');
	await boxOf(page, 'plain').blur();
	await expect(boxOf(page, 'plain')).toHaveValue('#2DA455');

	await boxOf(page, 'by_red').fill('tomato');
	await boxOf(page, 'by_red').blur();
	await expect(boxOf(page, 'by_red')).toHaveValue('#FF6347');

	await boxOf(page, 'clear').fill('rgb(31 111 235 / 50%)');
	await boxOf(page, 'clear').blur();
	await expect(boxOf(page, 'clear')).toHaveValue('#1F6FEB80');

	// What depends on where it is used is no such colour: the field keeps what it had.
	for (const text of ['var(--theme--primary)', 'currentcolor', 'inherit', 'red; color: blue']) {
		await boxOf(page, 'by_red').fill(text);
		await boxOf(page, 'by_red').blur();
		await expect(boxOf(page, 'by_red'), text).toHaveValue('#FF6347');
	}

	await save(page);
	await expect.poll(async () => await api.get(`/items/${COLLECTION}/${id}`)).toMatchObject({ plain: '#2DA455', by_red: '#FF6347', clear: '#1F6FEB80' });
});

/** The distance of a test drag: eight movements of thirteen pixels, whole ones, as a locked pointer reports them. */
const FAR = 104;

/**
 * Moves the pointer `FAR` sideways from the middle of a number with the button held, and leaves the button down.
 * It starts on a whole pixel, so every movement is a whole number of them.
 */
async function hold(page: Page, name: string) {
	const box = (await card(page).locator(`.cp-scrub[data-field="${name}"]`).boundingBox())!;
	const from = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };

	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x + FAR, from.y, { steps: 8 });
}

// What the input method "Relative" does, with the pointer locked or not.
async function relativeSteps(page: Page, locks: boolean) {
	const locked = () => page.evaluate(() => document.pointerLockElement?.classList.contains('cp-scrub') ?? false);

	await expect(number(page, 'red')).toHaveValue('51');

	// A press which goes nowhere is a click: nothing is locked, and the number can be typed.
	await press(page, card(page).locator('.cp-scrub[data-field="red"]'), [0.5, 0.5]);
	await expect(number(page, 'red')).toBeFocused();
	expect(await locked()).toBe(false);
	await number(page, 'red').blur();

	// 104 pixels are 31 steps of red, and the pointer is locked for the drag where the browser does that.
	await hold(page, 'red');
	await expect.poll(locked).toBe(locks);
	await expect(number(page, 'red')).toHaveValue('82');
	await page.mouse.up();
	await expect.poll(locked).toBe(false);
	await expect(number(page, 'red')).toHaveValue('82');
	await expect(number(page, 'red')).not.toBeFocused();

	// With Shift they are three steps.
	await page.keyboard.down('Shift');
	await hold(page, 'red');
	await page.keyboard.up('Shift');
	await expect(number(page, 'red')).toHaveValue('85');
	await page.mouse.up();
	await expect.poll(locked).toBe(false);
}

test('relative input: a drag changes a number by its distance, and Shift is finer', async ({ page }) => {
	// The headless browser of the tests refuses the lock on one system and grants a broken one on another, so
	// the page refuses it itself here: the drag goes on with the pointer as it is. The next test has the lock.
	await page.addInitScript(() => {
		Element.prototype.requestPointerLock = () => Promise.reject(new DOMException('Refused for the test.', 'NotSupportedError'));
	});

	await openItem(page, COLLECTION, still);
	await open(page, 'by_lock');
	await relativeSteps(page, false);
});

test('relative input under a real pointer lock, in the full browser', async ({ playwright }) => {
	// Where the full browser cannot be started, this test is skipped and says why.
	let reason = '';
	const browser = await playwright.chromium.launch({ channel: 'chromium' }).catch((error: unknown) => {
		reason = String(error).split('\n')[0] ?? '';
		return null;
	});

	test.skip(browser === null, `the full browser could not be started, so the pointer lock was not tested: ${reason}`);
	if (browser === null) return;

	try {
		const context = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 1440, height: 900 } });
		await context.addCookies([{ name: 'license-banner-dismissed', value: 'true', url: BASE_URL }]);
		const response = await context.request.post('/auth/login', { data: { ...ADMIN, mode: 'session' } });
		expect(response.ok()).toBe(true);

		const full = await context.newPage();
		const errors: string[] = [];
		full.on('pageerror', (error) => errors.push(String(error)));

		await openItem(full, COLLECTION, still);
		await open(full, 'by_lock');
		await relativeSteps(full, true);

		// A lock which ends while the button is held was ended by the browser, as it does on Escape, and counts
		// as Escape: the value from before the press is back, and the dialog stays.
		await hold(full, 'green');
		await expect.poll(() => full.evaluate(() => document.pointerLockElement !== null)).toBe(true);
		await expect(number(full, 'green')).toHaveValue('133');
		await full.evaluate(() => document.exitPointerLock());
		await expect(number(full, 'green')).toHaveValue('102');
		await full.mouse.up();
		await expect(number(full, 'green')).toHaveValue('102');
		await expect(card(full)).toBeVisible();

		// The other methods lock nothing.
		await card(full).locator('.cp-cancel').click();
		await expect(card(full)).toHaveCount(0);
		await open(full, 'plain');
		await hold(full, 'red');
		await expect(number(full, 'red')).toHaveValue('62');
		expect(await full.evaluate(() => document.pointerLockElement)).toBeNull();
		await full.mouse.up();

		expect(errors).toEqual([]);
	} finally {
		await browser.close();
	}
});

test('position input: a number is where the pointer is along its field', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await open(page, 'by_place');

	const red = card(page).locator('.cp-scrub[data-field="red"]');
	await expect(number(page, 'red')).toHaveValue('51');

	// A press which goes nowhere is a click, here too: the value stays, and the number can be typed.
	await press(page, red, [0.9, 0.5]);
	await expect(number(page, 'red')).toBeFocused();
	await expect(number(page, 'red')).toHaveValue('51');
	await number(page, 'red').blur();

	// A drag to the middle of the field is the middle of the range, wherever it began.
	await press(page, red, [0.1, 0.5], [0.5, 0.5]);
	await expect.poll(async () => Math.abs(Number(await number(page, 'red').inputValue()) - 128)).toBeLessThanOrEqual(2);

	// Past the ends of the field are the ends of the range.
	await press(page, red, [0.5, 0.5], [1.4, 0.5]);
	await expect(number(page, 'red')).toHaveValue('255');
	await press(page, red, [0.5, 0.5], [-0.4, 0.5]);
	await expect(number(page, 'red')).toHaveValue('0');
	expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();

	// Hue has 360 steps on the same width.
	await press(page, card(page).locator('.cp-scrub[data-field="hue"]'), [0.2, 0.5], [0.25, 0.5]);
	await expect.poll(async () => Math.abs(parseInt(await number(page, 'hue').inputValue(), 10) - 90)).toBeLessThanOrEqual(4);
});

test('a preset is one click, and the old color is one click back', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await open(page, 'clear');

	const presets = card(page).locator('.cp-preset');
	await expect(presets).toHaveCount(3);
	await expect(presets.nth(0)).toHaveAttribute('aria-label', 'Harbor');

	await presets.nth(1).click();
	await expect(hex(page)).toHaveValue('2DA44E');
	await expect(number(page, 'alpha')).toHaveValue('100%');

	// A preset with an opacity brings it along.
	await presets.nth(2).click();
	await expect(hex(page)).toHaveValue('00000066');
	await expect(number(page, 'alpha')).toHaveValue('40%');

	// The old colour is still the field's, and a click on it takes the picker back.
	await expect.poll(() => background(card(page).locator('.cp-old .cp-solid'))).toBe('rgb(188, 76, 0)');
	await card(page).locator('.cp-old').click();
	await expect(hex(page)).toHaveValue('BC4C0099');

	// A click on the new colour makes it the one to compare with.
	await presets.nth(0).click();
	await card(page).locator('.cp-new').click();
	await expect.poll(() => background(card(page).locator('.cp-old .cp-solid'))).toBe('rgb(31, 111, 235)');
	await presets.nth(1).click();
	await card(page).locator('.cp-old').click();
	await expect(hex(page)).toHaveValue('1F6FEB');

	// Cancel still leaves the field as it was.
	await card(page).locator('.cp-cancel').click();
	await expect(boxOf(page, 'clear')).toHaveValue('#BC4C0099');
});

test('the arrow keys move the marks of the plane and the slider', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await open(page, 'plain');

	await expect(plane(page)).toBeFocused();
	await expect(plane(page)).toHaveAttribute('role', 'slider');
	await expect(plane(page)).toHaveAttribute('aria-valuetext', 'Saturation 87%, Brightness 92%');

	await page.keyboard.press('ArrowLeft');
	await page.keyboard.press('ArrowUp');
	await expect(plane(page)).toHaveAttribute('aria-valuetext', 'Saturation 86%, Brightness 93%');

	await page.keyboard.press('Shift+ArrowLeft');
	await page.keyboard.press('Shift+ArrowDown');
	await expect(plane(page)).toHaveAttribute('aria-valuetext', 'Saturation 76%, Brightness 83%');

	await page.keyboard.press('End');
	await expect(number(page, 'saturation')).toHaveValue('100%');
	await page.keyboard.press('Home');
	await expect(number(page, 'saturation')).toHaveValue('0%');

	await slider(page).focus();
	await expect(slider(page)).toHaveAttribute('aria-orientation', 'vertical');
	await expect(slider(page)).toHaveAttribute('aria-valuetext', 'Hue 216°');
	await page.keyboard.press('ArrowUp');
	await page.keyboard.press('ArrowUp');
	await page.keyboard.press('ArrowDown');
	await expect(slider(page)).toHaveAttribute('aria-valuetext', 'Hue 217°');
	await page.keyboard.press('End');
	await expect(number(page, 'hue')).toHaveValue('360°');
	await page.keyboard.press('Home');
	await expect(number(page, 'hue')).toHaveValue('0°');

	// The hue of a colour without saturation is kept: the line stays where it was put.
	await page.keyboard.press('PageUp');
	await expect(number(page, 'hue')).toHaveValue('10°');
	await expect(number(page, 'saturation')).toHaveValue('0%');
});

test('the eyedropper of the browser picks a color and keeps the opacity', async ({ page }) => {
	// The eyedropper itself is the browser's and cannot be driven by a test: this one stands in for it.
	await page.addInitScript(() => {
		(window as unknown as { EyeDropper: unknown }).EyeDropper = class {
			open() {
				return Promise.resolve({ sRGBHex: '#2da44e' });
			}
		};
	});

	await openItem(page, COLLECTION, still);
	await open(page, 'clear');

	await card(page).locator('.cp-sample').click();
	await expect(hex(page)).toHaveValue('2DA44E99');
	await expect(number(page, 'alpha')).toHaveValue('60%');
});

test('without an eyedropper in the browser there is no button for one', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(window, 'EyeDropper', { value: undefined, configurable: true });
	});

	await openItem(page, COLLECTION, still);
	await open(page, 'plain');

	await expect(card(page).locator('.cp-new')).toBeVisible();
	await expect(card(page).locator('.cp-sample')).toHaveCount(0);
});

test('a hex color typed into the field is stored in full, and the cross empties the field', async ({ page, api }) => {
	const id = await fresh(api);
	await openItem(page, COLLECTION, id);

	await boxOf(page, 'plain').fill('#abc');
	await expect.poll(() => background(fieldOf(page, 'plain').locator('.cp-open-color'))).toBe('rgb(170, 187, 204)');
	await boxOf(page, 'plain').blur();
	await expect(boxOf(page, 'plain')).toHaveValue('#AABBCC');

	// What is no colour is not stored, and goes when the box is left.
	await boxOf(page, 'by_red').fill('nonsense');
	await boxOf(page, 'by_red').blur();
	await expect(boxOf(page, 'by_red')).toHaveValue('#336699');

	// Eight digits in a field without an opacity are not a colour for it.
	await boxOf(page, 'by_red').fill('#11223344');
	await boxOf(page, 'by_red').blur();
	await expect(boxOf(page, 'by_red')).toHaveValue('#336699');

	await fieldOf(page, 'clear').locator('.cp-clear-value').click();
	await expect(boxOf(page, 'clear')).toHaveValue('');
	await expect(fieldOf(page, 'clear').locator('.cp-palette')).toBeVisible();

	await save(page);
	await expect.poll(async () => await api.get(`/items/${COLLECTION}/${id}`)).toMatchObject({ plain: '#AABBCC', by_red: '#336699', clear: null });
});

test('a field without a color opens on black with no old color, and stores what is picked', async ({ page, api }) => {
	const id = await fresh(api);
	await openItem(page, COLLECTION, id);

	await expect(boxOf(page, 'empty')).toHaveValue('');
	await expect(boxOf(page, 'empty')).toHaveAttribute('placeholder', /color/i);

	await fieldOf(page, 'empty').locator('.cp-palette').click();
	await settled(page);
	await expect(hex(page)).toHaveValue('000000');
	await expect(card(page).locator('.cp-old')).toBeDisabled();
	await expect(card(page).locator('.cp-old')).toHaveAttribute('aria-label', 'Old color: none');

	await card(page).locator('.cp-select').click();
	await expect(boxOf(page, 'empty')).toHaveValue('#000000');

	await save(page);
	await expect.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).empty).toBe('#000000');
});

test('a swatch has a border only where its color is hard to tell from what is behind it', async ({ page }) => {
	await openItem(page, COLLECTION, still);

	// In the form: a field without a colour has the border, one with a colour far from the box has none.
	await expect(fieldOf(page, 'empty').locator('.cp-open')).toHaveClass(/cp-faint/);
	await expect(fieldOf(page, 'plain').locator('.cp-open')).not.toHaveClass(/cp-faint/);

	await open(page, 'plain');
	await expect(card(page).locator('.cp-new')).not.toHaveClass(/cp-faint/);
	await expect(card(page).locator('.cp-old')).not.toHaveClass(/cp-faint/);

	// In the picker: the colour of the card itself, whatever the theme makes it, is as faint as a colour gets.
	const ground = await card(page).evaluate((element) => getComputedStyle(element).backgroundColor);
	const [r, g, b] = ground.match(/\d+/g)!.map(Number) as [number, number, number];

	// The swatches: of the nine default colours, the ones with no part 32 or more from the card have the border,
	// and the others none. Whatever the theme, one of the nine is near its card and most are not.
	const near = (color: string) => [1, 3, 5].every((at, part) => Math.abs(parseInt(color.slice(at, at + 2), 16) - [r, g, b][part]!) < 32);
	const swatches = () =>
		card(page)
			.locator('.cp-preset')
			.evaluateAll((list) =>
				list.map((dot) => ({
					color: dot.getAttribute('data-color')!,
					faint: dot.classList.contains('cp-faint'),
					border: getComputedStyle(dot).borderTopWidth !== '0px',
				})),
			);

	await expect.poll(async () => (await swatches()).filter((dot) => dot.faint).length).toBeLessThan(9);

	const dots = await swatches();
	expect(dots).toHaveLength(9);
	expect(dots.filter((dot) => dot.faint).length).toBeGreaterThan(0);
	for (const dot of dots) expect({ faint: dot.faint, border: dot.border }, dot.color).toEqual({ faint: near(dot.color), border: near(dot.color) });

	await hex(page).fill([r, g, b].map((part) => part.toString(16).padStart(2, '0')).join(''));
	await expect(card(page).locator('.cp-new')).toHaveClass(/cp-faint/);

	// Its half of the box has the border, and the half of the old colour, which is a strong one, has none.
	await expect(card(page).locator('.cp-old')).not.toHaveClass(/cp-faint/);

	// The opposite of it is not.
	await hex(page).fill([r, g, b].map((part) => (255 - part).toString(16).padStart(2, '0')).join(''));
	await expect(card(page).locator('.cp-new')).not.toHaveClass(/cp-faint/);
});

test('the box of the new and the old color keeps its size and gets no border while the opacity changes', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await open(page, 'clear');

	const box = card(page).locator('.cp-compare');
	const fresh = card(page).locator('.cp-new');
	const sizes = async () => [await box.boundingBox(), await fresh.locator('.cp-solid').boundingBox(), await fresh.locator('.cp-clear').boundingBox()];
	const border = () => box.evaluate((element) => getComputedStyle(element).borderTopWidth);

	const [whole, solid, clear] = await sizes();

	// The colours fill the box to its edge: the solid half at its start and the clear one at its end.
	expect(solid!.x).toBe(whole!.x);
	expect(solid!.y).toBe(whole!.y);
	expect(clear!.x + clear!.width).toBe(whole!.x + whole!.width);
	expect(await border()).toBe('0px');

	for (const alpha of ['FF', '52', '3D', '0A', '00']) {
		await hex(page).fill(`BC4C00${alpha}`);
		await expect(number(page, 'alpha')).toHaveValue(`${Math.round((parseInt(alpha, 16) / 255) * 100)}%`);

		expect(await sizes(), `at ${alpha}`).toEqual([whole, solid, clear]);
		await expect(fresh, `at ${alpha}`).not.toHaveClass(/cp-faint/);
		expect(await border(), `at ${alpha}`).toBe('0px');
	}

	// The frame is under the colours, where a clear colour shows it and a solid one covers it.
	expect(await box.evaluate((element) => getComputedStyle(element).boxShadow)).toContain('inset');
});

test('a number which was typed gives way to what another control makes of the color', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await open(page, 'plain');

	const scrub = (name: string) => card(page).locator(`.cp-scrub[data-field="${name}"]`);
	const type = async (name: string, digits: string) => {
		await scrub(name).click();
		await page.keyboard.press('ControlOrMeta+a');
		await page.keyboard.type(digits);
	};

	// A red is typed and its box keeps the focus while the saturation is dragged, which changes the red.
	await type('red', '120');
	await expect(hex(page)).toHaveValue('786FEB');

	await press(page, scrub('saturation'), [0.5, 0.5], [-0.3, 0.5]);
	await expect(number(page, 'red')).toBeFocused();
	await expect(hex(page)).not.toHaveValue('786FEB');

	// The box shows the red the colour has now, and leaving it does not write the old one back.
	const shown = await hex(page).inputValue();
	expect(parseInt(shown.slice(0, 2), 16)).toBeGreaterThan(120);
	await expect(number(page, 'red')).toHaveValue(String(parseInt(shown.slice(0, 2), 16)));

	await card(page).locator('.cp-select').click();
	await expect(boxOf(page, 'plain')).toHaveValue(`#${shown}`);

	// A number which was typed and left is not what the wheel goes on from, once a preset has changed it.
	await open(page, 'plain');
	await type('red', '120');
	await hex(page).click();
	await card(page).locator('.cp-preset[data-color="#6644FF"]').click();
	await expect(number(page, 'red')).toHaveValue('102');

	await scrub('red').hover();
	await page.mouse.wheel(0, -100);
	await expect(number(page, 'red')).toHaveValue('103');
	await expect(hex(page)).toHaveValue('6744FF');

	// The box of the hex colour follows too while it has the focus.
	await hex(page).click();
	await scrub('red').hover();
	await page.waitForTimeout(100);
	await page.mouse.wheel(0, -100);
	await expect(hex(page)).toBeFocused();
	await expect(hex(page)).toHaveValue('6844FF');

	// And Escape in it puts back the colour it follows, not the one from before the wheel.
	await page.keyboard.press('Escape');
	await expect(hex(page)).toHaveValue('6844FF');
	await expect(number(page, 'red')).toHaveValue('104');
	await expect(card(page)).toBeVisible();

	// Escape in a number puts back what was there when its typing began, not a value from before another control.
	await type('green', '200');
	await press(page, scrub('brightness'), [0.5, 0.5], [-0.3, 0.5]);
	const green = await number(page, 'green').inputValue();
	expect(Number(green)).toBeLessThan(200);
	await page.keyboard.press('Escape');
	await expect(number(page, 'green')).toHaveValue(green);
	await expect(card(page)).toBeVisible();
});

test('a mouse which was let go where the page did not hear of it stops dragging at its next move', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await open(page, 'plain');

	/** Presses in the middle of a control and drags, then moves the mouse with no button down, as after a release the page missed. */
	const lose = async (control: Locator, by: [number, number]) => {
		const box = (await control.boundingBox())!;
		const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];

		await control.evaluate((element) =>
			element.addEventListener('pointerdown', (event) => element.setAttribute('data-pointer', String((event as PointerEvent).pointerId)), { once: true }),
		);
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x + by[0], y + by[1], { steps: 4 });

		await control.evaluate(
			(element, at) =>
				element.dispatchEvent(
					new PointerEvent('pointermove', {
						bubbles: true,
						pointerId: Number(element.getAttribute('data-pointer')),
						pointerType: 'mouse',
						buttons: 0,
						clientX: at[0],
						clientY: at[1],
					}),
				),
			[x + by[0], y + by[1]],
		);

		return [x, y] as const;
	};

	// A number: the drag has changed it, and what the mouse does after that changes nothing.
	const red = card(page).locator('.cp-scrub[data-field="red"]');
	let [x, y] = await lose(red, [30, 0]);
	const dragged = await number(page, 'red').inputValue();
	expect(Number(dragged)).toBeGreaterThan(31);

	await page.mouse.move(x + 90, y, { steps: 4 });
	await expect(number(page, 'red')).toHaveValue(dragged);
	await page.mouse.up();
	await expect(number(page, 'red')).not.toBeFocused();

	// The plane: its mark stays where the drag left it.
	[x, y] = await lose(plane(page), [20, 20]);
	const [saturation, brightness] = [await number(page, 'saturation').inputValue(), await number(page, 'brightness').inputValue()];

	await page.mouse.move(x - 60, y - 60, { steps: 4 });
	await expect(number(page, 'saturation')).toHaveValue(saturation);
	await expect(number(page, 'brightness')).toHaveValue(brightness);
	await page.mouse.up();

	// And the next press drags again.
	await press(page, plane(page), [0.5, 0.5], [0.9, 0.1]);
	await expect(number(page, 'saturation')).not.toHaveValue(saturation);
});

test('emptying the box of the field stores no color, and eight digits are a color with its opacity', async ({ page, api }) => {
	const id = await fresh(api);
	await openItem(page, COLLECTION, id);

	await boxOf(page, 'plain').fill('');
	await expect(fieldOf(page, 'plain').locator('.color-picker')).toHaveClass(/cp-empty/);
	await expect(fieldOf(page, 'plain').locator('.cp-clear-value')).toHaveCount(0);

	await boxOf(page, 'clear').fill('11223380');
	await expect.poll(() => background(fieldOf(page, 'clear').locator('.cp-open-color'))).toMatch(/^rgba\(17, 34, 51, 0\.5/);

	await boxOf(page, 'clear').press('Tab');
	await save(page);
	await expect.poll(async () => await api.get(`/items/${COLLECTION}/${id}`)).toMatchObject({ plain: null, clear: '#11223380' });
});

test('a field to compare with may hold a name or a variable: its color is read as that field shows it', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await expect(boxOf(page, 'named')).toHaveValue('rebeccapurple');
	await expect(boxOf(page, 'themed')).toHaveValue('var(--theme--primary)');

	// The third entry names a field which is not there, and has no colour of its own: it has no place in the line.
	await open(page, 'versus_raw');
	await expect
		.poll(() => compared(page))
		.toEqual([
			['Named', '#663399'],
			['Themed', '#6644FF'],
		]);
});

test('the picker opens over a drawer too: the color of a preset in the options form, with the opacity of the field', async ({ page }) => {
	const dialogs = page.locator('#dialog-outlet');

	await page.goto(`/admin/settings/data-model/${COLLECTION}/in_drawer`);
	await dialogs.getByText('Interface', { exact: true }).first().click();
	await dialogs.locator('.field[data-field="presets"] .actions button').click();

	const item = dialogs.locator('.v-drawer').last();
	await item.locator('.field[data-field="name"] input').fill('Moss');
	await item.locator('.field[data-field="color"] .cp-open').click();
	await settled(page);

	// The field takes an opacity, so the colour of its preset does; the picker is whole inside the window.
	await expect(number(page, 'alpha')).toHaveValue('100%');

	const [box, view] = [(await card(page).boundingBox())!, page.viewportSize()!];
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.y).toBeGreaterThanOrEqual(0);
	expect(box.x + box.width).toBeLessThanOrEqual(view.width);
	expect(box.y + box.height).toBeLessThanOrEqual(view.height);

	// It is in front of the drawer: it can be typed into and its buttons pressed, and the drawer is still there after.
	await hex(page).fill('2DA44E80');
	await card(page).locator('.cp-select').click();
	await expect(card(page)).toHaveCount(0);
	await expect(item.locator('.field[data-field="color"] .color-picker input')).toHaveValue('#2DA44E80');
	await expect(item.locator('.field[data-field="name"] input')).toHaveValue('Moss');
});

test('the opacity shows 100 only for a solid color, so one a step from solid is made solid by typing it', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await open(page, 'nearly');

	await expect(number(page, 'alpha')).toHaveValue('99%');
	await expect(hex(page)).toHaveValue('336699FE');

	await card(page).locator('.cp-scrub[data-field="alpha"]').click();
	await page.keyboard.press('ControlOrMeta+a');
	await page.keyboard.type('100');
	await expect(hex(page)).toHaveValue('336699');
});

test('a stored value which is no hex color stays as it is until a color is picked', async ({ page }) => {
	await openItem(page, COLLECTION, still);

	// A text which is no colour: it is shown, with no colour beside it, and the picker opens on black with no old one.
	await expect(boxOf(page, 'junk')).toHaveValue('not a color');
	await expect(fieldOf(page, 'junk').locator('.color-picker')).toHaveClass(/cp-empty/);
	await open(page, 'junk');
	await expect(hex(page)).toHaveValue('000000');
	await expect(card(page).locator('.cp-old')).toBeDisabled();
	await card(page).locator('.cp-cancel').click();
	await expect(boxOf(page, 'junk')).toHaveValue('not a color');

	// A name: its colour is shown, the name stays, and what is picked is stored as a hex colour.
	await expect(boxOf(page, 'named')).toHaveValue('rebeccapurple');
	await expect.poll(() => background(fieldOf(page, 'named').locator('.cp-open-color'))).toBe('rgb(102, 51, 153)');
	await open(page, 'named');
	await expect(hex(page)).toHaveValue('663399');
	await card(page).locator('.cp-select').click();
	await expect(boxOf(page, 'named')).toHaveValue('#663399');
});

test('a value which is only the color of the text around it shows no color, and the picker opens on black', async ({ page, api }) => {
	// What CSS answers with the colour of the text around an element: the words for it, a variable which is not
	// defined, and a mix with that colour. And `initial`, which is always the same black.
	const ODD = {
		plain: 'inherit',
		bare: 'var(--no-such-variable)',
		by_red: 'currentcolor',
		crowd: 'initial',
		middle: 'color-mix(in srgb, currentcolor, red)',
		recall: 'unset',
	};

	const id = (await api.post(`/items/${COLLECTION}`, { ...VALUES, ...ODD, at_top: 'var(--no-such-variable, tomato)' })).id;
	await openItem(page, COLLECTION, id);

	// A variable with a colour to fall back on is that colour: the fields have been drawn and asked the browser.
	await expect.poll(() => background(fieldOf(page, 'at_top').locator('.cp-open-color'))).toBe('rgb(255, 99, 71)');

	for (const [name, value] of Object.entries(ODD)) {
		await expect(boxOf(page, name), value).toHaveValue(value);
		await expect(fieldOf(page, name).locator('.color-picker'), value).toHaveClass(/cp-empty/);
		await expect(fieldOf(page, name).locator('.cp-open'), value).toHaveClass(/cp-faint/);
		expect(await background(fieldOf(page, name).locator('.cp-open-color')), value).toBe('rgba(0, 0, 0, 0)');
	}

	await open(page, 'plain');
	await expect(hex(page)).toHaveValue('000000');
	await expect(card(page).locator('.cp-old')).toBeDisabled();
	await card(page).locator('.cp-cancel').click();
	await expect(boxOf(page, 'plain')).toHaveValue('inherit');
});

test('the ring of the focus is drawn on the plane, the slider and a swatch, which keep their corners', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await open(page, 'plain');

	const primary = await page.evaluate(() => {
		const probe = document.createElement('span');
		probe.style.color = 'var(--theme--primary)';
		document.querySelector('#dialog-outlet .cp-card')!.appendChild(probe);
		const color = getComputedStyle(probe).color;
		probe.remove();
		return color;
	});

	const drawn = (control: Locator) =>
		control.evaluate((element) => {
			const style = getComputedStyle(element);

			return {
				seen: element.matches(':focus-visible'),
				ring: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`,
				offset: style.outlineOffset,
				corner: style.borderTopLeftRadius,
			};
		});

	// The keys bring the focus, which is what the ring is for. The app gives a `div` which has the focus a dotted
	// line inside it and square corners: the plane and the slider have the ring of a button, outside them, and
	// the corners they have without the focus.
	await expect(plane(page)).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(slider(page)).toBeFocused();

	const corner = (await drawn(plane(page))).corner;
	expect(corner).not.toBe('0px');
	expect(await drawn(slider(page))).toEqual({ seen: true, ring: `solid 2px ${primary}`, offset: '2px', corner });

	await page.keyboard.press('Shift+Tab');
	await expect(plane(page)).toBeFocused();
	expect((await drawn(slider(page))).corner).toBe(corner);
	expect(await drawn(plane(page))).toEqual({ seen: true, ring: `solid 2px ${primary}`, offset: '2px', corner });

	// A swatch is a button, whose ring is the app's, and it stays round under it.
	const dot = card(page).locator('.cp-preset').first();
	await dot.focus();
	expect(await drawn(dot)).toMatchObject({ seen: true, ring: `solid 2px ${primary}`, corner: '50%' });
});

test('under a contrast theme the number which is typed into has its border in the highlight color of the system', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	await openItem(page, COLLECTION, still);
	await open(page, 'plain');

	const highlight = await page.evaluate(() => {
		const probe = document.createElement('span');
		probe.style.color = 'Highlight';
		document.querySelector('#dialog-outlet .cp-card')!.appendChild(probe);
		const color = getComputedStyle(probe).color;
		probe.remove();
		return color;
	});

	const border = (name: string) =>
		card(page)
			.locator(`.cp-scrub[data-field="${name}"]`)
			.evaluate((element) => getComputedStyle(element).borderTopColor);

	expect(await border('red')).not.toBe(highlight);

	await card(page).locator('.cp-scrub[data-field="red"]').click();
	await expect(number(page, 'red')).toBeFocused();
	expect(await border('red')).toBe(highlight);
	expect(await border('green')).not.toBe(highlight);

	// The box of the hex colour says it in the same way.
	await hex(page).focus();
	expect(await hex(page).evaluate((element) => getComputedStyle(element).borderTopColor)).toBe(highlight);
	expect(await border('red')).not.toBe(highlight);
});

test('a color which the browser answers as a mix is read: a variable of the theme which is one, and one which is typed', async ({ page }) => {
	await openItem(page, COLLECTION, still);

	// The accent of the app's primary colour is a mix of two colours.
	const mixed = await page.evaluate(() => {
		const probe = document.body.appendChild(document.createElement('span'));
		probe.style.color = 'var(--theme--primary-accent)';
		const answer = getComputedStyle(probe).color;
		probe.remove();
		return answer;
	});

	expect(mixed).toMatch(/^color\(srgb /);
	await expect(fieldOf(page, 'mixed').locator('.color-picker')).not.toHaveClass(/cp-empty/);
	await expect.poll(() => background(fieldOf(page, 'mixed').locator('.cp-open-color'))).toMatch(/^rgb\(\d+, \d+, \d+\)$/);

	await open(page, 'mixed');
	await expect(hex(page)).not.toHaveValue('000000');
	await expect(card(page).locator('.cp-old')).toBeEnabled();
	await card(page).locator('.cp-cancel').click();
	await expect(boxOf(page, 'mixed')).toHaveValue('var(--theme--primary-accent)');

	// A mix which is typed is stored as the hex colour it comes to; one of a colour of the system is not taken.
	await boxOf(page, 'empty').fill('color-mix(in srgb, red, blue)');
	await boxOf(page, 'empty').press('Tab');
	await expect(boxOf(page, 'empty')).toHaveValue('#800080');

	await boxOf(page, 'empty').fill('color-mix(in srgb, Canvas, blue)');
	await boxOf(page, 'empty').press('Tab');
	await expect(boxOf(page, 'empty')).toHaveValue('#800080');
});

test('a copy which the browser refuses says nothing and breaks nothing', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await open(page, 'plain');

	const button = letter(page, 'hex');

	// Refused, as it is without the permission.
	await page.evaluate(() =>
		Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('refused')) } }),
	);
	await button.click();
	await page.waitForTimeout(300);
	await expect(button).not.toHaveClass(/cp-done/);
	await expect(button.locator('.v-icon i')).toHaveAttribute('data-icon', 'content_copy');

	// Not there at all, as on a page without https.
	await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }));
	await button.click();
	await page.waitForTimeout(300);
	await expect(button).not.toHaveClass(/cp-done/);

	// The picker goes on as before.
	await hex(page).fill('112233');
	await expect(number(page, 'red')).toHaveValue('17');
});

test('Enter with Ctrl or Cmd selects the color, as the button does', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await open(page, 'plain');

	await hex(page).fill('112233');
	await page.keyboard.press('ControlOrMeta+Enter');
	await expect(card(page)).toHaveCount(0);
	await expect(boxOf(page, 'plain')).toHaveValue('#112233');
});

test('a read-only field shows its color and opens nothing', async ({ page }) => {
	await openItem(page, COLLECTION, still);

	await expect(boxOf(page, 'locked')).toHaveValue('#57606A');
	await expect(boxOf(page, 'locked')).toBeDisabled();
	await expect(fieldOf(page, 'locked').locator('.cp-open')).toBeDisabled();
	await expect(fieldOf(page, 'locked').locator('.cp-clear-value')).toHaveCount(0);
	await expect.poll(() => background(fieldOf(page, 'locked').locator('.cp-open-color'))).toBe('rgb(87, 96, 106)');

	await fieldOf(page, 'locked').locator('.cp-palette').click({ force: true });
	await expect(card(page)).toHaveCount(0);
});

test('a value which is a variable of the theme shows the color it stands for, and the picker opens on it', async ({ page }) => {
	await openItem(page, COLLECTION, still);

	const primary = await page.evaluate(() => {
		const probe = document.createElement('span');
		probe.style.color = 'var(--theme--primary)';
		document.querySelector('#main-content')!.appendChild(probe);
		const color = getComputedStyle(probe).color;
		probe.remove();
		return color;
	});

	expect(primary).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
	await expect(boxOf(page, 'themed')).toHaveValue('var(--theme--primary)');
	await expect.poll(() => background(fieldOf(page, 'themed').locator('.cp-open-color'))).toBe(primary);

	await open(page, 'themed');
	await expect.poll(() => background(card(page).locator('.cp-old .cp-solid'))).toBe(primary);

	// Picked without a change, it is stored as the hex colour it stands for.
	const asHex = `#${primary
		.match(/\d+/g)!
		.map((part) => Number(part).toString(16).toUpperCase().padStart(2, '0'))
		.join('')}`;

	await card(page).locator('.cp-select').click();
	await expect(boxOf(page, 'themed')).toHaveValue(asHex);
});

test('a field of the stock Color interface keeps its value and its options when its interface becomes this one', async ({ page, api }) => {
	const id = await fresh(api);

	await api.patch(`/fields/${COLLECTION}/stock`, { meta: { interface: 'color-picker' } });

	try {
		await openItem(page, COLLECTION, id);

		await expect(boxOf(page, 'stock')).toHaveValue('#2DA44E80');
		await open(page, 'stock');
		await expect(number(page, 'alpha')).toHaveValue('50%');

		// Its three presets, after the default colours: the field has no option which turns those off.
		const presets = card(page).locator('.cp-preset');
		await expect(presets).toHaveCount(12);
		expect(await presets.evaluateAll((list) => list.slice(8).map((item) => item.getAttribute('aria-label')))).toEqual(['White', 'Harbor', 'Moss', 'Shade']);

		await presets.nth(9).click();
		await card(page).locator('.cp-select').click();
		await expect(boxOf(page, 'stock')).toHaveValue('#1F6FEB');
	} finally {
		await api.patch(`/fields/${COLLECTION}/stock`, { meta: { interface: 'select-color' } });
	}
});

test('held down, the button of the hex color opens a menu to copy the color in other forms; so do the other button of the mouse and the Down key', async ({
	page,
	context,
}) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await openItem(page, COLLECTION, still);
	await open(page, 'plain');

	const button = letter(page, 'hex');
	const menu = page.locator('#menu-outlet .cp-formats');
	const rows = menu.locator('[role="menuitem"]');
	const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
	const put = (text: string) => page.evaluate((value) => navigator.clipboard.writeText(value), text);

	await expect(button).toHaveAttribute('aria-haspopup', 'menu');
	await expect(button).toHaveAttribute('aria-expanded', 'false');

	const box = (await button.boundingBox())!;
	const middle = [box.x + box.width / 2, box.y + box.height / 2] as const;

	// Held down: the menu, with the colour in three forms. Nothing is copied, neither then nor when the button is
	// let go, and the menu stays.
	await put('before');
	await page.mouse.move(...middle);
	await page.mouse.down();
	await expect(menu).toBeVisible();
	await page.mouse.up();
	await expect(menu).toBeVisible();
	await expect(button).toHaveAttribute('aria-expanded', 'true');
	await expect(menu).toHaveAttribute('aria-label', 'Copy as');
	await expect(rows).toHaveText(['#1F6FEB', 'rgb(31, 111, 235)', 'hsl(216, 84%, 52%)']);
	expect(await clipboard()).toBe('before');

	// The menu is under the button and the hex box and ends where the box ends, so it stays over the card. The app
	// places a menu on whole pixels, and the box may end on a part of one.
	const popper = page.locator('#menu-outlet .v-menu-popper', { has: page.locator('.cp-formats') });
	await expect
		.poll(async () =>
			Math.abs(
				(await popper.boundingBox())!.x +
					(await popper.boundingBox())!.width -
					((await hex(page).boundingBox())!.x + (await hex(page).boundingBox())!.width),
			),
		)
		.toBeLessThan(2);
	expect((await popper.boundingBox())!.y).toBeGreaterThan(box.y + box.height);
	expect((await popper.boundingBox())!.x).toBeGreaterThan((await card(page).boundingBox())!.x);

	// A row copies what it says and closes the menu, and the button says that it is done. The picker stays.
	await rows.nth(1).click();
	await expect(menu).toHaveCount(0);
	await expect.poll(clipboard).toBe('rgb(31, 111, 235)');
	await expect(button).toHaveClass(/cp-done/);
	await expect(button).toHaveAttribute('aria-expanded', 'false');
	await expect(card(page)).toBeVisible();

	// The press may go on from the button to a row: the row under the pointer is marked, and letting go there
	// copies it and closes the menu.
	await put('before');
	await page.mouse.move(...middle);
	await page.mouse.down();
	await expect(menu).toBeVisible();
	await expect.poll(async () => (await rows.nth(2).boundingBox())!.x).toBeGreaterThan(0);

	const second = (await rows.nth(1).boundingBox())!;
	const third = (await rows.nth(2).boundingBox())!;
	await page.mouse.move(second.x + second.width / 2, second.y + second.height / 2, { steps: 6 });
	await expect(rows.nth(1)).toHaveClass(/active/);
	await page.mouse.move(third.x + third.width / 2, third.y + third.height / 2, { steps: 4 });
	await expect(rows.nth(2)).toHaveClass(/active/);
	await expect(rows.nth(1)).not.toHaveClass(/active/);
	expect(await clipboard()).toBe('before');
	await page.mouse.up();
	await expect(menu).toHaveCount(0);
	await expect.poll(clipboard).toBe('hsl(216, 84%, 52%)');
	await expect(button).toHaveClass(/cp-done/);
	await expect(card(page)).toBeVisible();

	// Let go beside the menu and the button, the press closes the menu and copies nothing.
	await put('before');
	await page.mouse.move(...middle);
	await page.mouse.down();
	await expect(menu).toBeVisible();
	const title = (await card(page).locator('.cp-title span').boundingBox())!;
	await page.mouse.move(title.x + 4, title.y + 4, { steps: 6 });
	await page.mouse.up();
	await expect(menu).toHaveCount(0);
	expect(await clipboard()).toBe('before');
	await expect(card(page)).toBeVisible();

	// A press which leaves the button before the time is up opens nothing and copies nothing.
	await put('before');
	await page.mouse.move(...middle);
	await page.mouse.down();
	await page.mouse.move(middle[0], middle[1] + box.height, { steps: 4 });
	await page.waitForTimeout(800);
	await expect(menu).toHaveCount(0);
	await page.mouse.up();
	expect(await clipboard()).toBe('before');

	// The other button of the mouse opens the menu and not the one of the browser. Escape closes the menu only,
	// and so does a click on the button, which copies nothing then.
	await button.click({ button: 'right' });
	await expect(menu).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(menu).toHaveCount(0);
	await expect(card(page)).toBeVisible();

	await button.click({ button: 'right' });
	await expect(menu).toBeVisible();
	await button.click();
	await expect(menu).toHaveCount(0);
	expect(await clipboard()).toBe('before');

	// The Down key opens it with the focus on its first row. The arrow keys, Home and End move among the rows, and
	// Enter copies. The focus is back on the button then, where Enter copies the hex colour as a click does.
	await button.focus();
	await page.keyboard.press('ArrowDown');
	await expect(rows.nth(0)).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(rows.nth(1)).toBeFocused();
	await page.keyboard.press('End');
	await expect(rows.nth(2)).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(rows.nth(0)).toBeFocused();
	await page.keyboard.press('ArrowUp');
	await expect(rows.nth(2)).toBeFocused();
	await page.keyboard.press('Home');
	await expect(rows.nth(0)).toBeFocused();
	await page.keyboard.press('End');
	await page.keyboard.press('Enter');
	await expect(menu).toHaveCount(0);
	await expect.poll(clipboard).toBe('hsl(216, 84%, 52%)');
	await expect(button).toBeFocused();
	await expect(card(page)).toBeVisible();

	await page.keyboard.press('Enter');
	await expect.poll(clipboard).toBe('#1F6FEB');
	await expect(menu).toHaveCount(0);

	// Escape in the menu which the keyboard opened closes that, and the next one the picker.
	await page.keyboard.press('ArrowDown');
	await expect(rows.nth(0)).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(menu).toHaveCount(0);
	await expect(card(page)).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(card(page)).toHaveCount(0);

	// A colour which is not solid is copied with its opacity in every form.
	await open(page, 'clear');
	await letter(page, 'hex').click({ button: 'right' });
	await expect(rows).toHaveText(['#BC4C0099', 'rgba(188, 76, 0, 0.6)', 'hsla(24, 100%, 37%, 0.6)']);
	await rows.nth(2).click();
	await expect.poll(clipboard).toBe('hsla(24, 100%, 37%, 0.6)');
});

test('a field which names colors to compare with shows the contrast of the new color with each of them', async ({ page }) => {
	await openItem(page, COLLECTION, still);

	const line = card(page).locator('.cp-contrast');
	const entry = (color: string) => line.locator(`.cp-versus[data-color="${color}"]`);
	const ratio = (color: string) => entry(color).locator('.cp-ratio');
	const sign = (color: string) => entry(color).locator('.v-icon i');
	const colorOf = (locator: Locator) => locator.evaluate((element) => getComputedStyle(element).color);

	// A field which names none has no such line.
	await open(page, 'plain');
	await expect(line).toHaveCount(0);
	await card(page).locator('.cp-cancel').click();

	await open(page, 'versus');
	// The line has a name for a screen reader and none which is drawn.
	await expect(line).toHaveAttribute('aria-label', 'Contrast');
	await expect(line.locator('.cp-caption')).toHaveCount(0);
	await expect(line).not.toContainText('Contrast');
	await expect(line.locator('.cp-versus')).toHaveCount(2);

	await expect(ratio('#FFFFFF')).toHaveText('5.99:1');
	await expect(entry('#FFFFFF')).toHaveAttribute('data-level', 'aa');
	await expect(sign('#FFFFFF')).toHaveAttribute('data-icon', 'check');
	// Two lines for a tooltip and a screen reader: the ratio and the colour by its name, and what it is enough for.
	await expect(entry('#FFFFFF')).toHaveAttribute('aria-label', '5.99:1 with White\nEnough for text (AA)');

	await expect(ratio('#000000')).toHaveText('3.50:1');
	await expect(entry('#000000')).toHaveAttribute('data-level', 'large');
	await expect(sign('#000000')).toHaveAttribute('data-icon', 'format_size');
	await expect(entry('#000000')).toHaveAttribute('aria-label', '3.50:1 with Black\nEnough for large text only. Click to fix.');

	// Two squares with letters: the new colour on the other one, and the other one on the new colour.
	const halves = entry('#FFFFFF').locator('.cp-pair > span');
	await expect(halves).toHaveText(['Aa', 'Aa']);
	expect(await background(halves.nth(0))).toBe('rgb(255, 255, 255)');
	expect(await colorOf(halves.nth(0))).toBe('rgb(51, 102, 153)');
	expect(await background(halves.nth(1))).toBe('rgb(51, 102, 153)');
	expect(await colorOf(halves.nth(1))).toBe('rgb(255, 255, 255)');

	// A square has a border where its colour is hard to tell from the card, on its three outer sides, and the
	// square beside it has none: here the white one, and neither of the pair with black.
	const edges = (locator: Locator) =>
		locator.evaluate((element) => {
			const style = getComputedStyle(element, '::after');
			return style.content === 'none'
				? null
				: [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth].map((width) => width !== '0px');
		});

	expect(await edges(halves.nth(0))).toEqual([true, false, true, true]);
	expect(await edges(halves.nth(1))).toBeNull();
	expect(await edges(entry('#000000').locator('.cp-pair > span').nth(0))).toBeNull();
	expect(await edges(entry('#000000').locator('.cp-pair > span').nth(1))).toBeNull();

	// The line stands between the numbers and the row of the presets, under a line of its own like the one above
	// that row.
	const [body, row, foot] = [
		(await card(page).locator('.cp-body').boundingBox())!,
		(await line.boundingBox())!,
		(await card(page).locator('.cp-foot').boundingBox())!,
	];
	expect(row.y).toBeGreaterThanOrEqual(body.y + body.height);
	expect(row.y + row.height).toBeLessThanOrEqual(foot.y);

	const rule = (locator: Locator) =>
		locator.evaluate((element) => {
			const style = getComputedStyle(element);
			return `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}`;
		});

	expect(await rule(line)).not.toMatch(/^0px/);
	expect(await rule(line)).toBe(await rule(card(page).locator('.cp-foot')));

	// It follows the colour. A ratio is cut and not rounded: 4.478 is not enough for text, and does not read 4.48.
	const greys: [string, string, string, string][] = [
		['767676', '4.54:1', 'aa', 'check'],
		['777777', '4.47:1', 'large', 'format_size'],
		['595959', '7.00:1', 'aaa', 'done_all'],
		['959595', '2.99:1', 'low', 'close'],
		['FFFFFF', '1.00:1', 'low', 'close'],
	];

	for (const [digits, text, level, icon] of greys) {
		await hex(page).fill(digits);
		await expect(ratio('#FFFFFF'), digits).toHaveText(text);
		await expect(entry('#FFFFFF'), digits).toHaveAttribute('data-level', level);
		await expect(sign('#FFFFFF'), digits).toHaveAttribute('data-icon', icon);
	}

	await expect(ratio('#000000')).toHaveText('21.00:1');
	await expect(entry('#000000')).toHaveAttribute('aria-label', '21.00:1 with Black\nEnough for any text (AAA)');
	await expect(entry('#FFFFFF')).toHaveAttribute('aria-label', '1.00:1 with White\nNot enough for text. Click to fix.');

	// A preset changes it as the box of the hex colour does.
	await card(page).locator('.cp-preset[data-color="#FFC23B"]').click();
	await expect(ratio('#FFFFFF')).toHaveText('1.61:1');
	await expect(ratio('#000000')).toHaveText('13.03:1');
	await card(page).locator('.cp-cancel').click();

	// A colour which is not solid is measured as it shows on the other one, and that is what the square shows.
	await open(page, 'versus_clear');
	await expect(line.locator('.cp-versus')).toHaveCount(3);
	await expect(ratio('#FFFFFF')).toHaveText('2.52:1');
	await expect(ratio('#000000')).toHaveText('2.09:1');
	await expect(ratio('#0B1FA8')).toHaveText('1.37:1');
	expect(await background(entry('#FFFFFF').locator('.cp-pair > span').nth(1))).toBe('rgb(215, 148, 102)');
	expect(await background(entry('#000000').locator('.cp-pair > span').nth(1))).toBe('rgb(113, 46, 0)');

	// Solid, it is measured by itself, and clear it is the other colour and nothing else.
	await letter(page, 'alpha').click();
	await expect(ratio('#FFFFFF')).toHaveText('5.03:1');
	await expect(ratio('#000000')).toHaveText('4.17:1');
	await expect(ratio('#0B1FA8')).toHaveText('2.34:1');

	await hex(page).fill('BC4C0000');
	for (const color of ['#FFFFFF', '#000000', '#0B1FA8']) await expect(ratio(color)).toHaveText('1.00:1');
	await card(page).locator('.cp-cancel').click();

	// Five colours are the most, in one line of five equal parts: the sixth of the field is left out.
	await open(page, 'versus_full');

	const tiles = line.locator('.cp-versus');
	await expect(tiles).toHaveCount(5);
	await expect(entry('#2DA44E')).toHaveCount(0);
	await expect(ratio('#F6F8FA')).toHaveText('5.63:1');
	await expect(entry('#F6F8FA')).toHaveAttribute('aria-label', '5.63:1 with Paper\nEnough for text (AA)');

	/**
	 * Where the parts of every colour are, from left to right: the tile, the squares, the end of the ratio, the sign.
	 * The tile is measured without the room it has around its content, which is for the shade of one that is a button.
	 */
	const places = () =>
		tiles.evaluateAll((list) =>
			list.map((tile) => {
				const at = (selector: string) => tile.querySelector(selector)!.getBoundingClientRect();
				const round = (value: number) => Math.round(value * 10) / 10;
				const room = parseFloat(getComputedStyle(tile).paddingLeft);

				return {
					y: round(tile.getBoundingClientRect().y + room),
					x: round(tile.getBoundingClientRect().x + room),
					width: round(tile.getBoundingClientRect().width - 2 * room),
					pair: round(at('.cp-pair').x),
					ratio: round(at('.cp-ratio').right),
					box: round(at('.cp-ratio').width),
					sign: round(at('.v-icon').x),
					end: round(at('.v-icon').right),
				};
			}),
		);

	const before = await places();
	const whole = (await line.boundingBox())!;

	for (const [index, tile] of before.entries()) {
		expect(tile.y, `tile ${index}`).toBe(before[0]!.y);
		expect(Math.abs(tile.width - before[0]!.width), `tile ${index}`).toBeLessThan(0.5);
		expect(tile.end, `tile ${index}`).toBeLessThanOrEqual(tile.x + tile.width + 0.5);
		if (index > 0) expect(tile.x, `tile ${index}`).toBeGreaterThan(before[index - 1]!.end);
	}

	expect(before[0]!.x).toBeCloseTo(whole.x, 0);
	expect(before[4]!.x + before[4]!.width).toBeCloseTo(whole.x + whole.width, 0);

	// Nothing moves when a ratio gets a digit more or less: on white all of them change, and on black again.
	for (const digits of ['FFFFFF', '000000']) {
		await hex(page).fill(digits);
		await expect(ratio('#000000')).toHaveText(digits === 'FFFFFF' ? '21.00:1' : '1.00:1');
		expect(await places(), digits).toEqual(before);
	}

	// With two colours the parts are as wide, and where the first two of five are.
	await card(page).locator('.cp-cancel').click();
	await open(page, 'versus');
	const two = await places();
	expect(two).toHaveLength(2);
	expect(two.map((tile) => tile.x - two[0]!.x)).toEqual(before.slice(0, 2).map((tile) => tile.x - before[0]!.x));
});

test('a contrast which is not enough for text is a button, which picks the nearest color of the hue which is', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await open(page, 'versus');

	const entry = (color: string) => card(page).locator(`.cp-contrast .cp-versus[data-color="${color}"]`);
	const tag = (locator: Locator) => locator.evaluate((element) => element.tagName);
	const places = (locator: Locator) =>
		locator.evaluate((element) =>
			[element.querySelector('.cp-pair')!, element.querySelector('.cp-ratio')!, element.querySelector('.v-icon')!].map((part) => {
				const { x, y, width, height } = part.getBoundingClientRect();
				return [x, y, width, height].map((value) => Math.round(value * 10) / 10);
			}),
		);

	// Enough for text: a picture with a name. Not enough: a button, which says so in its second line.
	expect(await tag(entry('#FFFFFF'))).toBe('SPAN');
	await expect(entry('#FFFFFF')).toHaveAttribute('role', 'img');
	expect(await tag(entry('#000000'))).toBe('BUTTON');
	await expect(entry('#000000')).toHaveAttribute('type', 'button');
	await expect(entry('#000000')).toHaveAttribute('aria-label', '3.50:1 with Black\nEnough for large text only. Click to fix.');
	expect(await entry('#000000').evaluate((element) => getComputedStyle(element).cursor)).toBe('pointer');

	const before = await places(entry('#000000'));

	// A click makes the colour as much brighter as it takes, and leaves its hue and its saturation.
	await entry('#000000').click();
	await expect(hex(page)).toHaveValue('3C78B4');
	await expect(number(page, 'hue')).toHaveValue('210°');
	await expect(number(page, 'saturation')).toHaveValue('67%');
	await expect(number(page, 'brightness')).toHaveValue('71%');
	await expect(entry('#000000').locator('.cp-ratio')).toHaveText('4.53:1');
	await expect(entry('#000000')).toHaveAttribute('aria-label', '4.53:1 with Black\nEnough for text (AA)');
	await expect(entry('#FFFFFF').locator('.cp-ratio')).toHaveText('4.62:1');

	// It is a button no more, and nothing in it has moved.
	expect(await tag(entry('#000000'))).toBe('SPAN');
	expect(await places(entry('#000000'))).toEqual(before);

	// With the keyboard: the focus stays on what the button has become, which says the new contrast.
	await card(page).locator('.cp-old').click();
	await expect(hex(page)).toHaveValue('336699');
	await entry('#000000').focus();
	await page.keyboard.press('Enter');
	await expect(hex(page)).toHaveValue('3C78B4');
	await expect(entry('#000000')).toBeFocused();
	expect(await tag(entry('#000000'))).toBe('SPAN');

	// A colour too pale for white is made darker, as far as it takes.
	await hex(page).fill('FFC23B');
	await expect(entry('#FFFFFF').locator('.cp-ratio')).toHaveText('1.61:1');
	await entry('#FFFFFF').click();
	await expect(hex(page)).toHaveValue('947122');
	await expect(entry('#FFFFFF').locator('.cp-ratio')).toHaveText('4.52:1');
	await card(page).locator('.cp-cancel').click();

	// A colour which is not solid keeps its opacity, and is measured over the other one.
	await open(page, 'versus_clear');
	await expect(entry('#FFFFFF').locator('.cp-ratio')).toHaveText('2.52:1');
	await entry('#FFFFFF').click();
	await expect(hex(page)).toHaveValue('36160099');
	await expect(number(page, 'alpha')).toHaveValue('60%');
	await expect(entry('#FFFFFF').locator('.cp-ratio')).toHaveText('4.50:1');

	// So faint that neither black nor white would be enough, there is nothing to press.
	await number(page, 'alpha').focus();
	await page.keyboard.type('10');
	await expect(hex(page)).toHaveValue('3616001A');
	for (const color of ['#FFFFFF', '#000000', '#0B1FA8']) {
		expect(await tag(entry(color)), color).toBe('SPAN');
		await expect(entry(color), color).toHaveAttribute('aria-label', /\nNot enough for text$/);
	}
});

test('the colors to compare with are a list in the options form, like the presets, of five at most', async ({ page, api }) => {
	const dialogs = page.locator('#dialog-outlet');
	const contrast = dialogs.locator('.field[data-field="contrast"]');

	await page.goto(`/admin/settings/data-model/${COLLECTION}/versus_form`);
	await dialogs.getByText('Interface', { exact: true }).first().click();

	// A colour is added with a name, and with the picker or its box, as a preset is.
	await contrast.locator('.actions button').click();

	const item = dialogs.locator('.v-drawer').last();
	await item.locator('.field[data-field="name"] input').fill('Ink');
	await expect(item.locator('.field[data-field="color"] .color-picker')).toBeVisible();
	await item.locator('.field[data-field="color"] .color-picker input').fill('#0b1fa8');
	await item.locator('header button').last().click();

	await expect(contrast.locator('.v-list-item')).toHaveCount(1);
	await expect(contrast.locator('.v-list-item')).toContainText('Ink');

	await dialogs.locator('.v-drawer').last().locator('header button').last().click();
	await expect.poll(async () => (await api.get(`/fields/${COLLECTION}/versus_form`)).meta.options).toEqual({ contrast: [{ name: 'Ink', color: '#0B1FA8' }] });

	await openItem(page, COLLECTION, still);
	await open(page, 'versus_form');

	const entries = card(page).locator('.cp-contrast .cp-versus');
	await expect(entries).toHaveCount(1);
	await expect(entries).toHaveAttribute('data-color', '#0B1FA8');
	await expect(entries).toHaveAttribute('aria-label', '1.97:1 with Ink\nNot enough for text. Click to fix.');
	await expect(entries.locator('.cp-ratio')).toHaveText('1.97:1');
	await card(page).locator('.cp-cancel').click();

	// A list with five colours has no button for one more.
	await api.patch(`/fields/${COLLECTION}/versus_form`, { meta: { options: { contrast: VERSUS.slice(0, 4) } } });
	await page.goto(`/admin/settings/data-model/${COLLECTION}/versus_form`);
	await dialogs.getByText('Interface', { exact: true }).first().click();
	await expect(contrast.locator('.v-list-item')).toHaveCount(4);
	await expect(contrast.locator('.actions button')).toBeVisible();

	await api.patch(`/fields/${COLLECTION}/versus_form`, { meta: { options: { contrast: VERSUS.slice(0, 5) } } });
	await page.goto(`/admin/settings/data-model/${COLLECTION}/versus_form`);
	await dialogs.getByText('Interface', { exact: true }).first().click();
	await expect(contrast.locator('.v-list-item')).toHaveCount(5);
	await expect(contrast.locator('.actions button')).toHaveCount(0);
});

/** The colours the picker shows the contrast with, each by its name and its colour. */
const compared = (page: Page) =>
	card(page)
		.locator('.cp-contrast .cp-versus')
		.evaluateAll((entries) =>
			entries.map((entry) => [entry.getAttribute('aria-label')!.split('\n')[0]!.split(' with ')[1], entry.getAttribute('data-color')]),
		);

test('a color to compare with can be the color of another field of the item, as the form has it', async ({ page }) => {
	await openItem(page, COLLECTION, still);
	await open(page, 'versus_field');

	// The colour of the other field, without its opacity. A field without a colour, and the field of the picker
	// itself, leave the entry the colour it has of its own.
	await expect
		.poll(() => compared(page))
		.toEqual([
			['Ground', '#102030'],
			['Trim', '#D0D7DE'],
			['Self', '#000000'],
			['Default', '#F6F8FA'],
			['Clear', '#BC4C00'],
		]);

	const ground = card(page).locator('.cp-versus[data-color="#102030"]');
	await expect(ground).toHaveAttribute('aria-label', '2.75:1 with Ground\nNot enough for text. Click to fix.');
	await expect.poll(() => background(ground.locator('.cp-pair > span').first())).toBe('rgb(16, 32, 48)');
	await card(page).locator('.cp-cancel').click();

	// What is changed in the form counts before it is saved. These fields store what is typed as a hex colour.
	await boxOf(page, 'ground').fill('#ffffff');
	await boxOf(page, 'empty').fill('rgb(45, 164, 78)');
	await open(page, 'versus_field');
	await expect
		.poll(async () => (await compared(page)).slice(0, 2))
		.toEqual([
			['Ground', '#FFFFFF'],
			['Trim', '#2DA44E'],
		]);
	await card(page).locator('.cp-cancel').click();

	// A field which is emptied has no colour: its entry is gone, since it has none of its own.
	await fieldOf(page, 'ground').locator('.cp-clear-value').click();
	await open(page, 'versus_field');
	await expect.poll(async () => (await compared(page)).map(([name]) => name)).toEqual(['Trim', 'Self', 'Default', 'Clear']);
	await card(page).locator('.cp-cancel').click();
});

test('in a new item a field which was never set is compared with by its default value', async ({ page }) => {
	await page.goto(`/admin/content/${COLLECTION}/+`);
	await page.locator('main .v-form .field').first().waitFor();
	await open(page, 'versus_field');

	await expect
		.poll(() => compared(page))
		.toEqual([
			['Trim', '#D0D7DE'],
			['Self', '#000000'],
			['Default', '#F6F8FA'],
		]);
});

test('the options form offers the fields of the collection for a color to compare with', async ({ page, api }) => {
	const dialogs = page.locator('#dialog-outlet');
	const contrast = dialogs.locator('.field[data-field="contrast"]');

	await page.goto(`/admin/settings/data-model/${COLLECTION}/versus_pick`);
	await dialogs.getByText('Interface', { exact: true }).first().click();
	await expect(contrast).toContainText('each a fixed one or the color of another field');
	await contrast.locator('.actions button').click();

	// Under the name and the colour is the app's select of a field, which can be left empty.
	const item = dialogs.locator('.v-drawer').last();
	const pick = item.locator('.field[data-field="field"]');

	await item.locator('.field[data-field="name"] input').fill('Ground');
	await expect(pick).toContainText('Field');
	await expect(pick).toContainText('Compares with the color this field of the item holds');

	await pick.locator('.v-select').click();
	await page.locator('#menu-outlet .v-menu-popper').last().getByText('Ground', { exact: true }).click();
	await expect(pick.locator('.v-select input')).toHaveValue('Ground');
	await item.locator('header button').last().click();

	// The entry is called by its name alone: it has no colour to write.
	await expect(contrast.locator('.v-list-item')).toHaveCount(1);
	await expect(contrast.locator('.v-list-item')).toHaveText('Ground');

	await dialogs.locator('.v-drawer').last().locator('header button').last().click();
	await expect
		.poll(async () => (await api.get(`/fields/${COLLECTION}/versus_pick`)).meta.options)
		.toEqual({ contrast: [{ name: 'Ground', field: 'ground' }] });

	await openItem(page, COLLECTION, still);
	await open(page, 'versus_pick');
	await expect.poll(() => compared(page)).toEqual([['Ground', '#102030']]);
});

test('the options form in Data Model offers every option, with the default colors beside the recent ones', async ({ page }) => {
	await page.goto(`/admin/settings/data-model/${COLLECTION}/plain`);

	const drawer = page.locator('.v-drawer');
	await drawer.getByText('Interface', { exact: true }).first().click();

	await expect(drawer.locator('.field[data-field="opacity"]')).toBeVisible();
	await expect(drawer.locator('.field[data-field="slider"]')).toContainText('Slider');
	await expect(drawer.locator('.field[data-field="slider"]')).toContainText('What the slider holds when the picker opens');
	await expect(drawer.locator('.field[data-field="presets"]')).toBeVisible();

	await expect(drawer.locator('.field[data-field="input"]')).toContainText('Input Method');
	await expect(drawer.locator('.field[data-field="input"]')).toContainText('How a number is dragged');

	const menu = page.locator('#menu-outlet .v-menu-popper').last();

	await drawer.locator('.field[data-field="slider"] .v-select').click();
	for (const name of ['Hue', 'Saturation', 'Brightness', 'Red', 'Green', 'Blue']) await expect(menu.getByText(name, { exact: true })).toBeVisible();
	await page.keyboard.press('Escape');

	await drawer.locator('.field[data-field="input"] .v-select').click();
	for (const name of ['Drag', 'Relative', 'Position']) await expect(menu.getByText(name, { exact: true })).toBeVisible();
	await page.keyboard.press('Escape');

	await expect(drawer.locator('.field[data-field="recent"]')).toContainText('Recent Colors');
	await expect(drawer.locator('.field[data-field="recent"]')).toContainText('How many of the colors picked last');

	// A whole number from none to two lines of them, and none unless it is set.
	const count = drawer.locator('.field[data-field="recent"] input');
	await expect(count).toHaveValue('0');
	await expect(count).toHaveAttribute('type', 'number');
	await expect(count).toHaveAttribute('min', '0');
	await expect(count).toHaveAttribute('max', '28');

	// The default colours are on, and stand beside the recent ones.
	const defaults = drawer.locator('.field[data-field="defaults"]');
	await expect(defaults).toContainText('Default Colors');
	await expect(defaults).toContainText('Offers the nine colors of the stock Color interface');
	await expect(defaults.locator('[role="checkbox"]')).toHaveAttribute('aria-pressed', 'true');

	const [left, right] = [(await drawer.locator('.field[data-field="recent"]').boundingBox())!, (await defaults.boundingBox())!];
	expect(right.y).toBeCloseTo(left.y, 0);
	expect(right.x).toBeGreaterThan(left.x + left.width - 1);

	await expect(drawer.locator('.field[data-field="presets"]')).toContainText('Colors of the field');
	await expect(drawer.locator('.field[data-field="presets"] .v-list-item')).toHaveCount(0);

	// The colours for the contrast: a list like the presets, empty, with a button to add one.
	const contrast = drawer.locator('.field[data-field="contrast"]');
	await expect(contrast).toContainText('Contrast Colors');
	await expect(contrast).toContainText('Up to five colors');
	await expect(contrast.locator('.v-list-item')).toHaveCount(0);
	await expect(contrast.locator('.actions button')).toHaveText('Add new color...');

	await expect(drawer.locator('.field[data-field="placement"]')).toContainText('Placement');
	await expect(drawer.locator('.field[data-field="placement"]')).toContainText('Where the picker opens');
	await expect(drawer.locator('.field[data-field="placement"] .v-select input')).toHaveValue('Automatic');

	await drawer.locator('.field[data-field="placement"] .v-select').click();
	for (const name of ['Automatic', 'Top', 'Bottom', 'Start', 'End', 'Center']) await expect(menu.getByText(name, { exact: true })).toBeVisible();
	await page.keyboard.press('Escape');
});

test('the default colors are turned off in the options form, and the presets of a field come after them', async ({ page, api }) => {
	const id = await fresh(api);
	const dialogs = page.locator('#dialog-outlet');
	const toggle = dialogs.locator('.field[data-field="defaults"] [role="checkbox"]');
	const presets = card(page).locator('.cp-preset');
	const names = () => presets.evaluateAll((list) => list.map((item) => item.getAttribute('aria-label')));

	await openItem(page, COLLECTION, id);
	await open(page, 'switched');
	await expect(presets).toHaveCount(9);
	await card(page).locator('.cp-cancel').click();

	// Turned off in the form: that is all which is stored, and the picker offers none.
	await page.goto(`/admin/settings/data-model/${COLLECTION}/switched`);
	await dialogs.getByText('Interface', { exact: true }).first().click();
	await expect(toggle).toHaveAttribute('aria-pressed', 'true');
	await toggle.click();
	await expect(toggle).toHaveAttribute('aria-pressed', 'false');

	await dialogs.locator('.v-drawer').last().locator('header button').last().click();
	await expect.poll(async () => (await api.get(`/fields/${COLLECTION}/switched`)).meta.options).toEqual({ defaults: false });

	await openItem(page, COLLECTION, id);
	await open(page, 'switched');
	await expect(card(page).locator('.cp-presets')).toHaveCount(0);
	await card(page).locator('.cp-cancel').click();

	// Opened again, the form shows it off.
	await page.goto(`/admin/settings/data-model/${COLLECTION}/switched`);
	await dialogs.getByText('Interface', { exact: true }).first().click();
	await expect(toggle).toHaveAttribute('aria-pressed', 'false');

	// With presets of its own, and without the default colours, a field offers only those.
	const own = [
		{ name: 'Harbor', color: '#1F6FEB' },
		{ name: 'Paper', color: '#FFFFFF' },
	];

	await api.patch(`/fields/${COLLECTION}/switched`, { meta: { options: { defaults: false, presets: own } } });
	await openItem(page, COLLECTION, id);
	await open(page, 'switched');
	expect(await names()).toEqual(['Harbor', 'Paper']);
	await card(page).locator('.cp-cancel').click();

	// With the default colours they come after them. White is one of both: it is offered once, as the field's own.
	await api.patch(`/fields/${COLLECTION}/switched`, { meta: { options: { defaults: true, presets: own } } });
	await openItem(page, COLLECTION, id);
	await open(page, 'switched');
	expect(await names()).toEqual(['Purple', 'Blue', 'Green', 'Yellow', 'Orange', 'Red', 'Black', 'Gray', 'Harbor', 'Paper']);
});

test('two clicks on a preset or on a recent color select it, as the button of the dialog does', async ({ page, api }) => {
	const id = await fresh(api);
	await openItem(page, COLLECTION, id);

	await open(page, 'recall');
	await card(page).locator('.cp-preset[data-color="#2ECDA7"]').dblclick();
	await expect(card(page)).toHaveCount(0);
	await expect(boxOf(page, 'recall')).toHaveValue('#2ECDA7');

	// It was selected like any colour, so it is one of the recent ones. Two clicks on it there do the same.
	await open(page, 'recall_bare');
	await expect(card(page).locator('.cp-recent')).toHaveCount(1);
	await expect(card(page).locator('.cp-recent')).toHaveAttribute('data-color', '#2ECDA7');
	await card(page).locator('.cp-recent').dblclick();
	await expect(card(page)).toHaveCount(0);
	await expect(boxOf(page, 'recall_bare')).toHaveValue('#2ECDA7');

	// One click only picks: the dialog stays, and the field has what it had.
	await open(page, 'recall');
	await card(page).locator('.cp-preset[data-color="#6644FF"]').click();
	await expect(hex(page)).toHaveValue('6644FF');
	await expect(card(page)).toBeVisible();
	await expect(boxOf(page, 'recall')).toHaveValue('#2ECDA7');
	await card(page).locator('.cp-cancel').click();

	await save(page);
	await expect.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).recall).toBe('#2ECDA7');
	expect((await api.get(`/items/${COLLECTION}/${id}`)).recall_bare).toBe('#2ECDA7');
});

test("a text is the project's translation, else the app's own text in the language of the user, else English", async ({ browser, api }) => {
	const WHO = { email: 'translator@example.com', password: 'sandbox-translator' };
	const LANGUAGE = 'de-DE';

	// What a project writes in Settings, Translations. "Cancel" is a text the app has too: the project's wins.
	const OWN: Record<string, string> = {
		'color-picker.title': 'Farbe aussuchen',
		'color-picker.select': 'Übernehmen',
		'color-picker.cancel': 'Verwerfen',
		'color-picker.new': 'Neu',
		'color-picker.hue': 'Farbton',
		'color-picker.on_slider': 'Regler: {name}',
		'color-picker.plane_hue': 'Sättigung und Helligkeit',
		'color-picker.recent_label': '{color} von vorhin',
		'color-picker.slider': 'Regler',
		'color-picker.slider_note': 'Was der Regler beim Öffnen hält.',
		'color-picker.default_colors': 'Standardfarben',
		'color-picker.contrast': 'Kontrast',
		'color-picker.contrast_with': '{ratio} zu {name}',
		'color-picker.contrast_aa': 'Genug für Text (AA)',
		'color-picker.contrast_colors': 'Kontrastfarben',
		'color-picker.copy_as': 'Kopieren als',
	};

	const clean = async () => {
		for (const user of await api.get<{ id: string }[]>(`/users?filter[email][_eq]=${WHO.email}&fields=id`)) await api.delete(`/users/${user.id}`);
		for (const entry of await api.get<{ id: string }[]>('/translations?filter[key][_starts_with]=color-picker.&fields=id&limit=-1')) {
			await api.delete(`/translations/${entry.id}`);
		}
	};

	await clean();

	const context = await browser.newContext({ baseURL: BASE_URL });

	try {
		// Somebody who reads the app in German, so no other test reads these translations.
		const { role } = await api.get<{ role: string }>('/users/me?fields=role');
		await api.post('/users', { ...WHO, role, language: LANGUAGE });
		await api.post(
			'/translations',
			Object.entries(OWN).map(([key, value]) => ({ key, value, language: LANGUAGE })),
		);

		await context.addCookies([{ name: 'license-banner-dismissed', value: 'true', url: BASE_URL }]);
		expect((await context.request.post('/auth/login', { data: { ...WHO, mode: 'session' } })).ok()).toBe(true);

		const german = await context.newPage();
		const quiet = watched(german);

		// A colour picked here is one of the recent ones of this browser.
		await german.addInitScript(() => localStorage.setItem('directus-extension-color-picker:recent', '["#445566"]'));

		await openItem(german, COLLECTION, still);
		await expect(german.locator('html')).toHaveAttribute('lang', LANGUAGE);

		// The field: the placeholder is the app's own text, in German, and the name of the button is English.
		await expect(boxOf(german, 'empty')).toHaveAttribute('placeholder', 'Farbe wählen...');
		await expect(fieldOf(german, 'recall').locator('.cp-open')).toHaveAttribute('aria-label', 'Open the color picker');

		await open(german, 'recall');

		// The project's: the title, the buttons, a caption, a name, and texts with a value in them.
		await expect(card(german).locator('.cp-title span')).toHaveText('Farbe aussuchen');
		await expect(card(german).locator('.cp-select')).toHaveText('Übernehmen');
		await expect(card(german).locator('.cp-cancel')).toHaveText('Verwerfen');
		await expect(card(german).locator('.cp-close')).toHaveAttribute('aria-label', 'Verwerfen');
		await expect(card(german).locator('.cp-caption').first()).toHaveText('Neu');
		await expect(number(german, 'hue')).toHaveAttribute('aria-label', 'Farbton');
		await expect(letter(german, 'hue')).toHaveAttribute('aria-label', 'Regler: Farbton');
		await expect(plane(german)).toHaveAttribute('aria-label', 'Sättigung und Helligkeit');
		await expect(slider(german)).toHaveAttribute('aria-label', 'Farbton');
		await expect(card(german).locator('.cp-recent')).toHaveAttribute('aria-label', '#445566 von vorhin');

		// The app's, where the project has none: the names of red, green, blue and the opacity, also inside a
		// text of the project; the row of the presets and its colours.
		await expect(number(german, 'red')).toHaveAttribute('aria-label', 'Rot');
		await expect(letter(german, 'red')).toHaveAttribute('aria-label', 'Regler: Rot');
		await expect(letter(german, 'green')).toHaveAttribute('aria-label', 'Regler: Grün');
		await expect(card(german).locator('.cp-preset').first()).toHaveAttribute('aria-label', 'Lila');

		// English, where neither has one.
		await expect(card(german).locator('.cp-caption').last()).toHaveText('Old');
		await expect(number(german, 'saturation')).toHaveAttribute('aria-label', 'Saturation');
		await expect(letter(german, 'saturation')).toHaveAttribute('aria-label', 'Regler: Saturation');
		await expect(card(german).locator('.cp-hex')).toHaveAttribute('aria-label', 'Hex color');
		await expect(card(german).locator('.cp-presets')).toHaveAttribute('aria-label', 'Preset and recent colors');

		// A plane of a mode the project has no text for.
		await letter(german, 'red').click();
		await expect(plane(german)).toHaveAttribute('aria-label', 'Blue and green');
		await expect(slider(german)).toHaveAttribute('aria-label', 'Rot');

		await card(german).locator('.cp-cancel').click();
		await expect(card(german)).toHaveCount(0);

		await open(german, 'clear');
		await expect(number(german, 'alpha')).toHaveAttribute('aria-label', 'Deckkraft');
		await card(german).locator('.cp-cancel').click();

		// The contrast: the project's texts, one with its two values, and English for a level the project has none for.
		await open(german, 'versus');
		await expect(card(german).locator('.cp-contrast')).toHaveAttribute('aria-label', 'Kontrast');
		await expect(card(german).locator('.cp-versus[data-color="#FFFFFF"]')).toHaveAttribute('aria-label', '5.99:1 zu White\nGenug für Text (AA)');
		await expect(card(german).locator('.cp-versus[data-color="#000000"]')).toHaveAttribute(
			'aria-label',
			'3.50:1 zu Black\nEnough for large text only. Click to fix.',
		);

		// The menu of the copy button.
		await letter(german, 'hex').click({ button: 'right' });
		await expect(german.locator('#menu-outlet .cp-formats')).toHaveAttribute('aria-label', 'Kopieren als');
		await german.keyboard.press('Escape');
		await expect(german.locator('#menu-outlet .cp-formats')).toHaveCount(0);
		await card(german).locator('.cp-cancel').click();

		// The options form, which the app draws: the project's texts, the app's, and English.
		await german.goto(`/admin/settings/data-model/${COLLECTION}/recall`);

		const drawer = german.locator('.v-drawer');
		await drawer.getByText('Benutzeroberfläche', { exact: true }).first().click();

		await expect(drawer.locator('.field[data-field="slider"]')).toContainText('Regler');
		await expect(drawer.locator('.field[data-field="slider"]')).toContainText('Was der Regler beim Öffnen hält.');
		await expect(drawer.locator('.field[data-field="slider"] .v-select input')).toHaveValue('Farbton');
		await expect(drawer.locator('.field[data-field="defaults"]')).toContainText('Standardfarben');
		await expect(drawer.locator('.field[data-field="defaults"]')).toContainText('Offers the nine colors of the stock Color interface');
		await expect(drawer.locator('.field[data-field="opacity"]')).toContainText('Deckkraft');
		await expect(drawer.locator('.field[data-field="input"]')).toContainText('Input Method');
		await expect(drawer.locator('.field[data-field="contrast"]')).toContainText('Kontrastfarben');
		await expect(drawer.locator('.field[data-field="contrast"]')).toContainText('Up to five colors');

		await drawer.locator('.field[data-field="slider"] .v-select').click();
		const menu = german.locator('#menu-outlet .v-menu-popper').last();
		for (const name of ['Farbton', 'Saturation', 'Brightness', 'Rot', 'Grün', 'Blau']) await expect(menu.getByText(name, { exact: true })).toBeVisible();
		await german.keyboard.press('Escape');

		quiet();
	} finally {
		await context.close();
		await clean();
	}
});

test('for a user who reads from right to left the picker opens on the other side, and the arrow keys follow the swatches', async ({ browser, api }) => {
	const WHO = { email: 'right-to-left@example.com', password: 'sandbox-right-to-left' };

	const clean = async () => {
		for (const user of await api.get<{ id: string }[]>(`/users?filter[email][_eq]=${WHO.email}&fields=id`)) await api.delete(`/users/${user.id}`);
	};

	await clean();

	// A window wide enough for the picker to stand beside a field which is half as wide as the form.
	const context = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 1800, height: 1000 } });

	try {
		const { role } = await api.get<{ role: string }>('/users/me?fields=role');
		await api.post('/users', { ...WHO, role, language: 'ar-SA' });

		await context.addCookies([{ name: 'license-banner-dismissed', value: 'true', url: BASE_URL }]);
		expect((await context.request.post('/auth/login', { data: { ...WHO, mode: 'session' } })).ok()).toBe(true);

		const arabic = await context.newPage();
		const quiet = watched(arabic);

		await openItem(arabic, COLLECTION, still);
		await expect(arabic.locator('html')).toHaveAttribute('dir', 'rtl');

		// The end of a line is its left: the picker of a field which wants it there stands to the left of the field.
		await open(arabic, 'at_end');
		await expect(card(arabic)).toHaveAttribute('data-side', 'left');

		const [box, beside] = [(await fieldOf(arabic, 'at_end').locator('.color-picker').boundingBox())!, (await card(arabic).boundingBox())!];
		expect(beside.x + beside.width).toBeLessThanOrEqual(box.x);
		await card(arabic).locator('.cp-cancel').click();
		await expect(card(arabic)).toHaveCount(0);

		// The swatches run from right to left, and so do the arrow keys.
		await open(arabic, 'crowd');

		const dots = card(arabic).locator('.cp-dot');
		const [first, second] = [(await dots.nth(0).boundingBox())!, (await dots.nth(1).boundingBox())!];
		expect(second.x).toBeLessThan(first.x);

		await dots.nth(0).focus();
		await arabic.keyboard.press('ArrowLeft');
		await expect(dots.nth(1)).toBeFocused();
		await arabic.keyboard.press('ArrowRight');
		await expect(dots.nth(0)).toBeFocused();

		// The numbers and the hex colour read from left to right in every language.
		expect(await hex(arabic).evaluate((element) => getComputedStyle(element).direction)).toBe('ltr');
		await expect(number(arabic, 'red')).toHaveValue('51');

		quiet();
	} finally {
		await context.close();
		await clean();
	}
});

test('the comparison of a revision shows the old and the new color, and neither can be changed', async ({ page, api }) => {
	const id = (await api.post(`/items/${COLLECTION}`, { ...VALUES, plain: '#112233' })).id;
	await api.patch(`/items/${COLLECTION}/${id}`, { plain: '#445566' });

	await openItem(page, COLLECTION, id);
	await page.getByText('Revisions', { exact: true }).first().click();
	await page.locator('.revision-item').last().click();

	// Both sides of the comparison draw the field, with its colour, and take no change.
	const sides = page.locator('#dialog-outlet .field[data-field="plain"] .color-picker');
	await expect(sides).toHaveCount(2);
	await expect.poll(() => sides.evaluateAll((list) => list.map((side) => side.querySelector('input')!.value).sort())).toEqual(['#112233', '#445566']);

	for (const side of await sides.all()) {
		await expect(side.locator('input')).toBeDisabled();
		await expect(side.locator('.cp-open')).toBeDisabled();
		await expect(side.locator('.cp-clear-value')).toHaveCount(0);
		await expect.poll(() => background(side.locator('.cp-open-color'))).toMatch(/^rgb\((17, 34, 51|68, 85, 102)\)$/);

		await side.locator('.cp-palette').click({ force: true });
		await expect(card(page)).toHaveCount(0);
	}
});
