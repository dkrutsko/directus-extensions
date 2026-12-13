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
	emptied: '#336699',
	crowd: '#336699',
	at_top: '#336699',
	at_bottom: '#336699',
	at_start: '#336699',
	at_end: '#336699',
	middle: '#336699',
	locked: '#57606A',
	themed: 'var(--theme--primary)',
	empty: null,
	stock: '#2DA44E80',
};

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
			field('clear', { options: { opacity: true, presets: PRESETS } }),
			field('by_red', { options: { mode: 'red' } }),
			field('by_lock', { options: { input: 'relative' } }),
			field('by_place', { options: { input: 'position' } }),
			// An empty list is no preset at all; a field whose presets were never set has the default ones.
			field('bare', { options: { presets: [] } }),
			// Its presets are removed in the options form by a test.
			field('emptied'),
			// More presets than one line beside the buttons holds.
			field('crowd', {
				options: {
					presets: Array.from({ length: 20 }, (_, index) => ({
						name: `Shade ${index + 1}`,
						color: `#${(index * 12).toString(16).padStart(2, '0')}6699`,
					})),
				},
			}),
			// Where the picker opens. The two beside the field are half as wide as the form, so there is room beside them.
			field('at_top', { options: { placement: 'top' } }),
			field('at_bottom', { options: { placement: 'bottom' } }),
			field('at_start', { width: 'half', options: { placement: 'start' } }),
			field('at_end', { width: 'half', options: { placement: 'end' } }),
			field('middle', { options: { placement: 'center' } }),
			field('locked', { readonly: true }),
			field('themed'),
			field('empty'),
			// A field as the stock Color interface leaves it: its options are ours too.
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

test('a field whose presets were never set offers the ones of the stock Color interface, and an empty list none', async ({ page }) => {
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

	await card(page).locator('.cp-cancel').click();
	await expect(card(page)).toHaveCount(0);

	// Without presets the buttons stand alone, and no line is drawn above them.
	await open(page, 'bare');
	await expect(card(page).locator('.cp-foot')).toHaveCSS('border-top-width', '0px');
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

	/** Scrolls a field to the top, the middle or the bottom of the form, and opens its picker. */
	const openAt = async (name: string, block: 'start' | 'center' | 'end') => {
		await fieldOf(page, name).evaluate((element, where) => element.scrollIntoView({ block: where }), block);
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

	// The window gets too low for the picker above or below the field, or beside it: the middle. And back.
	await page.setViewportSize({ width: 1440, height: 430 });
	await expect(card(page)).toHaveAttribute('data-side', 'center');
	box = await rectOf(card(page));
	near(box.x + box.width / 2, 1440 / 2);
	near(box.y + box.height / 2, 430 / 2);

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
	await expect(card(page).locator('.cp-compare')).not.toHaveClass(/cp-faint/);

	// In the picker: the colour of the card itself, whatever the theme makes it, is as faint as a colour gets.
	const ground = await card(page).evaluate((element) => getComputedStyle(element).backgroundColor);
	const [r, g, b] = ground.match(/\d+/g)!.map(Number) as [number, number, number];

	await hex(page).fill([r, g, b].map((part) => part.toString(16).padStart(2, '0')).join(''));
	await expect(card(page).locator('.cp-compare')).toHaveClass(/cp-faint/);

	// The opposite of it is not.
	await hex(page).fill([r, g, b].map((part) => (255 - part).toString(16).padStart(2, '0')).join(''));
	await expect(card(page).locator('.cp-compare')).not.toHaveClass(/cp-faint/);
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
		await expect(card(page).locator('.cp-preset')).toHaveCount(3);
		await card(page).locator('.cp-preset').nth(0).click();
		await card(page).locator('.cp-select').click();
		await expect(boxOf(page, 'stock')).toHaveValue('#1F6FEB');
	} finally {
		await api.patch(`/fields/${COLLECTION}/stock`, { meta: { interface: 'select-color' } });
	}
});

test('the options form in Data Model offers the opacity, the slider, the input method, the placement and the presets', async ({ page }) => {
	await page.goto(`/admin/settings/data-model/${COLLECTION}/plain`);

	const drawer = page.locator('.v-drawer');
	await drawer.getByText('Interface', { exact: true }).first().click();

	await expect(drawer.locator('.field[data-field="opacity"]')).toBeVisible();
	await expect(drawer.locator('.field[data-field="mode"]')).toContainText('Slider');
	await expect(drawer.locator('.field[data-field="mode"]')).toContainText('What the slider holds when the picker opens');
	await expect(drawer.locator('.field[data-field="presets"]')).toBeVisible();

	await expect(drawer.locator('.field[data-field="input"]')).toContainText('Input Method');
	await expect(drawer.locator('.field[data-field="input"]')).toContainText('How a number is dragged');

	const menu = page.locator('#menu-outlet .v-menu-popper').last();

	await drawer.locator('.field[data-field="mode"] .v-select').click();
	for (const name of ['Hue', 'Saturation', 'Brightness', 'Red', 'Green', 'Blue']) await expect(menu.getByText(name, { exact: true })).toBeVisible();
	await page.keyboard.press('Escape');

	await drawer.locator('.field[data-field="input"] .v-select').click();
	for (const name of ['Drag', 'Relative', 'Position']) await expect(menu.getByText(name, { exact: true })).toBeVisible();
	await page.keyboard.press('Escape');

	await expect(drawer.locator('.field[data-field="placement"]')).toContainText('Placement');
	await expect(drawer.locator('.field[data-field="placement"]')).toContainText('Where the picker opens');
	await expect(drawer.locator('.field[data-field="placement"] .v-select input')).toHaveValue('Automatic');

	await drawer.locator('.field[data-field="placement"] .v-select').click();
	for (const name of ['Automatic', 'Top', 'Bottom', 'Start', 'End', 'Center']) await expect(menu.getByText(name, { exact: true })).toBeVisible();
	await page.keyboard.press('Escape');
});

test('the default presets are in the list of the options form, where they are removed for good', async ({ page, api }) => {
	const id = await fresh(api);
	const dialogs = page.locator('#dialog-outlet');
	const rows = dialogs.locator('.field[data-field="presets"] .v-list-item');

	await page.goto(`/admin/settings/data-model/${COLLECTION}/emptied`);
	await dialogs.getByText('Interface', { exact: true }).first().click();

	// Never set: the nine colours of the stock interface, named in the user's language.
	await expect(rows).toHaveCount(9);
	await expect(rows.nth(0)).toContainText('Purple - #6644FF');
	await expect(rows.nth(8)).toContainText('White - #FFFFFF');

	// One removed, which the app asks to confirm: the other eight are the field's own.
	await rows.nth(0).locator('[data-icon="delete"]').click();
	await dialogs.getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(rows).toHaveCount(8);

	await dialogs.locator('.v-drawer').last().locator('header button').last().click();
	await expect.poll(async () => (await api.get(`/fields/${COLLECTION}/emptied`)).meta.options?.presets?.length).toBe(8);

	await openItem(page, COLLECTION, id);
	await open(page, 'emptied');
	await expect(card(page).locator('.cp-preset')).toHaveCount(8);
	await expect(card(page).locator('.cp-preset').first()).toHaveAttribute('aria-label', 'Blue');
	await card(page).locator('.cp-cancel').click();

	// All removed: the form stores that as nothing, and the picker offers none.
	await page.goto(`/admin/settings/data-model/${COLLECTION}/emptied`);
	await dialogs.getByText('Interface', { exact: true }).first().click();
	await expect(rows).toHaveCount(8);

	for (let left = 8; left > 0; left--) {
		await rows.first().locator('[data-icon="delete"]').click();
		await dialogs.getByRole('button', { name: 'Delete', exact: true }).click();
		await expect(rows).toHaveCount(left - 1);
	}

	await dialogs.locator('.v-drawer').last().locator('header button').last().click();
	await expect.poll(async () => (await api.get(`/fields/${COLLECTION}/emptied`)).meta.options).toEqual({ presets: null });

	// Opened again, the list is still empty: the default ones do not come back.
	await page.goto(`/admin/settings/data-model/${COLLECTION}/emptied`);
	await dialogs.getByText('Interface', { exact: true }).first().click();
	await expect(dialogs.locator('.field[data-field="presets"]')).toBeVisible();
	await expect(rows).toHaveCount(0);

	await openItem(page, COLLECTION, id);
	await open(page, 'emptied');
	await expect(card(page).locator('.cp-presets')).toHaveCount(0);
});
