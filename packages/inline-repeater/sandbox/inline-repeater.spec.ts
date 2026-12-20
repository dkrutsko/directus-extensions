// Browser tests of the Inline Repeater interface in the sandbox Directus
// (see ../../../sandbox/README.md). They cover what the unit tests cannot:
// that the built bundle loads in a real Data Studio, that rows open, are
// edited, moved and removed in place, and that what is saved is exactly what
// the stock Repeater stores.
import { expect, openItem, test, type Api } from '../../../sandbox/support/fixtures.ts';
import { signedIn } from './inline-repeater-support.ts';

type Page = Parameters<typeof openItem>[0];
type Locator = ReturnType<Page['locator']>;
type Row = Record<string, unknown>;

const COLLECTION = 'sandbox_inline_repeater';
const PARENTS = 'sandbox_inline_repeater_parents';

/** The sub-fields most fields here have: a service from a dropdown, which is required, and an address. */
const LINK_FIELDS = [
	{
		field: 'service',
		name: 'service',
		type: 'string',
		meta: {
			field: 'service',
			type: 'string',
			width: 'half',
			required: true,
			interface: 'select-dropdown',
			options: {
				choices: [
					{ text: 'Video', value: 'video' },
					{ text: 'Photos', value: 'photos' },
					{ text: 'Code', value: 'code' },
				],
			},
		},
	},
	{ field: 'url', name: 'url', type: 'string', meta: { field: 'url', type: 'string', width: 'half', interface: 'input' } },
];

const LINK_OPTIONS = { fields: LINK_FIELDS, template: '{{service}} · {{url}}' };

const text = (key: string, meta: object = {}) => ({ field: key, name: key, type: 'string', meta: { field: key, type: 'string', interface: 'input', ...meta } });

/** A json field on the Inline Repeater. */
const repeater = (key: string, options: object, meta: object = {}, schema: object = {}) => ({
	field: key,
	type: 'json',
	schema,
	meta: { interface: 'inline-repeater', special: ['cast-json'], width: 'full', options, ...meta },
});

const LINKS = [
	{ service: 'video', url: 'https://example.com/a', extra: { kept: true } },
	{ service: 'photos', url: 'https://example.com/b' },
	{ service: 'code', url: 'https://example.com/c' },
];

const FIFTY = Array.from({ length: 50 }, (_, index) => ({ service: 'code', url: `https://example.com/${index + 1}` }));

// What the item which the tests change holds before each of them.
const VALUES = {
	title: 'An item',
	links: LINKS,
	quick: LINKS,
	hours: [
		{ day: 'Monday', opens: '09:00' },
		{ day: 'Saturday', opens: '10:00' },
		{ day: 'Sunday', opens: '12:00' },
	],
	limited: [{ name: 'One' }],
	locked: LINKS,
	moved: [
		{ service: 'video', url: 'https://example.com/1' },
		{ service: 'code', url: 'https://example.com/2' },
	],
	bare: [{ a: 1 }],
	wrong: null,
	mixed: [null, 'some text', { name: 'A row' }],
	sections: [{ heading: 'First', items: [{ label: 'One' }, { label: 'Two' }] }],
	many: null,
	conditional: [{ kind: 'simple' }, { kind: 'detailed' }],
	preset: [{ name: 'First' }, { name: 'Second' }, { name: 'Third' }],
	ranked: [
		{ n: '1', label: 'a' },
		{ n: '2', label: 'b' },
		{ n: '3', label: 'c' },
	],
	empty: null,
	plain: [{ name: 'One' }, { name: 'Two' }],
	single: [{ name: 'First' }, { name: 'Second' }, { name: 'Third' }, { name: 'Fourth' }],
	timed: [
		{ day: 'Monday', opens: '09:00' },
		{ day: 'Saturday', opens: '10:00' },
		{ day: 'Sunday', opens: '12:00' },
	],
	opened: [{ name: 'One' }, { name: 'Two' }, { name: 'Three' }],
	wide: ['not a row', { name: 'One' }, { name: 'Two' }],
	solo: [{ name: 'One' }, { name: 'Two' }],
	fresh: [{ name: 'Stored', status: 'closed', code: 'B2', secret: 'kept' }],
	sealed: [{ name: 'One' }, { name: 'Two' }],
	over: [{ name: 'One' }, { name: 'Two' }, { name: 'Three' }],
	shifts: [
		{ opens: '09:00', kind: 'early' },
		{ opens: '12:00', kind: 'late' },
	],
	priced: [
		{ item: 'a', price: '-2' },
		{ item: 'b', price: '0.25' },
		{ item: 'c', price: '0.5' },
		{ item: 'd', price: '10.5' },
	],
	chapters: [
		{ heading: 'One', parts: [{ label: 'a' }, { label: 'b' }, { label: 'c' }, { label: 'd' }] },
		{ heading: 'Two', parts: [{ label: 'e' }] },
	],
	boxed: [{ name: 'In the box', note: 'kept' }],
};

// The item the tests change, one which stays as it was seeded, and the two with a value which is not a list.
let id: number;
let still: number;
let wrongText: number;
let wrongObject: number;
let parent: number;
let parentOfMain: number;

async function seed(api: Api) {
	await api.drop(PARENTS, COLLECTION);

	await api.post('/collections', {
		collection: COLLECTION,
		meta: { icon: 'view_agenda', versioning: true, display_template: '{{title}}' },
		schema: {},
		fields: [
			{ field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } },
			{ field: 'title', type: 'string', schema: {}, meta: { interface: 'input' } },
			repeater('links', LINK_OPTIONS),
			// The same sub-fields, removed without a question; lower on the page than `links`.
			repeater('quick', { fields: LINK_FIELDS, confirmRemove: false, addLabel: 'Add a link' }),
			repeater('hours', {
				fields: [text('day', { width: 'half' }), text('opens', { width: 'half' })],
				template: '{{day}}: {{opens}}',
				sort: 'opens',
				confirmRemove: false,
			}),
			repeater('limited', { fields: [text('name')], limit: 2, confirmRemove: false }),
			repeater('locked', LINK_OPTIONS, { readonly: true }),
			// The stock Repeater with the options of `links`; one test changes its interface to ours and back.
			{ field: 'moved', type: 'json', schema: {}, meta: { interface: 'list', special: ['cast-json'], options: { ...LINK_OPTIONS, sort: 'url' } } },
			repeater('bare', {}),
			repeater('wrong', { fields: [text('name')] }),
			repeater('mixed', { fields: [text('name')], confirmRemove: false }),
			repeater('sections', {
				fields: [
					text('heading', { required: true }),
					{
						field: 'items',
						name: 'items',
						type: 'json',
						meta: {
							field: 'items',
							type: 'json',
							interface: 'inline-repeater',
							options: { fields: [text('label', { required: true })], confirmRemove: false },
						},
					},
				],
				confirmRemove: false,
			}),
			repeater('many', { fields: LINK_FIELDS, template: '{{url}}' }),
			// `detail` is required, unless a condition on the row's own `kind` says it is not.
			repeater('conditional', {
				fields: [
					{
						field: 'kind',
						name: 'kind',
						type: 'string',
						meta: {
							field: 'kind',
							type: 'string',
							width: 'half',
							interface: 'select-dropdown',
							options: {
								choices: [
									{ text: 'Simple', value: 'simple' },
									{ text: 'Detailed', value: 'detailed' },
								],
							},
						},
					},
					text('detail', {
						width: 'half',
						required: true,
						conditions: [{ name: 'Simple rows need no detail', rule: { kind: { _eq: 'simple' } }, required: false }],
					}),
				],
				template: '{{kind}}',
			}),
			// A field with a default value: three rows in the item, one in the default.
			repeater('preset', { fields: [text('name')], confirmRemove: false }, {}, { default_value: [{ name: 'From the default' }] }),
			// Sorted by `n`, with a required `label`.
			repeater('ranked', {
				fields: [text('n', { width: 'half' }), text('label', { width: 'half', required: true })],
				template: '{{n}} {{label}}',
				sort: 'n',
			}),
			repeater('empty', { fields: [text('name')], placeholder: 'Nothing here yet' }),
			// Any number of rows open, without Expand All and Collapse All; full with three rows.
			repeater('plain', { fields: [text('name')], toggleAll: false, limit: 3 }),
			// One row open at a time. The form of a row is three inputs high.
			repeater('single', { fields: [text('name'), text('place'), text('notes')], template: '{{name}}', expand: 'single', confirmRemove: false }),
			// The same, with the rows in the order of `opens`.
			repeater('timed', {
				fields: [text('day', { width: 'half' }), text('opens', { width: 'half' })],
				template: '{{day}}: {{opens}}',
				sort: 'opens',
				expand: 'single',
			}),
			// The first row is open when the item opens; all rows are; and all of one at a time, which is the first.
			repeater('opened', { fields: [text('name')], start: 'first' }),
			repeater('wide', { fields: [text('name')], start: 'opened' }),
			repeater('solo', { fields: [text('name')], expand: 'single', start: 'opened' }),
			// Read-only and without the buttons, with a limit: nothing is left for the line under the list.
			repeater('sealed', { fields: [text('name')], toggleAll: false, limit: 5 }, { readonly: true }),
			// More rows than the limit allows, as another interface or an import can write them.
			repeater('over', { fields: [text('name')], limit: 2, confirmRemove: false }),
			// Sorted by `opens`, with a dropdown in the row, whose menu is drawn elsewhere in the page.
			repeater('shifts', {
				fields: [
					text('opens', { width: 'half' }),
					{
						field: 'kind',
						name: 'kind',
						type: 'string',
						meta: {
							field: 'kind',
							type: 'string',
							width: 'half',
							interface: 'select-dropdown',
							options: {
								choices: [
									{ text: 'Early', value: 'early' },
									{ text: 'Late', value: 'late' },
								],
							},
						},
					},
				],
				template: '{{opens}} {{kind}}',
				sort: 'opens',
			}),
			// Sub-fields with a default value, one of them read-only, and one which is hidden.
			repeater('fresh', {
				fields: [
					text('name'),
					{ ...text('status', { width: 'half' }), schema: { default_value: 'open' } },
					{ ...text('code', { width: 'half', readonly: true }), schema: { default_value: 'A1' } },
					text('secret', { hidden: true }),
				],
				template: '{{name}}',
				confirmRemove: false,
			}),
			// Sorted by a sub-field of decimals, which are stored as numbers or as text.
			repeater('priced', {
				fields: [
					text('item', { width: 'half' }),
					{ field: 'price', name: 'price', type: 'decimal', meta: { field: 'price', type: 'decimal', width: 'half', interface: 'input' } },
				],
				template: '{{price}} {{item}}',
				sort: 'price',
				confirmRemove: false,
			}),
			// A repeater in each row, drawn in the header of the row by the display of this package: two of its rows at most.
			repeater('chapters', {
				fields: [
					text('heading'),
					{
						field: 'parts',
						name: 'parts',
						type: 'json',
						meta: {
							field: 'parts',
							type: 'json',
							interface: 'inline-repeater',
							display: 'inline-repeater',
							display_options: { limit: 2 },
							options: { fields: [text('label')] },
						},
					},
				],
				template: '{{heading}}: {{parts}}',
			}),
			// A group which starts closed, with a field in it.
			{ field: 'box', type: 'alias', meta: { interface: 'group-detail', special: ['alias', 'no-data', 'group'], options: { start: 'closed' } } },
			repeater('boxed', { fields: [text('name', { required: true }), text('note')], template: '{{note}}', confirmRemove: false }, { group: 'box' }),
		],
	});

	id = (await api.post(`/items/${COLLECTION}`, VALUES)).id;
	still = (await api.post(`/items/${COLLECTION}`, { ...VALUES, title: 'Never changed', many: FIFTY })).id;
	wrongText = (await api.post(`/items/${COLLECTION}`, { title: 'Holds text', wrong: 'just some text' })).id;
	wrongObject = (await api.post(`/items/${COLLECTION}`, { title: 'Holds an object', wrong: { not: 'a list' } })).id;

	// A collection whose items point to one of ours, to open it in a drawer.
	await api.post('/collections', {
		collection: PARENTS,
		meta: { icon: 'link' },
		schema: {},
		fields: [
			{ field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } },
			{ field: 'child', type: 'integer', schema: {}, meta: { interface: 'select-dropdown-m2o', special: ['m2o'], options: { template: '{{title}}' } } },
		],
	});

	await api.post('/relations', { collection: PARENTS, field: 'child', related_collection: COLLECTION });
	parent = (await api.post(`/items/${PARENTS}`, { child: wrongText })).id;
	parentOfMain = (await api.post(`/items/${PARENTS}`, { child: id })).id;
}

test.beforeAll(async ({ api }) => {
	await seed(api);
});

// Every test starts from the same item, whatever the one before it saved.
test.beforeEach(async ({ api }) => {
	await api.patch(`/items/${COLLECTION}/${id}`, VALUES);
});

const fieldOf = (scope: Page | Locator, name: string) => scope.locator(`.field[data-field="${name}"]`).first();

/** The rows of a field, and only its own: a repeater inside a row has rows too. */
const rowsOf = (field: Locator) => field.locator('.inline-repeater').first().locator(':scope > .ir-list > .ir-row');

const toggleOf = (row: Locator) => row.locator(':scope > .ir-header > .ir-toggle');
const handleOf = (row: Locator) => row.locator(':scope > .ir-header > .ir-handle');
const removeOf = (row: Locator) => row.locator(':scope > .ir-header > .ir-remove');
const menuOf = (row: Locator) => row.locator(':scope > .ir-header .ir-more');
const panelOf = (row: Locator) => row.locator(':scope > .ir-panel');
const addOf = (field: Locator) => field.locator('.inline-repeater').first().locator(':scope > .ir-bar .ir-add button');
const summaries = (field: Locator) => rowsOf(field).locator(':scope > .ir-header .ir-summary').allInnerTexts();

/** The input of a sub-field in an open row. */
const inputOf = (row: Locator, key: string) => panelOf(row).locator(`.field[data-field="${key}"] input`).first();

// The form marks the label of a field which holds an unsaved change.
const edited = (page: Page) => page.locator('main .v-form .field-label.edited');

async function save(page: Page) {
	await page.keyboard.press('ControlOrMeta+s');
	await expect(edited(page)).toHaveCount(0);
}

const stored = async (api: Api, key: number = id) => (await api.get(`/items/${COLLECTION}/${key}`)) as Record<string, Row[] | null>;

const middle = async (target: Locator) => {
	const box = (await target.boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/**
 * Mirrors the page, or turns it back. The direction is set on `body`, not on the root element where the app keeps the
 * user's and writes it again with every update of the document head.
 */
const turn = (page: Page, direction: 'ltr' | 'rtl') => page.evaluate((dir) => (document.body.dir = dir), direction);

/** Drags a row by its handle with the mouse to a place on the page, in small steps, and drops it there unless told not to. */
async function drag(page: Page, row: Locator, to: number, drop = true) {
	const from = await middle(handleOf(row));
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x, (from.y + to) / 2, { steps: 5 });
	await page.mouse.move(from.x, to, { steps: 5 });
	if (drop) await page.mouse.up();
}

const menu = (page: Page) => page.locator('#menu-outlet .v-menu-content');

/** Types after what an input holds, key by key as a person does. */
async function typeAfter(input: Locator, text: string) {
	await input.focus();
	await input.evaluate((element) => (element as HTMLInputElement).setSelectionRange(-1, -1));
	await input.pressSequentially(text);
}

/** Opens a row and waits until it has grown to its height: a row which is measured while it grows is measured too small. */
async function openRow(row: Locator) {
	await toggleOf(row).click();
	await expect(panelOf(row)).toBeVisible();
	await expect(panelOf(row)).not.toHaveClass(/ir-expand-enter/);
}
const live = (field: Locator) => field.locator('.inline-repeater > [role="status"]');

/** How far the area which scrolls around an element is scrolled. */
const scrolled = (target: Locator) =>
	target.evaluate((element) => {
		for (let parent = element.parentElement; parent; parent = parent.parentElement) {
			const overflow = getComputedStyle(parent).overflowY;
			if ((overflow === 'auto' || overflow === 'scroll') && parent.scrollHeight > parent.clientHeight) return parent.scrollTop;
		}

		return document.scrollingElement!.scrollTop;
	});

/** The fields of the form but the three which start with rows open (`opened`, `wide`, `solo`). */
const closedByDefault = (page: Page) => page.locator('main .field:not([data-field="opened"], [data-field="wide"], [data-field="solo"])');

/** Where an element is in the window, from its top. */
const topOf = async (target: Locator) => (await target.boundingBox())!.y;

/** Waits until no row of a field is opening or closing any more. */
const settled = (field: Locator) => expect(field.locator('.ir-expand-enter-active, .ir-expand-leave-active')).toHaveCount(0);

test('shows a closed row for each element, with the summary and its spaces, and changes nothing', async ({ page }) => {
	await openItem(page, COLLECTION, still);

	const links = fieldOf(page, 'links');
	await expect(rowsOf(links)).toHaveCount(3);
	expect(await summaries(links)).toEqual(['video · https://example.com/a', 'photos · https://example.com/b', 'code · https://example.com/c']);

	// Closed: a toggle which says so, and no form in the page.
	for (const row of await rowsOf(links).all()) {
		await expect(toggleOf(row)).toHaveAttribute('aria-expanded', 'false');
		await expect(panelOf(row)).toHaveCount(0);
	}

	await expect(links.locator('.v-form')).toHaveCount(0);
	await expect(edited(page)).toHaveCount(0);

	// Nothing of what the form passes to an interface ended up on the element as an attribute.
	const attributes = await links.locator('.inline-repeater').evaluate((root) => root.getAttributeNames().filter((name) => !name.startsWith('data-v-')));
	expect(attributes).toEqual(['class']);
});

test('a click and Enter open rows in place, any number at once, and Expand all and Collapse all do what they say', async ({ page }) => {
	await openItem(page, COLLECTION, still);

	const links = fieldOf(page, 'links');
	await expect(rowsOf(links)).toHaveCount(3);
	const [first, second, third] = await rowsOf(links).all();
	const bar = links.locator('.inline-repeater > .ir-bar');
	const collapse = bar.getByRole('button', { name: 'Collapse All' });
	const expand = bar.getByRole('button', { name: 'Expand All' });

	// Nothing is open, so there is nothing to collapse.
	await expect(collapse).toBeDisabled();
	await expect(expand).toBeEnabled();

	// A click on the header opens the row: a region with the form of the sub-fields, named by the toggle.
	await toggleOf(first!).click();
	await expect(toggleOf(first!)).toHaveAttribute('aria-expanded', 'true');
	await expect(panelOf(first!)).toBeVisible();
	await expect(panelOf(first!)).toHaveRole('region');
	await expect(toggleOf(first!)).toHaveAttribute('aria-controls', (await panelOf(first!).getAttribute('id'))!);
	await expect(inputOf(first!, 'url')).toHaveValue('https://example.com/a');

	// The form is the stock one: labels made from the keys, the asterisk of a required sub-field, and no mark of an edit.
	await expect(panelOf(first!).locator('.field[data-field="url"] .field-name')).toHaveText('URL');
	await expect(panelOf(first!).locator('.field[data-field="service"] .required')).toHaveCount(1);
	await expect(panelOf(first!).locator('.field-label.edited')).toHaveCount(0);

	// Down moves to the next toggle, and Enter opens that row as well. The first stays open.
	await toggleOf(first!).focus();
	await page.keyboard.press('ArrowDown');
	await expect(toggleOf(second!)).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(panelOf(second!)).toBeVisible();
	await expect(panelOf(first!)).toBeVisible();
	await expect(panelOf(third!)).toHaveCount(0);

	// Space closes it again, and the form leaves the page.
	await page.keyboard.press('Space');
	await expect(panelOf(second!)).toHaveCount(0);
	await expect(toggleOf(second!)).toHaveAttribute('aria-expanded', 'false');

	// End, Home and Up move between the toggles of this field.
	await page.keyboard.press('End');
	await expect(toggleOf(third!)).toBeFocused();
	await page.keyboard.press('Home');
	await expect(toggleOf(first!)).toBeFocused();
	await page.keyboard.press('End');
	await page.keyboard.press('ArrowUp');
	await expect(toggleOf(second!)).toBeFocused();

	// Tab goes through the toggle, the menu and the remove button of a row, then to the next row. The handle is no stop.
	await page.keyboard.press('Tab');
	await expect(menuOf(second!)).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(removeOf(second!)).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(toggleOf(third!)).toBeFocused();
	await expect(toggleOf(third!)).toHaveCSS('outline-style', 'solid');
	await expect(handleOf(second!)).not.toHaveAttribute('tabindex');

	await expand.click();
	for (const row of [first!, second!, third!]) await expect(panelOf(row)).toBeVisible();
	await expect(expand).toBeDisabled();
	await expect(collapse).toBeEnabled();

	await collapse.click();
	await expect(links.locator('.ir-panel')).toHaveCount(0);
	await expect(collapse).toBeDisabled();

	// Opening an item and its rows changes nothing: no field is marked as edited.
	await expect(edited(page)).toHaveCount(0);
});

test('typing in an open row changes the item at once, and the saved list keeps the keys the definitions do not know', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const links = fieldOf(page, 'links');
	const first = rowsOf(links).first();
	await toggleOf(first).click();

	await inputOf(first, 'url').fill('https://example.com/edited');
	await expect(links.locator(':scope > .field-label.edited, :scope > .v-menu .field-label.edited').first()).toBeVisible();
	await expect(toggleOf(first)).toContainText('video · https://example.com/edited');

	// The row is still open and the input still has the focus: nothing was drawn anew under the user's hands.
	await expect(inputOf(first, 'url')).toBeFocused();

	// A second row is open as well, and the item is saved: the form takes the value away while it loads the item
	// again, and both rows are open afterwards as they were.
	await toggleOf(rowsOf(links).nth(2)).click();
	await save(page);

	expect((await stored(api)).links).toEqual([{ service: 'video', url: 'https://example.com/edited', extra: { kept: true } }, LINKS[1], LINKS[2]]);

	await expect(rowsOf(links)).toHaveCount(3);
	await expect(inputOf(first, 'url')).toHaveValue('https://example.com/edited');
	await expect(panelOf(rowsOf(links).nth(1))).toHaveCount(0);
	await expect(inputOf(rowsOf(links).nth(2), 'url')).toHaveValue('https://example.com/c');

	// The same after a save which changed another field only.
	await fieldOf(page, 'title').locator('input').fill('Another title');
	await save(page);
	await expect(links.locator('.ir-panel')).toHaveCount(2);
	await expect(inputOf(first, 'url')).toBeEnabled();
});

test('a field with a default value keeps its open rows through a save as well', async ({ page, api }) => {
	// While the page loads the item again after a save, it hands a field its default value: here not nothing, but a
	// list of one row. The field goes from three rows to one and back to three.
	await openItem(page, COLLECTION, id);

	const preset = fieldOf(page, 'preset');
	const third = rowsOf(preset).nth(2);
	await expect(rowsOf(preset)).toHaveCount(3);
	await openRow(third);

	await fieldOf(page, 'title').locator('input').fill('Saved with the third row open');
	await save(page);
	expect((await api.get(`/items/${COLLECTION}/${id}`)).title).toBe('Saved with the third row open');

	await expect(rowsOf(preset)).toHaveCount(3);
	await expect(inputOf(third, 'name')).toHaveValue('Third');
	await expect(preset.locator('.ir-panel')).toHaveCount(1);

	// An edit of that row, and a save of it: still open, and stored where it belongs.
	await inputOf(third, 'name').fill('Third, edited');
	await save(page);
	await expect(inputOf(third, 'name')).toHaveValue('Third, edited');
	await expect(preset.locator('.ir-panel')).toHaveCount(1);
	expect((await stored(api)).preset).toEqual([{ name: 'First' }, { name: 'Second' }, { name: 'Third, edited' }]);
});

test('the first save of a new item keeps the rows which were typed open', async ({ page, api }) => {
	// The save of a new item leads to the page of the item it made: for the form another primary key, by way of an
	// empty field while that item loads. The rows the user has just typed are the same rows, and stay as they were.
	await page.goto(`/admin/content/${COLLECTION}/+`);

	const limited = fieldOf(page, 'limited');
	await addOf(limited).click();
	await inputOf(rowsOf(limited).last(), 'name').fill('First of a new item');
	await addOf(limited).click();
	await inputOf(rowsOf(limited).last(), 'name').fill('Second of a new item');
	await expect(limited.locator('.ir-panel')).toHaveCount(2);

	await page.keyboard.press('ControlOrMeta+s');
	await page.waitForURL(new RegExp(`/content/${COLLECTION}/\\d+$`));
	const made = Number(page.url().split('/').pop());

	try {
		await expect(edited(page)).toHaveCount(0);
		await expect(rowsOf(limited)).toHaveCount(2);
		await expect(limited.locator('.ir-panel')).toHaveCount(2);
		await expect(inputOf(rowsOf(limited).first(), 'name')).toHaveValue('First of a new item');
		await expect(inputOf(rowsOf(limited).last(), 'name')).toHaveValue('Second of a new item');
		await expect(inputOf(rowsOf(limited).last(), 'name')).toBeEnabled();
		expect((await stored(api, made)).limited).toEqual([{ name: 'First of a new item' }, { name: 'Second of a new item' }]);

		// Nothing was marked as edited on the way, and an edit now goes where it belongs.
		await inputOf(rowsOf(limited).first(), 'name').fill('First, edited');
		await save(page);
		await expect(limited.locator('.ir-panel')).toHaveCount(2);
		expect((await stored(api, made)).limited).toEqual([{ name: 'First, edited' }, { name: 'Second of a new item' }]);
	} finally {
		await api.delete(`/items/${COLLECTION}/${made}`);
	}
});

test('what is open in one item is not open in another item reached inside the app', async ({ page }) => {
	// A link from one item to another changes the route and keeps the page, and with it every interface, as it is.
	const go = async (key: number, title: string) => {
		await page.evaluate(
			(path) =>
				(
					document.querySelector('#app') as unknown as {
						__vue_app__: { config: { globalProperties: { $router: { push: (to: string) => unknown } } } };
					}
				).__vue_app__.config.globalProperties.$router.push(path),
			`/content/${COLLECTION}/${key}`,
		);

		await expect(fieldOf(page, 'title').locator('input')).toHaveValue(title);
	};

	await openItem(page, COLLECTION, id);

	const links = fieldOf(page, 'links');
	await openRow(rowsOf(links).nth(1));
	await openRow(rowsOf(fieldOf(page, 'hours')).first());

	// The other item holds the very same rows in these fields. None of them is open.
	await go(still, 'Never changed');
	await expect(rowsOf(links)).toHaveCount(3);
	expect(await summaries(links)).toEqual(['video · https://example.com/a', 'photos · https://example.com/b', 'code · https://example.com/c']);
	await expect(closedByDefault(page).locator('.ir-panel')).toHaveCount(0);
	await expect(toggleOf(rowsOf(links).nth(1))).toHaveAttribute('aria-expanded', 'false');
	await expect(edited(page)).toHaveCount(0);

	// Back, by way of an item whose fields are empty: nothing is open there, and nothing after it.
	await openRow(rowsOf(links).nth(2));
	await go(wrongText, 'Holds text');
	await expect(links.locator('.inline-repeater > .v-notice')).toHaveText('No items');
	await go(id, 'An item');
	await expect(rowsOf(links)).toHaveCount(3);
	await expect(closedByDefault(page).locator('.ir-panel')).toHaveCount(0);

	// A row opened here opens here.
	await openRow(rowsOf(links).first());
	await expect(inputOf(rowsOf(links).first(), 'url')).toHaveValue('https://example.com/a');
});

test('Add appends a row, opens it and puts the focus into its first control, in this field', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const links = fieldOf(page, 'links');
	const quick = fieldOf(page, 'quick');

	// A row of another repeater, lower on the page, is open.
	await toggleOf(rowsOf(quick).last()).click();
	await expect(panelOf(rowsOf(quick).last())).toBeVisible();

	await addOf(links).click();
	await expect(rowsOf(links)).toHaveCount(4);

	const added = rowsOf(links).last();
	await expect(panelOf(added)).toBeVisible();
	await expect(toggleOf(added)).toHaveAttribute('aria-expanded', 'true');

	// The first control of the new row's form has the focus: the dropdown of Service.
	const focused = page.locator(':focus');
	await expect(focused).toHaveCount(1);
	expect(await focused.evaluate((element, panel) => panel!.contains(element), await panelOf(added).elementHandle())).toBe(true);
	expect(await focused.evaluate((element) => element.closest('.interface')?.parentElement?.getAttribute('data-field'))).toBe('service');
	await expect(panelOf(added).locator('.field[data-field="service"] > .interface :focus')).toHaveCount(1);

	// A new row holds the default values of its sub-fields and nothing else: here, nothing.
	const limited = fieldOf(page, 'limited');
	await addOf(limited).click();
	await expect(inputOf(rowsOf(limited).last(), 'name')).toBeFocused();

	// The row of `links` lacks its required value, so it is taken away again before the item is saved.
	await removeOf(added).click();
	await page.locator('#dialog-outlet').getByRole('button', { name: 'Remove Item' }).click();
	await expect(rowsOf(links)).toHaveCount(3);

	await save(page);
	expect((await stored(api)).limited).toEqual([{ name: 'One' }, {}]);
});

test('removing asks first and names the row, Escape keeps it, and the focus moves to a neighbour', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const links = fieldOf(page, 'links');
	const dialog = page.locator('#dialog-outlet .v-card');
	const second = rowsOf(links).nth(1);

	await expect(removeOf(second)).toHaveAccessibleName('Remove photos · https://example.com/b');
	await removeOf(second).click();

	// The dialog says which row, and its confirming button is the dangerous one.
	await expect(dialog).toContainText('Remove "photos · https://example.com/b"?');
	await expect(dialog.locator('.v-button').last().locator('button')).toHaveClass(/danger/);

	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
	await expect(rowsOf(links)).toHaveCount(3);

	// Cancel keeps it as well.
	await removeOf(second).click();
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(rowsOf(links)).toHaveCount(3);

	await removeOf(second).click();
	await dialog.getByRole('button', { name: 'Remove Item' }).click();
	await expect(rowsOf(links)).toHaveCount(2);
	expect(await summaries(links)).toEqual(['video · https://example.com/a', 'code · https://example.com/c']);

	// The focus is on the toggle of the row which took the place, not on a remove button.
	await expect(toggleOf(rowsOf(links).nth(1))).toBeFocused();

	await save(page);
	expect((await stored(api)).links).toHaveLength(2);
});

test('without the confirmation a row is removed at once, what is open stays with its row, and the last removal leaves null', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const quick = fieldOf(page, 'quick');

	// The third row is open, and the first is removed: the same row is still open, now as the second.
	await toggleOf(rowsOf(quick).nth(2)).click();
	await inputOf(rowsOf(quick).nth(2), 'url').focus();
	await removeOf(rowsOf(quick).first()).click();

	await expect(rowsOf(quick)).toHaveCount(2);
	await expect(panelOf(rowsOf(quick).nth(1))).toBeVisible();
	await expect(inputOf(rowsOf(quick).nth(1), 'url')).toHaveValue('https://example.com/c');
	await expect(panelOf(rowsOf(quick).first())).toHaveCount(0);

	// No dialog was shown, and the focus went to the row which took the place of the removed one.
	await expect(page.locator('#dialog-outlet .v-card')).toHaveCount(0);
	await expect(toggleOf(rowsOf(quick).first())).toBeFocused();

	// The last of the list: the focus goes to the row before it.
	await removeOf(rowsOf(quick).nth(1)).click();
	await expect(rowsOf(quick)).toHaveCount(1);
	await expect(toggleOf(rowsOf(quick).first())).toBeFocused();

	// The only one: the notice of an empty list, and the focus on the add button.
	await removeOf(rowsOf(quick).first()).click();
	await expect(rowsOf(quick)).toHaveCount(0);
	await expect(quick.locator('.inline-repeater > .v-notice')).toHaveText('No items');
	await expect(addOf(quick)).toBeFocused();

	// With fewer than two rows there is nothing to expand or collapse.
	await expect(quick.getByRole('button', { name: 'Expand All' })).toHaveCount(0);

	await save(page);
	expect((await stored(api)).quick).toBeNull();
});

test('a row is dragged by its handle with the mouse: a gap shows where it lands, Escape puts it back, and the drop is saved', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const links = fieldOf(page, 'links');
	const gap = links.locator('.ir-list > .ir-gap');
	const first = rowsOf(links).first();

	// The dragged row is open: its form goes along.
	await openRow(first);

	const last = (await rowsOf(links).last().boundingBox())!;
	const below = last.y + last.height + 20;

	// Held below the last row: the gap is at the end of the list, the other rows have made room, and nothing is written yet.
	await drag(page, first, below, false);
	await expect(gap).toBeVisible();
	await expect(rowsOf(links).first()).toHaveClass(/ir-dragged/);

	// The dragged row has the border of what is picked up, though the pointer is over it like over any row.
	const primary = await page.evaluate(() => {
		const probe = document.body.appendChild(document.createElement('span'));
		probe.style.color = 'var(--theme--primary)';
		const value = getComputedStyle(probe).color;
		probe.remove();
		return value;
	});
	expect(
		await rowsOf(links)
			.first()
			.evaluate((element) => getComputedStyle(element).borderTopColor),
	).toBe(primary);

	const list = (await links.locator('.ir-list').boundingBox())!;
	const shown = (await gap.boundingBox())!;
	expect(Math.round(shown.y + shown.height)).toBe(Math.round(list.y + list.height));
	expect((await rowsOf(links).nth(1).boundingBox())!.y).toBeLessThan((await rowsOf(links).first().boundingBox())!.y);
	await expect(edited(page)).toHaveCount(0);

	// Escape cancels: the row is back, the mouse button is still down, and letting go changes nothing.
	await page.keyboard.press('Escape');
	await expect(gap).toHaveCount(0);
	await page.mouse.up();
	expect(await summaries(links)).toEqual(['video · https://example.com/a', 'photos · https://example.com/b', 'code · https://example.com/c']);
	await expect(edited(page)).toHaveCount(0);

	// Dropped there, it is the last row, and still the open one.
	await drag(page, rowsOf(links).first(), below);
	await expect(gap).toHaveCount(0);
	expect(await summaries(links)).toEqual(['photos · https://example.com/b', 'code · https://example.com/c', 'video · https://example.com/a']);
	await expect(panelOf(rowsOf(links).last())).toBeVisible();
	await expect(inputOf(rowsOf(links).last(), 'url')).toHaveValue('https://example.com/a');
	await expect(links.locator('.ir-panel')).toHaveCount(1);
	expect(await rowsOf(links).evaluateAll((rows) => rows.map((row) => (row as HTMLElement).style.transform))).toEqual(['', '', '']);

	// And back up by one place.
	const second = (await rowsOf(links).nth(1).boundingBox())!;
	await drag(page, rowsOf(links).last(), second.y + 5);
	expect(await summaries(links)).toEqual(['photos · https://example.com/b', 'video · https://example.com/a', 'code · https://example.com/c']);

	await save(page);
	expect((await stored(api)).links).toEqual([LINKS[1], LINKS[0], LINKS[2]]);
});

test('a row is dragged with a finger, and the page does not scroll under it', async ({ browser, api }) => {
	// A page of its own which has a touch screen, signed in as the pages of the other tests are.
	const { context, page, quiet } = await signedIn(browser, { hasTouch: true });

	try {
		await openItem(page, COLLECTION, id);

		const links = fieldOf(page, 'links');
		const client = await context.newCDPSession(page);
		const finger = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
			client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });

		// The handle is the finger's: the browser may not take the touch for scrolling.
		await expect(handleOf(rowsOf(links).first())).toHaveCSS('touch-action', 'none');

		await page.evaluate(() => {
			const kinds: string[] = [];
			(window as unknown as { kinds: string[] }).kinds = kinds;
			window.addEventListener('pointerdown', (event) => kinds.push(event.pointerType), true);
		});

		const scrolled = () =>
			page.evaluate(() => Array.from(document.querySelectorAll('*')).reduce((sum, element) => sum + element.scrollTop, 0) + window.scrollY);
		const before = await scrolled();

		// The browser decides off the main thread whether a touch scrolls, from what the page last painted. A finger
		// which comes down in the instant the form appears is ahead of that, which no hand is.
		await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 100)))));

		const from = await middle(handleOf(rowsOf(links).first()));
		const last = (await rowsOf(links).last().boundingBox())!;
		const to = last.y + last.height + 10;

		await finger('touchStart', from.x, from.y);
		for (const share of [0.2, 0.4, 0.6, 0.8, 1]) await finger('touchMove', from.x, from.y + (to - from.y) * share);
		await expect(links.locator('.ir-list > .ir-gap')).toBeVisible();
		await finger('touchEnd');

		expect(await page.evaluate(() => (window as unknown as { kinds: string[] }).kinds)).toEqual(['touch']);
		expect(await summaries(links)).toEqual(['photos · https://example.com/b', 'code · https://example.com/c', 'video · https://example.com/a']);
		expect(await scrolled()).toBe(before);

		await save(page);
		expect((await stored(api)).links).toEqual([LINKS[1], LINKS[2], LINKS[0]]);
		quiet();
	} finally {
		await context.close();
	}
});

test('Alt+Down and Alt+Up move the focused row, the focus stays on it, and the new place is announced', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const links = fieldOf(page, 'links');
	const moving = () => rowsOf(links).filter({ hasText: 'video' });

	await toggleOf(moving()).focus();
	await page.keyboard.press('Alt+ArrowDown');
	expect(await summaries(links)).toEqual(['photos · https://example.com/b', 'video · https://example.com/a', 'code · https://example.com/c']);
	await expect(toggleOf(moving())).toBeFocused();
	await expect(live(links)).toHaveText('Row 2 of 3');
	await expect(live(links)).toHaveAttribute('aria-live', 'polite');

	await page.keyboard.press('Alt+ArrowDown');
	expect(await summaries(links)).toEqual(['photos · https://example.com/b', 'code · https://example.com/c', 'video · https://example.com/a']);
	await expect(toggleOf(moving())).toBeFocused();
	await expect(live(links)).toHaveText('Row 3 of 3');

	// At the end there is nowhere to go.
	await page.keyboard.press('Alt+ArrowDown');
	expect(await summaries(links)).toEqual(['photos · https://example.com/b', 'code · https://example.com/c', 'video · https://example.com/a']);

	await page.keyboard.press('Alt+ArrowUp');
	expect(await summaries(links)).toEqual(['photos · https://example.com/b', 'video · https://example.com/a', 'code · https://example.com/c']);
	await expect(toggleOf(moving())).toBeFocused();
	await expect(live(links)).toHaveText('Row 2 of 3');

	await save(page);
	expect((await stored(api)).links).toEqual([LINKS[1], LINKS[0], LINKS[2]]);
});

test('after rows change places the form of an open row which holds a frame is drawn anew, and no other form is', async ({ page }) => {
	// The browser loads a frame again, empty, when its element is moved in the page, which is what happens to the
	// editor of a WYSIWYG sub-field when its row is moved. The stock editor cannot be used here: it throws an error of
	// its own in the sandbox. A frame put into the form by hand is moved, and found, in the same way.
	await openItem(page, COLLECTION, id);

	const links = fieldOf(page, 'links');
	const video = () => rowsOf(links).filter({ hasText: 'video' }).first();
	const photos = () => rowsOf(links).filter({ hasText: 'photos' }).first();
	await openRow(video());
	await openRow(photos());

	type Marked = HTMLElement & { marked?: boolean };
	const mark = (row: Locator, frame: boolean) =>
		panelOf(row)
			.locator('.v-form')
			.evaluate((form: Marked, withFrame) => {
				form.marked = true;
				if (withFrame) form.appendChild(document.createElement('iframe'));
			}, frame);
	const marked = (row: Locator) =>
		panelOf(row)
			.locator('.v-form')
			.evaluate((form: Marked) => form.marked === true);

	await mark(video(), true);
	await mark(photos(), false);

	await toggleOf(video()).focus();
	await page.keyboard.press('Alt+ArrowDown');
	expect(await summaries(links)).toEqual(['photos · https://example.com/b', 'video · https://example.com/a', 'code · https://example.com/c']);

	// The form with the frame is a new one, drawn from the row; the other is the one it was.
	await expect.poll(() => marked(video())).toBe(false);
	await expect(panelOf(video()).locator('iframe')).toHaveCount(0);
	await expect(inputOf(video(), 'url')).toHaveValue('https://example.com/a');
	expect(await marked(photos())).toBe(true);
	await expect(toggleOf(video())).toBeFocused();
});

test('typing in another field of the item draws no row again, open or closed', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const links = fieldOf(page, 'links');
	await openRow(rowsOf(links).first());
	await settled(links);

	// What every row of the page last drew. Vue keeps it on the component of the row and makes a new one with each
	// draw, so a row which still holds the one it held was not drawn in between. The components are reached from
	// what the app drew into its element, down what each of them drew.
	const drawn = () =>
		page.evaluate(() => {
			type Tree = { type?: unknown; el?: unknown; component?: { subTree?: Tree } | null; children?: unknown; suspense?: { activeBranch?: Tree } | null };

			const root = (document.querySelector('#app') as unknown as { _vnode: Tree })._vnode;
			const rows = new Set<unknown>(Array.from(document.querySelectorAll('.ir-row')));
			const found = new Map<unknown, Tree>();
			const seen = new Set<Tree>();

			const walk = (tree: Tree | null | undefined) => {
				if (!tree || typeof tree !== 'object' || seen.has(tree)) return;
				seen.add(tree);

				const inner = tree.component?.subTree;
				if (inner && typeof inner.type === 'string' && rows.has(inner.el)) found.set(inner.el, inner);

				walk(inner);
				walk(tree.suspense?.activeBranch);
				if (Array.isArray(tree.children)) for (const child of tree.children) walk(child as Tree);
			};

			walk(root);

			const store = window as unknown as { drawn?: Map<unknown, Tree> };
			const before = store.drawn;
			store.drawn = found;

			return { rows: found.size, onPage: rows.size, same: before ? [...found].filter(([element, tree]) => before.get(element) === tree).length : 0 };
		});

	const first = await drawn();
	expect(first.rows).toBe(first.onPage);
	expect(first.rows).toBeGreaterThan(30);

	// Each letter is a change of the item, which the form hands to every field with a copy of its definitions.
	const title = fieldOf(page, 'title').locator('input');
	await typeAfter(title, ' and more');
	await expect(edited(page)).toHaveCount(1);
	await expect(title).toHaveValue('An item and more');
	expect(await drawn()).toEqual({ ...first, same: first.rows });

	// The measure does see a draw: a letter in a row draws that row again, and it alone.
	await typeAfter(inputOf(rowsOf(links).first(), 'url'), 'x');
	await expect(toggleOf(rowsOf(links).first())).toContainText('https://example.com/ax');
	expect((await drawn()).same).toBe(first.rows - 1);
});

test('a click elsewhere closes the menu of a row and leaves the focus where the click put it', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const links = fieldOf(page, 'links');
	const second = rowsOf(links).nth(1);
	const title = fieldOf(page, 'title').locator('input');

	// Into an input: the menu closes, and the input keeps the focus it was given.
	await menuOf(second).click();
	await expect(menu(page)).toBeVisible();
	await title.click();
	await expect(menu(page)).toHaveCount(0);
	await expect(title).toBeFocused();

	// On another row: it opens, and the focus is on it and not back on the button.
	await menuOf(second).click();
	await expect(menu(page)).toBeVisible();
	await toggleOf(rowsOf(links).first()).click();
	await expect(menu(page)).toHaveCount(0);
	await expect(panelOf(rowsOf(links).first())).toBeVisible();
	await expect(toggleOf(rowsOf(links).first())).toBeFocused();

	// On something which takes no focus: it would be lost, so it goes back to the button, as after Escape.
	await menuOf(second).click();
	await expect(menu(page)).toBeVisible();
	await fieldOf(page, 'limited').locator('.ir-count').click();
	await expect(menu(page)).toHaveCount(0);
	await expect(menuOf(second)).toBeFocused();
});

test('the menu of a row duplicates it and moves it up and down, for those who cannot drag', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const links = fieldOf(page, 'links');
	const second = () => rowsOf(links).filter({ hasText: 'photos' }).first();

	await expect(menuOf(second())).toHaveAccessibleName('Actions for photos · https://example.com/b');
	await expect(menuOf(second())).toHaveAttribute('aria-expanded', 'false');

	// Escape closes the menu and the focus is back on its button.
	await menuOf(second()).click();
	await expect(menu(page).getByRole('button')).toHaveText(['Duplicate', 'Move up', 'Move down']);
	await expect(menuOf(second())).toHaveAttribute('aria-expanded', 'true');
	await page.keyboard.press('Escape');
	await expect(menu(page)).toHaveCount(0);
	await expect(menuOf(second())).toBeFocused();

	await menuOf(second()).click();
	await menu(page).getByRole('button', { name: 'Move up' }).click();
	expect(await summaries(links)).toEqual(['photos · https://example.com/b', 'video · https://example.com/a', 'code · https://example.com/c']);
	await expect(menuOf(second())).toBeFocused();
	await expect(live(links)).toHaveText('Row 1 of 3');

	// The first row cannot go further up.
	await menuOf(second()).click();
	await expect(menu(page).getByRole('button', { name: 'Move up' })).toBeDisabled();
	await menu(page).getByRole('button', { name: 'Move down' }).click();
	expect(await summaries(links)).toEqual(['video · https://example.com/a', 'photos · https://example.com/b', 'code · https://example.com/c']);

	// A copy is put below the row, open, with the focus in its form. The row it was made of stays closed.
	await menuOf(second()).click();
	await menu(page).getByRole('button', { name: 'Duplicate' }).click();
	await expect(rowsOf(links)).toHaveCount(4);
	expect(await summaries(links)).toEqual([
		'video · https://example.com/a',
		'photos · https://example.com/b',
		'photos · https://example.com/b',
		'code · https://example.com/c',
	]);

	const copy = rowsOf(links).nth(2);
	await expect(panelOf(copy)).toBeVisible();
	await expect(panelOf(rowsOf(links).nth(1))).toHaveCount(0);
	await expect(panelOf(copy).locator('.field[data-field="service"] > .interface :focus')).toHaveCount(1);

	// The copy is a row of its own: an edit of it leaves the other alone.
	await inputOf(copy, 'url').fill('https://example.com/copy');
	await save(page);
	expect((await stored(api)).links).toEqual([LINKS[0], LINKS[1], { service: 'photos', url: 'https://example.com/copy' }, LINKS[2]]);
});

test('with a sort option an open row stays where it is while its sort value is edited, and takes its place when it is closed', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const hours = fieldOf(page, 'hours');
	const days = async () => (await summaries(hours)).map((summary) => summary.split(':')[0]);
	const monday = () => rowsOf(hours).filter({ hasText: 'Monday' }).first();

	// Rows which a sub-field orders cannot be ordered by hand: no handle, and no moves in the menu.
	await expect(hours.locator('.ir-handle')).toHaveCount(0);
	await menuOf(monday()).click();
	await expect(menu(page).getByRole('button')).toHaveText(['Duplicate']);
	await page.keyboard.press('Escape');

	// Monday now opens last of all, but its row is open: it stays first on screen, open, with the focus in it.
	await toggleOf(monday()).click();
	await inputOf(monday(), 'opens').fill('13:00');
	expect(await days()).toEqual(['Monday', 'Saturday', 'Sunday']);
	await expect(inputOf(monday(), 'opens')).toBeFocused();
	await expect(panelOf(monday())).toBeVisible();

	// What is written is sorted all the same.
	await inputOf(monday(), 'opens').pressSequentially('1');
	await inputOf(monday(), 'opens').press('Backspace');
	expect(await days()).toEqual(['Monday', 'Saturday', 'Sunday']);

	// Closed, it goes to its place.
	await toggleOf(monday()).click();
	expect(await days()).toEqual(['Saturday', 'Sunday', 'Monday']);

	// Or when the focus leaves the field: Sunday now opens first, and moves there once another field is clicked.
	const sunday = () => rowsOf(hours).filter({ hasText: 'Sunday' }).first();
	await toggleOf(sunday()).click();
	await inputOf(sunday(), 'opens').fill('08:00');
	expect(await days()).toEqual(['Saturday', 'Sunday', 'Monday']);
	await fieldOf(page, 'title').locator('input').click();
	expect(await days()).toEqual(['Sunday', 'Saturday', 'Monday']);
	await expect(panelOf(sunday())).toBeVisible();

	// A row which is added has no sort value yet, and is the last.
	await addOf(hours).click();
	await expect(rowsOf(hours)).toHaveCount(4);
	await inputOf(rowsOf(hours).last(), 'day').fill('Friday');
	await inputOf(rowsOf(hours).last(), 'opens').fill('07:00');
	expect(await days()).toEqual(['Sunday', 'Saturday', 'Monday', 'Friday']);

	await save(page);

	expect((await stored(api)).hours).toEqual([
		{ day: 'Friday', opens: '07:00' },
		{ day: 'Sunday', opens: '08:00' },
		{ day: 'Saturday', opens: '10:00' },
		{ day: 'Monday', opens: '13:00' },
	]);
});

test('a required sub-field without a value is marked on its closed row and stops the item from being saved', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const links = fieldOf(page, 'links');
	const notice = page.locator('main .validation-errors');

	// A new row has no service yet. Open, its form shows that; closed, its header does.
	await addOf(links).click();
	const added = rowsOf(links).last();
	await expect(panelOf(added).locator('.field[data-field="service"] .required')).toHaveCount(1);
	await expect(added.locator('.ir-mark')).toHaveCount(0);

	await page.keyboard.press('ControlOrMeta+s');
	await expect(notice).toContainText('Links → Row 4 → Service');
	await expect(notice).toContainText('Value is required');
	await expect(notice.locator('li')).toHaveCount(1);
	expect((await stored(api)).links).toHaveLength(3);

	await toggleOf(added).click();
	const mark = added.locator('.ir-mark');
	await expect(mark).toBeVisible();
	await expect(mark).toHaveRole('img');
	await expect(mark).toHaveAccessibleName('Required value missing: Service');
	await expect(rowsOf(links).first().locator('.ir-mark')).toHaveCount(0);

	// With the value entered the item saves.
	await toggleOf(added).click();
	await panelOf(added).locator('.field[data-field="service"] .v-select').click();
	await menu(page).getByText('Code', { exact: true }).click();
	await expect(toggleOf(added)).toContainText('code');
	await expect(menu(page)).toHaveCount(0);

	await save(page);
	await expect(notice).toHaveCount(0);
	expect((await stored(api)).links).toEqual([...LINKS, { service: 'code' }]);
});

test('a repeater inside a repeater reports through the outer one, with the whole way to the missing value', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const sections = fieldOf(page, 'sections');
	const notice = page.locator('main .validation-errors');
	const section = rowsOf(sections).first();

	await toggleOf(section).click();
	const items = panelOf(section).locator('.field[data-field="items"]');
	await expect(rowsOf(items)).toHaveCount(2);

	// The inner rows are closed, and look it, inside the open outer one.
	await expect(toggleOf(section).locator('.ir-chevron')).toHaveCSS('transform', 'matrix(0, 1, -1, 0, 0, 0)');
	await expect(toggleOf(rowsOf(items).first()).locator('.ir-chevron')).toHaveCSS('transform', 'none');

	// A third inner row without its label, with the focus in the inner form, not the outer one.
	await addOf(items).click();
	await expect(rowsOf(items)).toHaveCount(3);
	await expect(inputOf(rowsOf(items).last(), 'label')).toBeFocused();

	// The outer row is closed: the inner form is not in the page, and the missing label still counts.
	await toggleOf(section).click();
	await expect(sections.locator('.ir-panel')).toHaveCount(0);
	await expect(section.locator('.ir-mark')).toHaveAccessibleName('Required value missing: Items → Row 3 → Label');

	await page.keyboard.press('ControlOrMeta+s');
	await expect(notice.locator('li')).toHaveText([/Sections → Row 1 → Items → Row 3 → Label/]);
	expect((await stored(api)).sections).toEqual(VALUES.sections);

	// Open again, the same: one line, not one from each of the two repeaters.
	await toggleOf(section).click();
	await toggleOf(rowsOf(items).last()).click();
	await expect(inputOf(rowsOf(items).last(), 'label')).toBeVisible();
	await page.keyboard.press('ControlOrMeta+s');
	await expect(notice.locator('li')).toHaveCount(1);

	await inputOf(rowsOf(items).last(), 'label').fill('Three');
	await save(page);
	expect((await stored(api)).sections).toEqual([{ heading: 'First', items: [{ label: 'One' }, { label: 'Two' }, { label: 'Three' }] }]);
});

test('a sub-field which a condition can make optional never refuses the save, and its row has no mark', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const conditional = fieldOf(page, 'conditional');
	const [simple, detailed] = [rowsOf(conditional).first(), rowsOf(conditional).last()];
	await expect(rowsOf(conditional)).toHaveCount(2);

	// Neither row has a detail. The check cannot tell which of them needs one, so it marks neither.
	await expect(conditional.locator('.ir-mark')).toHaveCount(0);

	// The row's form can: no asterisk where the condition matches, the asterisk where it does not.
	await openRow(simple);
	await openRow(detailed);
	await expect(panelOf(simple).locator('.field[data-field="detail"] .field-name')).toHaveText('Detail');
	await expect(panelOf(simple).locator('.field[data-field="detail"] .required')).toHaveCount(0);
	await expect(panelOf(detailed).locator('.field[data-field="detail"] .required')).toHaveCount(1);

	// Another field is changed and the item saved: nothing refuses it.
	await fieldOf(page, 'title').locator('input').fill('Saved with a row which needs no detail');
	await save(page);
	await expect(page.locator('main .validation-errors')).toHaveCount(0);
	expect((await api.get(`/items/${COLLECTION}/${id}`)).title).toBe('Saved with a row which needs no detail');

	// An edit of the row itself is saved as well.
	await inputOf(simple, 'detail').fill('all the same');
	await save(page);
	expect((await stored(api)).conditional).toEqual([{ kind: 'simple', detail: 'all the same' }, { kind: 'detailed' }]);
});

test('the notice names a row by its place on screen, also while a sorted field holds it out of its stored place', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const ranked = fieldOf(page, 'ranked');
	const notice = page.locator('main .validation-errors');
	const first = rowsOf(ranked).first();

	// The first row loses its required label and gets the highest number: stored last, but open, so still shown first.
	await openRow(first);
	await inputOf(first, 'label').fill('');
	await inputOf(first, 'n').fill('9');
	expect(await summaries(ranked)).toEqual(['9 --', '2 b', '3 c']);

	await page.keyboard.press('ControlOrMeta+s');
	await expect(notice.locator('li')).toHaveText([/Ranked → Row 1 → Label/]);
	await expect(removeOf(first)).toHaveAccessibleName('Remove 9');
	expect((await stored(api)).ranked).toEqual(VALUES.ranked);

	// Closed, the row goes to its sorted place, the third, and that is what the notice says then.
	await toggleOf(first).click();
	expect(await summaries(ranked)).toEqual(['2 b', '3 c', '9 --']);
	await fieldOf(page, 'title').locator('input').focus();
	await page.keyboard.press('ControlOrMeta+s');
	await expect(notice.locator('li')).toHaveText([/Ranked → Row 3 → Label/]);
	await expect(rowsOf(ranked).last().locator('.ir-mark')).toHaveAccessibleName('Required value missing: Label');
});

test('a read-only field has no handle, menu, remove or add; its rows open to be read, and nothing can be changed', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const locked = fieldOf(page, 'locked');
	await expect(rowsOf(locked)).toHaveCount(3);
	await expect(locked.locator('.ir-handle, .ir-more, .ir-remove, .ir-add, .ir-mark')).toHaveCount(0);
	await expect(locked.locator('.inline-repeater')).toHaveClass(/ir-dimmed/);

	// The rows are dimmed as a disabled stock input is.
	const dim = await fieldOf(page, 'title').evaluate(() => {
		const probe = document.body.appendChild(document.createElement('span'));
		probe.style.backgroundColor = 'var(--theme--form--field--input--background-subdued)';
		const color = getComputedStyle(probe).backgroundColor;
		probe.remove();
		return color;
	});
	await expect(rowsOf(locked).first()).toHaveCSS('background-color', dim);

	// A row still opens, and Expand all is there: the content can be read.
	const first = rowsOf(locked).first();
	await toggleOf(first).click();
	await expect(panelOf(first)).toBeVisible();
	await expect(inputOf(first, 'url')).toHaveValue('https://example.com/a');
	await expect(inputOf(first, 'url')).toBeDisabled();
	await locked.getByRole('button', { name: 'Expand All' }).click();
	await expect(locked.locator('.ir-panel')).toHaveCount(3);

	// Neither Alt+Down nor a key in the form changes anything.
	await toggleOf(first).focus();
	await page.keyboard.press('Alt+ArrowDown');
	expect(await summaries(locked)).toEqual(['video · https://example.com/a', 'photos · https://example.com/b', 'code · https://example.com/c']);
	await expect(edited(page)).toHaveCount(0);
	expect((await stored(api)).locked).toEqual(LINKS);
});

test('in the comparison of two revisions the rows can be opened and read, at full strength, and report nothing', async ({ page, api }) => {
	// Two more revisions of the item, and the form again, which reads them when it opens.
	await api.patch(`/items/${COLLECTION}/${id}`, { links: [LINKS[0], LINKS[1]] });
	await api.patch(`/items/${COLLECTION}/${id}`, { links: LINKS });
	await openItem(page, COLLECTION, id);

	// The field in the page has a row which lacks its required value.
	const links = fieldOf(page, 'links');
	await addOf(links).click();
	await expect(rowsOf(links)).toHaveCount(4);

	await page.getByText('Revisions', { exact: true }).first().click();
	await page.locator('.revision-item').nth(1).click();

	const dialogs = page.locator('#dialog-outlet');
	const shown = dialogs.locator('.field[data-field="links"] .inline-repeater');
	await expect(shown.first()).toBeVisible();
	await expect(shown.first().locator('.ir-row').first()).toBeVisible();

	for (const copy of await shown.all()) {
		// No way to change anything, and not dimmed: the values are there to be read.
		await expect(copy.locator('.ir-handle, .ir-more, .ir-remove, .ir-add, .ir-mark')).toHaveCount(0);
		await expect(copy).not.toHaveClass(/ir-dimmed/);

		const row = copy.locator('.ir-row').first();
		await toggleOf(row).click();
		await expect(panelOf(row)).toBeVisible();
		await expect(inputOf(row, 'url')).toHaveValue('https://example.com/a');
		await expect(inputOf(row, 'url')).toBeDisabled();
	}

	// The copies in the comparison reported nothing: what the field in the page reported still stops the save.
	// (The focus is in the sidebar, where the app does not listen for the key which saves.)
	await page.keyboard.press('Escape');
	await expect(shown).toHaveCount(0);
	await fieldOf(page, 'title').locator('input').focus();
	await page.keyboard.press('ControlOrMeta+s');
	await expect(page.locator('main .validation-errors')).toContainText('Links → Row 4 → Service');
	expect((await stored(api)).links).toHaveLength(3);
});

test('a value which is not a list is shown with a warning, and Add asks before it replaces it', async ({ page, api }) => {
	for (const item of [wrongText, wrongObject]) {
		await openItem(page, COLLECTION, item);

		const wrong = fieldOf(page, 'wrong');
		await expect(wrong.locator('.inline-repeater > .v-notice')).toContainText('not compatible with the repeater');
		await expect(wrong.locator('.inline-repeater > .v-notice')).toHaveClass(/warning/);
		await expect(wrong.locator('.ir-row')).toHaveCount(0);
		await expect(wrong.getByRole('button', { name: 'Expand All' })).toHaveCount(0);
	}

	// Add would lose what the field holds, so it asks. Cancel leaves everything as it is.
	const wrong = fieldOf(page, 'wrong');
	const dialog = page.locator('#dialog-outlet .v-card');

	await addOf(wrong).click();
	await expect(dialog).toContainText('Replace the current value?');
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(wrong.locator('.inline-repeater > .v-notice')).toBeVisible();
	await expect(edited(page)).toHaveCount(0);

	await addOf(wrong).click();
	await dialog.getByRole('button', { name: 'Replace' }).click();
	await expect(rowsOf(wrong)).toHaveCount(1);
	await expect(inputOf(rowsOf(wrong).first(), 'name')).toBeFocused();
	await inputOf(rowsOf(wrong).first(), 'name').fill('Now a row');

	await save(page);
	expect((await stored(api, wrongObject)).wrong).toEqual([{ name: 'Now a row' }]);
	await api.patch(`/items/${COLLECTION}/${wrongObject}`, { wrong: { not: 'a list' } });
});

test('a related item whose value is not a list still opens in a drawer', async ({ page }) => {
	await openItem(page, PARENTS, parent);

	await fieldOf(page, 'child').locator('.item-actions [data-icon="edit"]').click();

	const drawer = page.locator('#dialog-outlet .v-drawer');
	await expect(fieldOf(drawer, 'wrong').locator('.inline-repeater > .v-notice')).toContainText('not compatible with the repeater');
	await expect(fieldOf(drawer, 'title').locator('input')).toHaveValue('Holds text');

	// The other fields of the related item draw, and nothing in the page gave up.
	await expect(addOf(fieldOf(drawer, 'mixed'))).toBeVisible();
	await expect(fieldOf(drawer, 'empty').locator('.inline-repeater')).toContainText('Nothing here yet');
	await expect(page.getByText('An unexpected error occurred')).toHaveCount(0);
});

test('elements of the list which are not objects are shown, cannot be opened, can be moved and removed and are otherwise kept', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const mixed = fieldOf(page, 'mixed');
	await expect(rowsOf(mixed)).toHaveCount(3);

	// Two rows without a toggle, and one which is a row.
	await expect(mixed.locator('button.ir-toggle')).toHaveCount(1);
	await expect(mixed.locator('.ir-fixed')).toHaveCount(2);
	await expect(removeOf(rowsOf(mixed).first())).toHaveAccessibleName('Remove Row 1');

	// The row is edited and moved to the top: the others are stored as they were.
	const row = rowsOf(mixed).last();
	await toggleOf(row).click();
	await inputOf(row, 'name').fill('Edited');
	await toggleOf(row).focus();
	await page.keyboard.press('Alt+ArrowUp');
	await page.keyboard.press('Alt+ArrowUp');
	await save(page);
	expect((await stored(api)).mixed).toEqual([{ name: 'Edited' }, null, 'some text']);

	// An element which is no row is moved like one, by its menu, and cannot be copied: there is nothing to edit in a copy.
	await menuOf(rowsOf(mixed).nth(1)).click();
	await expect(menu(page).getByRole('button', { name: 'Duplicate' })).toBeDisabled();
	await menu(page).getByRole('button', { name: 'Move down' }).click();
	await expect(mixed.locator('button.ir-toggle')).toHaveCount(1);
	await save(page);
	expect((await stored(api)).mixed).toEqual([{ name: 'Edited' }, 'some text', null]);

	await removeOf(rowsOf(mixed).nth(1)).click();
	await expect(rowsOf(mixed)).toHaveCount(2);
	await save(page);
	expect((await stored(api)).mixed).toEqual([{ name: 'Edited' }, null]);
});

test('without sub-fields there is a notice and nothing to add; an empty list shows its own text, and the add button its label', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const bare = fieldOf(page, 'bare');
	await expect(bare.locator('.inline-repeater > .v-notice')).toHaveText('This form has no visible fields.');
	await expect(bare.locator('.ir-add, .ir-row')).toHaveCount(0);

	const empty = fieldOf(page, 'empty');
	await expect(empty.locator('.inline-repeater > .v-notice')).toHaveText('Nothing here yet');
	await expect(addOf(empty)).toHaveText('Create New');
	await expect(addOf(fieldOf(page, 'quick'))).toHaveText('Add a link');
});

test('at the limit there is no add button and no Duplicate, and both return when a row is removed', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const limited = fieldOf(page, 'limited');
	await expect(addOf(limited)).toBeVisible();

	await addOf(limited).click();
	await expect(rowsOf(limited)).toHaveCount(2);
	await expect(addOf(limited)).toHaveCount(0);

	// Expand all and Collapse all stay at the end of the line without the add button.
	const all = (await limited.locator('.ir-all').boundingBox())!;
	const list = (await limited.locator('.ir-list').boundingBox())!;
	expect(Math.round(all.x + all.width)).toBe(Math.round(list.x + list.width));

	await menuOf(rowsOf(limited).first()).click();
	await expect(menu(page).getByRole('button', { name: 'Duplicate' })).toBeDisabled();
	await page.keyboard.press('Escape');

	await removeOf(rowsOf(limited).last()).click();
	await expect(rowsOf(limited)).toHaveCount(1);
	await expect(addOf(limited)).toBeVisible();
	await menuOf(rowsOf(limited).first()).click();
	await expect(menu(page).getByRole('button', { name: 'Duplicate' })).toBeEnabled();
});

test('without the buttons there is no Expand All and no Collapse All, any number of rows still open, and at the limit the line holds the count alone', async ({
	page,
}) => {
	await openItem(page, COLLECTION, id);

	const plain = fieldOf(page, 'plain');
	const bar = plain.locator('.inline-repeater > .ir-bar');
	await expect(rowsOf(plain)).toHaveCount(2);

	// Two rows, which is when the buttons are shown otherwise: only the add button is left.
	await expect(addOf(plain)).toBeVisible();
	await expect(bar.locator('.ir-all')).toHaveCount(0);
	await expect(bar.getByRole('button')).toHaveCount(1);
	await expect(plain.getByRole('button', { name: 'Expand All' })).toHaveCount(0);
	await expect(plain.getByRole('button', { name: 'Collapse All' })).toHaveCount(0);

	// Each row opens and closes as in any other field.
	const [first, second] = await rowsOf(plain).all();
	await toggleOf(first!).click();
	await toggleOf(second!).click();
	await expect(plain.locator('.ir-panel')).toHaveCount(2);
	await toggleOf(first!).click();
	await expect(panelOf(first!)).toHaveCount(0);
	await expect(panelOf(second!)).toBeVisible();

	// At the limit the add button goes, and the line holds the count of the rows and no button at all.
	await addOf(plain).click();
	await expect(rowsOf(plain)).toHaveCount(3);
	await expect(bar.getByRole('button')).toHaveCount(0);
	await expect(bar.locator('.ir-count')).toHaveText('3 of 3');

	// A field without the option, with as many rows, has both buttons.
	await expect(fieldOf(page, 'links').locator('.inline-repeater > .ir-bar .ir-all').getByRole('button')).toHaveCount(2);
});

test('where one row is open at a time, opening a row closes the one which was open: by a click, by the keyboard, by Add and by Duplicate', async ({
	page,
	api,
}) => {
	await openItem(page, COLLECTION, id);

	const single = fieldOf(page, 'single');
	const panels = single.locator('.ir-panel');
	await expect(rowsOf(single)).toHaveCount(4);
	const [first, second, third] = await rowsOf(single).all();

	// A row of another field is open, and stays so whatever happens here.
	const other = rowsOf(fieldOf(page, 'plain')).first();
	await toggleOf(other).click();
	await expect(panelOf(other)).toBeVisible();

	// With one row open at most there is nothing for Expand All and Collapse All to do.
	await expect(single.locator('.ir-all')).toHaveCount(0);
	await expect(single.getByRole('button', { name: 'Expand All' })).toHaveCount(0);

	await toggleOf(first!).click();
	await expect(panelOf(first!)).toBeVisible();

	// A click on another row opens it and closes the first.
	await toggleOf(second!).click();
	await expect(panelOf(second!)).toBeVisible();
	await expect(panels).toHaveCount(1);
	await expect(toggleOf(first!)).toHaveAttribute('aria-expanded', 'false');
	await expect(toggleOf(second!)).toHaveAttribute('aria-expanded', 'true');

	// So does Enter on the toggle of a third, and the focus stays on it.
	await page.keyboard.press('ArrowDown');
	await expect(toggleOf(third!)).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(panelOf(third!)).toBeVisible();
	await expect(panels).toHaveCount(1);
	await expect(toggleOf(third!)).toBeFocused();

	// The open row closes like any other, and then none is open.
	await page.keyboard.press('Enter');
	await expect(panels).toHaveCount(0);

	// What was typed into a row is in the list when the row is closed by another.
	await toggleOf(first!).click();
	await inputOf(first!, 'place').fill('By the gate');
	await toggleOf(second!).click();
	await expect(panels).toHaveCount(1);
	await expect(panelOf(second!)).toBeVisible();

	// Add closes the open row and opens the new one, with the focus in its form.
	await addOf(single).click();
	await expect(rowsOf(single)).toHaveCount(5);
	const added = rowsOf(single).last();
	await expect(panelOf(added)).toBeVisible();
	await expect(panels).toHaveCount(1);
	await expect(inputOf(added, 'name')).toBeFocused();
	await inputOf(added, 'name').fill('Fifth');

	// Duplicate closes it in turn: the copy is the one row which is open.
	await menuOf(first!).click();
	await menu(page).getByRole('button', { name: 'Duplicate' }).click();
	await expect(rowsOf(single)).toHaveCount(6);
	const copy = rowsOf(single).nth(1);
	await expect(panelOf(copy)).toBeVisible();
	await expect(panels).toHaveCount(1);
	await expect(inputOf(copy, 'name')).toBeFocused();

	await expect(panelOf(other)).toBeVisible();

	await save(page);
	const gate = { name: 'First', place: 'By the gate' };
	expect((await stored(api)).single).toEqual([gate, gate, { name: 'Second' }, { name: 'Third' }, { name: 'Fourth' }, { name: 'Fifth' }]);
});

test('where one row is open at a time, the row which is opened stays where it is in the window while the row above it closes', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const single = fieldOf(page, 'single');
	const [first, , third] = await rowsOf(single).all();

	await openRow(first!);
	const height = (await panelOf(first!).boundingBox())!.height;
	expect(height).toBeGreaterThan(200);

	// The third row in the middle of the window, with more of the page above than the open row is high.
	await toggleOf(third!).evaluate((element) => element.scrollIntoView({ block: 'center' }));
	const was = await scrolled(toggleOf(third!));
	const before = await topOf(toggleOf(third!));
	expect(was).toBeGreaterThan(height);

	// The first row closes above it and takes its height away. The page is scrolled by as much, so the row which
	// was clicked is still under the pointer.
	await toggleOf(third!).click();
	await expect(panelOf(third!)).toBeVisible();
	await expect(panelOf(first!)).toHaveCount(0);
	await settled(single);

	expect(Math.abs((await topOf(toggleOf(third!))) - before)).toBeLessThanOrEqual(1);
	expect(Math.abs(was - (await scrolled(toggleOf(third!))) - height)).toBeLessThanOrEqual(2);

	// A row which closes below the one which is opened moves nothing above it: the page stays as it is.
	const here = await scrolled(toggleOf(first!));
	const place = await topOf(toggleOf(first!));
	await toggleOf(first!).click();
	await expect(panelOf(first!)).toBeVisible();
	await expect(panelOf(third!)).toHaveCount(0);
	await settled(single);

	expect(Math.abs((await topOf(toggleOf(first!))) - place)).toBeLessThanOrEqual(1);
	expect(Math.abs((await scrolled(toggleOf(first!))) - here)).toBeLessThanOrEqual(1);

	// A new row is opened under an open one which closes: it stays in the window, with the focus in its form.
	await addOf(single).click();
	const added = rowsOf(single).last();
	await expect(panelOf(added)).toBeVisible();
	await expect(panelOf(first!)).toHaveCount(0);
	await settled(single);

	await expect(inputOf(added, 'name')).toBeFocused();
	await expect(inputOf(added, 'name')).toBeInViewport({ ratio: 1 });
	await expect(toggleOf(added)).toBeInViewport({ ratio: 1 });
});

test('where one row is open at a time in a sorted field, the row which closes goes to its place and the one which is opened keeps its own', async ({
	page,
	api,
}) => {
	await openItem(page, COLLECTION, id);

	const timed = fieldOf(page, 'timed');
	const days = async () => (await summaries(timed)).map((summary) => summary.split(':')[0]);
	const monday = () => rowsOf(timed).filter({ hasText: 'Monday' }).first();
	const sunday = () => rowsOf(timed).filter({ hasText: 'Sunday' }).first();

	// Monday now opens after Saturday. Its row is open, so it stays first on screen.
	await openRow(monday());
	await inputOf(monday(), 'opens').fill('11:00');
	expect(await days()).toEqual(['Monday', 'Saturday', 'Sunday']);

	await toggleOf(sunday()).evaluate((element) => element.scrollIntoView({ block: 'center' }));
	const before = await topOf(toggleOf(sunday()));

	// Opening Sunday closes Monday, which goes to its sorted place at once. Sunday is third as before, and where it was.
	await toggleOf(sunday()).click();
	await expect(panelOf(sunday())).toBeVisible();
	await expect(timed.locator('.ir-panel')).toHaveCount(1);
	await settled(timed);

	expect(await days()).toEqual(['Saturday', 'Monday', 'Sunday']);
	expect(Math.abs((await topOf(toggleOf(sunday()))) - before)).toBeLessThanOrEqual(1);

	await save(page);
	expect((await stored(api)).timed).toEqual([
		{ day: 'Saturday', opens: '10:00' },
		{ day: 'Monday', opens: '11:00' },
		{ day: 'Sunday', opens: '12:00' },
	]);
});

test('a field with a limit says how many rows it has of how many, in the colour of an error once it is full', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const limited = fieldOf(page, 'limited');
	const count = limited.locator('.inline-repeater > .ir-bar > .ir-count');
	const colour = () => count.evaluate((element) => getComputedStyle(element).color);
	const token = (name: string) =>
		page.evaluate((property) => {
			const probe = document.body.appendChild(document.createElement('span'));
			probe.style.color = `var(${property})`;
			const value = getComputedStyle(probe).color;
			probe.remove();
			return value;
		}, name);

	// One row of two: beside the add button, in the colour of a note.
	await expect(count).toHaveText('1 of 2');
	await expect(count).not.toHaveClass(/ir-full/);
	expect(await colour()).toBe(await token('--theme--foreground-subdued'));
	expect((await count.boundingBox())!.x).toBeGreaterThan((await addOf(limited).boundingBox())!.x);

	// Full: the add button is gone, and the count says why.
	await addOf(limited).click();
	await expect(count).toHaveText('2 of 2');
	await expect(count).toHaveClass(/ir-full/);
	expect(await colour()).toBe(await token('--theme--danger'));

	await removeOf(rowsOf(limited).last()).click();
	await expect(count).toHaveText('1 of 2');
	await expect(count).not.toHaveClass(/ir-full/);

	// No limit, no count. A read-only field cannot be added to, and has none either, whatever its limit is.
	await expect(fieldOf(page, 'links').locator('.ir-count')).toHaveCount(0);
	await expect(rowsOf(fieldOf(page, 'sealed'))).toHaveCount(2);
	await expect(fieldOf(page, 'sealed').locator('.ir-count')).toHaveCount(0);
});

test('a limit of nothing is no limit: the field is added to and counts nothing', async ({ page, api }) => {
	const before = (await api.get(`/fields/${COLLECTION}/limited`)).meta.options;

	try {
		// The settings take one or more. Nothing but the API, or a file of the schema, writes this.
		await api.patch(`/fields/${COLLECTION}/limited`, { meta: { options: { ...before, limit: 0 } } });
		await openItem(page, COLLECTION, id);

		const limited = fieldOf(page, 'limited');
		await expect(rowsOf(limited)).toHaveCount(1);
		await expect(limited.locator('.ir-count')).toHaveCount(0);

		// More rows than the two it took before.
		await addOf(limited).click();
		await addOf(limited).click();
		await expect(rowsOf(limited)).toHaveCount(3);
		await expect(addOf(limited)).toBeVisible();
		await expect(limited.locator('.ir-count')).toHaveCount(0);

		await menuOf(rowsOf(limited).first()).click();
		await expect(menu(page).getByRole('button', { name: 'Duplicate' })).toBeEnabled();
		await page.keyboard.press('Escape');
	} finally {
		await api.patch(`/fields/${COLLECTION}/limited`, { meta: { options: before } });
	}
});

test('a field can start with its first row open, or with all of them, and keeps what the user opened and closed through a save', async ({ page }) => {
	const go = async (key: number, title: string) => {
		await page.evaluate(
			(path) =>
				(
					document.querySelector('#app') as unknown as {
						__vue_app__: { config: { globalProperties: { $router: { push: (to: string) => unknown } } } };
					}
				).__vue_app__.config.globalProperties.$router.push(path),
			`/content/${COLLECTION}/${key}`,
		);

		await expect(fieldOf(page, 'title').locator('input')).toHaveValue(title);
	};

	await openItem(page, COLLECTION, id);

	const opened = fieldOf(page, 'opened');
	const wide = fieldOf(page, 'wide');
	const solo = fieldOf(page, 'solo');
	const open = (field: Locator) => rowsOf(field).locator(':scope > .ir-header > .ir-toggle[aria-expanded="true"]');

	// The first row, and it alone.
	await expect(rowsOf(opened)).toHaveCount(3);
	await expect(panelOf(rowsOf(opened).first())).toBeVisible();
	await expect(opened.locator('.ir-panel')).toHaveCount(1);
	await expect(inputOf(rowsOf(opened).first(), 'name')).toHaveValue('One');

	// All rows which have a form: the first element of this list is no row and has none.
	await expect(rowsOf(wide)).toHaveCount(3);
	await expect(wide.locator('.ir-panel')).toHaveCount(2);
	await expect(open(wide)).toHaveCount(2);

	// All rows of a field which opens one at a time: the first.
	await expect(solo.locator('.ir-panel')).toHaveCount(1);
	await expect(panelOf(rowsOf(solo).first())).toBeVisible();

	// A field which says nothing starts closed, and opening rows by itself changed nothing.
	await expect(fieldOf(page, 'links').locator('.ir-panel')).toHaveCount(0);
	await expect(edited(page)).toHaveCount(0);

	// The user closes the first row and opens the third, and closes a row of the other field.
	await toggleOf(rowsOf(opened).first()).click();
	await toggleOf(rowsOf(opened).nth(2)).click();
	await toggleOf(rowsOf(wide).last()).click();
	await expect(opened.locator('.ir-panel')).toHaveCount(1);
	await expect(wide.locator('.ir-panel')).toHaveCount(1);

	// After a save of the item that is how they are: the start is for a list which arrives, not for one which is back.
	await fieldOf(page, 'title').locator('input').fill('An item, saved');
	await save(page);
	await expect(fieldOf(page, 'title').locator('input')).toHaveValue('An item, saved');
	await expect(panelOf(rowsOf(opened).nth(2))).toBeVisible();
	await expect(opened.locator('.ir-panel')).toHaveCount(1);
	await expect(panelOf(rowsOf(wide).nth(1))).toBeVisible();
	await expect(wide.locator('.ir-panel')).toHaveCount(1);

	// Another item is a list of its own, and starts as the field says. So does this one when it is opened again.
	await go(still, 'Never changed');
	await expect(panelOf(rowsOf(opened).first())).toBeVisible();
	await expect(opened.locator('.ir-panel')).toHaveCount(1);
	await expect(wide.locator('.ir-panel')).toHaveCount(2);

	await go(id, 'An item, saved');
	await expect(panelOf(rowsOf(opened).first())).toBeVisible();
	await expect(opened.locator('.ir-panel')).toHaveCount(1);
	await expect(wide.locator('.ir-panel')).toHaveCount(2);
	await expect(edited(page)).toHaveCount(0);
});

test("a text is the project's translation, else the app's own text in the language of the user, else English", async ({ browser, api }) => {
	const WHO = { email: 'repeater-translator@example.com', password: 'sandbox-translator' };
	const LANGUAGE = 'de-DE';

	// What a project writes in Settings, Translations. "Duplicate" is a text the app has too: the project's wins.
	const OWN: Record<string, string> = {
		'inline-repeater.move_up': 'Nach oben',
		'inline-repeater.duplicate': 'Verdoppeln',
		'inline-repeater.limit_count': '{count} von {limit}',
		'inline-repeater.row': 'Zeile {number}',
		'inline-repeater.actions': 'Aktionen für {row}',
		'inline-repeater.remove_question': '"{row}" entfernen?',
		'inline-repeater.expand': 'Zeilen öffnen',
		'inline-repeater.expand_single': 'Einzeln',
	};

	const clean = async () => {
		for (const user of await api.get<{ id: string }[]>(`/users?filter[email][_eq]=${WHO.email}&fields=id`)) await api.delete(`/users/${user.id}`);
		for (const entry of await api.get<{ id: string }[]>('/translations?filter[key][_starts_with]=inline-repeater.&fields=id&limit=-1')) {
			await api.delete(`/translations/${entry.id}`);
		}
	};

	await clean();

	let session: Awaited<ReturnType<typeof signedIn>> | undefined;

	try {
		// Somebody who reads the app in German, so no other test reads these translations.
		const { role } = await api.get<{ role: string }>('/users/me?fields=role');
		await api.post('/users', { ...WHO, role, language: LANGUAGE });
		await api.post(
			'/translations',
			Object.entries(OWN).map(([key, value]) => ({ key, value, language: LANGUAGE })),
		);

		session = await signedIn(browser, {}, WHO);
		const german = session.page;

		await openItem(german, COLLECTION, still);
		await expect(german.locator('html')).toHaveAttribute('lang', LANGUAGE);

		const links = fieldOf(german, 'links');
		const second = rowsOf(links).nth(1);

		// The project's: a name with a value in it, the menu, the count, the question.
		await expect(menuOf(second)).toHaveAccessibleName('Aktionen für photos · https://example.com/b');
		await menuOf(second).click();
		await expect(menu(german).getByRole('button')).toHaveText(['Verdoppeln', 'Nach oben', 'Move down']);
		await german.keyboard.press('Escape');
		await expect(fieldOf(german, 'limited').locator('.ir-count')).toHaveText('1 von 2');

		await removeOf(second).click();
		const dialog = german.locator('#dialog-outlet .v-card');
		await expect(dialog.locator('.v-card-title')).toHaveText('"photos · https://example.com/b" entfernen?');

		// The app's, where the project has none: the two buttons of the question, and the add button.
		await expect(dialog.getByRole('button')).toHaveText(['Abbrechen', 'Item entfernen']);
		await german.keyboard.press('Escape');
		await expect(addOf(fieldOf(german, 'limited'))).toHaveText('Neu anlegen');

		// English, where neither has one: "Move down" above, and the name of the remove button.
		await expect(removeOf(second)).toHaveAccessibleName('Remove photos · https://example.com/b');

		// The settings: an option and a choice of the project's, the rest the app's or English.
		await german.goto(`/admin/settings/data-model/${COLLECTION}/single`);
		const drawer = german.locator('#dialog-outlet .v-drawer').first();
		await drawer.getByText('Benutzeroberfläche', { exact: true }).first().click();
		const option = (key: string) => drawer.locator(`.inline-repeater-options > .field[data-field="${key}"]`);

		await expect(option('expand').locator('.field-name')).toHaveText('Zeilen öffnen');
		await expect(option('expand').locator('input')).toHaveValue('Einzeln');
		await expect(option('start').locator('.field-name')).toHaveText('Starting Rows');
		await expect(option('start').locator('input')).toHaveValue('Alle geschlossen');
		await expect(option('template').locator('.field-name')).toHaveText('Vorlage');

		// A row without a summary is named by the project's text, with its number: one which was just added.
		await openItem(german, COLLECTION, still);
		await addOf(fieldOf(german, 'limited')).click();
		await expect(toggleOf(rowsOf(fieldOf(german, 'limited')).last())).toHaveAccessibleName('Zeile 2');
		await expect(fieldOf(german, 'limited').locator('.ir-count')).toHaveText('2 von 2');

		session.quiet();
	} finally {
		await session?.context.close();
		await clean();
	}
});

test('the settings say which sub-fields are left out of the rows: one without a key, and a key which is used twice', async ({ page, api }) => {
	const before = (await api.get(`/fields/${COLLECTION}/links`)).meta.options;

	try {
		const nameless = { field: '', name: '', type: 'string', meta: { field: '', type: 'string', interface: 'input' } };
		await api.patch(`/fields/${COLLECTION}/links`, { meta: { options: { ...LINK_OPTIONS, fields: [...LINK_FIELDS, LINK_FIELDS[1], nameless] } } });

		await page.goto(`/admin/settings/data-model/${COLLECTION}/links`);
		const drawer = page.locator('#dialog-outlet .v-drawer').first();
		await drawer.getByText('Interface', { exact: true }).first().click();

		const form = drawer.locator('.inline-repeater-options');
		const notice = form.locator(':scope > .field[data-field="dropped"] .v-notice');

		await expect(notice).toHaveText(
			'Sub-fields without a key are left out of the rows: 1. A key can be used once. Only the first sub-field is kept for: url.',
		);
		await expect(notice).toHaveClass(/warning/);

		// It stands above the sub-fields, which still list every entry, and has no label of its own.
		const rows = form.locator(':scope > .field[data-field="fields"] .repeater .v-list-item');
		await expect(rows).toHaveCount(4);
		expect((await notice.boundingBox())!.y).toBeLessThan((await rows.first().boundingBox())!.y);
		await expect(form.locator(':scope > .field[data-field="dropped"] .field-label')).toHaveCount(0);

		// Taking the second `url` away leaves the one without a key.
		await rows.nth(2).locator('.item-actions .v-icon').click();
		await page.locator('#dialog-outlet .v-card-actions').last().getByRole('button', { name: 'Delete' }).click();
		await expect(rows).toHaveCount(3);
		await expect(notice).toHaveText('Sub-fields without a key are left out of the rows: 1.');
	} finally {
		await api.patch(`/fields/${COLLECTION}/links`, { meta: { options: before } });
	}

	// A field whose sub-fields are all there has no notice.
	await page.goto(`/admin/settings/data-model/${COLLECTION}/quick`);
	const drawer = page.locator('#dialog-outlet .v-drawer').first();
	await drawer.getByText('Interface', { exact: true }).first().click();
	await expect(drawer.locator('.inline-repeater-options > .field[data-field="fields"]')).toBeVisible();
	await expect(drawer.locator('.inline-repeater-options > .field[data-field="dropped"]')).toHaveCount(0);
});

test('a new row starts with the default values of its sub-fields; a read-only sub-field cannot be edited and a hidden one is not in the form', async ({
	page,
	api,
}) => {
	await openItem(page, COLLECTION, id);

	const fresh = fieldOf(page, 'fresh');
	const first = rowsOf(fresh).first();

	// The stored row: its own values, the read-only one disabled, and no input for the hidden one.
	await toggleOf(first).click();
	await expect(inputOf(first, 'status')).toHaveValue('closed');
	await expect(inputOf(first, 'code')).toHaveValue('B2');
	await expect(inputOf(first, 'code')).toBeDisabled();
	await expect(inputOf(first, 'status')).toBeEnabled();
	await expect(panelOf(first).locator('.field[data-field="secret"]')).toHaveCount(0);

	// A new row has the defaults, in its form and in what is stored.
	await addOf(fresh).click();
	const added = rowsOf(fresh).last();
	await expect(inputOf(added, 'name')).toBeFocused();
	await expect(inputOf(added, 'status')).toHaveValue('open');
	await expect(inputOf(added, 'code')).toHaveValue('A1');
	await expect(inputOf(added, 'code')).toBeDisabled();
	await inputOf(added, 'name').fill('New');

	await save(page);
	expect((await stored(api)).fresh).toEqual([
		{ name: 'Stored', status: 'closed', code: 'B2', secret: 'kept' },
		{ name: 'New', status: 'open', code: 'A1' },
	]);
});

test('the settings of a sub-field take a default value, read by its type, and whether it is read-only or hidden', async ({ page, api }) => {
	const before = (await api.get(`/fields/${COLLECTION}/fresh`)).meta.options;

	try {
		await page.goto(`/admin/settings/data-model/${COLLECTION}/fresh`);
		const drawer = page.locator('#dialog-outlet .v-drawer').first();
		await drawer.getByText('Interface', { exact: true }).first().click();

		const rows = drawer.locator('.inline-repeater-options > .field[data-field="fields"] .repeater .v-list-item');
		await expect(rows).toHaveCount(4);

		const form = () => page.locator('#dialog-outlet .v-drawer').last().locator('.v-form').first();
		const field = (key: string) => form().locator(`.field[data-field="${key}"]`);
		const done = async () => {
			await page.locator('#dialog-outlet .v-drawer').last().locator('.header-bar button:has([data-icon="check"])').first().click();
			await expect(page.locator('#dialog-outlet .v-drawer')).toHaveCount(1);
		};

		// What is stored is shown: the default as text, and the two switches.
		await rows.nth(2).click();
		await expect(field('field').locator('input')).toHaveValue('code');
		await expect(field('default_value').locator('input')).toHaveValue('A1');
		await expect(field('readonly').locator('.v-checkbox')).toHaveClass(/checked/);
		await expect(field('hidden').locator('.v-checkbox')).not.toHaveClass(/checked/);
		await expect(field('default_value').locator('.type-note')).not.toBeEmpty();

		// Key and type, width and default, then the three switches: two to a line.
		const top = async (key: string) => (await field(key).boundingBox())!.y;
		expect(await top('width')).toBe(await top('default_value'));
		expect(await top('required')).toBe(await top('readonly'));
		expect(await top('hidden')).toBeGreaterThan(await top('readonly'));

		// No longer read-only, and without a default.
		await field('readonly').locator('.v-checkbox').click();
		await field('default_value').locator('input').fill('');
		await done();

		// The first sub-field becomes a number with a default, which is stored as a number, and is hidden.
		await rows.nth(0).click();
		await expect(field('field').locator('input')).toHaveValue('name');
		await field('type').locator('.v-select').click();
		await menu(page).getByText('Integer', { exact: true }).click();
		await field('default_value').locator('input').fill('7');
		await field('hidden').locator('.v-checkbox').click();
		await done();

		await drawer.locator('.header-bar button:has([data-icon="check"])').first().click();
		await expect(page.locator('#dialog-outlet .v-drawer')).toHaveCount(0);

		const after = (await api.get(`/fields/${COLLECTION}/fresh`)).meta.options.fields as {
			field: string;
			type: string;
			meta: Record<string, unknown>;
			schema?: unknown;
		}[];

		expect(after.map((entry) => entry.field)).toEqual(['name', 'status', 'code', 'secret']);
		expect(after[0]).toMatchObject({ type: 'integer', schema: { default_value: 7 }, meta: { type: 'integer', hidden: true } });
		expect(after[0]!.meta).not.toHaveProperty('default_value');
		expect(after[1]!.schema).toEqual({ default_value: 'open' });
		expect(after[2]).not.toHaveProperty('schema');
		expect(after[2]!.meta['readonly']).toBe(false);
		expect(after[3]!.meta['hidden']).toBe(true);
	} finally {
		await api.patch(`/fields/${COLLECTION}/fresh`, { meta: { options: before } });
	}
});

test('the settings of a field without options take its sub-fields from the drawer, one by one, and store them in the stock shape', async ({ page, api }) => {
	const before = (await api.get(`/fields/${COLLECTION}/bare`)).meta.options;

	try {
		await page.goto(`/admin/settings/data-model/${COLLECTION}/bare`);
		const drawer = page.locator('#dialog-outlet .v-drawer').first();
		await drawer.getByText('Interface', { exact: true }).first().click();

		const form = drawer.locator('.inline-repeater-options');
		const option = (key: string) => form.locator(`:scope > .field[data-field="${key}"]`);
		const rows = option('fields').locator('.repeater .v-list-item');
		const sub = () => page.locator('#dialog-outlet .v-drawer').last().locator('.v-form').first();
		const done = async () => {
			await page.locator('#dialog-outlet .v-drawer').last().locator('.header-bar button:has([data-icon="check"])').first().click();
			await expect(page.locator('#dialog-outlet .v-drawer')).toHaveCount(1);
		};

		// Nothing is stored: every option shows its default, no sub-field is listed, and nothing is marked as edited.
		await expect(rows).toHaveCount(0);
		await expect(option('template').locator('input')).toHaveAttribute('placeholder', '{{key}}');
		await expect(option('expand').locator('input')).toHaveValue('Multiple');
		await expect(option('start').locator('input')).toHaveValue('All Closed');
		await expect(option('confirmRemove').locator('.v-checkbox')).toHaveClass(/checked/);
		await expect(form.locator('.field-label.edited')).toHaveCount(0);

		// The first sub-field: a key, and the interface from the app's own picker.
		await option('fields').getByRole('button', { name: 'Create New' }).click();
		await sub().locator('.field[data-field="field"] input').fill('title');
		await expect(sub().locator('.field[data-field="type"] input')).toHaveValue('String');
		await sub().locator('.field[data-field="interface"] .v-select').click();
		await menu(page).getByText('Input', { exact: true }).first().click();
		await done();

		await expect(rows).toHaveCount(1);
		await expect(rows.locator('.render-template')).toHaveText(['title · input']);

		// The template a row gets without one is the first sub-field.
		await expect(option('template').locator('input')).toHaveAttribute('placeholder', '{{title}}');

		// A second one, of another type.
		await option('fields').getByRole('button', { name: 'Create New' }).click();
		await sub().locator('.field[data-field="field"] input').fill('count');
		await sub().locator('.field[data-field="type"] .v-select').click();
		await menu(page).getByText('Integer', { exact: true }).click();
		await done();
		await expect(rows).toHaveCount(2);

		// The first is taken away again, and the second is the first then.
		await rows.first().locator('.item-actions .v-icon').click();
		await page.locator('#dialog-outlet .v-card-actions').last().getByRole('button', { name: 'Delete' }).click();
		await expect(rows).toHaveCount(1);
		await expect(option('template').locator('input')).toHaveAttribute('placeholder', '{{count}}');

		await drawer.locator('.header-bar button:has([data-icon="check"])').first().click();
		await expect(page.locator('#dialog-outlet .v-drawer')).toHaveCount(0);

		// One definition in the shape of the stock Repeater, and no option which was not touched.
		const after = (await api.get(`/fields/${COLLECTION}/bare`)).meta.options as { fields: Row[] };
		expect(Object.keys(after)).toEqual(['fields']);
		expect(after.fields).toHaveLength(1);
		expect(after.fields[0]).toMatchObject({ field: 'count', name: 'count', type: 'integer', meta: { field: 'count', type: 'integer' } });

		// The field draws its rows now, and can be added to.
		await openItem(page, COLLECTION, id);
		const bare = fieldOf(page, 'bare');
		await expect(rowsOf(bare)).toHaveCount(1);
		await expect(bare.locator('.inline-repeater > .v-notice')).toHaveCount(0);
		await expect(addOf(bare)).toBeVisible();
	} finally {
		await api.patch(`/fields/${COLLECTION}/bare`, { meta: { options: before } });
	}
});

test('a value which is put back from outside while the form is open closes its rows, and nothing of the old list is left', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const links = fieldOf(page, 'links');
	const second = rowsOf(links).nth(1);

	await openRow(second);
	await inputOf(second, 'url').fill('https://example.com/changed');
	expect(await summaries(links)).toEqual(['video · https://example.com/a', 'photos · https://example.com/changed', 'code · https://example.com/c']);
	await expect(edited(page)).not.toHaveCount(0);

	// All changes of the item are discarded, which the app does at once while nobody else is editing the item: the
	// field gets the list it started with, which is not the one it wrote.
	await page.locator('.header-bar [data-icon="more_vert"]').last().click();
	await menu(page).getByText('Discard All Changes', { exact: true }).click();

	await expect(edited(page)).toHaveCount(0);
	expect(await summaries(links)).toEqual(['video · https://example.com/a', 'photos · https://example.com/b', 'code · https://example.com/c']);

	// Nothing says which row of the new list is which of the old one: all are closed, and open again as any row.
	await expect(links.locator('.ir-panel')).toHaveCount(0);
	await toggleOf(second).click();
	await expect(inputOf(second, 'url')).toHaveValue('https://example.com/b');
	await expect(edited(page)).toHaveCount(0);
});

test('in a sorted field a menu of the open row does not let it go, another field does, and so does another field of a drawer', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const shifts = fieldOf(page, 'shifts');
	const first = () => rowsOf(shifts).filter({ hasText: 'early' }).first();

	// The early shift now opens last. Its row is open, so it stays first.
	await openRow(first());
	await inputOf(first(), 'opens').fill('13:00');
	expect(await summaries(shifts)).toEqual(['13:00 early', '12:00 late']);

	// The menu of its dropdown is drawn elsewhere in the page. The focus going there has not left the field.
	await panelOf(first()).locator('.field[data-field="kind"] .v-select').click();
	await expect(menu(page).getByText('Late', { exact: true })).toBeVisible();
	expect(await summaries(shifts)).toEqual(['13:00 early', '12:00 late']);
	await page.keyboard.press('Escape');
	await expect(menu(page)).toHaveCount(0);
	expect(await summaries(shifts)).toEqual(['13:00 early', '12:00 late']);

	// Another field of the form has it, and the row goes to its sorted place, still open.
	await fieldOf(page, 'title').locator('input').click();
	expect(await summaries(shifts)).toEqual(['12:00 late', '13:00 early']);
	await expect(panelOf(first())).toBeVisible();

	// The same item in a drawer. Every field of a drawer is drawn where the app draws its dialogs, and one of them
	// taking the focus has left the field all the same.
	await page.goto('/admin/content');
	await openItem(page, PARENTS, parentOfMain);
	await fieldOf(page, 'child').locator('.item-actions [data-icon="edit"]').click();

	const drawer = page.locator('#dialog-outlet .v-drawer');
	const hours = fieldOf(drawer, 'hours');
	const days = async () => (await summaries(hours)).map((summary) => summary.split(':')[0]);
	const monday = () => rowsOf(hours).filter({ hasText: 'Monday' }).first();

	await expect(rowsOf(hours)).toHaveCount(3);
	await openRow(monday());
	await inputOf(monday(), 'opens').fill('13:00');
	expect(await days()).toEqual(['Monday', 'Saturday', 'Sunday']);

	await fieldOf(drawer, 'title').locator('input').click();
	expect(await days()).toEqual(['Saturday', 'Sunday', 'Monday']);
	await expect(panelOf(monday())).toBeVisible();
});

test('a read-only field without the buttons has no line under its rows; a field with more rows than its limit says so until they are removed', async ({
	page,
}) => {
	await openItem(page, COLLECTION, id);

	// Nothing to add with, so nothing to count, and nothing to open all rows with: the rows, and no line.
	const sealed = fieldOf(page, 'sealed');
	await expect(rowsOf(sealed)).toHaveCount(2);
	await expect(sealed.locator('.inline-repeater > .ir-bar')).toHaveCount(0);
	await toggleOf(rowsOf(sealed).first()).click();
	await expect(panelOf(rowsOf(sealed).first())).toBeVisible();

	// Three rows of two: all are shown, none can be added or copied, and the count is that of a full field.
	const over = fieldOf(page, 'over');
	const count = over.locator('.ir-count');
	await expect(rowsOf(over)).toHaveCount(3);
	await expect(count).toHaveText('3 of 2');
	await expect(count).toHaveClass(/ir-full/);
	await expect(addOf(over)).toHaveCount(0);
	await menuOf(rowsOf(over).first()).click();
	await expect(menu(page).getByRole('button', { name: 'Duplicate' })).toBeDisabled();
	await page.keyboard.press('Escape');

	// They can be removed, and below the limit the field can be added to again.
	await removeOf(rowsOf(over).last()).click();
	await expect(count).toHaveText('2 of 2');
	await expect(addOf(over)).toHaveCount(0);
	await removeOf(rowsOf(over).last()).click();
	await expect(count).toHaveText('1 of 2');
	await expect(count).not.toHaveClass(/ir-full/);
	await expect(addOf(over)).toBeVisible();

	// The remove button says whether it asks first: a bin where it does, a cross where it does not.
	await expect(removeOf(rowsOf(fieldOf(page, 'links')).first()).locator('[data-icon="delete"]')).toHaveCount(1);
	await expect(removeOf(rowsOf(over).first()).locator('[data-icon="close"]')).toHaveCount(1);
});

test('under a contrast theme of the system the states which a colour told apart are told apart otherwise', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	await openItem(page, COLLECTION, id);

	const system = (name: string) =>
		page.evaluate((colour) => {
			const probe = document.body.appendChild(document.createElement('span'));
			probe.style.color = colour;
			const value = getComputedStyle(probe).color;
			probe.remove();
			return value;
		}, name);

	// A field which cannot be changed: its rows are in the colour of what is disabled.
	const locked = rowsOf(fieldOf(page, 'locked')).first();
	expect(await locked.evaluate((element) => getComputedStyle(element).color)).toBe(await system('GrayText'));
	expect(await locked.evaluate((element) => getComputedStyle(element).borderTopColor)).toBe(await system('GrayText'));

	// A full field: the count is bold, since its colour is the colour of all text here.
	const limited = fieldOf(page, 'limited');
	const weight = () => limited.locator('.ir-count').evaluate((element) => getComputedStyle(element).fontWeight);
	const light = await weight();
	await addOf(limited).click();
	await expect(limited.locator('.ir-count')).toHaveClass(/ir-full/);
	expect(Number(await weight())).toBeGreaterThan(Number(light));
	expect(Number(await weight())).toBe(700);

	// A dragged row and the place it would land at are in the colour of what is selected.
	const links = fieldOf(page, 'links');
	const first = rowsOf(links).first();
	await links.scrollIntoViewIfNeeded();
	const below = await middle(rowsOf(links).nth(2));
	await drag(page, first, below.y, false);

	await expect(links.locator('.ir-gap')).toHaveCount(1);
	expect(await links.locator('.ir-gap').evaluate((element) => getComputedStyle(element).borderTopColor)).toBe(await system('Highlight'));
	expect(await links.locator('.ir-dragged').evaluate((element) => getComputedStyle(element).borderTopColor)).toBe(await system('Highlight'));
	expect(await links.locator('.ir-dragged').evaluate((element) => getComputedStyle(element).outlineStyle)).toBe('solid');

	await page.keyboard.press('Escape');
	await page.mouse.up();
	await expect(links.locator('.ir-gap')).toHaveCount(0);
});

test('fifty rows open at once within a second, and the page does not scroll sideways', async ({ page }) => {
	await openItem(page, COLLECTION, still);

	const many = fieldOf(page, 'many');
	await expect(rowsOf(many)).toHaveCount(50);
	await many.scrollIntoViewIfNeeded();

	// The time from the click until all fifty forms are in the page and it has been drawn with them.
	const took = await many.getByRole('button', { name: 'Expand All' }).evaluate(async (button: HTMLElement) => {
		const field = button.closest('.inline-repeater')!;
		const started = performance.now();
		button.click();

		while (field.querySelectorAll('.ir-panel .v-form').length < 50 && performance.now() - started < 5000) {
			await new Promise((resolve) => requestAnimationFrame(resolve));
		}

		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		return performance.now() - started;
	});

	await expect(many.locator('.ir-panel .v-form')).toHaveCount(50);
	expect(took).toBeLessThan(1000);

	expect(
		await page.evaluate(() =>
			Array.from(document.querySelectorAll('html, body, main, #main-content')).every((element) => element.scrollWidth <= element.clientWidth),
		),
	).toBe(true);
	await expect(edited(page)).toHaveCount(0);
});

test('at 390 pixels the rows, an open form and the buttons fit without sideways scrolling', async ({ page }) => {
	// Opened this narrow, the app lays its navigation and its sidebar over the form. Made narrow afterwards, it does not.
	await openItem(page, COLLECTION, id);
	await page.setViewportSize({ width: 390, height: 800 });

	const links = fieldOf(page, 'links');
	const first = rowsOf(links).first();
	await openRow(first);

	// Everything of the header and the form is inside the row, and the row inside the window.
	const box = (await first.boundingBox())!;
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.x + box.width).toBeLessThanOrEqual(390);

	for (const part of [handleOf(first), toggleOf(first), menuOf(first), removeOf(first), inputOf(first, 'url'), addOf(links), links.locator('.ir-all')]) {
		const inner = (await part.boundingBox())!;
		expect(inner.x).toBeGreaterThanOrEqual(box.x);
		expect(inner.x + inner.width).toBeLessThanOrEqual(box.x + box.width);
	}

	// The two sub-fields, side by side on a wide form, are one under the other here.
	const service = (await panelOf(first).locator('.field[data-field="service"]').boundingBox())!;
	const url = (await panelOf(first).locator('.field[data-field="url"]').boundingBox())!;
	expect(url.y).toBeGreaterThan(service.y + service.height - 1);

	// Nothing of the field is wider than the field, and the page is no wider than it is without the interface: the
	// app's own content area is one pixel wider than the window at this width, with any fields.
	expect(
		await links.evaluate((field) =>
			[field, ...Array.from(field.querySelectorAll('.inline-repeater, .ir-row, .ir-header, .ir-panel'))].every(
				(element) => element.scrollWidth <= element.clientWidth,
			),
		),
	).toBe(true);
	const wider = (selector: string) =>
		page
			.locator(selector)
			.first()
			.evaluate((element) => element.scrollWidth - element.clientWidth);
	expect([await wider('html'), await wider('body'), await wider('main'), await wider('#main-content')]).toEqual([0, 0, 0, 1]);
});

test('in a right-to-left page the row is mirrored, and dragging still works', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await turn(page, 'rtl');

	const links = fieldOf(page, 'links');
	const first = rowsOf(links).first();
	await expect(first).toHaveCSS('direction', 'rtl');

	// The handle is at the right end, the remove button at the left, the summary in between.
	const handle = (await handleOf(first).boundingBox())!;
	const toggle = (await toggleOf(first).boundingBox())!;
	const remove = (await removeOf(first).boundingBox())!;
	expect(remove.x + remove.width).toBeLessThanOrEqual(toggle.x);
	expect(toggle.x + toggle.width).toBeLessThanOrEqual(handle.x + 1);

	// The chevron of a closed row points to the left, the end of the line; open, it points down in either direction.
	const chevron = toggleOf(first).locator('.ir-chevron');
	await expect(chevron).toHaveCSS('transform', 'matrix(-1, 0, 0, 1, 0, 0)');
	await openRow(first);
	await expect(chevron).toHaveCSS('transform', 'matrix(0, 1, -1, 0, 0, 0)');
	await toggleOf(first).click();
	await expect(panelOf(first)).toHaveCount(0);

	const last = (await rowsOf(links).last().boundingBox())!;
	await drag(page, first, last.y + last.height + 20);
	expect(await summaries(links)).toEqual(['photos · https://example.com/b', 'code · https://example.com/c', 'video · https://example.com/a']);

	// What was measured was a mirrored page to the end.
	expect(await first.evaluate((element) => getComputedStyle(element).direction)).toBe('rtl');
});

test('a field of the stock Repeater shows the same rows under this interface, and the stock Repeater reads what this one wrote', async ({ page, api }) => {
	const moved = fieldOf(page, 'moved');
	const stockRows = moved.locator('.repeater .v-list-item .render-template');
	const use = (name: string) => api.patch(`/fields/${COLLECTION}/moved`, { meta: { interface: name } });

	try {
		// The stock Repeater, with the options it was given: fields, template and sort.
		await openItem(page, COLLECTION, id);
		await expect(stockRows).toHaveCount(2);
		const before = await stockRows.allInnerTexts();
		expect(before).toEqual(['video · https://example.com/1', 'code · https://example.com/2']);

		// The same field, data and options under ours.
		await use('inline-repeater');
		await page.reload();
		await expect(rowsOf(moved)).toHaveCount(2);
		expect(await summaries(moved)).toEqual(before);
		await expect(moved.locator('.ir-handle')).toHaveCount(0);

		// An edit which changes the order, and a new row.
		const first = rowsOf(moved).first();
		await toggleOf(first).click();
		await inputOf(first, 'url').fill('https://example.com/9');
		await toggleOf(first).click();
		await addOf(moved).click();
		await panelOf(rowsOf(moved).last()).locator('.field[data-field="service"] .v-select').click();
		await menu(page).getByText('Photos', { exact: true }).click();
		await expect(menu(page)).toHaveCount(0);
		await inputOf(rowsOf(moved).last(), 'url').fill('https://example.com/5');
		await save(page);

		const written = [
			{ service: 'code', url: 'https://example.com/2' },
			{ service: 'photos', url: 'https://example.com/5' },
			{ service: 'video', url: 'https://example.com/9' },
		];

		expect((await stored(api)).moved).toEqual(written);

		// Back under the stock Repeater: the rows ours wrote, in the order ours stored them.
		await use('list');
		await page.reload();
		await expect(stockRows).toHaveCount(3);
		expect(await stockRows.allInnerTexts()).toEqual(written.map((row) => `${row.service} · ${row.url}`));
		expect((await api.get(`/fields/${COLLECTION}/moved`)).meta.options).toEqual({ ...LINK_OPTIONS, sort: 'url' });
	} finally {
		await use('list');
	}
});

test('the settings show every option, edit the sub-fields with the stock Repeater, and store its shape', async ({ page, api }) => {
	const before = (await api.get(`/fields/${COLLECTION}/links`)).meta.options;

	try {
		await page.goto(`/admin/settings/data-model/${COLLECTION}/links`);
		const drawer = page.locator('#dialog-outlet .v-drawer').first();
		await drawer.getByText('Interface', { exact: true }).first().click();

		const form = drawer.locator('.inline-repeater-options');
		const option = (key: string) => form.locator(`:scope > .field[data-field="${key}"]`);

		// The short options two to a line, and the sub-fields under them, as wide as the form.
		const order = ['template', 'addLabel', 'sort', 'confirmRemove', 'expand', 'toggleAll', 'start', 'limit', 'fields'];
		const shown = () => form.locator(':scope > .field').evaluateAll((fields) => fields.map((field) => field.getAttribute('data-field')));
		for (const key of order) await expect(option(key)).toBeVisible();
		expect(await shown()).toEqual(order);

		const box = async (key: string) => (await option(key).boundingBox())!;
		const paired = async (start: string, end: string) => {
			expect((await box(start)).y).toBe((await box(end)).y);
			expect((await box(start)).x).toBeLessThan((await box(end)).x);
		};

		await paired('template', 'addLabel');
		await paired('sort', 'confirmRemove');
		await paired('expand', 'toggleAll');
		await paired('start', 'limit');
		expect(Math.round((await box('fields')).width)).toBe(Math.round((await form.boundingBox())!.width));
		expect((await box('fields')).y).toBeGreaterThan((await box('limit')).y);

		// What is stored is shown, nothing is marked as edited, and the placeholders are the defaults.
		await expect(option('template').locator('input')).toHaveValue('{{service}} · {{url}}');
		await expect(option('addLabel').locator('input')).toHaveAttribute('placeholder', 'Create New');
		await expect(form.locator('.field-label.edited')).toHaveCount(0);
		await expect(option('confirmRemove').locator('.v-checkbox')).toHaveClass(/checked/);
		await expect(option('expand').locator('input')).toHaveValue('Multiple');
		await expect(option('toggleAll').locator('.v-checkbox')).toHaveClass(/checked/);
		await expect(option('toggleAll').locator('.v-checkbox')).toContainText('Show the two buttons');
		await expect(option('start').locator('input')).toHaveValue('All Closed');
		await expect(option('limit').locator('input')).toHaveAttribute('min', '1');

		// Every option says under it what it does.
		for (const key of order) await expect(option(key).locator('.type-note')).not.toBeEmpty();

		// The sub-fields: one row of the stock Repeater each, which opens the form of the sub-field in a drawer.
		const rows = option('fields').locator('.repeater .v-list-item');
		await expect(rows.locator('.render-template')).toHaveText(['service · select-dropdown', 'url · input']);

		await rows.first().click();
		const sub = page.locator('#dialog-outlet .v-drawer').last().locator('.v-form').first();
		await expect(sub.locator('.field[data-field="field"] input')).toHaveValue('service');

		// The type is named in the language of the user, not by its key.
		await expect(sub.locator('.field[data-field="type"] input')).toHaveValue('String');
		await expect(sub.locator('.field[data-field="width"] input')).toHaveValue('Half Width');
		await expect(sub.locator('.field[data-field="required"] .v-checkbox')).toHaveClass(/checked/);
		await expect(sub.locator('.field[data-field="interface"] input')).toHaveValue('Dropdown');
		await page.keyboard.press('Escape');
		await expect(page.locator('#dialog-outlet .v-drawer')).toHaveCount(1);

		// A limit, a sort, no confirmation, one row open at a time and the first of them to start with.
		await option('limit').locator('input').fill('5');
		await option('sort').locator('.v-select').click();
		await menu(page).getByText('URL', { exact: true }).click();
		await option('confirmRemove').locator('.v-checkbox').click();
		await expect(option('confirmRemove').locator('.v-checkbox')).not.toHaveClass(/checked/);

		// With several rows open all of them can start open, in the words of the stock Accordion.
		await option('start').locator('.v-select').click();
		await expect(menu(page).locator('.v-list-item')).toHaveText(['All Closed', 'First Opened', 'All Opened']);
		await menu(page).getByText('All Opened', { exact: true }).click();
		await expect(option('start').locator('input')).toHaveValue('All Opened');

		await option('expand').locator('.v-select').click();
		await expect(menu(page).locator('.v-list-item')).toHaveText(['Multiple', 'Single']);
		await menu(page).getByText('Single', { exact: true }).click();
		await expect(option('expand').locator('input')).toHaveValue('Single');

		// With one row at a time there is nothing to open all rows with: the switch is gone, and the start is beside.
		await expect(option('toggleAll')).toHaveCount(0);
		expect(await shown()).toEqual(order.filter((key) => key !== 'toggleAll'));
		await paired('expand', 'start');

		// And only the first row can start open: what said all of them says the first.
		await expect(option('start').locator('input')).toHaveValue('First Opened');
		await option('start').locator('.v-select').click();
		await expect(menu(page).locator('.v-list-item')).toHaveText(['All Closed', 'First Opened']);
		await menu(page).getByText('All Closed', { exact: true }).click();
		await expect(option('start').locator('input')).toHaveValue('All Closed');

		await drawer.locator('.header-bar button:has([data-icon="check"])').first().click();
		await expect(page.locator('#dialog-outlet .v-drawer')).toHaveCount(0);

		// The options of the stock Repeater, sub-fields in its shape, and the two keys of our own.
		const after = (await api.get(`/fields/${COLLECTION}/links`)).meta.options;
		expect(after).toEqual({ ...LINK_OPTIONS, limit: 5, sort: 'url', confirmRemove: false, expand: 'single', start: 'closed' });
	} finally {
		await api.patch(`/fields/${COLLECTION}/links`, { meta: { options: before } });
	}
});

test('the settings switch Expand All and Collapse All back on, and the field has them again', async ({ page, api }) => {
	const before = (await api.get(`/fields/${COLLECTION}/plain`)).meta.options;

	try {
		await page.goto(`/admin/settings/data-model/${COLLECTION}/plain`);
		const drawer = page.locator('#dialog-outlet .v-drawer').first();
		await drawer.getByText('Interface', { exact: true }).first().click();

		const toggle = drawer.locator('.inline-repeater-options > .field[data-field="toggleAll"] .v-checkbox');
		await expect(toggle).not.toHaveClass(/checked/);
		await toggle.click();
		await expect(toggle).toHaveClass(/checked/);

		await drawer.locator('.header-bar button:has([data-icon="check"])').first().click();
		await expect(page.locator('#dialog-outlet .v-drawer')).toHaveCount(0);
		expect((await api.get(`/fields/${COLLECTION}/plain`)).meta.options).toEqual({ ...before, toggleAll: true });

		await openItem(page, COLLECTION, id);
		await expect(fieldOf(page, 'plain').locator('.inline-repeater > .ir-bar .ir-all').getByRole('button')).toHaveText(['Collapse All', 'Expand All']);
	} finally {
		await api.patch(`/fields/${COLLECTION}/plain`, { meta: { options: before } });
	}
});

test('the settings of a sub-field take a display and its options, and the header of a row is drawn by it', async ({ page, api }) => {
	const before = (await api.get(`/fields/${COLLECTION}/limited`)).meta.options;

	try {
		await page.goto(`/admin/settings/data-model/${COLLECTION}/limited`);
		const drawer = page.locator('#dialog-outlet .v-drawer').first();
		await drawer.getByText('Interface', { exact: true }).first().click();

		await drawer.locator('.inline-repeater-options > .field[data-field="fields"] .repeater .v-list-item').first().click();
		const sub = page.locator('#dialog-outlet .v-drawer').last().locator('.v-form').first();
		const field = (key: string) => sub.locator(`.field[data-field="${key}"]`);

		// Two groups: that of the interface is open, that of the display is closed until it is asked for.
		const groups = sub.locator('.group-detail');
		await expect(groups).toHaveCount(2);
		await expect(field('interface')).toBeVisible();
		await expect(field('display')).toHaveCount(0);
		await groups.nth(1).locator('.toggle-btn').click();

		// The displays are those of the type of the sub-field, from the app's own picker, and so are their options.
		// The picker is at the end of a long form: its input is scrolled to, since the element around it has no box.
		await field('display').locator('.v-select .v-input').click();
		await menu(page).getByText('Formatted Value', { exact: true }).click();
		await field('display_options').locator('.field[data-field="prefix"] input').fill('No. ');

		await page.locator('#dialog-outlet .v-drawer').last().locator('.header-bar button:has([data-icon="check"])').first().click();
		await expect(page.locator('#dialog-outlet .v-drawer')).toHaveCount(1);
		await drawer.locator('.header-bar button:has([data-icon="check"])').first().click();
		await expect(page.locator('#dialog-outlet .v-drawer')).toHaveCount(0);

		// Stored where the app keeps the display of a field: in the meta of the definition.
		const after = (await api.get(`/fields/${COLLECTION}/limited`)).meta.options.fields as { meta: Row }[];
		expect(after).toHaveLength(1);
		expect(after[0]!.meta).toMatchObject({ field: 'name', display: 'formatted-value', display_options: { prefix: 'No. ' } });

		await openItem(page, COLLECTION, id);
		await expect(rowsOf(fieldOf(page, 'limited')).first().locator(':scope > .ir-header .ir-summary .display-formatted')).toHaveText('No. One');
	} finally {
		await api.patch(`/fields/${COLLECTION}/limited`, { meta: { options: before } });
	}
});

test('rows sorted by a sub-field of numbers are in the order of the numbers, whether they are stored as numbers or as text', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const priced = fieldOf(page, 'priced');
	const items = async () => (await summaries(priced)).map((summary) => summary.split(' ')[1]);

	expect(await items()).toEqual(['a', 'b', 'c', 'd']);

	// 1.25 is more than 0.5, 2 is less than 10.5 and -10 is less than -2: read as text, none of them would be. And
	// .75 is an amount too, which the input of the app writes as it is typed, without its zero.
	for (const [item, price] of [
		['e', '1.25'],
		['f', '-10'],
		['g', '2'],
		['h', '.75'],
	] as const) {
		await addOf(priced).click();
		const added = rowsOf(priced).last();
		await inputOf(added, 'item').fill(item);
		await inputOf(added, 'price').fill(price);
	}

	// The rows which are open keep their places until the focus leaves the field.
	expect(await items()).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
	await fieldOf(page, 'title').locator('input').click();
	expect(await items()).toEqual(['f', 'a', 'b', 'c', 'h', 'e', 'g', 'd']);

	await save(page);

	const after = (await stored(api)).priced!;
	expect(after.map((row) => row['item'])).toEqual(['f', 'a', 'b', 'c', 'h', 'e', 'g', 'd']);
	expect(after.map((row) => Number(row['price']))).toEqual([-10, -2, 0.25, 0.5, 0.75, 1.25, 2, 10.5]);
	expect(after[4]!['price']).toBe('.75');
});

test('a row of a sorted field which is closed with the keyboard takes the focus along to its place', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const hours = fieldOf(page, 'hours');
	const days = async () => (await summaries(hours)).map((summary) => summary.split(':')[0]);
	const monday = () => rowsOf(hours).filter({ hasText: 'Monday' }).first();

	await toggleOf(monday()).focus();
	await page.keyboard.press('Enter');
	await expect(panelOf(monday())).toBeVisible();
	await inputOf(monday(), 'opens').fill('13:00');
	expect(await days()).toEqual(['Monday', 'Saturday', 'Sunday']);

	// Closed from its header, the row goes to the end of the list, and the header is still what the keyboard is on.
	await toggleOf(monday()).focus();
	await page.keyboard.press('Enter');
	expect(await days()).toEqual(['Saturday', 'Sunday', 'Monday']);
	await expect(panelOf(monday())).toHaveCount(0);
	await expect(toggleOf(monday())).toBeFocused();

	await page.keyboard.press('Enter');
	await expect(panelOf(monday())).toBeVisible();
	await expect(toggleOf(monday())).toHaveAttribute('aria-expanded', 'true');
});

test('the settings say when the rows are sorted by a sub-field which is not there, in the words it was written with', async ({ page, api }) => {
	const before = (await api.get(`/fields/${COLLECTION}/hours`)).meta.options;

	try {
		// A key which Markdown would read as a link, were it printed as it is.
		await api.patch(`/fields/${COLLECTION}/hours`, { meta: { options: { ...before, sort: '[closes](https://example.com)' } } });

		await page.goto(`/admin/settings/data-model/${COLLECTION}/hours`);
		const drawer = page.locator('#dialog-outlet .v-drawer').first();
		await drawer.getByText('Interface', { exact: true }).first().click();

		const form = drawer.locator('.inline-repeater-options');
		const notice = form.locator(':scope > .field[data-field="dropped"] .v-notice');

		await expect(notice).toHaveText(
			'The rows are sorted by [closes](https://example.com), which is not one of the sub-fields. Choose a sub-field, or Manual to move rows by hand.',
		);
		await expect(notice.locator('a')).toHaveCount(0);
		await expect(form.locator(':scope > .field[data-field="sort"] input')).toHaveAttribute('placeholder', 'Manual');

		// With a sub-field chosen there is nothing left to say.
		await form.locator(':scope > .field[data-field="sort"] .v-select').click();
		await menu(page).getByText('Opens', { exact: true }).click();
		await expect(form.locator(':scope > .field[data-field="dropped"]')).toHaveCount(0);
	} finally {
		await api.patch(`/fields/${COLLECTION}/hours`, { meta: { options: before } });
	}
});

test('a repeater inside a row is drawn in the header of the row by its display, with no more of its rows than the display shows', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const chapters = rowsOf(fieldOf(page, 'chapters'));
	const shown = (row: Locator) => row.locator(':scope > .ir-header .ir-summary .inline-repeater-display');

	// Four rows inside, and the display is set to two: the app draws one display for each element it is handed.
	await expect(shown(chapters.first())).toHaveCount(2);
	await expect(shown(chapters.first())).toHaveText(['a', 'b']);
	await expect(shown(chapters.nth(1))).toHaveText(['e']);

	// The rows themselves are all there.
	await openRow(chapters.first());
	await expect(rowsOf(panelOf(chapters.first()).locator('.field[data-field="parts"]'))).toHaveCount(4);
});

test('a field in a group is checked while the group is open, and reports nothing while it is closed', async ({ page, api }) => {
	await openItem(page, COLLECTION, id);

	const box = page.locator('main .group-detail');
	const boxed = fieldOf(page, 'boxed');
	const notice = page.locator('main .validation-errors');

	// The group starts closed, and a closed group does not draw its fields.
	await expect(boxed).toHaveCount(0);
	await box.locator('.toggle-btn').click();
	await expect(rowsOf(boxed)).toHaveCount(1);

	// A row without its name: the save is refused, and the error names the way to the value.
	await addOf(boxed).click();
	await inputOf(rowsOf(boxed).last(), 'note').fill('no name');
	await page.keyboard.press('ControlOrMeta+s');
	await expect(notice).toContainText('Boxed → Row 2 → Name');
	expect((await stored(api)).boxed).toHaveLength(1);

	// Closed again, the field is gone from the form and with it what it reported. This is the limit the README
	// names: the item is saved with the row as it is.
	await box.locator('.toggle-btn').click();
	await expect(boxed).toHaveCount(0);
	await save(page);
	expect((await stored(api)).boxed).toEqual([{ name: 'In the box', note: 'kept' }, { note: 'no name' }]);

	// Open, the row is marked, and any other change of the item is refused until it has its name.
	await box.locator('.toggle-btn').click();
	await expect(rowsOf(boxed).last().locator('.ir-mark')).toBeVisible();
	await fieldOf(page, 'title').locator('input').fill('Another title');
	await page.keyboard.press('ControlOrMeta+s');
	await expect(notice).toContainText('Boxed → Row 2 → Name');
	expect((await api.get(`/items/${COLLECTION}/${id}`)).title).toBe('An item');
});

test('in the drawer of a related item a required sub-field without a value stops the drawer from being saved, also after it was closed and opened again', async ({
	page,
	api,
}) => {
	await openItem(page, PARENTS, parentOfMain);

	const drawer = page.locator('#dialog-outlet .v-drawer');
	const links = fieldOf(drawer, 'links');
	const notice = drawer.locator('.validation-errors-list');
	const done = drawer.locator('.header-bar button:has([data-icon="check"])').first();
	const open = async () => {
		await fieldOf(page, 'child').locator('.item-actions [data-icon="edit"]').click();
		await expect(rowsOf(links)).toHaveCount(3);
	};

	await open();
	await addOf(links).click();
	await done.click();
	await expect(notice).toContainText('Links → Row 4 → Service');
	await expect(drawer).toHaveCount(1);

	// Closed without its changes, the drawer forgets what was reported to it. Opened again it is told again.
	await drawer.locator('.cancel').first().click();
	await expect(drawer).toHaveCount(0);

	await open();
	await expect(notice).toHaveCount(0);
	await addOf(links).click();
	await done.click();
	await expect(notice).toContainText('Links → Row 4 → Service');
	await expect(drawer).toHaveCount(1);

	// With the value the drawer closes, and the item is saved with the row.
	const added = rowsOf(links).last();
	await panelOf(added).locator('.field[data-field="service"] .v-select').click();
	await menu(page).getByText('Code', { exact: true }).click();
	await expect(toggleOf(added)).toContainText('code');
	await done.click();
	await expect(drawer).toHaveCount(0);

	await save(page);
	expect((await stored(api)).links).toEqual([...LINKS, { service: 'code' }]);
});

test('somebody who is not an administrator edits and saves the rows, and the rows which were open stay open', async ({ browser, api }) => {
	const WHO = { email: 'repeater-editor@example.com', password: 'sandbox-editor' };
	const NAME = 'Inline Repeater editor';

	const clean = async () => {
		for (const user of await api.get<{ id: string }[]>(`/users?filter[email][_eq]=${WHO.email}&fields=id`)) await api.delete(`/users/${user.id}`);
		for (const role of await api.get<{ id: string }[]>(`/roles?filter[name][_eq]=${NAME}&fields=id`)) await api.delete(`/roles/${role.id}`);
		for (const policy of await api.get<{ id: string }[]>(`/policies?filter[name][_eq]=${NAME}&fields=id`)) await api.delete(`/policies/${policy.id}`);
	};

	await clean();

	let session: Awaited<ReturnType<typeof signedIn>> | undefined;

	try {
		// May use the app, and read and change the items of this one collection: nothing more.
		const policy = await api.post<{ id: string }>('/policies', {
			name: NAME,
			icon: 'edit',
			admin_access: false,
			app_access: true,
			permissions: ['read', 'update'].map((action) => ({ collection: COLLECTION, action, fields: ['*'], permissions: {}, validation: {} })),
		});

		const role = await api.post<{ id: string }>('/roles', { name: NAME, icon: 'edit', policies: [{ policy: policy.id }] });
		await api.post('/users', { ...WHO, role: role.id });

		session = await signedIn(browser, {}, WHO);
		const editor = session.page;

		await openItem(editor, COLLECTION, id);

		const links = fieldOf(editor, 'links');
		const second = rowsOf(links).nth(1);

		await openRow(second);
		await inputOf(second, 'url').fill('https://example.com/edited');
		await addOf(links).click();
		const added = rowsOf(links).last();
		await panelOf(added).locator('.field[data-field="service"] .v-select').click();
		await menu(editor).getByText('Code', { exact: true }).click();
		await expect(toggleOf(added)).toContainText('code');
		await expect(menu(editor)).toHaveCount(0);

		await editor.keyboard.press('ControlOrMeta+s');
		await expect(edited(editor)).toHaveCount(0);
		await expect
			.poll(async () => (await stored(api)).links)
			.toEqual([LINKS[0], { ...LINKS[1], url: 'https://example.com/edited' }, LINKS[2], { service: 'code' }]);

		// The page loads the item again after the save. The two rows are as they were left.
		await expect(rowsOf(links)).toHaveCount(4);
		await expect(links.locator('.ir-panel')).toHaveCount(2);
		await expect(inputOf(second, 'url')).toHaveValue('https://example.com/edited');
		await expect(panelOf(added)).toBeVisible();

		// A second save, of a change in a row which was open all along.
		await inputOf(second, 'url').fill('https://example.com/again');
		await editor.keyboard.press('ControlOrMeta+s');
		await expect(edited(editor)).toHaveCount(0);
		await expect.poll(async () => (await stored(api)).links?.[1]?.['url']).toBe('https://example.com/again');
		await expect(links.locator('.ir-panel')).toHaveCount(2);

		session.quiet();
	} finally {
		await session?.context.close();
		await clean();
	}
});

test('with reduced motion asked for, a row opens at once and nothing slides', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const links = fieldOf(page, 'links');
	const first = rowsOf(links).first();
	const moving = (target: Locator) => target.evaluate((element) => getComputedStyle(element).transitionProperty);

	// As the app moves unless told otherwise: the border of a row, and the arrow of its header.
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	expect(await moving(first)).not.toBe('none');
	expect(await moving(first.locator('.ir-chevron'))).not.toBe('none');

	await page.emulateMedia({ reducedMotion: 'reduce' });
	expect(await moving(first)).toBe('none');
	expect(await moving(first.locator('.ir-chevron'))).toBe('none');

	// A row is as high as it will be as soon as it is open.
	await toggleOf(first).click();
	await expect(panelOf(first)).toBeVisible();
	const height = (await panelOf(first).boundingBox())!.height;
	expect(await panelOf(first).evaluate((element) => element.getAnimations().length)).toBe(0);
	await page.waitForTimeout(300);
	expect((await panelOf(first).boundingBox())!.height).toBe(height);
	expect(height).toBeGreaterThan(40);
	await toggleOf(first).click();
	await expect(panelOf(first)).toHaveCount(0);

	// The rows a dragged row passes make room without sliding there.
	await links.scrollIntoViewIfNeeded();
	const below = await middle(rowsOf(links).nth(2));
	await drag(page, first, below.y, false);
	await expect(links.locator('.ir-gap')).toHaveCount(1);
	await expect(links.locator('.ir-sliding')).not.toHaveCount(0);
	expect(await moving(links.locator('.ir-sliding').first())).toBe('none');

	await page.keyboard.press('Escape');
	await page.mouse.up();
	await expect(links.locator('.ir-gap')).toHaveCount(0);
});
