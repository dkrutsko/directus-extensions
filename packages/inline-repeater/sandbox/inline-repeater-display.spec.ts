// Browser tests of the Inline Repeater display in the sandbox Directus (see ../../../sandbox/README.md): what a
// table and a calendar show of a field of rows, by the options of the field's interface and by the display's own,
// and the options form of the display.
import { expect, test, type Api } from '../../../sandbox/support/fixtures.ts';
import { BASE_URL } from '../../../sandbox/support/sandbox.ts';

type Page = Parameters<Parameters<typeof test>[2]>[0]['page'];

const COLLECTION = 'sandbox_inline_repeater_shown';

// A collection whose items point to one of the first, to show the display inside a template of a related item.
const OWNERS = 'sandbox_inline_repeater_shown_owners';
const DAY = '2026-03-12';

const sub = (key: string, meta: object = {}) => ({ field: key, name: key, type: 'string', meta: { field: key, type: 'string', interface: 'input', ...meta } });
const LINK_OPTIONS = { fields: [sub('service', { width: 'half' }), sub('url', { width: 'half' })], template: '{{service}} · {{url}}' };

/** A json field with the display, under an interface, with the options of both. */
const shown = (key: string, kind: string, options: object | null, display_options: object | null = null) => ({
	field: key,
	type: 'json',
	schema: {},
	meta: { interface: kind, special: ['cast-json'], display: 'inline-repeater', options, display_options },
});

// The choices of a sub-field, whose labels are not their values.
const STATES = [
	{ text: 'In Progress', value: 'doing' },
	{ text: 'Finished', value: 'done' },
];

// The columns of the table, in this order.
const COLUMNS = ['title', 'links', 'counted', 'own', 'stock', 'plain', 'unnamed', 'wrong', 'capped', 'long', 'tasks'];

const LINKS = [
	{ service: 'video', url: 'https://example.com/a' },
	{ service: 'photos', url: 'https://example.com/b' },
	{ service: 'code', url: 'https://example.com/c' },
];

let calendar: number;
let narrow: number;
let cards: number;

async function seed(api: Api) {
	await api.drop(OWNERS, COLLECTION);

	await api.post('/collections', {
		collection: COLLECTION,
		meta: { icon: 'view_agenda', display_template: '{{title}}' },
		schema: {},
		fields: [
			{ field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } },
			{ field: 'title', type: 'string', schema: {}, meta: { interface: 'input' } },
			// Nothing of its own: the sub-fields and the template of the interface.
			shown('links', 'inline-repeater', LINK_OPTIONS),
			// The number of rows.
			shown('counted', 'inline-repeater', LINK_OPTIONS, { show: 'count' }),
			// A template of its own, as the stock Formatted JSON value display stores one.
			shown('own', 'inline-repeater', LINK_OPTIONS, { format: '{{ url }}' }),
			// Under the stock Repeater, whose options have the same keys.
			shown('stock', 'list', LINK_OPTIONS),
			// Under an interface which knows no sub-fields: there is nothing to make a summary with.
			shown('plain', 'input-code', null),
			// Without a template: the first sub-field. One row has no value for it.
			shown('unnamed', 'inline-repeater', { fields: LINK_OPTIONS.fields }),
			// A value which is not a list.
			shown('wrong', 'inline-repeater', LINK_OPTIONS),
			// Two summaries at most, and nothing of its own with five rows: three.
			shown('capped', 'inline-repeater', LINK_OPTIONS, { limit: 2, format: '{{service}}' }),
			shown('long', 'inline-repeater', LINK_OPTIONS, { format: '{{service}}' }),
			// Sub-fields with displays of their own: a choice which is shown as its label, and a boolean.
			shown('tasks', 'inline-repeater', {
				fields: [
					{
						field: 'state',
						name: 'state',
						type: 'string',
						meta: {
							field: 'state',
							type: 'string',
							interface: 'select-dropdown',
							options: { choices: STATES },
							display: 'labels',
							display_options: { choices: STATES },
						},
					},
					{ field: 'done', name: 'done', type: 'boolean', meta: { field: 'done', type: 'boolean', interface: 'boolean', display: 'boolean' } },
					sub('who'),
				],
				template: '{{state}} {{done}} {{who}}',
			}),
			// For the calendar layout, which draws the titles of its entries as plain text.
			{ field: 'day', type: 'date', schema: {}, meta: { interface: 'datetime', hidden: true } },
		],
	});

	// The columns of the table layout, for every user.
	await api.post('/presets', { collection: COLLECTION, layout: 'tabular', layout_query: { tabular: { fields: COLUMNS, sort: ['id'] } } });

	calendar = (
		await api.post('/presets', {
			collection: COLLECTION,
			bookmark: 'Calendar',
			layout: 'calendar',
			layout_options: {
				calendar: {
					template: '{{title}}: {{links}} | {{counted}} | {{own}} | {{unnamed}} | {{capped}} | {{tasks}}',
					startDateField: 'day',
					viewInfo: { type: 'dayGridMonth', startDateStr: DAY },
				},
			},
		})
	).id;

	// The same table with a column too narrow for one summary and the rest after it.
	narrow = (
		await api.post('/presets', {
			collection: COLLECTION,
			bookmark: 'Narrow',
			layout: 'tabular',
			layout_query: { tabular: { fields: ['title', 'long'], sort: ['id'] } },
			layout_options: { tabular: { widths: { long: 150 } } },
		})
	).id;

	cards = (
		await api.post('/presets', {
			collection: COLLECTION,
			bookmark: 'Cards',
			layout: 'cards',
			layout_query: { cards: { sort: ['id'] } },
			layout_options: { cards: { title: '{{title}}', subtitle: '{{capped}}' } },
		})
	).id;

	const full = await api.post(`/items/${COLLECTION}`, {
		title: 'Full',
		day: DAY,
		links: LINKS,
		counted: LINKS,
		own: LINKS,
		stock: LINKS.slice(0, 2),
		plain: LINKS,
		unnamed: [{ service: 'video' }, { url: 'https://example.com/b' }, 'not a row'],
		wrong: { not: 'a list' },
		capped: LINKS,
		long: [...LINKS, { service: 'blog' }, { service: 'feed' }],
		tasks: [
			{ state: 'doing', done: false, who: 'Ada' },
			{ state: 'done', done: true, who: 'Ben' },
		],
	});

	await api.post(`/items/${COLLECTION}`, {
		title: 'One',
		day: DAY,
		links: LINKS.slice(0, 1),
		counted: LINKS.slice(0, 1),
		own: null,
		stock: null,
		plain: null,
		unnamed: null,
		wrong: null,
		capped: null,
		long: null,
		tasks: null,
	});
	// Items which point to the full one, and a table which shows it by a template of its fields.
	await api.post('/collections', {
		collection: OWNERS,
		meta: { icon: 'link' },
		schema: {},
		fields: [
			{ field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } },
			{ field: 'name', type: 'string', schema: {}, meta: { interface: 'input' } },
			{
				field: 'trip',
				type: 'integer',
				schema: {},
				meta: { interface: 'select-dropdown-m2o', special: ['m2o'], display: 'related-values', display_options: { template: '{{title}}: {{capped}}' } },
			},
		],
	});

	await api.post('/relations', { collection: OWNERS, field: 'trip', related_collection: COLLECTION });
	await api.post('/presets', {
		collection: OWNERS,
		layout: 'tabular',
		layout_query: { tabular: { fields: ['name', 'trip'], sort: ['id'] } },
		layout_options: { tabular: { widths: { trip: 420 } } },
	});
	await api.post(`/items/${OWNERS}`, { name: 'Owner', trip: full.id });

	await api.post(`/items/${COLLECTION}`, {
		title: 'None',
		day: DAY,
		links: [],
		counted: [],
		own: [],
		stock: [],
		plain: [],
		unnamed: [],
		wrong: [],
		capped: [],
		long: [],
		tasks: [],
	});
}

test.beforeAll(async ({ api }) => {
	await seed(api);
});

test.afterAll(async ({ api }) => {
	await api.drop(OWNERS, COLLECTION);
});

/** The cell of a field in the row of an item, in the table layout. */
const cell = (page: Page, title: string, field: string) =>
	page
		.locator('table tbody tr.table-row')
		.filter({ has: page.getByText(title, { exact: true }) })
		.locator('td.cell:not(.select)')
		.nth(COLUMNS.indexOf(field));

test('the display shows the summaries of the rows in the table layout, or their number, and nothing for a field without rows', async ({ page }) => {
	await page.goto(`/admin/content/${COLLECTION}`);
	await expect(page.locator('table tbody tr.table-row')).toHaveCount(3);
	await expect(cell(page, 'Full', 'title')).toHaveText('Full');

	// By the options of the interface alone: its template, one summary after the other.
	await expect(cell(page, 'Full', 'links').locator('.inline-repeater-display')).toHaveText(
		'video · https://example.com/a, photos · https://example.com/b, code · https://example.com/c',
	);
	await expect(cell(page, 'One', 'links').locator('.inline-repeater-display')).toHaveText('video · https://example.com/a');

	// The number of rows, in the app's own words.
	await expect(cell(page, 'Full', 'counted').locator('.inline-repeater-display')).toHaveText('3 Items');
	await expect(cell(page, 'One', 'counted').locator('.inline-repeater-display')).toHaveText('One Item');

	// The display's own template.
	await expect(cell(page, 'Full', 'own').locator('.inline-repeater-display')).toHaveText(
		'https://example.com/a, https://example.com/b, https://example.com/c',
	);

	// A field of the stock Repeater, whose options the display reads as it reads ours.
	await expect(cell(page, 'Full', 'stock').locator('.inline-repeater-display')).toHaveText('video · https://example.com/a, photos · https://example.com/b');

	// An interface without sub-fields: the rows are counted.
	await expect(cell(page, 'Full', 'plain').locator('.inline-repeater-display')).toHaveText('3 Items');

	// The first sub-field without a template; a row without a value for it is named by its place, and what is no row is left out.
	await expect(cell(page, 'Full', 'unnamed').locator('.inline-repeater-display')).toHaveText('video, Row 2');

	// A value which is not a list is the text it is.
	await expect(cell(page, 'Full', 'wrong').locator('.inline-repeater-display')).toHaveText('{"not":"a list"}');

	// No more summaries than the display says, three where it says nothing, and then how many rows are left out.
	const capped = cell(page, 'Full', 'capped').locator('.inline-repeater-display');
	await expect(capped.locator('.ird-line')).toHaveText('video, photos');
	await expect(capped.locator('.ird-more')).toHaveText('+1 more');
	await expect(cell(page, 'Full', 'long').locator('.ird-line')).toHaveText('video, photos, code');
	await expect(cell(page, 'Full', 'long').locator('.ird-more')).toHaveText('+2 more');
	await expect(cell(page, 'Full', 'links').locator('.ird-more')).toHaveCount(0);

	// The rest is said in the colour of a note, after the summaries and on their line.
	const subdued = await page.evaluate(() => {
		const probe = document.body.appendChild(document.createElement('span'));
		probe.style.color = 'var(--theme--foreground-subdued)';
		const value = getComputedStyle(probe).color;
		probe.remove();
		return value;
	});
	expect(await capped.locator('.ird-more').evaluate((element) => getComputedStyle(element).color)).toBe(subdued);
	const part = async (name: string) => (await capped.locator(name).boundingBox())!;
	expect((await part('.ird-more')).x).toBeGreaterThan((await part('.ird-line')).x + (await part('.ird-line')).width);
	expect(Math.abs((await part('.ird-more')).y - (await part('.ird-line')).y)).toBeLessThanOrEqual(1);

	// No rows: the app's own sign for no value, for `null` and for an empty list alike.
	for (const field of ['own', 'stock', 'plain', 'unnamed', 'wrong', 'capped', 'long', 'tasks'])
		await expect(cell(page, 'One', field).locator('.null')).toHaveCount(1);
	for (const field of COLUMNS.slice(1)) {
		await expect(cell(page, 'None', field).locator('.null')).toHaveCount(1);
		await expect(cell(page, 'None', field).locator('.inline-repeater-display')).toHaveCount(0);
	}

	// One line: a cell is no higher with three summaries than with none.
	const height = async (title: string) => (await cell(page, title, 'links').boundingBox())!.height;
	expect(await height('Full')).toBe(await height('None'));

	// What does not fit in the column ends in an ellipsis and stays inside the cell.
	const line = cell(page, 'Full', 'links').locator('.ird-line');
	expect(await line.evaluate((element) => getComputedStyle(element).textOverflow)).toBe('ellipsis');
	expect(await line.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
	const edges = async (target: typeof line) => (await target.boundingBox())!;
	expect((await edges(line)).x + (await edges(line)).width).toBeLessThanOrEqual(
		(await edges(cell(page, 'Full', 'links'))).x + (await edges(cell(page, 'Full', 'links'))).width,
	);

	// A text which fits is as wide as it is, and nothing of it is cut off.
	expect(
		await cell(page, 'One', 'counted')
			.locator('.ird-line')
			.evaluate((element) => element.scrollWidth > element.clientWidth),
	).toBe(false);
});

test('a summary is drawn with the displays of the sub-fields, as the header of a row in the form is', async ({ page }) => {
	await page.goto(`/admin/content/${COLLECTION}`);
	await expect(page.locator('table tbody tr.table-row')).toHaveCount(3);

	const tasks = cell(page, 'Full', 'tasks').locator('.inline-repeater-display');
	const rows = tasks.locator('.ird-line > .ird-row');

	// One renderer for each row, in a line.
	await expect(rows).toHaveCount(2);

	// A choice is its label, drawn by the display the sub-field names, and not the value which is stored.
	await expect(rows.nth(0).locator('.display-labels')).toHaveText('In Progress');
	await expect(rows.nth(1).locator('.display-labels')).toHaveText('Finished');
	await expect(tasks).not.toContainText('doing');

	// A boolean is the icon of its display, and a sub-field without a display its value.
	await expect(rows.nth(0).locator('.v-icon')).toHaveCount(1);
	await expect(rows.nth(1).locator('.v-icon')).toHaveCount(1);
	await expect(tasks).not.toContainText('true');
	await expect(rows.nth(0)).toContainText('Ada');
	await expect(rows.nth(1)).toContainText('Ben');

	// The rows follow each other on one line: the second starts after the first, at the same height, and a cell
	// with labels is no higher than one without.
	const box = async (index: number) => (await rows.nth(index).locator('.display-labels').boundingBox())!;
	expect((await box(1)).x).toBeGreaterThan((await box(0)).x + (await box(0)).width);
	expect(Math.abs((await box(1)).y - (await box(0)).y)).toBeLessThanOrEqual(1);
	expect((await cell(page, 'Full', 'tasks').boundingBox())!.height).toBe((await cell(page, 'None', 'tasks').boundingBox())!.height);

	// The form draws the same: the header of the first row of the item.
	await page
		.locator('table tbody tr.table-row')
		.filter({ has: page.getByText('Full', { exact: true }) })
		.click();
	const header = page.locator('main .field[data-field="tasks"] .ir-row').first().locator('.ir-summary');
	await expect(header.locator('.display-labels')).toHaveText('In Progress');
	await expect(header.locator('.v-icon')).toHaveCount(1);
	await expect(header).toContainText('Ada');
});

test('in a column too narrow for it the summaries give way, and how many rows are left out stays', async ({ page }) => {
	await page.goto(`/admin/content/${COLLECTION}?bookmark=${narrow}`);
	await expect(page.locator('table tbody tr.table-row')).toHaveCount(3);

	const column = ['title', 'long'];
	const cellOf = (title: string) =>
		page
			.locator('table tbody tr.table-row')
			.filter({ has: page.getByText(title, { exact: true }) })
			.locator('td.cell:not(.select)')
			.nth(column.indexOf('long'));

	const line = cellOf('Full').locator('.ird-line');
	const more = cellOf('Full').locator('.ird-more');
	await expect(more).toHaveText('+2 more');

	// The three summaries do not fit and are cut with an ellipsis.
	expect(await line.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
	expect(await line.evaluate((element) => getComputedStyle(element).textOverflow)).toBe('ellipsis');

	// The rest is whole, on the same line, and inside its cell.
	expect(await more.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
	const box = async (target: typeof more) => (await target.boundingBox())!;
	const cell = await box(cellOf('Full'));
	const rest = await box(more);
	expect(rest.x).toBeGreaterThanOrEqual((await box(line)).x + (await box(line)).width);
	expect(rest.x + rest.width).toBeLessThanOrEqual(cell.x + cell.width);
	expect(rest.width).toBeGreaterThan(30);
});

test('in a template, of a related item or of a card, each row is shown by its summary, on the line the template is on', async ({ page }) => {
	// The table of the items which point to the full one: a template with a field of that item. The app hands a
	// display in a template the rows of a list one by one, so each is a display of its own, and neither the limit of
	// two which this field has nor a number of rows can show there.
	await page.goto(`/admin/content/${OWNERS}`);
	await expect(page.locator('table tbody tr.table-row')).toHaveCount(1);

	const related = page.locator('table tbody tr.table-row td.cell:not(.select)').nth(1);
	const shown = related.locator('.inline-repeater-display');
	await expect(shown).toHaveText(['video', 'photos', 'code']);
	await expect(related.locator('.ird-more')).toHaveCount(0);
	await expect(related).toContainText('Full:');

	// Never the raw value, which is what a display shows which does not know a single row.
	await expect(related).not.toContainText('{');

	// One line: the three stand side by side at one height, in a cell no higher than any other.
	const boxes = await shown.evaluateAll((elements) =>
		elements.map((element) => element.getBoundingClientRect()).map((box) => ({ top: Math.round(box.top), left: box.left, right: box.right })),
	);
	expect(Math.abs(boxes[0]!.top - boxes[2]!.top)).toBeLessThanOrEqual(1);
	expect(boxes[1]!.left).toBeGreaterThanOrEqual(boxes[0]!.right);
	expect(boxes[2]!.left).toBeGreaterThanOrEqual(boxes[1]!.right);
	expect((await related.boundingBox())!.height).toBeLessThan(60);

	// The subtitle of a card is such a template too.
	await page.goto(`/admin/content/${COLLECTION}?bookmark=${cards}`);
	const card = page.locator('.card', { hasText: 'Full' }).first();
	await expect(card.locator('.inline-repeater-display')).toHaveText(['video', 'photos', 'code']);
	await expect(card).not.toContainText('{');
});

test("the number of rows and the rest are said in the user's language: by the app's plural forms, or by the project's", async ({ browser, api }) => {
	const WHO = { email: 'repeater-display-reader@example.com', password: 'sandbox-translator' };
	const LANGUAGE = 'de-DE';

	const clean = async () => {
		for (const user of await api.get<{ id: string }[]>(`/users?filter[email][_eq]=${WHO.email}&fields=id`)) await api.delete(`/users/${user.id}`);
		for (const entry of await api.get<{ id: string }[]>('/translations?filter[key][_in]=inline-repeater.items,inline-repeater.more&fields=id&limit=-1')) {
			await api.delete(`/translations/${entry.id}`);
		}
	};

	await clean();

	const context = await browser.newContext({ baseURL: BASE_URL });

	try {
		const { role } = await api.get<{ role: string }>('/users/me?fields=role');
		await api.post('/users', { ...WHO, role, language: LANGUAGE });

		await context.addCookies([{ name: 'license-banner-dismissed', value: 'true', url: BASE_URL }]);
		expect((await context.request.post('/auth/login', { data: { ...WHO, mode: 'session' } })).ok()).toBe(true);

		const german = await context.newPage();
		const errors: string[] = [];
		german.on('pageerror', (error) => errors.push(String(error)));

		const counted = (title: string) =>
			german
				.locator('table tbody tr.table-row')
				.filter({ has: german.getByText(title, { exact: true }) })
				.locator('td.cell:not(.select)')
				.nth(COLUMNS.indexOf('counted'));
		const capped = () =>
			german
				.locator('table tbody tr.table-row')
				.filter({ has: german.getByText('Full', { exact: true }) })
				.locator('td.cell:not(.select)')
				.nth(COLUMNS.indexOf('capped'));

		// Without a translation of the project the number is the app's own text, in the plural form of the language.
		await german.goto(`/admin/content/${COLLECTION}`);
		await expect(german.locator('html')).toHaveAttribute('lang', LANGUAGE);
		await expect(counted('Full').locator('.inline-repeater-display')).toHaveText('3 Elemente');
		await expect(counted('One').locator('.inline-repeater-display')).toHaveText('Ein Element');

		// The rest has no text of the app: English until the project translates it.
		await expect(capped().locator('.ird-more')).toHaveText('+1 more');

		// The project's own texts: the forms of the number divided by bars, and the rest.
		await api.post('/translations', [
			{ key: 'inline-repeater.items', language: LANGUAGE, value: 'Keine Zeilen | Eine Zeile | {count} Zeilen' },
			{ key: 'inline-repeater.more', language: LANGUAGE, value: 'und {count} weitere' },
		]);

		await german.reload();
		await expect(counted('Full').locator('.inline-repeater-display')).toHaveText('3 Zeilen');
		await expect(counted('One').locator('.inline-repeater-display')).toHaveText('Eine Zeile');
		await expect(capped().locator('.ird-more')).toHaveText('und 1 weitere');

		expect(errors).toEqual([]);
	} finally {
		await context.close();
		await clean();
	}
});

test('the display as plain text is the same line, in the titles of the calendar layout', async ({ page }) => {
	await page.goto(`/admin/content/${COLLECTION}?bookmark=${calendar}`);

	// The calendar renders its template to a string, for which the app asks the display of each field for text. Text
	// has no displays of sub-fields in it: the last field shows its values as they are stored.
	const entry = page.locator('.fc-event', { hasText: 'Full' });
	await expect(entry).toHaveCount(1);
	await expect(entry).toHaveText(
		'Full: video · https://example.com/a, photos · https://example.com/b, code · https://example.com/c | 3 Items | https://example.com/a, https://example.com/b, https://example.com/c | video, Row 2 | video, photos +1 more | doing false Ada, done true Ben',
	);
});

test('the options of the display: what to show, and a template which is only asked for with the summaries', async ({ page, api }) => {
	const before = (await api.get(`/fields/${COLLECTION}/links`)).meta.display_options;

	try {
		await page.goto(`/admin/settings/data-model/${COLLECTION}/links`);
		const drawer = page.locator('#dialog-outlet .v-drawer').first();
		await drawer.getByText('Display', { exact: true }).first().click();

		const option = (key: string) => drawer.locator(`.field[data-field="${key}"]`);

		// The summaries until it is set otherwise, and the template of the interface as the placeholder of its own.
		await expect(option('show').locator('input')).toHaveValue('Row Summaries');
		await expect(option('format').locator('input')).toHaveAttribute('placeholder', '{{service}} · {{url}}');
		await expect(option('format').locator('.field-name')).toHaveText('Display Template');
		await expect(option('show').locator('.type-note')).not.toBeEmpty();
		await expect(option('format').locator('.type-note')).not.toBeEmpty();
		await expect(option('limit').locator('input')).toHaveValue('3');
		await expect(option('limit').locator('.field-name')).toHaveText('Rows Shown');
		await expect(option('limit').locator('.type-note')).toHaveText('What does not fit is summed up as "+2 more".');

		await option('format').locator('input').fill('{{service}}');

		// Counting the rows needs no template.
		await option('show').locator('.v-select').click();
		await expect(page.locator('#menu-outlet .v-menu-content .v-list-item')).toHaveText(['Row Summaries', 'Number of Rows']);
		await page.locator('#menu-outlet .v-menu-content').getByText('Number of Rows', { exact: true }).click();
		await expect(option('format')).toHaveCount(0);
		await expect(option('limit')).toHaveCount(0);

		await option('show').locator('.v-select').click();
		await page.locator('#menu-outlet .v-menu-content').getByText('Row Summaries', { exact: true }).click();
		await expect(option('format').locator('input')).toHaveValue('{{service}}');
		await option('limit').locator('input').fill('2');

		await drawer.locator('.header-bar button:has([data-icon="check"])').first().click();
		await expect(page.locator('#dialog-outlet .v-drawer')).toHaveCount(0);

		// The summaries are what the display shows without the option, so the app may store it or leave it out.
		const after = (await api.get(`/fields/${COLLECTION}/links`)).meta.display_options as { show?: string; format?: string; limit?: number };
		expect(after.format).toBe('{{service}}');
		expect(after.limit).toBe(2);
		expect(after.show ?? 'rows').toBe('rows');

		// The table draws by them.
		await page.goto(`/admin/content/${COLLECTION}`);
		await expect(cell(page, 'Full', 'links').locator('.ird-line')).toHaveText('video, photos');
		await expect(cell(page, 'Full', 'links').locator('.ird-more')).toHaveText('+1 more');

		// The template is stored where the stock Formatted JSON value display keeps its own, so it is that display's
		// template too when the field goes back to it, and ours again afterwards.
		await api.patch(`/fields/${COLLECTION}/links`, { meta: { display: 'formatted-json-value' } });
		expect((await api.get(`/fields/${COLLECTION}/links`)).meta.display_options.format).toBe('{{service}}');
		await page.reload();
		await expect(cell(page, 'Full', 'links')).toContainText('3');
		await expect(cell(page, 'Full', 'links').locator('.inline-repeater-display')).toHaveCount(0);

		await api.patch(`/fields/${COLLECTION}/links`, { meta: { display: 'inline-repeater', display_options: { format: '{{ url }}' } } });
		// A limit is a key of ours alone: it does not come back by itself.
		await page.reload();
		await expect(cell(page, 'One', 'links').locator('.inline-repeater-display')).toHaveText('https://example.com/a');
	} finally {
		await api.patch(`/fields/${COLLECTION}/links`, { meta: { display: 'inline-repeater', display_options: before } });
	}
});
