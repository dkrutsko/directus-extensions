// Browser tests of the Tour interface in the sandbox Directus
// (see ../../../sandbox/README.md). They cover what the unit tests cannot:
// that the built bundle loads in a real Data Studio, that a tour finds its
// targets in a real form, dims the page around them and leaves them usable,
// and that keys, focus, drawers and what is remembered behave.
import { expect, openItem, test } from '../../../sandbox/support/fixtures.ts';

type Page = Parameters<typeof openItem>[0];

const COLLECTION = 'sandbox_tour';
const PARTS = 'sandbox_tour_parts';
const AUTO = 'sandbox_tour_auto';

// A collection with translations, whose form of a translation is drawn inside the form of the item, and with a
// relation to itself, whose drawer shows the same fields as the page.
const BOOKS = 'sandbox_tour_books';
const WORDS = 'sandbox_tour_books_translations';
const LANGUAGES = 'sandbox_tour_languages';

// The save button of the header has no name to go by: it is the round button with the check mark.
const SAVE = '.header-bar .actions .v-button:has([data-icon="check"])';

/** A Tour field: a presentation field, which has no column, half as wide as the form. */
const tour = (name: string, options: object, meta: object = {}) => ({
	field: name,
	type: 'alias',
	schema: null,
	meta: { special: ['alias', 'no-data'], interface: 'tour', width: 'half', options, ...meta },
});

const input = (name: string, meta: object = {}) => ({ field: name, type: 'string', schema: {}, meta: { interface: 'input', width: 'half', ...meta } });

const ID = { field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } };

const GUIDE = [
	{ field: 'title', title: 'The title', description: 'What the page is called.' },
	{ field: 'body', title: 'The body', description: 'The text of the page.\nOn two lines.' },
	{ title: 'That is all', description: 'A closing word.' },
];

// The item the tests open, a second one for the batch edit, the related item which opens in a drawer, and the item
// whose tour starts by itself, and a book with a translation and a parent.
let id: number;
let other: number;
let part: number;
let auto: number;
let book: number;

test.beforeAll(async ({ api }) => {
	// Directus 11.17.4 on SQLite fails to drop a collection which has a relation to itself, so that field goes first.
	const existing = (await api.get<{ collection: string }[]>('/collections')).map((entry) => entry.collection);
	const related = existing.includes(BOOKS) && (await api.get<{ field: string }[]>(`/fields/${BOOKS}`)).some((entry) => entry.field === 'parent');
	if (related) await api.delete(`/fields/${BOOKS}/parent`);

	await api.drop(COLLECTION, PARTS, AUTO, WORDS, BOOKS, LANGUAGES);

	await api.post('/collections', {
		collection: PARTS,
		meta: { icon: 'extension', display_template: '{{title}}' },
		schema: {},
		fields: [
			ID,
			tour('guide', {
				buttonLabel: 'Tour of the part',
				steps: [
					{ field: 'title', title: 'The title of the part', description: 'Not the title of the page.' },
					{ field: 'detail', title: 'The detail' },
				],
			}),
			// The same key as a field of the page.
			input('title', { width: 'full' }),
			input('detail', { width: 'full' }),
		],
	});

	await api.post('/collections', {
		collection: COLLECTION,
		meta: { icon: 'tour' },
		schema: {},
		fields: [
			ID,
			tour('guide', { buttonLabel: 'Take the tour', steps: GUIDE }),
			tour('plain', { steps: [{ field: 'title', title: 'The only step' }] }),
			input('title'),
			input('subtitle'),
			{ field: 'body', type: 'text', schema: {}, meta: { interface: 'input-multiline', width: 'full' } },
			{ field: 'flag', type: 'boolean', schema: {}, meta: { interface: 'boolean', special: ['cast-boolean'], width: 'half' } },
			// Only in the form while the flag is on.
			input('secret', { hidden: true, conditions: [{ name: 'Flag', rule: { _and: [{ flag: { _eq: true } }] }, hidden: false }] }),
			{
				field: 'details',
				type: 'alias',
				schema: null,
				meta: { special: ['alias', 'no-data', 'group'], interface: 'group-detail', options: { start: 'closed' }, width: 'full' },
			},
			input('inner', { group: 'details' }),
			{
				field: 'part',
				type: 'integer',
				schema: {},
				meta: { interface: 'select-dropdown-m2o', special: ['m2o'], width: 'full', options: { template: '{{title}}' } },
			},

			tour('bare', { buttonLabel: '   ', buttonIcon: null, steps: [{ field: 'title', title: 'The only step' }] }),
			tour('locked', { buttonLabel: 'Read-only', steps: [{ field: 'title', title: 'The only step' }] }, { readonly: true }),
			tour('empty', {}),
			// Nothing here is of the type it should be.
			tour('broken', { steps: 'nonsense', buttonLabel: 7, buttonIcon: 12, autoStart: 'yes' }),
			tour('skips', {
				buttonLabel: 'Skips',
				steps: [
					{ field: 'title', title: 'First' },
					{ field: 'secret', title: 'Hidden by a condition' },
					{ field: 'inner', title: 'In a closed group' },
					{ element: '.sandbox-tour-no-such-thing', title: 'Matches nothing' },
					{ element: '#1abc', title: 'Not a selector' },
					{ field: 'no_such_field', title: 'Not a field' },
					{ field: 'body', title: 'Last' },
				],
			}),
			tour('nothing', {
				buttonLabel: 'Nothing to show',
				steps: [
					{ field: 'no_such_field', title: 'Not a field' },
					{ element: '#1abc', title: 'Not a selector' },
				],
			}),
			tour('centred', {
				buttonLabel: 'Centred',
				steps: [
					{ title: 'Welcome', description: 'In the middle of the window.', side: 'top', align: 'end', forceClick: true },
					{ field: 'title', title: 'Then a field' },
				],
			}),
			tour('clicks', {
				buttonLabel: 'Clicks',
				steps: [
					{ field: 'title', title: 'Before' },
					{ field: 'part', title: 'Open the part', description: 'With the button at its end.', forceClick: true },
					{ element: '#dialog-outlet [data-field="detail"]', title: 'In the drawer', preventBack: true },
					{ title: 'After' },
				],
			}),
			tour('reveals', {
				buttonLabel: 'Reveals',
				steps: [
					{ field: 'flag', title: 'Turn it on', forceClick: true },
					{ field: 'secret', title: 'Now it is here' },
				],
			}),
			tour('noback', {
				buttonLabel: 'No going back',
				steps: [
					{ field: 'title', title: 'One' },
					{ field: 'body', title: 'Two', preventBack: true },
					{ field: 'subtitle', title: 'Three' },
				],
			}),
			tour('markup', {
				buttonLabel: 'Markup',
				steps: [
					{
						field: 'title',
						title: '<b>Bold</b> & <i>so on</i>',
						description: '<img src="/sandbox-tour-no-such-image.png" onerror="window.sandboxTourMarkup = true"> and text',
					},
				],
			}),
			tour('aligned', {
				buttonLabel: 'Aligned',
				steps: [
					{ field: 'subtitle', side: 'bottom', align: 'start', title: 'Below, start' },
					{ field: 'subtitle', side: 'bottom', align: 'end', title: 'Below, end' },
					{ field: 'subtitle', side: 'start', title: 'At the start' },
					{ field: 'title', side: 'end', title: 'At the end' },
					{ field: 'subtitle', side: 'top', align: 'center', title: 'Above, centre' },
				],
			}),
			tour('distant', {
				buttonLabel: 'Distant',
				steps: [
					{ field: 'title', title: 'Near' },
					{ field: 'far', title: 'Far away' },
				],
			}),
			tour('saving', { buttonLabel: 'Saving', steps: [{ element: SAVE, title: 'The save button' }] }),
			tour('orphan', {
				buttonLabel: 'Orphan',
				steps: [
					{ element: '.sandbox-tour-no-such-thing', title: 'Never' },
					{ field: 'title', title: 'Second' },
					{ field: 'body', title: 'Third' },
				],
			}),
			tour('related', {
				buttonLabel: 'Related',
				steps: [
					{ field: 'part', title: 'The part' },
					{ field: 'title', title: 'Then the title' },
				],
			}),
			tour('wordy', {
				buttonLabel: 'Wordy',
				steps: [
					{ field: 'title', title: 'Long', description: Array.from({ length: 60 }, (_, line) => `Line ${line + 1} of sixty.`).join('\n') },
					{ field: 'title', title: 'Short', description: 'One line.' },
				],
			}),
			tour('late', {
				buttonLabel: 'Late',
				steps: [
					{ field: 'title', title: 'First' },
					{ element: '#sandbox-tour-late', title: 'Late' },
					{ field: 'body', title: 'After' },
				],
			}),
			tour('beside', {
				buttonLabel: 'Beside',
				steps: [
					{ field: 'title', title: 'Near' },
					{ element: '#sidebar .accordion-trigger', title: 'In the sidebar' },
				],
			}),
			tour('translated', {
				buttonLabel: '$t:sandbox_tour_hello',
				steps: [
					{ field: 'title', title: '$t:sandbox_tour_hello', description: '$t:sandbox_tour_hello' },
					{ field: 'title', title: 'A reference inside a text', description: 'In short: $t:sandbox_tour_hello' },
				],
			}),
			tour('choosing', { buttonLabel: 'Choosing', steps: [{ field: 'kind', title: 'The kind' }] }),
			{
				field: 'kind',
				type: 'string',
				schema: {},
				meta: {
					interface: 'select-dropdown',
					width: 'half',
					options: { choices: ['Plain', 'Fancy', 'Odd'].map((text) => ({ text, value: text.toLowerCase() })) },
				},
			},

			// Room to scroll.
			...Array.from({ length: 12 }, (_, index) => input(`filler_${index + 1}`, { width: 'full' })),
			input('far', { width: 'full' }),
		],
	});

	await api.post('/relations', { collection: COLLECTION, field: 'part', related_collection: PARTS });

	await api.post('/collections', {
		collection: AUTO,
		meta: { icon: 'tour' },
		schema: {},
		fields: [
			ID,
			input('name'),
			tour('welcome', {
				autoStart: true,
				steps: [
					{ title: 'Welcome', description: 'Shown once.' },
					{ field: 'name', title: 'The name' },
				],
			}),
		],
	});

	await api.post('/collections', {
		collection: LANGUAGES,
		meta: { icon: 'translate' },
		schema: {},
		fields: [{ field: 'code', type: 'string', schema: { is_primary_key: true }, meta: {} }, input('name')],
	});

	await api.post('/collections', {
		collection: BOOKS,
		meta: { icon: 'tour', display_template: '{{title}}' },
		schema: {},
		fields: [
			ID,
			// Before the title, so that the title of the translation comes first in the page.
			{
				field: 'translations',
				type: 'alias',
				schema: null,
				meta: { special: ['translations'], interface: 'translations', width: 'full', options: { languageField: 'name' } },
			},
			input('title', { width: 'full' }),
			tour('guide', { buttonLabel: 'Tour of the book', steps: [{ field: 'title', title: 'The title of the book' }] }),
			{
				field: 'parent',
				type: 'integer',
				schema: {},
				meta: { interface: 'select-dropdown-m2o', special: ['m2o'], width: 'full', options: { template: '{{title}}' } },
			},
		],
	});

	await api.post('/collections', {
		collection: WORDS,
		meta: { icon: 'translate', hidden: true },
		schema: {},
		fields: [
			ID,
			{ field: `${BOOKS}_id`, type: 'integer', schema: {}, meta: { hidden: true } },
			{ field: 'languages_code', type: 'string', schema: {}, meta: { hidden: true } },
			tour('guide', { buttonLabel: 'Tour of the translation', steps: [{ field: 'title', title: 'The title in a language' }] }),
			input('title', { width: 'full' }),
		],
	});

	await api.post('/relations', {
		collection: WORDS,
		field: `${BOOKS}_id`,
		related_collection: BOOKS,
		meta: { one_field: 'translations', junction_field: 'languages_code' },
	});
	await api.post('/relations', { collection: WORDS, field: 'languages_code', related_collection: LANGUAGES, meta: { junction_field: `${BOOKS}_id` } });
	await api.post('/relations', { collection: BOOKS, field: 'parent', related_collection: BOOKS });

	await api.post(`/items/${LANGUAGES}`, { code: 'en-US', name: 'English' });
	const first = (await api.post(`/items/${BOOKS}`, { title: 'The first book' })).id;
	book = (
		await api.post(`/items/${BOOKS}`, {
			title: 'The second book',
			parent: first,
			translations: [{ languages_code: 'en-US', title: 'A title in English' }],
		})
	).id;

	part = (await api.post(`/items/${PARTS}`, { title: 'A part', detail: 'Its detail' })).id;

	const values = { title: 'A page', subtitle: 'About nothing much', body: 'Some text.', flag: false, secret: 'Hush', inner: 'Inside', part, far: 'Far' };
	id = (await api.post(`/items/${COLLECTION}`, values)).id;
	other = (await api.post(`/items/${COLLECTION}`, values)).id;
	auto = (await api.post(`/items/${AUTO}`, { name: 'A name' })).id;
});

// A field of the page's own form. A drawer has a `main` too, so that is not what tells the two apart.
const fieldOf = (page: Page, name: string) => page.locator(`#main-content .field[data-field="${name}"]`);
const startOf = (page: Page, name: string) => fieldOf(page, name).locator('.tour-start button');

const layer = (page: Page) => page.locator('.tour-layer');
const box = (page: Page) => page.locator('.tour-box.tour-placed');
const title = (page: Page) => box(page).locator('.tour-title');
const text = (page: Page) => box(page).locator('.tour-text');
const progress = (page: Page) => box(page).locator('.tour-progress');
const next = (page: Page) => box(page).locator('.tour-next button');
const back = (page: Page) => box(page).locator('.tour-back button');
const close = (page: Page) => box(page).locator('.tour-close');

// The form marks the label of a field which holds an unsaved change.
const edited = (page: Page) => page.locator('#main-content .v-form .field-label.edited');

/** Starts the tour of a Tour field of the page and waits for its first step. */
async function start(page: Page, name: string) {
	await startOf(page, name).click();
	await expect(box(page)).toBeVisible();
}

type Edges = { left: number; top: number; right: number; bottom: number };

/**
 * The hole in the dimming, found the way a pointer finds it: from a point
 * inside it outwards, pixel by pixel, until the dimming is hit. `null` when
 * the point itself is covered.
 */
function holeAt(page: Page, at: { x: number; y: number }): Promise<Edges | null> {
	return page.evaluate(({ x, y }) => {
		const dim = document.querySelector('.tour-dim');
		const open = (left: number, top: number) => dim !== null && document.elementFromPoint(left, top) !== dim;
		if (!open(x, y)) return null;

		const edges = { left: x, top: y, right: x, bottom: y };
		while (edges.left > 0 && open(edges.left - 1, y)) edges.left--;
		while (edges.right < window.innerWidth - 1 && open(edges.right + 1, y)) edges.right++;
		while (edges.top > 0 && open(x, edges.top - 1)) edges.top--;
		while (edges.bottom < window.innerHeight - 1 && open(x, edges.bottom + 1)) edges.bottom++;

		// The last open pixel is inside the hole, so its far side is the edge.
		return { left: edges.left, top: edges.top, right: edges.right + 1, bottom: edges.bottom + 1 };
	}, at);
}

type Box = { x: number; y: number; width: number; height: number };

const centre = (rect: Box) => ({ x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) });

/** The cut-out is a little larger than the element it is around: 6px on every side. */
const PADDING = 6;

/** Waits until the hole in the dimming is around the element, and has stopped moving there. */
async function expectHoleAround(page: Page, target: ReturnType<Page['locator']>, clip: Partial<Edges> = {}) {
	await expect
		.poll(async () => {
			const rect = (await target.boundingBox())!;
			const hole = await holeAt(page, centre(rect));
			if (!hole) return 'covered';

			const wanted = {
				left: clip.left ?? rect.x - PADDING,
				top: clip.top ?? rect.y - PADDING,
				right: clip.right ?? rect.x + rect.width + PADDING,
				bottom: clip.bottom ?? rect.y + rect.height + PADDING,
			};

			const off = (['left', 'top', 'right', 'bottom'] as const).filter((edge) => Math.abs(hole[edge] - wanted[edge]) > 1.5);
			return off.length === 0 ? 'around' : `off at ${off.join(', ')}: ${JSON.stringify(hole)} for ${JSON.stringify(wanted)}`;
		})
		.toBe('around');
}

/** Whether the dimming takes the pointer at a point of the window. */
const covered = (page: Page, x: number, y: number) =>
	page.evaluate(([left, top]) => document.elementFromPoint(left!, top!) === document.querySelector('.tour-dim'), [x, y]);

const overlap = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test('draws a button with the label and the icon of the options, and a notice without steps', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	// The label of the options, and the default icon.
	await expect(startOf(page, 'guide')).toHaveText('Take the tour');
	await expect(startOf(page, 'guide').locator('[data-icon]')).toHaveAttribute('data-icon', 'tour');

	// No options but the steps: the default label.
	await expect(startOf(page, 'plain')).toHaveText('Start tour');

	// A label of spaces is the default, and a cleared icon is no icon.
	await expect(startOf(page, 'bare')).toHaveText('Start tour');
	await expect(startOf(page, 'bare').locator('.v-icon')).toHaveCount(0);

	// No label above the button: the field is a presentation field.
	await expect(fieldOf(page, 'guide').locator('.field-label')).toHaveCount(0);

	// Without steps there is nothing to start, and options of the wrong type are no steps.
	for (const name of ['empty', 'broken']) {
		await expect(fieldOf(page, name).locator('.tour-empty')).toContainText('This tour has no steps yet');
		await expect(fieldOf(page, name).locator('.tour-start')).toHaveCount(0);
	}

	// Nothing of a tour is in the page before one starts.
	await expect(layer(page)).toHaveCount(0);
	await expect(edited(page)).toHaveCount(0);
});

test('a click dims the page around the first field, which stays usable, and shows the box with the focus on Next', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'guide');

	await expect(title(page)).toHaveText('The title');
	await expect(text(page)).toHaveText('What the page is called.');
	await expect(progress(page)).toHaveText('1 / 3');
	await expect(next(page)).toHaveText('Next');
	await expect(next(page)).toBeFocused();
	await expect(back(page)).toHaveCount(0);

	// A dialog, named by its title and described by its text.
	await expect(page.getByRole('dialog', { name: 'The title' })).toBeVisible();
	await expect(page.getByRole('dialog', { name: 'The title' })).toHaveAccessibleDescription('What the page is called.');
	await expect(layer(page).locator('.tour-live')).toHaveText('Step 1 of 3: The title');

	// The hole is around the wrapper of the field, label and all, and nowhere else.
	await expectHoleAround(page, fieldOf(page, 'title'));

	const { width, height } = page.viewportSize()!;
	for (const [x, y] of [[5, 5], [width - 5, 5], [5, height - 5], [width - 5, height - 5], [width / 2, 30]]) {
		expect(await covered(page, x!, y!), `the dimming at ${x}, ${y}`).toBe(true);
	}

	// The box is beside the hole, not over it.
	const target = (await fieldOf(page, 'title').boundingBox())!;
	expect(overlap((await box(page).boundingBox())!, target)).toBe(false);

	// A click on the dimming does nothing: the tour goes on, and what is under it is not reached.
	await page.mouse.click(5, height - 5);
	await page.mouse.click(target.x + target.width + 200, target.y + 30);
	await expect(title(page)).toHaveText('The title');
	await expect(fieldOf(page, 'subtitle').locator('input')).not.toBeFocused();

	// The field in the hole takes a click and what is typed.
	await fieldOf(page, 'title').locator('input').click();
	await page.keyboard.type(' typed');
	await expect(fieldOf(page, 'title').locator('input')).toHaveValue('A page typed');
});

test('Next, Back and the arrow keys move one step, and Done ends the tour with the focus back on the button', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'guide');

	await next(page).click();
	await expect(title(page)).toHaveText('The body');
	await expect(progress(page)).toHaveText('2 / 3');
	await expect(next(page)).toBeFocused();
	await expectHoleAround(page, fieldOf(page, 'body'));

	// The text keeps its line break, as text.
	expect(await text(page).evaluate((element) => [element.textContent, getComputedStyle(element).whiteSpace])).toEqual([
		'The text of the page.\nOn two lines.',
		'pre-line',
	]);

	await back(page).click();
	await expect(title(page)).toHaveText('The title');
	await expectHoleAround(page, fieldOf(page, 'title'));

	await page.keyboard.press('ArrowRight');
	await expect(title(page)).toHaveText('The body');
	await page.keyboard.press('ArrowRight');
	await expect(title(page)).toHaveText('That is all');
	await page.keyboard.press('ArrowLeft');
	await expect(title(page)).toHaveText('The body');

	// The arrows up and down, and an arrow with a modifier, are not the tour's.
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowUp');
	await page.keyboard.press('Shift+ArrowRight');
	await expect(title(page)).toHaveText('The body');

	// On the first step there is no way back.
	await page.keyboard.press('ArrowLeft');
	await page.keyboard.press('ArrowLeft');
	await expect(title(page)).toHaveText('The title');
	await expect(back(page)).toHaveCount(0);

	// The last step: Done, reached with Enter on the button which has the focus.
	await page.keyboard.press('Enter');
	await page.keyboard.press('Enter');
	await expect(title(page)).toHaveText('That is all');
	await expect(progress(page)).toHaveText('3 / 3');
	await expect(next(page)).toHaveText('Done');
	await expect(next(page)).toBeFocused();

	// The right arrow on the last step ends the tour as Done does; here Done itself.
	await page.keyboard.press('Enter');
	await expect(layer(page)).toHaveCount(0);
	await expect(startOf(page, 'guide')).toBeFocused();
});

test('Escape and the close button end the tour at once, and a tour writes nothing to the item', async ({ page, api }) => {
	const before = await api.get(`/items/${COLLECTION}/${id}`);
	let dialogs = 0;
	page.on('dialog', (dialog) => (dialogs++, dialog.dismiss()));

	await openItem(page, COLLECTION, id);

	await start(page, 'guide');
	await page.keyboard.press('Escape');
	await expect(layer(page)).toHaveCount(0);
	await expect(startOf(page, 'guide')).toBeFocused();

	await start(page, 'guide');
	await next(page).click();
	await expect(close(page)).toHaveAccessibleName('Close');
	await close(page).click();
	await expect(layer(page)).toHaveCount(0);
	await expect(startOf(page, 'guide')).toBeFocused();

	// A whole tour, to the end.
	await start(page, 'guide');
	await next(page).click();
	await next(page).click();
	await next(page).click();
	await expect(layer(page)).toHaveCount(0);

	// Nobody was asked anything, the form holds no change, and the item is as it was.
	expect(dialogs).toBe(0);
	await expect(edited(page)).toHaveCount(0);
	expect(await api.get(`/items/${COLLECTION}/${id}`)).toEqual(before);
	expect(Object.keys(before)).not.toContain('guide');

	// The keys are the page's again: the right arrow moves nothing.
	await page.keyboard.press('ArrowRight');
	await expect(layer(page)).toHaveCount(0);
});

test('a step whose target is not on the page is skipped, forwards and backwards', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'skips');

	await expect(title(page)).toHaveText('First');
	await expect(progress(page)).toHaveText('1 / 7');

	// Five steps point at nothing: a field hidden by a condition, a field in a closed group, a selector which matches
	// nothing, one which is no selector, a key which is no field. The progress counts them all.
	await next(page).click();
	await expect(title(page)).toHaveText('Last');
	await expect(progress(page)).toHaveText('7 / 7');
	await expect(next(page)).toHaveText('Done');
	await expectHoleAround(page, fieldOf(page, 'body'));

	await back(page).click();
	await expect(title(page)).toHaveText('First');
	await expect(progress(page)).toHaveText('1 / 7');

	await page.keyboard.press('Escape');

	// With the flag on, the field of the second step is in the form, and the step is shown.
	await fieldOf(page, 'flag').locator('.v-checkbox').click();
	await expect(fieldOf(page, 'secret')).toBeVisible();

	await start(page, 'skips');
	await next(page).click();
	await expect(title(page)).toHaveText('Hidden by a condition');
	await expect(progress(page)).toHaveText('2 / 7');
	await expectHoleAround(page, fieldOf(page, 'secret'));

	await next(page).click();
	await expect(title(page)).toHaveText('Last');
	await back(page).click();
	await expect(title(page)).toHaveText('Hidden by a condition');
});

test('a tour none of whose steps has a target ends by itself', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	await startOf(page, 'nothing').click();

	// The page is dimmed while the first target is waited for, and then the tour is over. No box was shown.
	await expect(layer(page)).toHaveCount(0);
	await expect(page.locator('.tour-box')).toHaveCount(0);
	await expect(startOf(page, 'nothing')).toBeFocused();

	// The page is usable again.
	await fieldOf(page, 'title').locator('input').click();
	await expect(fieldOf(page, 'title').locator('input')).toBeFocused();
});

test('a step without a target is shown in the middle of the window, without a hole', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'centred');

	await expect(title(page)).toHaveText('Welcome');

	const { width, height } = page.viewportSize()!;
	const middle = centre((await box(page).boundingBox())!);
	expect(Math.abs(middle.x - width / 2)).toBeLessThanOrEqual(1);
	expect(Math.abs(middle.y - height / 2)).toBeLessThanOrEqual(1);

	// Nothing is cut out: the dimming takes the pointer wherever the box is not.
	const outline = await page.locator('.tour-dim').evaluate((element: HTMLElement) => element.style.clipPath);
	expect(outline.match(/M/g)).toHaveLength(1);

	const placed = (await box(page).boundingBox())!;

	for (let x = 20; x < width; x += 100) {
		for (let y = 20; y < height; y += 80) {
			if (!overlap(placed, { x, y, width: 1, height: 1 })) expect(await covered(page, x, y), `the dimming at ${x}, ${y}`).toBe(true);
		}
	}

	// There is nothing to click, so the step has its Next whatever its options say.
	await expect(box(page).locator('.tour-hint')).toHaveCount(0);
	await next(page).click();
	await expect(title(page)).toHaveText('Then a field');
	await expectHoleAround(page, fieldOf(page, 'title'));
});

test('click to continue moves on at a click which the control keeps to itself, into the drawer it opens', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const pencil = fieldOf(page, 'part').locator('.item-actions button:has([data-icon="edit"])');
	const drawer = page.locator('#dialog-outlet .v-drawer');

	await start(page, 'clicks');
	await expect(title(page)).toHaveText('Before');
	await next(page).click();

	// The step waits for a click: no Next, a line which says so, and the arrow key does not go on.
	await expect(title(page)).toHaveText('Open the part');
	await expect(next(page)).toHaveCount(0);
	await expect(box(page).locator('.tour-hint')).toHaveText('Click the highlighted part to continue.');
	await expect(box(page)).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await expect(title(page)).toHaveText('Open the part');

	// A click on the dimming is not a click on the target.
	await page.mouse.click(5, 5);
	await expect(title(page)).toHaveText('Open the part');

	// The pencil of the stock many-to-one opens the related item, and keeps its click from the elements around it.
	await pencil.click();

	// The click did what it does, and the tour went on to a field of the drawer, which it waited for.
	await expect(drawer).toBeVisible();
	await expect(title(page)).toHaveText('In the drawer');
	await expect(progress(page)).toHaveText('3 / 4');
	await expectHoleAround(page, page.locator('#dialog-outlet .field[data-field="detail"]'));

	// The layer lives in the open drawer now, where the focus is trapped: the box can be focused and clicked. It moves
	// in once the drawer has finished coming in, which can be a moment after the hole is in place, so this waits.
	await expect.poll(() => layer(page).evaluate((element) => element.parentElement?.parentElement?.id)).toBe('dialog-outlet');
	await expect(next(page)).toBeFocused();

	// No going back from here.
	await expect(back(page)).toHaveCount(0);
	await page.keyboard.press('ArrowLeft');
	await expect(title(page)).toHaveText('In the drawer');

	// The closing step has no target, and stays with the drawer the tour is in.
	await next(page).click();
	await expect(title(page)).toHaveText('After');
	expect(await layer(page).evaluate((element) => element.parentElement?.parentElement?.id)).toBe('dialog-outlet');
	await next(page).click();
	await expect(layer(page)).toHaveCount(0);

	// The button which started the tour is behind the drawer, so the focus is left in the drawer.
	await expect(drawer).toBeVisible();
	await expect.poll(() => page.evaluate(() => document.activeElement !== document.body && document.activeElement?.closest('#dialog-outlet .v-drawer') !== null)).toBe(true);

	// The drawer is still there, and is closed by its own button.
	await drawer.locator('.cancel, .v-button:has([data-icon="close"]) button').first().click();
	await expect(drawer).toHaveCount(0);

	// Nothing of the tour is left on the pencil: it opens the drawer, and no tour moves.
	await pencil.click();
	await expect(drawer).toBeVisible();
	await expect(layer(page)).toHaveCount(0);
	await drawer.locator('.cancel, .v-button:has([data-icon="close"]) button').first().click();
	await expect(drawer).toHaveCount(0);

	// A second run starts at its first step and stays there when its target is clicked.
	await start(page, 'clicks');
	await expect(title(page)).toHaveText('Before');
	await expect(progress(page)).toHaveText('1 / 4');
	await fieldOf(page, 'title').locator('input').click();
	await expect(title(page)).toHaveText('Before');
});

test('click to continue waits for a field which the click brings into the form', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await expect(fieldOf(page, 'secret')).toHaveCount(0);

	// The only step with a target at the start waits for a click on the switch.
	await start(page, 'reveals');
	await expect(title(page)).toHaveText('Turn it on');
	await expect(next(page)).toHaveCount(0);

	// The click turns the flag on, a condition of the form shows the field, and the tour finds it there.
	await fieldOf(page, 'flag').locator('.v-checkbox').click();
	await expect(title(page)).toHaveText('Now it is here');
	await expect(progress(page)).toHaveText('2 / 2');
	await expectHoleAround(page, fieldOf(page, 'secret'));
	await expect(fieldOf(page, 'flag').locator('.v-checkbox')).toHaveAttribute('aria-pressed', 'true');

	// Back to the step which waits, and on with the keyboard: Space on the switch is a click too. It turns the flag
	// off, the field goes, and with nothing left to show the tour ends.
	await back(page).click();
	await expect(title(page)).toHaveText('Turn it on');
	await fieldOf(page, 'flag').locator('.v-checkbox').focus();
	await page.keyboard.press('Space');
	await expect(layer(page)).toHaveCount(0);
	await expect(fieldOf(page, 'secret')).toHaveCount(0);
});

test('a target which is not there yet is waited for, for about half a second, and then skipped', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	// Something the page gets a while after it was asked for, as the fields of a drawer are.
	const arrives = (after: number) =>
		page.evaluate((wait) => {
			setTimeout(() => {
				const late = document.createElement('div');
				late.id = 'sandbox-tour-late';
				late.style.cssText = 'position: fixed; left: 40px; top: 300px; width: 160px; height: 40px;';
				document.body.append(late);
			}, wait);
		}, after);

	// A quarter of a second late: the tour waits and shows the step.
	await start(page, 'late');
	await arrives(250);
	await next(page).click();
	await expect(title(page)).toHaveText('Late');
	await expect(progress(page)).toHaveText('2 / 3');
	await expectHoleAround(page, page.locator('#sandbox-tour-late'));

	await page.keyboard.press('Escape');
	await page.evaluate(() => document.getElementById('sandbox-tour-late')?.remove());

	// Much later than the tour waits: the step is skipped, and the tour does not come back for it.
	await start(page, 'late');
	await arrives(1500);
	await next(page).click();
	await expect(title(page)).toHaveText('After');
	await expect(progress(page)).toHaveText('3 / 3');
	await expect(page.locator('#sandbox-tour-late')).toHaveCount(1);
	await expect(title(page)).toHaveText('After');
});

test('a step which forbids going back offers no Back and ignores the arrow', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'noback');

	await next(page).click();
	await expect(title(page)).toHaveText('Two');
	await expect(back(page)).toHaveCount(0);

	await page.keyboard.press('ArrowLeft');
	await expect(title(page)).toHaveText('Two');
	await expect(progress(page)).toHaveText('2 / 3');

	// The step after it has its Back, which leads here.
	await next(page).click();
	await expect(title(page)).toHaveText('Three');
	await back(page).click();
	await expect(title(page)).toHaveText('Two');
});

test('a target out of sight is scrolled into view, and the hole follows it when the form scrolls or the window changes', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const far = fieldOf(page, 'far');
	await expect(far).not.toBeInViewport();

	await start(page, 'distant');
	await next(page).click();
	await expect(title(page)).toHaveText('Far away');

	await expect(far).toBeInViewport({ ratio: 1 });
	await expectHoleAround(page, far);
	expect(overlap((await box(page).boundingBox())!, (await far.boundingBox())!)).toBe(false);

	// The form scrolls under the pointer, which is over the hole.
	const before = (await far.boundingBox())!;
	await page.mouse.move(centre(before).x, centre(before).y);
	await page.mouse.wheel(0, -40);
	await expect.poll(async () => (await far.boundingBox())!.y).toBeGreaterThan(before.y + 20);
	await expect(far).toBeInViewport({ ratio: 1 });
	await expectHoleAround(page, far);
	expect(overlap((await box(page).boundingBox())!, (await far.boundingBox())!)).toBe(false);

	// The window gets narrower, and the form with it.
	await page.setViewportSize({ width: 1100, height: 900 });
	await expect.poll(async () => (await far.boundingBox())!.width).toBeLessThan(before.width);
	await expectHoleAround(page, far);
	const size = page.viewportSize()!;
	const placed = (await box(page).boundingBox())!;
	expect(placed.x).toBeGreaterThanOrEqual(0);
	expect(placed.y).toBeGreaterThanOrEqual(0);
	expect(placed.x + placed.width).toBeLessThanOrEqual(size.width);
	expect(placed.y + placed.height).toBeLessThanOrEqual(size.height);
});

test('a target which lies partly beyond the edge of the window is highlighted where it shows, and the page is not pulled sideways', async ({ page }) => {
	// With the sidebar closed (which the app keeps in the browser) all but a strip of it lies beyond the edge of the
	// window, in a part of the page which hides what overflows it and which no user can scroll.
	await page.addInitScript(() => localStorage.setItem('sidebar-collapsed', 'true'));
	await page.setViewportSize({ width: 1160, height: 700 });
	await openItem(page, COLLECTION, id);

	const section = page.locator('#sidebar .accordion-trigger').first();
	const cut = (await section.boundingBox())!;
	expect(cut.x).toBeLessThan(1160);
	expect(cut.x + cut.width).toBeGreaterThan(1160);

	// Every ancestor of the section which is scrolled.
	const scrolled = () =>
		section.evaluate((element) => {
			const found: string[] = [];

			for (let parent = element.parentElement; parent; parent = parent.parentElement) {
				if (parent.scrollLeft !== 0 || parent.scrollTop !== 0) found.push(`${parent.className}: ${parent.scrollLeft}, ${parent.scrollTop}`);
			}

			return found;
		});

	expect(await scrolled()).toEqual([]);

	// Started with the keyboard, so that nothing but the tour scrolls.
	await startOf(page, 'beside').evaluate((button: HTMLElement) => button.focus({ preventScroll: true }));
	await page.keyboard.press('Enter');
	await expect(title(page)).toHaveText('Near');
	await page.keyboard.press('ArrowRight');
	await expect(title(page)).toHaveText('In the sidebar');

	// The page was not pulled sideways to show the rest of the section, which nobody could scroll back: it is where
	// it was, and the hole is around the strip of it which shows, up to the edge of the window.
	expect(await scrolled()).toEqual([]);
	expect((await section.boundingBox())!.x).toBe(cut.x);

	// The sidebar cuts its own content off at its edge, so the hole begins there, or a little before it.
	await expect
		.poll(async () => {
			const hole = await holeAt(page, { x: Math.round(cut.x + 10), y: centre(cut).y });
			return hole !== null && hole.right === 1160 && hole.left >= cut.x - PADDING - 1 && hole.left <= cut.x + 1;
		})
		.toBe(true);
});

test('the hole ends where the page cuts the target off, and is gone when the target is scrolled away', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'guide');
	await next(page).click();
	await expect(title(page)).toHaveText('The body');

	const body = fieldOf(page, 'body');
	await expectHoleAround(page, body);

	// What scrolls the form, and where it begins: under the header of the page.
	const scroll = (by: number | 'end') =>
		body.evaluate((element, distance) => {
			let scroller = element.parentElement!;
			while (scroller.scrollHeight <= scroller.clientHeight || getComputedStyle(scroller).overflowY === 'visible') scroller = scroller.parentElement!;
			scroller.scrollTop = distance === 'end' ? scroller.scrollHeight : scroller.scrollTop + distance;
			return scroller.getBoundingClientRect().top;
		}, by);

	// Half of the field is scrolled under the header: the hole begins where the scrolling part begins.
	const rect = (await body.boundingBox())!;
	const edge = await scroll(0);
	await scroll(rect.y - edge + rect.height / 2);

	await expect.poll(async () => (await body.boundingBox())!.y).toBeLessThan(edge - 20);
	await expectHoleAround(page, body.locator('textarea'), {
		top: edge,
		left: rect.x - PADDING,
		right: rect.x + rect.width + PADDING,
		bottom: (await body.boundingBox())!.y + rect.height + PADDING,
	});

	// The header above it is covered.
	const header = (await page.locator('.header-bar').boundingBox())!;
	expect(await covered(page, rect.x + 50, header.y + header.height / 2)).toBe(true);

	// Scrolled away altogether, nothing is cut out, and the box waits in the middle of the window.
	await scroll('end');
	await expect(body).not.toBeInViewport();
	await expect.poll(() => page.locator('.tour-dim').evaluate((element: HTMLElement) => element.style.clipPath.match(/M/g)?.length)).toBe(1);

	const { width, height } = page.viewportSize()!;
	await expect.poll(async () => centre((await box(page).boundingBox())!)).toEqual({ x: width / 2, y: expect.closeTo(height / 2, 0) });
});

test('a tour in a drawer points at the fields of the drawer, and Escape ends the tour, not the drawer', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const drawer = page.locator('#dialog-outlet .v-drawer');
	const inDrawer = (name: string) => page.locator(`#dialog-outlet .field[data-field="${name}"]`);

	await fieldOf(page, 'part').locator('.item-actions button:has([data-icon="edit"])').click();
	await expect(inDrawer('title').locator('input')).toHaveValue('A part');

	// The tour of the related item, started in the drawer.
	await inDrawer('guide').locator('.tour-start button').click();
	await expect(title(page)).toHaveText('The title of the part');
	await expect(next(page)).toBeFocused();

	// Its first step names the field `title`, which the page behind has too: the hole is around the drawer's.
	await expectHoleAround(page, inDrawer('title'));
	// The page beside the drawer is under the dimming, the field `title` of the page with it.
	const edge = (await drawer.boundingBox())!.x;
	for (let x = 20; x < edge; x += 90) {
		for (let y = 20; y < 900; y += 110) expect(await covered(page, x, y), `the dimming at ${x}, ${y}`).toBe(true);
	}

	// The field in the hole can be typed into, and the left and right arrows are the caret's there.
	await inDrawer('title').locator('input').click();
	await page.keyboard.press('End');
	await page.keyboard.type('!');
	await page.keyboard.press('ArrowLeft');
	await page.keyboard.press('ArrowRight');
	await expect(inDrawer('title').locator('input')).toHaveValue('A part!');
	await expect(title(page)).toHaveText('The title of the part');

	// The box is clicked like any other part of the drawer.
	await next(page).click();
	await expect(title(page)).toHaveText('The detail');
	await expectHoleAround(page, inDrawer('detail'));

	// Tab goes through the box and the field in the hole, and nowhere else in the drawer or the page.
	const places = new Set<string>();

	for (let presses = 0; presses < 8; presses++) {
		await page.keyboard.press('Tab');
		places.add(
			await page.evaluate(() => {
				const focused = document.activeElement;
				if (focused?.closest('.tour-box')) return `box: ${['close', 'back', 'next'].find((name) => focused.closest(`.tour-${name}`))}`;
				return `${focused?.closest('#dialog-outlet') ? 'drawer' : 'page'}: ${focused?.closest('[data-field]')?.getAttribute('data-field')}`;
			}),
		);
	}

	expect([...places].sort()).toEqual(['box: back', 'box: close', 'box: next', 'drawer: detail']);

	// Escape ends the tour and leaves the drawer open, with the focus on the button which started the tour.
	await page.keyboard.press('Escape');
	await expect(layer(page)).toHaveCount(0);
	await expect(drawer).toBeVisible();
	await expect(inDrawer('guide').locator('.tour-start button')).toBeFocused();

	// The next Escape is the drawer's.
	await page.keyboard.press('Escape');
	await expect(drawer).toHaveCount(0);
});

test('a field of the same key in a form of another collection, drawn inside the form, is not the target', async ({ page }) => {
	await openItem(page, BOOKS, book);

	// The form of a translation is inside the form of the book, and both have a field `title` and a Tour field.
	const of = (collection: string, name: string) => page.locator(`#main-content .field[data-collection="${collection}"][data-field="${name}"]`);
	await expect(of(WORDS, 'title').locator('input')).toHaveValue('A title in English');
	await expect(of(BOOKS, 'title').locator('input')).toHaveValue('The second book');

	// The title of the translation comes first in the page.
	const order = await page
		.locator('#main-content .field[data-field="title"]')
		.evaluateAll((fields) => fields.map((field) => field.getAttribute('data-collection')));
	expect(order).toEqual([WORDS, BOOKS]);

	// The tour of the book points at the title of the book.
	await of(BOOKS, 'guide').locator('.tour-start button').click();
	await expect(title(page)).toHaveText('The title of the book');
	await expectHoleAround(page, of(BOOKS, 'title'));
	await page.keyboard.press('Escape');

	// The tour of the translation points at the title of the translation.
	await of(WORDS, 'guide').locator('.tour-start button').click();
	await expect(title(page)).toHaveText('The title in a language');
	await expectHoleAround(page, of(WORDS, 'title'));
});

test('a tour in a drawer of the same collection as the page points at the fields of the drawer', async ({ page }) => {
	await openItem(page, BOOKS, book);

	// The parent of the book opens in a drawer: the same collection, the same fields, the same Tour field.
	await page.locator(`#main-content .field[data-collection="${BOOKS}"][data-field="parent"] .item-actions button:has([data-icon="edit"])`).click();

	const inDrawer = (name: string) => page.locator(`#dialog-outlet .field[data-collection="${BOOKS}"][data-field="${name}"]`);
	await expect(inDrawer('title').locator('input')).toHaveValue('The first book');

	await inDrawer('guide').locator('.tour-start button').click();
	await expect(title(page)).toHaveText('The title of the book');
	await expectHoleAround(page, inDrawer('title'));

	// It is the drawer's field which can be typed into.
	await inDrawer('title').locator('input').click();
	await page.keyboard.type('!');
	await expect(inDrawer('title').locator('input')).toHaveValue(/!/);
	await expect(page.locator(`#main-content .field[data-collection="${BOOKS}"][data-field="title"] input`)).toHaveValue('The second book');
});

test('the keyboard alone: Enter starts the tour, Tab stays in the box and the field, and the arrows are left to a text field', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	await startOf(page, 'guide').focus();
	await page.keyboard.press('Enter');
	await expect(title(page)).toHaveText('The title');
	await expect(next(page)).toBeFocused();

	// From Next into the field: its label, which is a button, and then its input.
	await page.keyboard.press('Tab');
	await expect(fieldOf(page, 'title').locator('button.field-name')).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(fieldOf(page, 'title').locator('input')).toBeFocused();

	// In the text field the arrows move the caret, not the tour.
	await page.keyboard.press('ArrowLeft');
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowRight');
	await expect(title(page)).toHaveText('The title');

	const seen: string[] = [];

	for (let presses = 0; presses < 10; presses++) {
		await page.keyboard.press('Tab');
		seen.push(await page.evaluate(() => (document.activeElement?.closest('.tour-box') ? 'box' : (document.activeElement?.closest('[data-field]')?.getAttribute('data-field') ?? 'elsewhere'))));
	}

	expect(new Set(seen)).toEqual(new Set(['box', 'title']));

	// And backwards.
	await next(page).focus();
	await page.keyboard.press('Shift+Tab');
	await expect(close(page)).toBeFocused();
	await page.keyboard.press('Shift+Tab');
	await expect.poll(() => page.evaluate(() => document.activeElement?.closest('[data-field]')?.getAttribute('data-field'))).toBe('title');

	// The app's focus ring is on the button which has the keyboard focus.
	await next(page).focus();
	await expect(next(page)).toHaveCSS('outline-style', 'solid');

	// On a button, the arrows are the tour's again.
	await page.keyboard.press('ArrowRight');
	await expect(title(page)).toHaveText('The body');
});

test('starting a second tour ends the first', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'guide');
	await expect(title(page)).toHaveText('The title');

	// The other buttons are under the dimming, so this is a click no pointer can make.
	await startOf(page, 'plain').evaluate((button: HTMLElement) => button.click());

	await expect(title(page)).toHaveText('The only step');
	await expect(progress(page)).toHaveText('1 / 1');
	await expect(next(page)).toHaveText('Done');
	await expect(layer(page)).toHaveCount(1);
	await expect(page.locator('.tour-box')).toHaveCount(1);

	await next(page).click();
	await expect(layer(page)).toHaveCount(0);
});

test('a tour which starts by itself starts once, and again after its steps were changed', async ({ page, api }) => {
	const seenKeys = () => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('directus-extension-tour')));
	const user = (await api.get('/users/me?fields=id')).id;

	// How long a tour takes to start by itself is not known, so "it did not" is: the form is there, and some time after
	// it there is still no tour.
	const stayedAway = async () => {
		await expect(startOf(page, 'welcome')).toBeVisible();
		await page.waitForTimeout(1000);
		await expect(layer(page)).toHaveCount(0);
	};

	// The first visit: it starts, on the step without a target, and nothing is remembered before it was left.
	await openItem(page, AUTO, auto);
	await expect(title(page)).toHaveText('Welcome');
	expect(await seenKeys()).toEqual([]);

	await next(page).click();
	await expect(title(page)).toHaveText('The name');
	await next(page).click();
	await expect(layer(page)).toHaveCount(0);

	// One entry, for this user, this collection and this field.
	const first = await seenKeys();
	expect(first).toHaveLength(1);
	expect(first[0]).toContain(`directus-extension-tour:${user}:${AUTO}:welcome:`);

	// Finished: it stays away, and the button still starts it.
	await page.reload();
	await stayedAway();
	await startOf(page, 'welcome').click();
	await expect(title(page)).toHaveText('Welcome');
	await page.keyboard.press('Escape');

	// A step is renamed: the tour is another one, which this user has not seen.
	const steps = [
		{ title: 'Welcome back', description: 'Shown once.' },
		{ field: 'name', title: 'The name' },
	];
	await api.patch(`/fields/${AUTO}/welcome`, { meta: { options: { autoStart: true, steps } } });

	await page.reload();
	await expect(title(page)).toHaveText('Welcome back');

	// Left, not finished: that counts as seen too, and the entry of the old steps is gone.
	await page.keyboard.press('Escape');
	await expect(layer(page)).toHaveCount(0);

	const second = await seenKeys();
	expect(second).toHaveLength(1);
	expect(second[0]).not.toBe(first[0]);

	await page.reload();
	await stayedAway();

	// Without the option it never starts by itself, seen or not.
	await api.patch(`/fields/${AUTO}/welcome`, { meta: { options: { steps: [{ title: 'A third tour' }] } } });
	await page.reload();
	await stayedAway();
});

test('with the storage of the browser blocked, a tour which starts by itself still starts, and nothing fails', async ({ page, api }) => {
	await api.patch(`/fields/${AUTO}/welcome`, { meta: { options: { autoStart: true, steps: [{ title: 'Welcome' }] } } });

	// Whatever the tour asks of the storage is refused, as a browser with its storage blocked refuses it.
	await page.addInitScript(() => {
		const refuse = () => {
			throw new DOMException('The operation is insecure.', 'SecurityError');
		};

		const { getItem, setItem, removeItem } = Storage.prototype;
		const ours = (key: unknown) => String(key).startsWith('directus-extension-tour');

		Storage.prototype.getItem = function (key) {
			return ours(key) ? refuse() : getItem.call(this, key);
		};

		Storage.prototype.setItem = function (key, value) {
			return ours(key) ? refuse() : setItem.call(this, key, value);
		};

		Storage.prototype.removeItem = function (key) {
			return ours(key) ? refuse() : removeItem.call(this, key);
		};

		Storage.prototype.key = refuse;
	});

	await openItem(page, AUTO, auto);
	await expect(title(page)).toHaveText('Welcome');
	await next(page).click();
	await expect(layer(page)).toHaveCount(0);

	// Nothing could be remembered, so it starts again.
	await page.reload();
	await expect(title(page)).toHaveText('Welcome');
	await page.keyboard.press('Escape');
	await expect(layer(page)).toHaveCount(0);
});

test('a batch edit has no button and no notice', async ({ page }) => {
	await page.goto(`/admin/content/${COLLECTION}`);

	const rows = page.locator('main .v-table tbody tr');
	await rows.first().waitFor();
	await rows.nth(0).locator('.v-checkbox').click();
	await rows.nth(1).locator('.v-checkbox').click();
	await page.locator('.header-bar .actions .v-button:has([data-icon="edit"]) button').click();

	const form = page.locator('#dialog-outlet .v-form');
	await expect(form.locator('.field[data-field="title"]')).toBeVisible();

	// The Tour fields are in the form, and draw nothing.
	for (const name of ['guide', 'plain', 'empty']) await expect(form.locator(`.field[data-field="${name}"] .tour`)).toHaveCount(1);
	await expect(form.locator('.tour-start')).toHaveCount(0);
	await expect(form.locator('.tour-empty')).toHaveCount(0);
	await expect(form.locator('.tour')).toHaveText(Array.from({ length: await form.locator('.tour').count() }, () => ''));
});

test('leaving the page during a tour takes the tour away', async ({ page }) => {
	// Into the item from the table, so that the way back stays in the app.
	await page.goto(`/admin/content/${COLLECTION}`);
	await page.locator('main .v-table tbody tr').first().locator('td.cell:not(.select)').first().click();
	await page.locator('main .v-form .field').first().waitFor();

	await start(page, 'guide');
	await next(page).click();
	await expect(title(page)).toHaveText('The body');

	await page.goBack();

	await expect(page.locator('main .v-table tbody tr').first()).toBeVisible();
	await expect(layer(page)).toHaveCount(0);
	await expect(page.locator('.tour-box, .tour-dim')).toHaveCount(0);

	// The table takes the pointer again, and the keys are the page's: Tab moves the focus from one thing to the next.
	await page.locator('main .v-table tbody tr').first().locator('.v-checkbox').click();
	await expect(page.locator('main .v-table tbody tr').first().locator('.v-checkbox')).toHaveAttribute('aria-pressed', 'true');

	const stops = new Set<string>();

	for (let presses = 0; presses < 3; presses++) {
		await page.keyboard.press('Tab');
		stops.add(await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 200) ?? ''));
	}

	expect(stops.size).toBe(3);
});

test('markup in a title or a text is shown as text', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'markup');

	await expect(title(page)).toHaveText('<b>Bold</b> & <i>so on</i>');
	await expect(text(page)).toHaveText('<img src="/sandbox-tour-no-such-image.png" onerror="window.sandboxTourMarkup = true"> and text');

	// No element came of it, and nothing ran.
	await expect(title(page).locator('*')).toHaveCount(0);
	await expect(text(page).locator('*')).toHaveCount(0);
	await expect(box(page).locator('b, img')).toHaveCount(0);
	expect(await page.evaluate(() => 'sandboxTourMarkup' in window)).toBe(false);

	// The dialog is named by the text as it stands.
	await expect(page.getByRole('dialog', { name: '<b>Bold</b> & <i>so on</i>' })).toBeVisible();
});

test('the box sits on the side and at the alignment of the step', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'aligned');

	const subtitle = fieldOf(page, 'subtitle');
	const near = (a: number, b: number) => Math.abs(a - b) <= 1.5;
	const measure = async (name: string) => ({ at: (await box(page).boundingBox())!, target: (await fieldOf(page, name).boundingBox())! });

	// Below, its left edge on the left edge of the hole.
	await expect(title(page)).toHaveText('Below, start');
	await expectHoleAround(page, subtitle);
	await expect.poll(async () => {
		const { at, target } = await measure('subtitle');
		return at.y > target.y + target.height && near(at.x, target.x - PADDING);
	}).toBe(true);

	// Below, its right edge on the right edge of the hole.
	await next(page).click();
	await expect(title(page)).toHaveText('Below, end');
	await expect.poll(async () => {
		const { at, target } = await measure('subtitle');
		return at.y > target.y + target.height && near(at.x + at.width, target.x + target.width + PADDING);
	}).toBe(true);

	// At the start, which is the left, with its top on the top of the hole.
	await next(page).click();
	await expect(title(page)).toHaveText('At the start');
	await expect.poll(async () => {
		const { at, target } = await measure('subtitle');
		return at.x + at.width < target.x && near(at.y, target.y - PADDING);
	}).toBe(true);

	// At the end, which is the right.
	await next(page).click();
	await expect(title(page)).toHaveText('At the end');
	await expect.poll(async () => {
		const { at, target } = await measure('title');
		return at.x > target.x + target.width && near(at.y, target.y - PADDING);
	}).toBe(true);

	// Above, in the middle.
	await next(page).click();
	await expect(title(page)).toHaveText('Above, centre');
	await expect.poll(async () => {
		const { at, target } = await measure('subtitle');
		return at.y + at.height < target.y && near(at.x + at.width / 2, target.x + target.width / 2);
	}).toBe(true);
});

test('right to left, start is the right, and the left arrow goes on', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	// On `body`, not on the root element, where the app keeps the direction of the user and writes it again with
	// every change of the page title.
	await page.evaluate(() => (document.body.dir = 'rtl'));
	await expect(fieldOf(page, 'subtitle')).toHaveCSS('direction', 'rtl');

	await start(page, 'aligned');
	await expect(box(page)).toHaveCSS('direction', 'rtl');

	const near = (a: number, b: number) => Math.abs(a - b) <= 1.5;
	const measure = async (name: string) => ({ at: (await box(page).boundingBox())!, target: (await fieldOf(page, name).boundingBox())! });

	// Below, start: the right edges line up.
	await expect(title(page)).toHaveText('Below, start');
	await expect.poll(async () => {
		const { at, target } = await measure('subtitle');
		return at.y > target.y + target.height && near(at.x + at.width, target.x + target.width + PADDING);
	}).toBe(true);

	// The right arrow is "back" here, and there is no way back from the first step.
	await page.keyboard.press('ArrowRight');
	await expect(title(page)).toHaveText('Below, start');

	// The left arrow goes on. Below, end: the left edges line up.
	await page.keyboard.press('ArrowLeft');
	await expect(title(page)).toHaveText('Below, end');
	await expect.poll(async () => {
		const { at, target } = await measure('subtitle');
		return at.y > target.y + target.height && near(at.x, target.x - PADDING);
	}).toBe(true);

	// At the start: to the right of the field.
	await page.keyboard.press('ArrowLeft');
	await expect(title(page)).toHaveText('At the start');
	await expect.poll(async () => {
		const { at, target } = await measure('subtitle');
		return at.x > target.x + target.width;
	}).toBe(true);

	// And back with the right arrow.
	await page.keyboard.press('ArrowRight');
	await expect(title(page)).toHaveText('Below, end');

	// In the box the progress is at the right and the buttons at the left, and the close button in the left corner.
	const placed = (await box(page).boundingBox())!;
	expect(centre((await progress(page).boundingBox())!).x).toBeGreaterThan(centre(placed).x);
	expect(centre((await next(page).boundingBox())!).x).toBeLessThan(centre(placed).x);
	expect(centre((await close(page).boundingBox())!).x).toBeLessThan(centre(placed).x);

	// It was a mirrored page to the end.
	await expect(fieldOf(page, 'subtitle')).toHaveCSS('direction', 'rtl');
});

test('in a narrow window the box is docked across the bottom or the top, clear of the field', async ({ page }) => {
	// On a window this narrow the app draws its navigation and its sidebar as drawers over the page, open until they
	// are closed once. Here they have been closed, which the app keeps in the browser.
	await page.addInitScript(() => {
		localStorage.setItem('nav-bar-collapsed', 'true');
		localStorage.setItem('sidebar-collapsed', 'true');
	});

	await page.setViewportSize({ width: 375, height: 667 });
	await openItem(page, COLLECTION, id);

	await start(page, 'guide');

	for (const name of ['title', 'body']) {
		const target = fieldOf(page, name);
		await expect(target).toBeInViewport({ ratio: 1 });
		await expectHoleAround(page, target);

		// Across the window, a margin from its edges, wholly on the screen and not over the field.
		await expect
			.poll(async () => {
				const at = (await box(page).boundingBox())!;
				const field = (await target.boundingBox())!;
				const docked = at.y === 16 || at.y + at.height === 667 - 16;
				return at.x === 16 && at.width === 375 - 32 && docked && !overlap(at, field);
			})
			.toBe(true);

		await next(page).click();
	}

	// The step without a target: in the middle.
	await expect(title(page)).toHaveText('That is all');
	const at = (await box(page).boundingBox())!;
	expect(at.width).toBe(375 - 32);
	expect(Math.abs(centre(at).y - 667 / 2)).toBeLessThanOrEqual(1);
});

test('Back, Next and Done are the words of the app in the language of the user', async ({ page, api }) => {
	const { language } = await api.get('/users/me?fields=language');
	await api.patch('/users/me', { language: 'de-DE' });

	try {
		await openItem(page, COLLECTION, id);

		// The app's own words, once the language has arrived.
		const word = (key: string) => page.evaluate((name) => (document.querySelector('#app') as any).__vue_app__.config.globalProperties.$t(name) as string, key);
		await expect.poll(() => word('next')).not.toBe('Next');

		const words = { back: await word('back'), next: await word('next'), done: await word('done') };
		expect(Object.values(words).every((entry) => entry.length > 0)).toBe(true);
		expect(words).not.toEqual({ back: 'Back', next: 'Next', done: 'Done' });

		await start(page, 'guide');
		await expect(next(page)).toHaveText(words.next);
		await next(page).click();
		await expect(back(page)).toHaveText(words.back);
		await next(page).click();
		await expect(next(page)).toHaveText(words.done);
	} finally {
		await api.patch('/users/me', { language });
	}
});

test('with reduced motion nothing is animated, and without it the hole glides to the next field', async ({ page }) => {
	// Goes on to the next step and returns every shape the dimming had on the frames after that.
	const shapes = () =>
		page.evaluate(
			() =>
				new Promise<string[]>((resolve) => {
					const dim = document.querySelector<HTMLElement>('.tour-dim')!;
					const seen: string[] = [dim.style.clipPath];
					let frames = 0;

					const sample = () => {
						if (seen.at(-1) !== dim.style.clipPath) seen.push(dim.style.clipPath);
						if (++frames < 40) requestAnimationFrame(sample);
						else resolve(seen);
					};

					document.querySelector<HTMLElement>('.tour-next button')!.click();
					requestAnimationFrame(sample);
				}),
		);

	await openItem(page, COLLECTION, id);

	// A layer which has just come fades in, and is steady after that.
	await startOf(page, 'guide').click();
	await expect(layer(page)).toHaveClass(/tour-fresh/);
	await expect(layer(page)).not.toHaveCSS('animation-name', 'none');
	await expectHoleAround(page, fieldOf(page, 'title'));
	await expect(layer(page)).not.toHaveClass(/tour-fresh/);
	await expect(layer(page)).toHaveCSS('animation-name', 'none');

	// From one field to the next the hole passes through shapes in between.
	expect((await shapes()).length).toBeGreaterThan(3);
	await expectHoleAround(page, fieldOf(page, 'body'));
	await page.keyboard.press('Escape');

	await page.emulateMedia({ reducedMotion: 'reduce' });

	await start(page, 'guide');
	await expectHoleAround(page, fieldOf(page, 'title'));
	await expect(layer(page)).toHaveClass(/tour-fresh/);
	await expect(layer(page)).toHaveCSS('animation-name', 'none');
	await expect(close(page)).toHaveCSS('transition-duration', '0s');

	// The shape before and the shape after, and nothing in between.
	expect((await shapes()).length).toBe(2);
	await expectHoleAround(page, fieldOf(page, 'body'));
});

test('Back is offered only when an earlier step can be shown', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'orphan');

	// The first step points at nothing, so the tour opens on the second, which is the first the user meets.
	await expect(title(page)).toHaveText('Second');
	await expect(progress(page)).toHaveText('2 / 3');

	// There is nothing to go back to: no Back, and the arrow does nothing, now or a while later.
	await expect(back(page)).toHaveCount(0);
	await page.keyboard.press('ArrowLeft');
	await page.waitForTimeout(800);
	await expect(title(page)).toHaveText('Second');
	await expect(progress(page)).toHaveText('2 / 3');
	await expect(next(page)).toBeFocused();

	// From the third step there is the second.
	await next(page).click();
	await expect(title(page)).toHaveText('Third');
	await expect(back(page)).toHaveCount(1);
	await page.keyboard.press('ArrowLeft');
	await expect(title(page)).toHaveText('Second');
	await expect(back(page)).toHaveCount(0);
});

test('a question of the app during a tour is not covered: the tour is gone while it is asked, and back when it is answered', async ({ page }) => {
	// Into the item from the table, so that the way back stays in the app.
	await page.goto(`/admin/content/${COLLECTION}`);
	await page.locator('main .v-table tbody tr').first().locator('td.cell:not(.select)').first().click();
	await page.locator('#main-content .v-form .field').first().waitFor();

	await start(page, 'guide');
	await next(page).click();
	await expect(title(page)).toHaveText('The body');

	// The field in the hole is changed, and the page is left: the app asks what to do with the change.
	await fieldOf(page, 'body').locator('textarea').click();
	await page.keyboard.type(' More.');
	await page.goBack();

	const question = page.locator('#dialog-outlet .container.center');
	const keep = question.getByRole('button', { name: 'Keep Editing' });
	const discard = question.getByRole('button', { name: 'Discard Changes' });
	await expect(keep).toBeVisible();

	// Nothing of the tour is in the page, and a pointer finds both buttons of the question.
	await expect(layer(page)).toHaveCount(0);

	for (const button of [keep, discard]) {
		expect(await button.evaluate((element) => {
			const { x, y, width, height } = element.getBoundingClientRect();
			return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
		})).toBe(true);
	}

	// The keys are not the tour's meanwhile.
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowLeft');

	// "Keep Editing": the question goes, and the tour is back on the step it was on, with the focus on Next.
	await keep.click();
	await expect(question).toHaveCount(0);
	await expect(title(page)).toHaveText('The body');
	await expect(progress(page)).toHaveText('2 / 3');
	await expectHoleAround(page, fieldOf(page, 'body'));
	await expect(next(page)).toBeFocused();
	await expect(fieldOf(page, 'body').locator('textarea')).toHaveValue('Some text. More.');

	// Asked again, and answered with "Discard Changes": the page is left, and the tour with it.
	await page.goBack();
	await expect(discard).toBeVisible();
	await expect(layer(page)).toHaveCount(0);
	await discard.click();

	await expect(page.locator('main .v-table tbody tr').first()).toBeVisible();
	await expect(layer(page)).toHaveCount(0);
});

test('a drawer which the user opens from the highlighted field pauses the tour until it is closed', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const drawer = page.locator('#dialog-outlet .v-drawer');

	// An ordinary step on the many-to-one field: it does not wait for a click, and its field can be used.
	await start(page, 'related');
	await expect(title(page)).toHaveText('The part');
	await expect(next(page)).toHaveCount(1);
	await fieldOf(page, 'part').locator('.item-actions button:has([data-icon="edit"])').click();

	// The drawer is the user's business, not the tour's: nothing of the tour is in the page, and the drawer is used
	// as ever.
	const detail = page.locator('#dialog-outlet .field[data-field="detail"] input');
	await expect(detail).toHaveValue('Its detail');
	await expect(layer(page)).toHaveCount(0);
	await detail.click();
	await page.keyboard.type('!');
	await expect(detail).toHaveValue('Its detail!');

	// Tab is the drawer's: it moves the focus on.
	await page.keyboard.press('Tab');
	await expect(detail).not.toBeFocused();

	// Closed, the tour is back on the step it was on.
	await drawer.locator('.cancel, .v-button:has([data-icon="close"]) button').first().click();
	await expect(drawer).toHaveCount(0);
	await expect(title(page)).toHaveText('The part');
	await expect(progress(page)).toHaveText('1 / 2');
	await expectHoleAround(page, fieldOf(page, 'part'));
	await expect(next(page)).toBeFocused();
	await expect(layer(page)).toHaveCount(1);
});

test('a tour which starts by itself waits while a dialog of the app is open', async ({ page, api, context }) => {
	await api.patch(`/fields/${AUTO}/welcome`, { meta: { options: { autoStart: true, steps: [{ title: 'Welcome' }, { field: 'name', title: 'The name' }] } } });

	// Without the cookie which says it was dismissed, the app opens with a dialog of its own, about the owner of
	// the project.
	await context.clearCookies({ name: 'license-banner-dismissed' });

	// Whether anything of a tour was in the page at any time, however briefly.
	await page.addInitScript(() => {
		const state = { seen: false };
		(window as unknown as { sandboxTourLayer: typeof state }).sandboxTourLayer = state;

		new MutationObserver(() => {
			if (document.querySelector('.tour-layer')) state.seen = true;
		}).observe(document, { childList: true, subtree: true });
	});

	await openItem(page, AUTO, auto);

	const dialog = page.locator('#dialog-outlet .container.center');
	const later = dialog.getByRole('button', { name: 'Remind Later' });
	await expect(later).toBeVisible();

	// The tour does not start over it, not for a moment and a while later neither, and nothing is remembered as seen.
	await page.waitForTimeout(1200);
	await expect(layer(page)).toHaveCount(0);
	expect(await page.evaluate(() => (window as unknown as { sandboxTourLayer: { seen: boolean } }).sandboxTourLayer.seen)).toBe(false);
	expect(await later.evaluate((element) => {
		const { x, y, width, height } = element.getBoundingClientRect();
		return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
	})).toBe(true);
	expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('directus-extension-tour')))).toEqual([]);

	// The dialog is answered: now the tour starts.
	await later.click();
	await expect(dialog).toHaveCount(0);
	await expect(title(page)).toHaveText('Welcome');
	await expect(next(page)).toBeFocused();

	await page.keyboard.press('Escape');
	await expect(layer(page)).toHaveCount(0);
});

test('the dimming is steady while a drawer which the tour leads into slides in', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'clicks');
	await next(page).click();
	await expect(title(page)).toHaveText('Open the part');
	await expectHoleAround(page, fieldOf(page, 'part'));

	// On every frame from now on: is the layer there, where is it, and is anything fading or shifting it?
	await page.evaluate(() => {
		type Sample = { there: boolean; where: string; opacity: number; shifted: boolean };
		const samples: Sample[] = [];
		const state = { samples, running: true };
		(window as unknown as { sandboxTourSamples: typeof state }).sandboxTourSamples = state;

		const sample = () => {
			if (!state.running) return;

			const layer = document.querySelector('.tour-layer');
			let opacity = 1;
			let shifted = false;

			for (let element: Element | null = layer; element; element = element.parentElement) {
				const style = getComputedStyle(element);
				opacity *= Number(style.opacity);
				if (style.transform !== 'none' && style.transform !== 'matrix(1, 0, 0, 1, 0, 0)') shifted = true;
			}

			samples.push({ there: layer !== null, where: layer?.parentElement === document.body ? 'body' : 'dialog', opacity, shifted });
			requestAnimationFrame(sample);
		};

		requestAnimationFrame(sample);
	});

	await fieldOf(page, 'part').locator('.item-actions button:has([data-icon="edit"])').click();
	await expect(title(page)).toHaveText('In the drawer');
	await expect(next(page)).toBeFocused();
	await expectHoleAround(page, page.locator('#dialog-outlet .field[data-field="detail"]'));

	const samples = await page.evaluate(() => {
		const state = (window as unknown as { sandboxTourSamples: { samples: { there: boolean; where: string; opacity: number; shifted: boolean }[]; running: boolean } }).sandboxTourSamples;
		state.running = false;
		return state.samples;
	});

	// Enough frames to have seen the drawer come in, and the layer both before and after it moved into the drawer.
	expect(samples.length).toBeGreaterThan(15);
	expect(new Set(samples.map((sample) => sample.where))).toEqual(new Set(['body', 'dialog']));

	// On none of them was the layer gone, see-through or out of place.
	expect(samples.filter((sample) => !sample.there || sample.shifted || sample.opacity < 0.999)).toEqual([]);
});

test('a text longer than the box scrolls there, and can be read with the keyboard', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'wordy');
	await expect(title(page)).toHaveText('Long');

	// The box is as tall as the window allows, and the text scrolls inside it.
	const size = () => text(page).evaluate((element) => ({ all: element.scrollHeight, shown: element.clientHeight, at: element.scrollTop }));
	await expect.poll(async () => (await size()).all > (await size()).shown).toBe(true);
	const { height } = page.viewportSize()!;
	const placed = (await box(page).boundingBox())!;
	expect(placed.y).toBeGreaterThanOrEqual(16);
	expect(placed.y + placed.height).toBeLessThanOrEqual(height - 16);
	expect(overlap(placed, (await fieldOf(page, 'title').boundingBox())!)).toBe(false);

	// The scrolling text is a stop of the Tab key, with a name.
	await expect(text(page)).toHaveAttribute('tabindex', '0');
	await expect(page.getByRole('region', { name: 'Text of the step' })).toHaveCount(1);

	let presses = 0;
	while (!(await text(page).evaluate((element) => element === document.activeElement)) && presses++ < 8) await page.keyboard.press('Tab');
	await expect(text(page)).toBeFocused();

	// The browser scrolls smoothly for a key, and a key pressed while it is still moving is sometimes lost: every
	// key waits until the text has come to rest, and so does every reading which is compared with a later one.
	const rest = async () => {
		let last = -1;
		await expect.poll(async () => { const at = (await size()).at; const still = at === last; last = at; return still; }, { intervals: [120] }).toBe(true);
		return last;
	};

	// The keys which scroll, scroll it.
	await page.keyboard.press('End');
	await expect.poll(async () => { const now = await size(); return now.all - now.shown - now.at; }).toBeLessThanOrEqual(1);
	expect(await rest()).toBeGreaterThan(300);
	await page.keyboard.press('Home');
	await expect.poll(async () => (await size()).at).toBe(0);
	await rest();

	// A line down, then a page down (which may reach the end), then a line and a page up again.
	await page.keyboard.press('ArrowDown');
	await expect.poll(async () => (await size()).at).toBeGreaterThan(0);
	const lined = await rest();
	await page.keyboard.press('PageDown');
	await expect.poll(async () => (await size()).at).toBeGreaterThan(lined + 100);
	const paged = await rest();
	await page.keyboard.press('ArrowUp');
	await expect.poll(async () => (await size()).at).toBeLessThan(paged);
	const back = await rest();
	await page.keyboard.press('PageUp');
	await expect.poll(async () => (await size()).at).toBeLessThan(back - 100);
	await rest();

	// The arrows to the sides are the text's too while it has the focus: the tour does not move.
	await page.keyboard.press('ArrowRight');
	await page.waitForTimeout(300);
	await expect(title(page)).toHaveText('Long');
	await expect(progress(page)).toHaveText('1 / 2');

	// From a button they move the tour. A text which fits is no stop of the Tab key.
	await next(page).focus();
	await page.keyboard.press('ArrowRight');
	await expect(title(page)).toHaveText('Short');
	await expect(text(page)).toHaveText('One line.');
	await expect(text(page)).not.toHaveAttribute('tabindex');
	await expect(page.getByRole('region', { name: 'Text of the step' })).toHaveCount(0);
});

test('in a narrow window a long text does not push the docked box over the field', async ({ page }) => {
	await page.addInitScript(() => {
		localStorage.setItem('nav-bar-collapsed', 'true');
		localStorage.setItem('sidebar-collapsed', 'true');
	});

	await page.setViewportSize({ width: 375, height: 667 });
	await openItem(page, COLLECTION, id);
	await start(page, 'wordy');
	await expect(title(page)).toHaveText('Long');

	const target = fieldOf(page, 'title');
	await expect(target).toBeInViewport({ ratio: 1 });
	await expectHoleAround(page, target);

	// The box takes the room beside the field and no more: docked, wholly in the window, clear of the field, with
	// the text scrolling in it and the buttons in reach.
	await expect
		.poll(async () => {
			const at = (await box(page).boundingBox())!;
			const field = (await target.boundingBox())!;
			const docked = at.y === 16 || Math.round(at.y + at.height) === 667 - 16;
			return docked && at.x === 16 && at.width === 375 - 32 && at.height >= 176 && !overlap(at, { ...field, y: field.y - 6, height: field.height + 12 });
		})
		.toBe(true);

	expect(await text(page).evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
	await expect(next(page)).toBeInViewport({ ratio: 1 });
	await expect(close(page)).toBeInViewport({ ratio: 1 });

	// The field in the hole takes a click: the box is not over it.
	await target.locator('input').click();
	await expect(target.locator('input')).toBeFocused();
});

test('a comparison of revisions has no button, and nothing starts by itself there', async ({ page, api }) => {
	// Two revisions to compare, and a tour which starts by itself.
	await api.patch(`/fields/${AUTO}/welcome`, { meta: { options: { autoStart: true, steps: [{ title: 'Welcome' }, { field: 'name', title: 'The name' }] } } });
	await api.patch(`/items/${AUTO}/${auto}`, { name: 'A second name' });
	await api.patch(`/items/${AUTO}/${auto}`, { name: 'A third name' });

	// On the page it starts, and is left. What the browser remembers of that is taken away again, so that from here
	// on nothing but the comparison itself keeps a tour from starting.
	await openItem(page, AUTO, auto);
	await expect(title(page)).toHaveText('Welcome');
	await page.keyboard.press('Escape');
	await expect(layer(page)).toHaveCount(0);

	await page.evaluate(() => {
		for (const key of Object.keys(localStorage)) if (key.startsWith('directus-extension-tour')) localStorage.removeItem(key);
	});

	// The comparison: a dialog with the form of the item, once for each side.
	await page.locator('#sidebar').getByText('Revisions').click();
	await page.locator('#sidebar .revision-item').first().click();

	const comparison = page.locator('#dialog-outlet .container.center');
	await expect(comparison.locator('.field[data-field="name"]').first()).toBeVisible();

	// The Tour field is in it, and draws nothing; some time later still nothing has started.
	const tours = comparison.locator('.field[data-field="welcome"] .tour');
	expect(await tours.count()).toBeGreaterThan(0);
	await expect(comparison.locator('.tour-start')).toHaveCount(0);
	await expect(comparison.locator('.tour-empty')).toHaveCount(0);
	await page.waitForTimeout(1200);
	await expect(layer(page)).toHaveCount(0);
	expect(await tours.evaluateAll((elements) => elements.every((element) => element.textContent === ''))).toBe(true);

	// With only the differences shown, the Tour field is not there at all.
	await comparison.getByRole('checkbox', { name: 'Show Differences Only' }).click();
	await expect(comparison.locator('.field[data-field="welcome"]')).toHaveCount(0);
	await expect(comparison.locator('.field[data-field="name"]').first()).toBeVisible();
	await page.waitForTimeout(600);
	await expect(layer(page)).toHaveCount(0);
	expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('directus-extension-tour')))).toEqual([]);
});

test('a menu which the highlighted field opens is above the dimming, and Escape closes the menu before it ends the tour', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'choosing');
	await expectHoleAround(page, fieldOf(page, 'kind'));

	// The dropdown opens its menu outside the field, in another part of the document.
	const choices = page.locator('#menu-outlet .v-list-item');
	await fieldOf(page, 'kind').locator('.v-select').click();
	await expect(choices).toHaveCount(3);

	// Escape is the menu's, and the tour stays.
	await page.keyboard.press('Escape');
	await expect(choices).toHaveCount(0);
	await expect(title(page)).toHaveText('The kind');

	// A choice can be clicked: the menu is not under the dimming.
	await fieldOf(page, 'kind').locator('.v-select').click();
	await choices.filter({ hasText: 'Fancy' }).click();
	await expect(choices).toHaveCount(0);
	await expect(fieldOf(page, 'kind').locator('input')).toHaveValue('Fancy');
	await expect(title(page)).toHaveText('The kind');

	// With the menu closed, Escape is the tour's.
	await page.keyboard.press('Escape');
	await expect(layer(page)).toHaveCount(0);
});

test('a step can point at anything on the page by a selector, such as the save button of the header', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'saving');

	await expect(title(page)).toHaveText('The save button');
	await expectHoleAround(page, page.locator(SAVE));
	expect(overlap((await box(page).boundingBox())!, (await page.locator(SAVE).boundingBox())!)).toBe(false);
});

test('the label of the button, a title and a text can be translation strings of the project', async ({ page, api }) => {
	const KEY = 'sandbox_tour_hello';
	const strings = () => api.get<{ id: string }[]>(`/translations?filter[key][_eq]=${KEY}&fields=id`);

	for (const { id: old } of await strings()) await api.delete(`/translations/${old}`);
	await api.post('/translations', { key: KEY, language: 'en-US', value: 'Hello from a string' });

	try {
		await openItem(page, COLLECTION, id);

		// The app puts the string in before the options reach the interface.
		await expect(startOf(page, 'translated')).toHaveText('Hello from a string');
		await start(page, 'translated');
		await expect(title(page)).toHaveText('Hello from a string');
		await expect(text(page)).toHaveText('Hello from a string');

		// Only where the reference is the whole text: inside a text it stays as it was typed.
		await next(page).click();
		await expect(text(page)).toHaveText('In short: $t:sandbox_tour_hello');
	} finally {
		for (const { id: made } of await strings()) await api.delete(`/translations/${made}`);
	}
});

test('the button works on a new item and in a field which is read-only', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'locked');
	await expect(title(page)).toHaveText('The only step');
	await next(page).click();
	await expect(layer(page)).toHaveCount(0);

	await page.goto(`/admin/content/${COLLECTION}/+`);
	await page.locator('main .v-form .field').first().waitFor();

	await start(page, 'guide');
	await expect(title(page)).toHaveText('The title');
	await expectHoleAround(page, fieldOf(page, 'title'));
	await page.keyboard.press('Escape');
	await expect(edited(page)).toHaveCount(0);
});
