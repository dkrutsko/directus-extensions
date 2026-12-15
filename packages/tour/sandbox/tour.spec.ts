// Browser tests of the Tour interface in the sandbox Directus
// (see ../../../sandbox/README.md). They cover what the unit tests cannot:
// that the built bundle loads in a real Data Studio, that a tour finds its
// targets in a real form, dims the page around them and keeps the page out
// of reach, and that keys, focus, drawers and what is remembered behave.
import { expect, openItem, test, type Api } from '../../../sandbox/support/fixtures.ts';

type Page = Parameters<typeof openItem>[0];

const COLLECTION = 'sandbox_tour';
const PARTS = 'sandbox_tour_parts';
const AUTO = 'sandbox_tour_auto';

// A related item whose tour starts by itself, in the drawer it opens in.
const HELPERS = 'sandbox_tour_helpers';

// A collection whose fields were made in another order than its form shows them, some of them in a group.
const ORDER = 'sandbox_tour_order';

// A user who is no administrator, and may read the items of the page.
const EDITOR = { email: 'sandbox-tour-editor@example.com', password: 'sandbox-tour-editor', name: 'Sandbox tour editor' };

// A collection with translations, whose form of a translation is drawn inside the form of the item, and with a
// relation to itself, whose drawer shows the same fields as the page.
const BOOKS = 'sandbox_tour_books';
const WORDS = 'sandbox_tour_books_translations';
const LANGUAGES = 'sandbox_tour_languages';

// The end of a line in Markdown which is to stay one: two spaces before it.
const BREAK = '  \n';

// A picture which needs no file: 600 by 200, wider than the box.
const PICTURE = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200"><rect width="600" height="200" fill="#6644ff"/></svg>').toString('base64')}`;

// The folder which a Tour field names for the images of its steps, and an image which a test uploads.
const FOLDER = 'Sandbox tour pictures';
const PIXEL = 'sandbox-tour-pixel.png';

// The id of a folder which does not exist, and an image which is not to arrive.
const GONE = '11111111-2222-4333-8444-555555555555';
const LOST = 'sandbox-tour-lost.png';

/** What the Markdown editor of a step holds: the editor keeps itself on its element. */
type Editor = { CodeMirror: { getValue(): string } };
const written = (field: Locator) => field.locator('.CodeMirror').evaluate((element) => (element as unknown as Editor).CodeMirror.getValue());

/** A PNG of one pixel. */
const pixel = () => Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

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
	{ fields: ['title'], title: 'The title', description: 'What the page is called.' },
	{ fields: ['body'], title: 'The body', description: 'The text of the page.\n\nIn two paragraphs.' },
	{ title: 'That is all', description: 'A closing word.' },
];

// The item the tests open, a second one for the batch edit, the related item which opens in a drawer, and the item
// whose tour starts by itself, and a book with a translation, a parent and a grandparent.
let id: number;
let other: number;
let part: number;
let auto: number;
let book: number;
let folder: string;

/** Makes the user who is no administrator, afresh, with a role and a policy of their own. */
async function makeEditor(api: Api) {
	const { email, password, name } = EDITOR;
	const named = (path: string) => api.get<{ id: string }[]>(`/${path}?filter[name][_eq]=${encodeURIComponent(name)}&fields=id`);

	for (const user of await api.get<{ id: string }[]>(`/users?filter[email][_eq]=${email}&fields=id`)) await api.delete(`/users/${user.id}`);
	for (const role of await named('roles')) await api.delete(`/roles/${role.id}`);
	for (const policy of await named('policies')) await api.delete(`/policies/${policy.id}`);

	const policy = await api.post<{ id: string }>('/policies', { name, icon: 'badge', app_access: true, admin_access: false });
	await api.post('/permissions', { policy: policy.id, collection: COLLECTION, action: 'read', fields: ['*'], permissions: {}, validation: {} });

	const role = await api.post<{ id: string }>('/roles', { name });
	await api.post('/access', { role: role.id, policy: policy.id });
	await api.post('/users', { email, password, role: role.id });
}

test.beforeAll(async ({ api }) => {
	// Directus 11.17.4 on SQLite fails to drop a collection which has a relation to itself, so that field goes first.
	const existing = (await api.get<{ collection: string }[]>('/collections')).map((entry) => entry.collection);
	const related = existing.includes(BOOKS) && (await api.get<{ field: string }[]>(`/fields/${BOOKS}`)).some((entry) => entry.field === 'parent');
	if (related) await api.delete(`/fields/${BOOKS}/parent`);

	await api.drop(COLLECTION, PARTS, HELPERS, ORDER, AUTO, WORDS, BOOKS, LANGUAGES);

	for (const file of await api.get<{ id: string }[]>(`/files?filter[filename_download][_eq]=${PIXEL}&fields=id`)) await api.delete(`/files/${file.id}`);
	const stale = await api.get<{ id: string }[]>(`/folders?filter[name][_eq]=${encodeURIComponent(FOLDER)}&fields=id`);
	for (const old of stale) await api.delete(`/folders/${old.id}`);
	folder = (await api.post<{ id: string }>('/folders', { name: FOLDER })).id;

	await api.post('/collections', {
		collection: ORDER,
		meta: { icon: 'sort' },
		schema: {},
		fields: [
			{ ...ID, meta: { hidden: true, sort: 1 } },
			input('last', { sort: 6 }),
			input('inside_b', { group: 'box', sort: 2 }),
			{ field: 'box', type: 'alias', schema: null, meta: { special: ['alias', 'no-data', 'group'], interface: 'group-detail', width: 'full', sort: 4 } },
			tour('guide', { steps: [{ fields: ['first'], title: 'The first field' }] }, { sort: 2 }),
			input('inside_a', { group: 'box', sort: 1 }),
			input('first', { sort: 3 }),
			input('after', { sort: 5 }),
			// Its folder for images is one which is not there, as after the folder was deleted.
			tour('stale', { folder: GONE, steps: [{ fields: ['first'], title: 'With a folder which is gone' }] }, { sort: 7 }),
		],
	});

	await api.post('/collections', {
		collection: HELPERS,
		meta: { icon: 'support', display_template: '{{title}}' },
		schema: {},
		fields: [
			ID,
			input('title', { width: 'full' }),
			tour('welcome', { autoStart: true, steps: [{ fields: ['title'], title: 'The title of the helper' }, { title: 'That is the helper' }] }),
		],
	});

	await api.post('/collections', {
		collection: PARTS,
		meta: { icon: 'extension', display_template: '{{title}}' },
		schema: {},
		fields: [
			ID,
			tour('guide', {
				buttonLabel: 'Tour of the part',
				steps: [
					{ fields: ['title'], title: 'The title of the part', description: 'Not the title of the page.' },
					{ fields: ['detail'], title: 'The detail' },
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
			tour('plain', { steps: [{ fields: ['title'], title: 'The only step' }] }),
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
			{
				field: 'helper',
				type: 'integer',
				schema: {},
				meta: { interface: 'select-dropdown-m2o', special: ['m2o'], width: 'full', options: { template: '{{title}}' } },
			},

			tour('bare', { buttonLabel: '   ', buttonIcon: null, steps: [{ fields: ['title'], title: 'The only step' }] }),
			tour('locked', { buttonLabel: 'Read-only', steps: [{ fields: ['title'], title: 'The only step' }] }, { readonly: true }),
			tour('empty', {}),
			// Nothing here is of the type it should be.
			tour('broken', { steps: 'nonsense', buttonLabel: 7, buttonIcon: 12, autoStart: 'yes' }),
			tour('skips', {
				buttonLabel: 'Skips',
				steps: [
					{ fields: ['title'], title: 'First' },
					{ fields: ['secret'], title: 'Hidden by a condition' },
					{ fields: ['inner'], title: 'In a closed group' },
					{ element: '.sandbox-tour-no-such-thing', title: 'Matches nothing' },
					{ element: '#1abc', title: 'Not a selector' },
					{ fields: ['no_such_field'], title: 'Not a field' },
					{ fields: ['body'], title: 'Last' },
				],
			}),
			tour('nothing', {
				buttonLabel: 'Nothing to show',
				steps: [
					{ fields: ['no_such_field'], title: 'Not a field' },
					{ element: '#1abc', title: 'Not a selector' },
				],
			}),
			tour('centred', {
				buttonLabel: 'Centred',
				steps: [
					{ title: 'Welcome', description: 'In the middle of the window.', side: 'top', align: 'end' },
					{ fields: ['title'], title: 'Then a field' },
				],
			}),
			tour('markup', {
				buttonLabel: 'Markup',
				steps: [
					{
						fields: ['title'],
						title: '<b>Bold</b> & <i>so on</i>',
						// An image which no browser can read, so that its `onerror` would run, without a request which fails.
						description:
							'<img src="data:image/png;base64,AAAA" onerror="window.sandboxTourMarkup = true"> and text ' +
							'<script>window.sandboxTourMarkup = true</script>' +
							'<a href="javascript:window.sandboxTourMarkup = true" onclick="window.sandboxTourMarkup = true">a link</a> ' +
							'[another](javascript:window.sandboxTourMarkup=true)',
					},
					{
						fields: ['title'],
						title: 'Markup which would reach beyond the text',
						description:
							'<style>#main-content { outline: 3px solid rgb(255, 0, 0) }</style>\n\n' +
							'<iframe src="/server/ping"></iframe>\n\n' +
							'<a href="/server/ping" target="_self">in this tab</a>\n\n' +
							'<div class="sandbox-tour-cover" style="position: fixed; inset: 0; background: rgb(255, 0, 0)">Over everything</div>',
					},
				],
			}),
			tour('aligned', {
				buttonLabel: 'Aligned',
				steps: [
					{ fields: ['subtitle'], side: 'bottom', align: 'start', title: 'Below, start' },
					{ fields: ['subtitle'], side: 'bottom', align: 'end', title: 'Below, end' },
					{ fields: ['subtitle'], side: 'start', title: 'At the start' },
					{ fields: ['title'], side: 'end', title: 'At the end' },
					{ fields: ['subtitle'], side: 'top', align: 'center', title: 'Above, centre' },
				],
			}),
			tour('distant', {
				buttonLabel: 'Distant',
				steps: [
					{ fields: ['title'], title: 'Near' },
					{ fields: ['far'], title: 'Far away' },
				],
			}),
			tour('saving', { buttonLabel: 'Saving', steps: [{ element: SAVE, title: 'The save button' }] }),
			tour('orphan', {
				buttonLabel: 'Orphan',
				steps: [
					{ element: '.sandbox-tour-no-such-thing', title: 'Never' },
					{ fields: ['title'], title: 'Second' },
					{ fields: ['body'], title: 'Third' },
				],
			}),
			tour('wordy', {
				buttonLabel: 'Wordy',
				steps: [
					{ fields: ['title'], title: 'Long', description: Array.from({ length: 60 }, (_, line) => `Line ${line + 1} of sixty.`).join(BREAK) },
					{ fields: ['title'], title: 'Short', description: 'One line.' },
				],
			}),
			tour('late', {
				buttonLabel: 'Late',
				steps: [
					{ fields: ['title'], title: 'First' },
					{ element: '#sandbox-tour-late', title: 'Late' },
					{ fields: ['body'], title: 'After' },
				],
			}),
			tour('beside', {
				buttonLabel: 'Beside',
				steps: [
					{ fields: ['title'], title: 'Near' },
					{ element: '#sidebar .accordion-trigger', title: 'In the sidebar' },
				],
			}),
			tour('translated', {
				buttonLabel: '$t:sandbox_tour_hello',
				steps: [
					{ fields: ['title'], title: '$t:sandbox_tour_hello', description: '$t:sandbox_tour_hello' },
					{ fields: ['title'], title: 'A reference inside a text', description: 'In short: $t:sandbox_tour_hello' },
				],
			}),
			tour('choosing', {
				buttonLabel: 'Choosing',
				steps: [
					{ fields: ['kind'], title: 'The kind' },
					{ fields: ['part'], title: 'The part' },
					{ fields: ['flag'], title: 'The flag' },
				],
			}),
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

			// A button of each type, and one of a type which is none.
			tour('primary', { buttonLabel: 'Primary', buttonType: 'primary', steps: [{ fields: ['title'], title: 'The only step' }] }),
			tour('danger', { buttonLabel: 'Danger', buttonType: 'danger', steps: [{ fields: ['title'], title: 'The only step' }] }),
			tour('purple', { buttonLabel: 'Purple', buttonType: 'purple', steps: [{ fields: ['title'], title: 'The only step' }] }),

			// Steps which name several fields, and the block of fields they name: one wide, two side by side, one wide.
			tour('pair', { buttonLabel: 'Pair', steps: [{ fields: ['right', 'left'], title: 'Two side by side' }, { fields: ['wide'], title: 'Then one' }] }),
			tour('block', { buttonLabel: 'Block', steps: [{ fields: ['under', 'left', 'wide', 'right'], title: 'All four' }] }),
			tour('ell', { buttonLabel: 'Ell', steps: [{ fields: ['wide', 'left'], title: 'A wide one and a narrow one' }, { fields: ['under'], title: 'Then one' }] }),
			tour('apart', {
				buttonLabel: 'Apart',
				steps: [
					{ fields: ['wide', 'under'], title: 'Two which are apart' },
					{ fields: ['under', 'no_such_field', 'secret'], title: 'One of three is there' },
				],
			}),
			input('wide', { width: 'full' }),
			input('left'),
			input('right'),
			input('under', { width: 'full' }),

			// Under the fields above, which the tests of several fields measure where a click on their button leaves them.
			tour('rich', {
				buttonLabel: 'Rich',
				steps: [
					{
						fields: ['title'],
						title: 'A text with **stars**',
						description:
							'Some of it is **bold** and some *slanted*.\n\n' +
							'- one\n- two\n\n' +
							'See [the server](/server/ping), or `code`.\n\n' +
							`![A purple bar](${PICTURE})`,
					},
					{ fields: ['subtitle'], title: 'Plain', description: 'No more than words.' },
				],
			}),

			// Room to scroll.
			...Array.from({ length: 12 }, (_, index) => input(`filler_${index + 1}`, { width: 'full' })),
			input('far', { width: 'full' }),
		],
	});

	await api.post('/relations', { collection: COLLECTION, field: 'part', related_collection: PARTS });
	await api.post('/relations', { collection: COLLECTION, field: 'helper', related_collection: HELPERS });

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
					{ fields: ['name'], title: 'The name' },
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
			tour('guide', { buttonLabel: 'Tour of the book', steps: [{ fields: ['title'], title: 'The title of the book' }] }),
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
			tour('guide', { buttonLabel: 'Tour of the translation', steps: [{ fields: ['title'], title: 'The title in a language' }] }),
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
	const oldest = (await api.post(`/items/${BOOKS}`, { title: 'The oldest book' })).id;
	const first = (await api.post(`/items/${BOOKS}`, { title: 'The first book', parent: oldest })).id;
	book = (
		await api.post(`/items/${BOOKS}`, {
			title: 'The second book',
			parent: first,
			translations: [{ languages_code: 'en-US', title: 'A title in English' }],
		})
	).id;

	part = (await api.post(`/items/${PARTS}`, { title: 'A part', detail: 'Its detail' })).id;
	const helper = (await api.post(`/items/${HELPERS}`, { title: 'A helper' })).id;

	const values = { title: 'A page', subtitle: 'About nothing much', body: 'Some text.', flag: false, secret: 'Hush', inner: 'Inside', part, helper, far: 'Far' };
	id = (await api.post(`/items/${COLLECTION}`, values)).id;
	other = (await api.post(`/items/${COLLECTION}`, values)).id;
	auto = (await api.post(`/items/${AUTO}`, { name: 'A name' })).id;

	await makeEditor(api);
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

/**
 * Starts a tour with a part of the form in the middle of the window, where it and what is around it can be
 * measured, and with the keyboard: a click would first scroll the page to the button.
 */
async function startAround(page: Page, name: string, middle: Locator) {
	await middle.evaluate((element) => element.scrollIntoView({ block: 'center' }));
	await startOf(page, name).evaluate((button: HTMLElement) => button.focus({ preventScroll: true }));
	await page.keyboard.press('Enter');
	await expect(box(page)).toBeVisible();
}

type Edges = { left: number; top: number; right: number; bottom: number };

/**
 * The hole in the dimming, found the way a pointer would find it were the
 * tour's layer not over it: from a point inside it outwards, pixel by
 * pixel, until the dimming is hit. `null` when the point itself is dimmed.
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

type Locator = ReturnType<Page['locator']>;

/** The rectangle around several elements. */
async function around(targets: Locator[]): Promise<Box> {
	const rects = await Promise.all(targets.map(async (target) => (await target.boundingBox())!));
	const x = Math.min(...rects.map((rect) => rect.x));
	const y = Math.min(...rects.map((rect) => rect.y));

	return { x, y, width: Math.max(...rects.map((rect) => rect.x + rect.width)) - x, height: Math.max(...rects.map((rect) => rect.y + rect.height)) - y };
}

/**
 * Waits until the hole in the dimming is around the element, or around all of several, and has stopped moving
 * there. The hole is looked for from the middle of the first.
 */
async function expectHoleAround(page: Page, target: Locator | Locator[], clip: Partial<Edges> = {}) {
	const targets = Array.isArray(target) ? target : [target];

	await expect
		.poll(async () => {
			const rect = await around(targets);
			const hole = await holeAt(page, centre((await targets[0]!.boundingBox())!));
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

/** Whether the page is dimmed at a point of the window. */
const covered = (page: Page, x: number, y: number) =>
	page.evaluate(([left, top]) => document.elementFromPoint(left!, top!) === document.querySelector('.tour-dim'), [x, y]);

/** Whether a pointer at a point of the window reaches anything of the page, and not the tour. */
const reachable = (page: Page, x: number, y: number) =>
	page.evaluate(([left, top]) => document.elementFromPoint(left!, top!)?.closest('.tour-layer') === null, [x, y]);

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

test('a click dims the page around the first field, keeps the page out of reach, and shows the box with the focus on Next', async ({ page }) => {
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

	// It says of itself that it is all there is to use, and what it tells a screen reader of a step is inside it.
	await expect(page.getByRole('dialog', { name: 'The title' })).toHaveAttribute('aria-modal', 'true');
	await expect(box(page).locator('.tour-live')).toHaveText('Step 1 of 3: The title');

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

	// The field in the hole is shown, not used: no pointer reaches it, a click on it changes nothing and takes
	// nothing, and the focus is still on Next.
	const field = (await fieldOf(page, 'title').locator('input').boundingBox())!;
	expect(await reachable(page, centre(field).x, centre(field).y)).toBe(false);
	expect(await reachable(page, target.x + 10, target.y + 8)).toBe(false);

	await page.mouse.click(centre(field).x, centre(field).y);
	await page.mouse.dblclick(centre(field).x, centre(field).y);
	await expect(fieldOf(page, 'title').locator('input')).not.toBeFocused();
	await expect(next(page)).toBeFocused();
	await page.keyboard.type('typed');
	await expect(fieldOf(page, 'title').locator('input')).toHaveValue('A page');
	await expect(title(page)).toHaveText('The title');
	await expect(edited(page)).toHaveCount(0);
});

test('Next, Back and the arrow keys move one step, and Done ends the tour with the focus back on the button', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'guide');

	await next(page).click();
	await expect(title(page)).toHaveText('The body');
	await expect(progress(page)).toHaveText('2 / 3');
	await expect(next(page)).toBeFocused();
	await expectHoleAround(page, fieldOf(page, 'body'));

	// The text is Markdown: an empty line parts two paragraphs.
	await expect(text(page).locator('p')).toHaveText(['The text of the page.', 'In two paragraphs.']);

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

	await next(page).click();
	await expect(title(page)).toHaveText('Then a field');
	await expectHoleAround(page, fieldOf(page, 'title'));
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

test('a target out of sight is scrolled into view, and the hole follows it when the form scrolls or the window changes', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const far = fieldOf(page, 'far');
	await expect(far).not.toBeInViewport();

	await start(page, 'distant');

	// Goes on to the next step and returns where the field and the box were on the frames after that.
	const way = await page.evaluate(
		() =>
			new Promise<{ field: number[]; box: number[] }>((resolve) => {
				const field = document.querySelector('#main-content .field[data-field="far"]')!;
				const seen = { field: [] as number[], box: [] as number[] };
				let frames = 0;

				const sample = () => {
					const now = { field: field.getBoundingClientRect().y, box: document.querySelector('.tour-box')!.getBoundingClientRect().y };
					for (const name of ['field', 'box'] as const) if (seen[name].at(-1) !== now[name]) seen[name].push(now[name]);

					if (++frames < 60) requestAnimationFrame(sample);
					else resolve(seen);
				};

				document.querySelector<HTMLElement>('.tour-next button')!.click();
				requestAnimationFrame(sample);
			}),
	);

	await expect(title(page)).toHaveText('Far away');

	// The page did not jump there: the field came up through places in between, always upwards, and the box went
	// to its new place through places in between too.
	expect(way.field.length).toBeGreaterThan(5);
	expect(way.field).toEqual([...way.field].sort((one, other) => other - one));
	expect(way.box.length).toBeGreaterThan(5);

	await expect(far).toBeInViewport({ ratio: 1 });
	await expectHoleAround(page, far);
	expect(overlap((await box(page).boundingBox())!, (await far.boundingBox())!)).toBe(false);

	// A wheel which is turned over the hole scrolls the form, though the layer of the tour lies over it.
	const before = (await far.boundingBox())!;
	await page.mouse.move(centre(before).x, centre(before).y);
	await page.mouse.wheel(0, -40);
	await expect.poll(async () => (await far.boundingBox())!.y).toBeGreaterThan(before.y + 20);
	await expect(far).toBeInViewport({ ratio: 1 });
	await expectHoleAround(page, far);
	expect(overlap((await box(page).boundingBox())!, (await far.boundingBox())!)).toBe(false);

	// So does one over the dimming, and a finger which is drawn across it.
	const wheeled = (await far.boundingBox())!;
	await page.mouse.move(wheeled.x + 40, 300);
	await page.mouse.wheel(0, -30);
	await expect.poll(async () => (await far.boundingBox())!.y).toBeGreaterThan(wheeled.y + 15);

	const dragged = (await far.boundingBox())!;
	const touch = await page.context().newCDPSession(page);
	const finger = (type: 'touchStart' | 'touchMove' | 'touchEnd', y: number) =>
		touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: dragged.x + 40, y }] });

	await finger('touchStart', 300);
	await finger('touchMove', 280);
	await finger('touchMove', 260);
	await finger('touchEnd', 260);
	await expect.poll(async () => (await far.boundingBox())!.y).toBeLessThan(dragged.y - 30);
	await expect(title(page)).toHaveText('Far away');
	await expectHoleAround(page, far);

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

	// In the middle to the pixel: the box is put on whole pixels, which leaves one of an odd size half a pixel off.
	const { width, height } = page.viewportSize()!;
	const off = async () => {
		const middle = centre((await box(page).boundingBox())!);
		return Math.max(Math.abs(middle.x - width / 2), Math.abs(middle.y - height / 2));
	};

	await expect.poll(off).toBeLessThanOrEqual(1);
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

	// The field in the hole is out of reach in a drawer too.
	const shown = centre((await inDrawer('title').locator('input').boundingBox())!);
	expect(await reachable(page, shown.x, shown.y)).toBe(false);
	await page.mouse.click(shown.x, shown.y);
	await expect(inDrawer('title').locator('input')).not.toBeFocused();
	await expect(next(page)).toBeFocused();

	// The box is clicked like any other part of the drawer.
	await next(page).click();
	await expect(title(page)).toHaveText('The detail');
	await expectHoleAround(page, inDrawer('detail'));

	// Tab goes through the box, and nowhere in the drawer or the page.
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

	expect([...places].sort()).toEqual(['box: back', 'box: close', 'box: next']);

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

test('a tour in a drawer of the same collection as the page points at the fields of the drawer, and so does one in a drawer over that', async ({ page }) => {
	await openItem(page, BOOKS, book);

	// The parent of the book opens in a drawer: the same collection, the same fields, the same Tour field.
	await page.locator(`#main-content .field[data-collection="${BOOKS}"][data-field="parent"] .item-actions button:has([data-icon="edit"])`).click();

	const inDrawer = (name: string) => page.locator(`#dialog-outlet .field[data-collection="${BOOKS}"][data-field="${name}"]`);
	await expect(inDrawer('title').locator('input')).toHaveValue('The first book');

	await inDrawer('guide').locator('.tour-start button').click();
	await expect(title(page)).toHaveText('The title of the book');
	await expectHoleAround(page, inDrawer('title'));

	await page.keyboard.press('Escape');
	await expect(layer(page)).toHaveCount(0);

	// The parent of that book opens in a second drawer, over the first. The first drawer, which is still open under
	// it, does not keep the tour of the second from running.
	await inDrawer('parent').locator('.item-actions button:has([data-icon="edit"])').click();

	const drawers = page.locator('#dialog-outlet .v-drawer');
	await expect(drawers).toHaveCount(2);

	const inTop = (name: string) => drawers.last().locator(`.field[data-collection="${BOOKS}"][data-field="${name}"]`);
	await expect(inTop('title').locator('input')).toHaveValue('The oldest book');

	await inTop('guide').locator('.tour-start button').click();
	await expect(title(page)).toHaveText('The title of the book');
	await expect(next(page)).toBeFocused();
	await expectHoleAround(page, inTop('title'));

	await next(page).click();
	await expect(layer(page)).toHaveCount(0);
	await expect(drawers).toHaveCount(2);
	await expect(inTop('guide').locator('.tour-start button')).toBeFocused();
});

test('the keyboard alone: Enter starts the tour, Tab stays in the box, and the arrows move the tour', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	await startOf(page, 'guide').focus();
	await page.keyboard.press('Enter');
	await expect(title(page)).toHaveText('The title');
	await expect(next(page)).toBeFocused();

	// From Next round to the close button: the field in the hole is no stop, and nothing else of the page is.
	await page.keyboard.press('Tab');
	await expect(close(page)).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(next(page)).toBeFocused();

	await page.keyboard.press('ArrowRight');
	await expect(title(page)).toHaveText('The body');
	await expect(next(page)).toBeFocused();

	const seen: string[] = [];

	for (let presses = 0; presses < 9; presses++) {
		await page.keyboard.press('Tab');
		seen.push(await page.evaluate(() => ['close', 'back', 'next'].find((name) => document.activeElement?.closest(`.tour-${name}`)) ?? 'elsewhere'));
	}

	expect(seen).toEqual(['close', 'back', 'next', 'close', 'back', 'next', 'close', 'back', 'next']);

	// And backwards.
	await page.keyboard.press('Shift+Tab');
	await expect(back(page)).toBeFocused();
	await page.keyboard.press('Shift+Tab');
	await expect(close(page)).toBeFocused();
	await page.keyboard.press('Shift+Tab');
	await expect(next(page)).toBeFocused();

	// The app's focus ring is on the button which has the keyboard focus.
	await expect(next(page)).toHaveCSS('outline-style', 'solid');

	// From any button of the box the arrows are the tour's.
	await close(page).focus();
	await page.keyboard.press('ArrowLeft');
	await expect(title(page)).toHaveText('The title');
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
		{ fields: ['name'], title: 'The name' },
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

test('markup in a title is shown as text, and of markup in a text nothing runs', async ({ page, errors }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'markup');

	// The title is text: no element came of it, and the dialog is named by it as it stands.
	await expect(title(page)).toHaveText('<b>Bold</b> & <i>so on</i>');
	await expect(title(page).locator('*')).toHaveCount(0);
	await expect(page.getByRole('dialog', { name: '<b>Bold</b> & <i>so on</i>' })).toBeVisible();

	// The text is Markdown, which may hold markup. The app draws it, and leaves out what could run: the script, the
	// handlers, and an address which is a script.
	await expect(text(page)).toContainText('and text');
	await expect(text(page).locator('img')).toHaveCount(1);
	await expect(text(page).locator('a')).toHaveText(['a link', 'another']);
	await expect(text(page).locator('script, [onerror], [onclick], [href^="javascript"]')).toHaveCount(0);

	for (const link of await text(page).locator('a').all()) await link.click();
	await expect(title(page)).toHaveText('<b>Bold</b> & <i>so on</i>');
	expect(await page.evaluate(() => 'sandboxTourMarkup' in window)).toBe(false);

	// Markup which would reach beyond the text does not: a stylesheet and a frame are left out by the app, a link
	// which asks for this tab opens in a new one like the others, and a part which fixes itself to the window is
	// drawn in the text and nowhere else.
	await next(page).click();
	await expect(title(page)).toHaveText('Markup which would reach beyond the text');
	await expect(text(page).locator('style, iframe')).toHaveCount(0);
	expect(await page.locator('#main-content').evaluate((element) => getComputedStyle(element).outlineColor)).not.toBe('rgb(255, 0, 0)');

	const inThisTab = text(page).getByRole('link', { name: 'in this tab' });
	await expect(inThisTab).toHaveAttribute('target', '_blank');
	await expect(inThisTab).toHaveAttribute('rel', 'noopener noreferrer');

	// Both are measured in one go: the box is on its way to its place.
	const [cover, within] = await text(page).evaluate((element) =>
		[element.querySelector('.sandbox-tour-cover')!, element].map((part) => part.getBoundingClientRect().toJSON() as DOMRect),
	);
	expect(cover!.left).toBeGreaterThanOrEqual(within!.left - 0.5);
	expect(cover!.top).toBeGreaterThanOrEqual(within!.top - 0.5);
	expect(cover!.right).toBeLessThanOrEqual(within!.right + 0.5);
	expect(cover!.bottom).toBeLessThanOrEqual(within!.bottom + 0.5);

	// The corners of the window are the dimming's still, and the buttons of the box are reached.
	const { width, height } = page.viewportSize()!;
	for (const [x, y] of [[5, 5], [width - 5, height - 5]]) expect(await covered(page, x!, y!), `the dimming at ${x}, ${y}`).toBe(true);
	await next(page).click();
	await expect(layer(page)).toHaveCount(0);

	// To clean the markup the app's sanitiser has the browser read it, and the browser reports each handler it meets
	// there to the console: the policy of the app would not have run it either. Those two reports are all there is.
	expect(errors.map((error) => /inline event handler violates .* Content Security Policy/.test(error))).toEqual([true, true]);
	errors.length = 0;
});

test('the text of a step is Markdown: bold, a list and a picture are drawn, and a link opens in a new tab', async ({ page, context }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'rich');

	// The title stays text.
	await expect(title(page)).toHaveText('A text with **stars**');

	await expect(text(page).locator('strong')).toHaveText('bold');
	await expect(text(page).locator('em')).toHaveText('slanted');
	await expect(text(page).locator('ul > li')).toHaveText(['one', 'two']);
	await expect(text(page).locator('code')).toHaveText('code');

	// The words of the box are in the size of the text of the page.
	const size = (part: Locator) => part.evaluate((element) => getComputedStyle(element).fontSize);
	const usual = await size(fieldOf(page, 'title').locator('input'));
	expect([await size(title(page)), await size(text(page)), await size(text(page).locator('strong'))]).toEqual([usual, usual, usual]);

	// The picture is 600px wide and the box is not: it is as wide as the text, in its proportions, and the box with it
	// is still beside the field.
	const picture = text(page).getByRole('img', { name: 'A purple bar' });
	await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth)).toBe(600);

	const shown = (await picture.boundingBox())!;
	expect(shown.width).toBeLessThanOrEqual((await text(page).boundingBox())!.width + 0.5);
	expect(shown.width / shown.height).toBeCloseTo(3, 1);
	await expectHoleAround(page, fieldOf(page, 'title'));
	await expect.poll(async () => overlap((await box(page).boundingBox())!, (await fieldOf(page, 'title').boundingBox())!)).toBe(false);

	// The text is drawn once, not with every frame in which the box moves: the picture is the element it was.
	await picture.evaluate((image) => image.setAttribute('data-sandbox-seen', 'yes'));
	const before = (await box(page).boundingBox())!.y;
	await page.mouse.move(5, 300);
	await page.mouse.wheel(0, 40);
	await expect.poll(async () => (await box(page).boundingBox())!.y).not.toBe(before);
	await expect(picture).toHaveAttribute('data-sandbox-seen', 'yes');

	// A link is a stop of the Tab key, and opens in a new tab which has no way back to this one. The tour stays.
	const link = text(page).getByRole('link', { name: 'the server' });
	await expect(link).toHaveAttribute('target', '_blank');
	await expect(link).toHaveAttribute('rel', /noopener/);

	await page.keyboard.press('Shift+Tab');
	await expect(link).toBeFocused();

	const [opened] = await Promise.all([context.waitForEvent('page'), page.keyboard.press('Enter')]);
	await opened.waitForLoadState();
	expect(new URL(opened.url()).pathname).toBe('/server/ping');
	await opened.close();

	await expect(title(page)).toHaveText('A text with **stars**');
	expect(new URL(page.url()).pathname).toBe(`/admin/content/${COLLECTION}/${id}`);

	// The next step has its own text, and nothing of this one.
	await next(page).click();
	await expect(text(page)).toHaveText('No more than words.');
	await expect(text(page).locator('img, a, ul')).toHaveCount(0);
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
	// All four are measured in one go: the box is on its way back to its place.
	const [placed, counted, forward, cross] = (await box(page).evaluate((element) =>
		[element, ...['.tour-progress', '.tour-next', '.tour-close'].map((part) => element.querySelector(part)!)].map((part) => {
			const { left, width } = part.getBoundingClientRect();
			return left + width / 2;
		}),
	)) as [number, number, number, number];

	expect(counted).toBeGreaterThan(placed);
	expect(forward).toBeLessThan(placed);
	expect(cross).toBeLessThan(placed);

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

	// The step without a target: in the middle, once the box has come to rest there.
	await expect(title(page)).toHaveText('That is all');
	await expect.poll(async () => Math.abs(centre((await box(page).boundingBox())!).y - 667 / 2)).toBeLessThanOrEqual(1);
	expect((await box(page).boundingBox())!.width).toBe(375 - 32);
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

test('with reduced motion nothing is animated, and without it the hole and the box glide to the next field', async ({ page }) => {
	// Goes on to the next step and returns every shape the dimming had and every place the box was in on the frames
	// after that.
	const way = () =>
		page.evaluate(
			() =>
				new Promise<{ shapes: string[]; places: string[] }>((resolve) => {
					const dim = document.querySelector<HTMLElement>('.tour-dim')!;
					const box = document.querySelector<HTMLElement>('.tour-box')!;
					const place = () => `${box.style.left} ${box.style.top}`;
					const seen = { shapes: [dim.style.clipPath], places: [place()] };
					let frames = 0;

					const sample = () => {
						if (seen.shapes.at(-1) !== dim.style.clipPath) seen.shapes.push(dim.style.clipPath);
						if (seen.places.at(-1) !== place()) seen.places.push(place());

						if (++frames < 50) requestAnimationFrame(sample);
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

	// From one field to the next the hole passes through shapes in between, and the box through places in between.
	const gliding = await way();
	expect(gliding.shapes.length).toBeGreaterThan(5);
	expect(gliding.places.length).toBeGreaterThan(5);
	await expectHoleAround(page, fieldOf(page, 'body'));

	// To a step without a target the hole closes, and the box goes to the middle of the window, both by and by.
	const closing = await way();
	expect(closing.shapes.length).toBeGreaterThan(5);
	expect(closing.shapes.at(-1)!.match(/M/g)).toHaveLength(1);
	expect(closing.places.length).toBeGreaterThan(5);
	await page.keyboard.press('Escape');

	await page.emulateMedia({ reducedMotion: 'reduce' });

	await start(page, 'guide');
	await expectHoleAround(page, fieldOf(page, 'title'));
	await expect(layer(page)).toHaveClass(/tour-fresh/);
	await expect(layer(page)).toHaveCSS('animation-name', 'none');
	await expect(close(page)).toHaveCSS('transition-duration', '0s');

	// The shape and the place before, the ones after, and nothing in between.
	const still = await way();
	expect(still.shapes.length).toBe(2);
	expect(still.places.length).toBe(2);
	await expectHoleAround(page, fieldOf(page, 'body'));

	// A target out of sight is in view at once.
	await page.keyboard.press('Escape');
	await start(page, 'distant');
	const far = fieldOf(page, 'far');
	await expect(far).not.toBeInViewport();

	const places = await page.evaluate(
		() =>
			new Promise<number[]>((resolve) => {
				const field = document.querySelector('#main-content .field[data-field="far"]')!;
				const seen = [field.getBoundingClientRect().y];
				let frames = 0;

				const sample = () => {
					const y = field.getBoundingClientRect().y;
					if (seen.at(-1) !== y) seen.push(y);

					if (++frames < 40) requestAnimationFrame(sample);
					else resolve(seen);
				};

				document.querySelector<HTMLElement>('.tour-next button')!.click();
				requestAnimationFrame(sample);
			}),
	);

	expect(places.length).toBe(2);
	await expect(far).toBeInViewport({ ratio: 1 });
	await expectHoleAround(page, far);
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

	// A field is changed before the tour starts, and the page is left during it: the app asks what to do with the
	// change.
	await fieldOf(page, 'body').locator('textarea').click();
	await page.keyboard.press('ControlOrMeta+End');
	await page.keyboard.type(' More.');

	await start(page, 'guide');
	await next(page).click();
	await expect(title(page)).toHaveText('The body');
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

test('a tour which starts by itself waits while a dialog of the app is open', async ({ page, api, context }) => {
	await api.patch(`/fields/${AUTO}/welcome`, { meta: { options: { autoStart: true, steps: [{ title: 'Welcome' }, { fields: ['name'], title: 'The name' }] } } });

	// Without the cookie which says it was dismissed, the app opens with a dialog of its own, about the owner of
	// the project. It only asks while the project has none, and a sandbox in which someone answered it has one:
	// the owner is taken away for this test and put back after it.
	const { project_owner: owner } = await api.get<{ project_owner: string | null }>('/settings?fields=project_owner');
	if (owner) await api.patch('/settings', { project_owner: null });
	await context.clearCookies({ name: 'license-banner-dismissed' });

	try {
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
	} finally {
		if (owner) await api.patch('/settings', { project_owner: owner });
	}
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
});

test('a comparison of revisions has no button, and nothing starts by itself there', async ({ page, api }) => {
	// Two revisions to compare, and a tour which starts by itself.
	await api.patch(`/fields/${AUTO}/welcome`, { meta: { options: { autoStart: true, steps: [{ title: 'Welcome' }, { fields: ['name'], title: 'The name' }] } } });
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

test('the button is of the type of the options, and the quiet one for a type which is none', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const look = (name: string) =>
		fieldOf(page, name)
			.locator('.tour-start')
			.evaluate((wrapper) => ({
				quiet: wrapper.classList.contains('secondary'),
				kinds: ['info', 'success', 'warning', 'danger'].filter((kind) => wrapper.querySelector('button')!.classList.contains(kind)),
				background: getComputedStyle(wrapper.querySelector('button')!).backgroundColor,
			}));

	const normal = await look('guide');
	const primary = await look('primary');
	const danger = await look('danger');

	// Normal is the app's quiet button, Primary its plain one, and Danger the plain one of that kind.
	expect(normal).toMatchObject({ quiet: true, kinds: [] });
	expect(primary).toMatchObject({ quiet: false, kinds: [] });
	expect(danger).toMatchObject({ quiet: false, kinds: ['danger'] });
	expect(new Set([normal.background, primary.background, danger.background]).size).toBe(3);

	// A type which is none is Normal.
	expect(await look('purple')).toEqual(normal);

	// Whatever its type, the button starts its tour.
	await start(page, 'danger');
	await expect(title(page)).toHaveText('The only step');
});

test('a step chooses its fields from a list in the order of the form, the fields of a group where the group is', async ({ page }) => {
	await page.goto(`/admin/settings/data-model/${ORDER}/guide`);

	const settings = page.locator('#dialog-outlet .v-drawer').first();
	await settings.getByText('Interface', { exact: true }).first().click();
	await settings.getByText('The first field').click();

	const step = page.locator('#dialog-outlet .v-drawer').last();
	await step.locator('.field[data-field="fields"] .v-input').first().click();

	// The fields were made in another order, and the store hands them over without their groups. The group itself
	// is not in the list.
	const names = () =>
		page
			.locator('.v-menu-content .v-list-item')
			.allInnerTexts()
			.then((texts) => texts.map((text) => text.trim()).filter((text) => text !== ''));

	await expect.poll(names).toEqual(['ID', 'Guide', 'First', 'Inside A', 'Inside B', 'After', 'Last', 'Stale']);
});

test('an image which is uploaded while a step is written goes to the folder of the options', async ({ page, api }) => {
	await page.goto(`/admin/settings/data-model/${ORDER}/guide`);

	const settings = page.locator('#dialog-outlet .v-drawer').first();
	await settings.getByText('Interface', { exact: true }).first().click();

	// The folder is chosen here and now, and not saved: the editor of a step has it at once.
	await settings.locator('.field[data-field="folder"] .interface .v-input').first().click();
	await page.locator('.v-menu-content').getByText(FOLDER).click();

	await settings.getByText('The first field').click();

	const editor = page.locator('#dialog-outlet .v-drawer').last().locator('.field[data-field="description"]');
	await editor.locator('.CodeMirror').waitFor();
	await editor.locator('.toolbar .v-button:has([data-icon="insert_photo"]) button').click();

	await page.locator('input[type="file"]').last().setInputFiles({ name: PIXEL, mimeType: 'image/png', buffer: pixel() });

	// The editor gets the image as Markdown, with the address of the file.
	await expect.poll(() => written(editor)).toMatch(/^!\[\]\(\S+\/assets\/[0-9a-f-]{36}\)/);

	const files = await api.get<{ id: string; folder: string | null }[]>(`/files?filter[filename_download][_eq]=${PIXEL}&fields=id,folder`);
	expect(files.map((file) => file.folder)).toEqual([folder]);
});

test('with a folder of the options which is gone, an upload fails with the error of the app and writes nothing', async ({ page, api, errors }) => {
	await page.goto(`/admin/settings/data-model/${ORDER}/stale`);

	const settings = page.locator('#dialog-outlet .v-drawer').first();
	await settings.getByText('Interface', { exact: true }).first().click();
	await settings.getByText('With a folder which is gone').click();

	const editor = page.locator('#dialog-outlet .v-drawer').last().locator('.field[data-field="description"]');
	await editor.locator('.CodeMirror').waitFor();
	await editor.locator('.toolbar .v-button:has([data-icon="insert_photo"]) button').click();

	const refused = page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname === '/files');
	await page.locator('input[type="file"]').last().setInputFiles({ name: LOST, mimeType: 'image/png', buffer: pixel() });
	expect((await refused).status()).toBe(400);

	// The app says so in its own words, the text of the step is as it was, and no file was made.
	await expect(page.getByText('[INVALID_FOREIGN_KEY]')).toBeVisible();
	expect(await written(editor)).toBe('');
	expect(await api.get<unknown[]>(`/files?filter[filename_download][_eq]=${LOST}&fields=id`)).toEqual([]);

	// The request which was refused is the one error of the page.
	expect(errors.map((error) => /status of 400/.test(error))).toEqual([true]);
	errors.length = 0;
});

test('under a contrast theme of the system the box has a line around it', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'guide');

	const line = () => box(page).evaluate((element) => getComputedStyle(element).borderTopWidth);
	expect(await line()).toBe('0px');

	await page.emulateMedia({ forcedColors: 'active' });
	expect(await line()).toBe('1px');

	// The box is as wide as it was drawn for, line and all, and still beside the field.
	await expectHoleAround(page, fieldOf(page, 'title'));
	expect(overlap((await box(page).boundingBox())!, (await fieldOf(page, 'title').boundingBox())!)).toBe(false);
});

test('a step which names several fields highlights them together, in one rectangle', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	const [wide, left, right, under] = ['wide', 'left', 'right', 'under'].map((name) => fieldOf(page, name)) as [Locator, Locator, Locator, Locator];

	// Two side by side, named the other way round, with the field over them and the one under them in the window.
	await startAround(page, 'pair', left);
	await expect(title(page)).toHaveText('Two side by side');
	await expect(left).toBeInViewport({ ratio: 1 });
	await expect(under).toBeInViewport({ ratio: 1 });
	await expectHoleAround(page, [left, right]);

	// Nothing between them is dimmed, and the fields above and below are. Those two are looked at near their far
	// end, where the box, which sits at the near end of the pair, is not.
	const farEnd = (rect: Box) => ({ x: Math.round(rect.x + rect.width - 20), y: centre(rect).y });
	const pair = await around([left, right]);
	expect(await covered(page, centre(pair).x, centre(pair).y)).toBe(false);
	expect(await covered(page, farEnd((await wide.boundingBox())!).x, farEnd((await wide.boundingBox())!).y)).toBe(true);
	expect(await covered(page, farEnd((await under.boundingBox())!).x, farEnd((await under.boundingBox())!).y)).toBe(true);

	// The box is beside the rectangle around both, and nobody is told anything.
	expect(overlap((await box(page).boundingBox())!, pair)).toBe(false);
	await expect(box(page).locator('.tour-note')).toHaveCount(0);

	await next(page).click();
	await expect(title(page)).toHaveText('Then one');
	await expectHoleAround(page, wide);
	await page.keyboard.press('Escape');

	// All four make one block.
	await start(page, 'block');
	await expect(title(page)).toHaveText('All four');
	await expectHoleAround(page, [wide, left, right, under]);
	await expect(box(page).locator('.tour-note')).toHaveCount(0);
});

test('a step which names a wide field and one of two narrow ones under it leaves the other one dimmed', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	// All of the block is in the window, so the tour has nowhere to scroll to, and the fields stay where they are
	// measured.
	await startAround(page, 'ell', fieldOf(page, 'left'));
	await expect(title(page)).toHaveText('A wide one and a narrow one');
	for (const name of ['wide', 'left', 'right']) await expect(fieldOf(page, name)).toBeInViewport({ ratio: 1 });

	const wide = (await fieldOf(page, 'wide').boundingBox())!;
	const left = (await fieldOf(page, 'left').boundingBox())!;
	const right = (await fieldOf(page, 'right').boundingBox())!;

	// Both named fields are in the hole, and the room between them.
	await expect.poll(() => covered(page, centre(left).x, centre(left).y)).toBe(false);
	expect(await covered(page, centre(wide).x, centre(wide).y)).toBe(false);
	expect(await covered(page, centre(left).x, (wide.y + wide.height + left.y) / 2)).toBe(false);

	// From the middle of the narrow one the hole reaches up to the top of the wide one, and sideways only as far as
	// the narrow one goes.
	await expect
		.poll(async () => {
			const hole = (await holeAt(page, centre(left)))!;
			const near = (one: number, other: number) => Math.abs(one - other) <= 1.5;
			return near(hole.top, wide.y - PADDING) && near(hole.bottom, left.y + left.height + PADDING) && near(hole.left, left.x - PADDING) && near(hole.right, left.x + left.width + PADDING);
		})
		.toBe(true);

	// From the middle of the wide one it is as wide as that one.
	const upper = (await holeAt(page, { x: centre(left).x, y: centre(wide).y }))!;
	expect(Math.abs(upper.left - (wide.x - PADDING))).toBeLessThanOrEqual(1.5);
	expect(Math.abs(upper.right - (wide.x + wide.width + PADDING))).toBeLessThanOrEqual(1.5);

	// The narrow field beside the named one was not named: all of it is dimmed, and so is the room above it.
	for (const [x, y] of [
		[right.x + 2, right.y + 2],
		[centre(right).x, centre(right).y],
		[right.x + right.width - 2, right.y + right.height - 2],
		[centre(right).x, right.y - 12],
	]) {
		expect(await covered(page, x!, y!), `the dimming at ${x}, ${y}`).toBe(true);
	}

	// Both fields are next to each other, so there is nothing to tell anybody.
	await expect(box(page).locator('.tour-note')).toHaveCount(0);

	// The shape glides on to the next field like any other.
	await next(page).click();
	await expect(title(page)).toHaveText('Then one');
	await expectHoleAround(page, fieldOf(page, 'under'));
});

test('of fields which are not next to each other only one is highlighted, and an administrator is told', async ({ page }) => {
	await openItem(page, COLLECTION, id);
	await start(page, 'apart');
	await expect(title(page)).toHaveText('Two which are apart');

	// Two fields lie between the two the step names: the hole is around the one named first.
	await expectHoleAround(page, fieldOf(page, 'wide'));
	const under = (await fieldOf(page, 'under').boundingBox())!;
	expect(await covered(page, centre(under).x, centre(under).y)).toBe(true);

	await expect(box(page).locator('.tour-note')).toHaveText(
		'Highlighted 1 of 2 fields: the fields of a step have to be next to each other in the form. Only administrators see this note.',
	);

	// A field which is not on the page is another matter: the step shows what is there, and says nothing.
	await next(page).click();
	await expect(title(page)).toHaveText('One of three is there');
	await expectHoleAround(page, fieldOf(page, 'under'));
	await expect(box(page).locator('.tour-note')).toHaveCount(0);
});

test('a user who is no administrator is not told about the fields of a step', async ({ page }) => {
	const signedIn = await page.context().request.post('/auth/login', { data: { email: EDITOR.email, password: EDITOR.password, mode: 'session' } });
	expect(signedIn.ok()).toBe(true);

	await openItem(page, COLLECTION, id);
	await start(page, 'apart');

	await expect(title(page)).toHaveText('Two which are apart');
	await expectHoleAround(page, fieldOf(page, 'wide'));
	await expect(box(page).locator('.tour-note')).toHaveCount(0);
});

test('nothing in the hole can be used: a dropdown does not open, a button opens no drawer, and a switch does not turn', async ({ page }) => {
	await openItem(page, COLLECTION, id);

	await start(page, 'choosing');
	await expectHoleAround(page, fieldOf(page, 'kind'));

	// The dropdown is in the hole, and a click on it opens no menu.
	const select = centre((await fieldOf(page, 'kind').locator('.v-input').boundingBox())!);
	await page.mouse.click(select.x, select.y);
	await page.waitForTimeout(300);
	await expect(page.locator('#menu-outlet .v-list-item')).toHaveCount(0);
	await expect(title(page)).toHaveText('The kind');
	await expect(next(page)).toBeFocused();

	// The many-to-one field has a button which opens the related item in a drawer. In the hole it opens nothing.
	await next(page).click();
	await expect(title(page)).toHaveText('The part');
	await expectHoleAround(page, fieldOf(page, 'part'));
	const pencil = centre((await fieldOf(page, 'part').locator('.item-actions button:has([data-icon="edit"])').boundingBox())!);
	await page.mouse.click(pencil.x, pencil.y);
	await page.waitForTimeout(300);
	await expect(page.locator('#dialog-outlet .v-drawer')).toHaveCount(0);
	await expect(title(page)).toHaveText('The part');

	// A switch stays as it is.
	await next(page).click();
	await expect(title(page)).toHaveText('The flag');
	await expectHoleAround(page, fieldOf(page, 'flag'));
	const flag = centre((await fieldOf(page, 'flag').locator('.v-checkbox').boundingBox())!);
	await page.mouse.click(flag.x, flag.y);
	await expect(fieldOf(page, 'flag').locator('.v-checkbox')).toHaveAttribute('aria-pressed', 'false');
	await expect(next(page)).toBeFocused();

	await page.keyboard.press('Escape');
	await expect(layer(page)).toHaveCount(0);
	await expect(edited(page)).toHaveCount(0);

	// Without a tour the same clicks do what they do, so it was the tour which kept them out. The switch is out of
	// sight by now, since the focus is back on the button which started the tour: Playwright scrolls to it.
	await fieldOf(page, 'flag').locator('.v-checkbox').click();
	await expect(fieldOf(page, 'flag').locator('.v-checkbox')).toHaveAttribute('aria-pressed', 'true');
	await fieldOf(page, 'kind').locator('.v-input').click();
	await expect(page.locator('#menu-outlet .v-list-item')).toHaveCount(3);
});

test('a tour which starts by itself in a drawer waits until the drawer has come in', async ({ page }) => {
	await openItem(page, COLLECTION, id);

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

	// The related item opens in a drawer. Its form is there while the drawer is still coming in, which the app does
	// by fading it in and moving what is in it sideways.
	await fieldOf(page, 'helper').locator('.item-actions button:has([data-icon="edit"])').click();
	await expect(title(page)).toHaveText('The title of the helper');
	await expect(next(page)).toBeFocused();
	await expectHoleAround(page, page.locator('#dialog-outlet .field[data-field="title"]'));
	await expect(layer(page)).not.toHaveClass(/tour-fresh/);

	// Twenty frames with the layer are waited for, so that it has been seen to be steady after it came: how many
	// frames a machine draws while the layer fades in is its own business.
	type Samples = { sandboxTourSamples: { samples: { there: boolean; where: string; opacity: number; shifted: boolean }[]; running: boolean } };
	await page.waitForFunction(() => (window as unknown as Samples).sandboxTourSamples.samples.filter((sample) => sample.there).length >= 20);

	const samples = await page.evaluate(() => {
		const state = (window as unknown as Samples).sandboxTourSamples;
		state.running = false;
		return state.samples;
	});

	// The layer came when the drawer had arrived, in the drawer, and was never moved or shifted with it.
	const since = samples.findIndex((sample) => sample.there);
	const shown = samples.slice(since);
	expect(since).toBeGreaterThan(0);
	expect(shown.length).toBeGreaterThanOrEqual(20);
	expect(shown.filter((sample) => !sample.there || sample.shifted || sample.where !== 'dialog')).toEqual([]);

	// It faded in once, as every tour does, and was steady after that.
	const full = shown.findIndex((sample) => sample.opacity > 0.999);
	expect(full).toBeGreaterThan(0);
	expect(shown.slice(0, full).map((sample) => sample.opacity)).toEqual([...shown.slice(0, full).map((sample) => sample.opacity)].sort((one, other) => one - other));
	expect(shown.slice(full).filter((sample) => sample.opacity < 0.999)).toEqual([]);

	// The tour runs in the drawer: its box is used there, and its last step ends it with the drawer still open.
	await next(page).click();
	await expect(title(page)).toHaveText('That is the helper');
	await next(page).click();
	await expect(layer(page)).toHaveCount(0);
	await expect(page.locator('#dialog-outlet .v-drawer')).toBeVisible();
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
