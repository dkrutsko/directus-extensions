// What the browser tests of the command palette share: the invented project they run in, and the handles on the
// palette. See ../../../sandbox/README.md for the sandbox.
import { expect, openItem, type Api } from '../../../sandbox/support/fixtures.ts';
import { ADMIN, BASE_URL } from '../../../sandbox/support/sandbox.ts';

// The types of Playwright, read off the fixtures: the package itself is installed under sandbox/ only, where a file
// of this folder cannot import it from.
export type Page = Parameters<typeof openItem>[0];
export type Locator = ReturnType<Page['locator']>;
type Context = ReturnType<Page['context']>;
type Browser = NonNullable<ReturnType<Context['browser']>>;
type ContextOptions = NonNullable<Parameters<Browser['newContext']>[0]>;

export { ADMIN, BASE_URL };

export const ARTICLES = 'sandbox_command_palette_articles';
export const AUTHORS = 'sandbox_command_palette_authors';
export const HOME = 'sandbox_command_palette_home';
export const NOTES = 'sandbox_command_palette_notes';
export const LINKS = 'sandbox_command_palette_links';
export const REGIONS = 'sandbox_command_palette_regions';
/**
 * Two collections which are no part of what the tests look at, named as the specs of other packages name what they
 * leave in the database: one more "Sandbox … Authors", and one with "Art" and "Home" and "Notes" in its name. With them
 * in the list, a test which leans on what else the database holds fails here, and not first where the packages meet.
 */
export const DECOYS = ['sandbox_command_palette_decoy_authors', 'sandbox_command_palette_decoy_art'];

/** Users, roles, policies, flows and dashboards of these tests are told by this start of their name, and removed by it. */
const OWN = 'sandbox-command-palette-';

/** Command+K on a Mac, Control+K anywhere else: the tests run on both. */
export const KEY = 'ControlOrMeta+k';
export const MAC = process.platform === 'darwin';
/** The modifier which is not the platform's own, and so must not open the palette. */
export const OTHER_KEY = MAC ? 'Control+k' : 'Meta+k';

export type Credentials = { email: string; password: string };

export const FLOWS = { plain: `${OWN}ping`, confirmed: `${OWN}archive`, broken: `${OWN}broken`, list: `${OWN}rebuild`, selection: `${OWN}stamp` };
export const DASHBOARD = 'Quarry atlas';
export const BOOKMARK = 'Lantern pieces';
export const LONG_BOOKMARK = 'Dashboard drafts of the week';

const ID = { field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } };
const named = (translation: string, singular?: string) => [{ language: 'en-US', translation, ...(singular ? { singular } : {}) }];

/** The articles: a few with a word in common, and more than a search shows of another. */
export const TITLES = ['Orchard notes', 'Paper lanterns', 'Harbour lanterns', 'Lantern walk', 'Quiet mornings', 'Slate roofs', 'Quarry homestead', 'Quarrystone ledger', ...Array.from({ length: 22 }, (_, index) => `Tide table ${index + 1}`)];

async function removeNamed(api: Api, path: string, key: string) {
	for (const { id } of await api.get<{ id: string }[]>(`${path}?fields=id&limit=-1&filter[${key}][_starts_with]=${OWN}`)) await api.delete(`${path}/${id}`);
}

/** Removes everything these tests make. */
export async function removeAll(api: Api) {
	await api.drop(LINKS, REGIONS, ARTICLES, AUTHORS, HOME, NOTES, ...DECOYS);
	await removeNamed(api, '/flows', 'name');
	await removeNamed(api, '/users', 'email');
	await removeNamed(api, '/roles', 'name');
	await removeNamed(api, '/policies', 'name');
	for (const { id } of await api.get<{ id: string }[]>(`/dashboards?fields=id&filter[name][_eq]=${encodeURIComponent(DASHBOARD)}`)) await api.delete(`/dashboards/${id}`);
}

export interface Seeded {
	/** The primary keys of the articles, by title. */
	ids: Record<string, number>;
	flows: Record<keyof typeof FLOWS, string>;
	bookmark: number;
	dashboard: string;
	editor: Credentials;
	/** May read the notes, but not the field `secret`, which their display template names. */
	reader: Credentials;
	/** May read nothing of the notes but their key. */
	counter: Credentials;
	/** May read the links with their field `region`, but nothing of the regions it points to. */
	linker: Credentials;
	/** The key of the content version of the article "Orchard notes". */
	version: string;
}

/** A manual flow on the articles, without operations: triggering it does nothing and succeeds. */
async function makeFlow(api: Api, name: string, options: object): Promise<string> {
	const flow = await api.post('/flows', { name, icon: 'bolt', status: 'active', trigger: 'manual', accountability: 'all', options: { collections: [ARTICLES], ...options } });
	return flow.id;
}

/**
 * A user who is no administrator: a role of its own, which may use the app and do what `permissions` say and no more.
 * Each is `collection.action` for all fields, or `collection.action:field,field` for those named.
 */
export async function makeUser(api: Api, name: string, permissions: string[], settings: object = {}): Promise<Credentials> {
	const credentials = { email: `${OWN}${name}@example.com`, password: `${OWN}${name}` };
	const policy = (await api.post('/policies', { name: `${OWN}${name}`, icon: 'badge', app_access: true, admin_access: false })).id;
	const role = (await api.post('/roles', { name: `${OWN}${name}`, icon: 'badge' })).id;
	await api.post('/access', { role, policy });

	for (const permission of permissions) {
		const [, collection, action, fields] = /^(.+)\.(\w+?)(?::(.+))?$/.exec(permission)!;
		await api.post('/permissions', { policy, collection, action, fields: fields?.split(',') ?? ['*'], permissions: {}, validation: {} });
	}

	await api.post('/users', { ...credentials, role, first_name: 'Palette', last_name: name, ...settings });
	return credentials;
}

/** The project of the tests: six collections and two decoys, a version, a bookmark, a dashboard, five manual flows and four users with few rights. */
export async function seed(api: Api): Promise<Seeded> {
	await removeAll(api);

	await api.post('/collections', {
		collection: ARTICLES,
		meta: { icon: 'article', display_template: '{{title}}', versioning: true, translations: named('Quarry Articles', 'Quarry Article') },
		schema: {},
		fields: [
			ID,
			{ field: 'title', type: 'string', schema: {}, meta: { interface: 'input' } },
			{ field: 'summary', type: 'text', schema: {}, meta: { interface: 'input-multiline' } },
			{ field: 'body', type: 'text', schema: {}, meta: { interface: 'input-rich-text-md' } },
		],
	});

	// No name for one item, and no display template: its rows are named by the collection, its items by their key.
	await api.post('/collections', {
		collection: AUTHORS,
		meta: { icon: 'face', translations: named('Quarry Authors') },
		schema: {},
		fields: [ID, { field: 'name', type: 'string', schema: {}, meta: { interface: 'input' } }],
	});

	await api.post('/collections', {
		collection: HOME,
		meta: { icon: 'home', singleton: true, translations: named('Quarry Home') },
		schema: {},
		fields: [ID, { field: 'headline', type: 'string', schema: {}, meta: { interface: 'input' } }],
	});

	const articles = await api.post<{ id: number; title: string }[]>(
		`/items/${ARTICLES}`,
		TITLES.map((title) => ({ title, summary: title.includes('antern') ? 'Light for the long evenings.' : 'Notes from the coast.', body: 'Plain text.' })),
	);

	await api.post(`/items/${AUTHORS}`, [{ name: 'Maren Holt' }, { name: 'Ilse Brandt' }]);

	// A display template which names a field not everyone may read.
	await api.post('/collections', {
		collection: NOTES,
		meta: { icon: 'sticky_note_2', display_template: '{{name}} ({{secret}})', translations: named('Quarry Notes') },
		schema: {},
		fields: [ID, { field: 'name', type: 'string', schema: {}, meta: { interface: 'input' } }, { field: 'secret', type: 'string', schema: {}, meta: { interface: 'input' } }],
	});

	await api.post(`/items/${NOTES}`, [
		{ name: 'Gamma ridge', secret: 'north face' },
		{ name: 'Gamma pass', secret: 'closed' },
	]);

	// A display template with a field which points to another collection and is drawn by the stock display of related
	// values, which reads fields of the item it points to.
	await api.post('/collections', {
		collection: REGIONS,
		meta: { icon: 'map', display_template: '{{title}}', translations: named('Quarry Regions') },
		schema: {},
		fields: [ID, { field: 'title', type: 'string', schema: {}, meta: { interface: 'input' } }, { field: 'code', type: 'string', schema: {}, meta: { interface: 'input' } }],
	});

	await api.post('/collections', {
		collection: LINKS,
		meta: { icon: 'link', display_template: '{{label}} / {{region}}', translations: named('Quarry Links') },
		schema: {},
		fields: [
			ID,
			{ field: 'label', type: 'string', schema: {}, meta: { interface: 'input' } },
			{ field: 'region', type: 'integer', schema: {}, meta: { interface: 'select-dropdown-m2o', special: ['m2o'], display: 'related-values', display_options: { template: '{{title}} {{code}}' } } },
		],
	});

	await api.post('/relations', { collection: LINKS, field: 'region', related_collection: REGIONS });
	const region = (await api.post(`/items/${REGIONS}`, { title: 'Northfell', code: 'NF' })).id;
	await api.post(`/items/${LINKS}`, [
		{ label: 'Gamma link', region },
		{ label: 'Delta link', region },
	]);

	// The decoys, with a bookmark and an item each.
	for (const [collection, name, bookmarkName] of [
		[DECOYS[0]!, 'Sandbox Decoy Authors', 'Lantern authors'],
		[DECOYS[1]!, 'Sandbox Art Home Notes', 'Orchard run'],
	] as const) {
		await api.post('/collections', { collection, meta: { icon: 'help', translations: named(name, name.replace(/s$/, '')) }, schema: {}, fields: [ID, { field: 'title', type: 'string', schema: {}, meta: { interface: 'input' } }] });
		await api.post(`/items/${collection}`, [{ title: 'Quarry lantern' }, { title: 'Tide gamma' }]);
		await api.post('/presets', { collection, bookmark: bookmarkName, layout: 'tabular' });
	}

	// A saved version of one article, beside the item itself.
	const orchard = articles.find((entry) => entry.title === 'Orchard notes')!.id;
	const version: string = (await api.post('/versions', { name: 'Spring issue', key: 'spring', collection: ARTICLES, item: String(orchard) })).key;

	const bookmark = (await api.post('/presets', { collection: ARTICLES, bookmark: BOOKMARK, icon: 'lightbulb', search: 'lantern', layout: 'tabular' })).id;
	const dashboard = (await api.post('/dashboards', { name: DASHBOARD, icon: 'monitoring' })).id;
	// A bookmark whose name holds the word "dashboard", which the row of the dashboard above only has as a hidden word.
	await api.post('/presets', { collection: REGIONS, bookmark: LONG_BOOKMARK, icon: 'bookmark', layout: 'tabular' });

	const flows = {
		plain: await makeFlow(api, FLOWS.plain, { location: 'item', requireConfirmation: false }),
		confirmed: await makeFlow(api, FLOWS.confirmed, {
			location: 'item',
			requireConfirmation: true,
			confirmationDescription: 'Archive this article?',
			fields: [{ field: 'reason', type: 'string', name: 'Reason', meta: { interface: 'input', required: true, width: 'full' } }],
		}),
		broken: await makeFlow(api, FLOWS.broken, { location: 'item', requireConfirmation: false }),
		list: await makeFlow(api, FLOWS.list, { location: 'collection', requireSelection: false, requireConfirmation: false }),
		// For an item or for the items ticked in the list: on the list it needs a selection, which the palette has not.
		selection: await makeFlow(api, FLOWS.selection, { location: 'both', requireConfirmation: false }),
	};

	const editor = await makeUser(api, 'editor', [`${ARTICLES}.read`]);
	const reader = await makeUser(api, 'reader', [`${NOTES}.read:id,name`]);
	const counter = await makeUser(api, 'counter', [`${NOTES}.read:id`]);
	const linker = await makeUser(api, 'linker', [`${LINKS}.read:id,label,region`]);

	return { ids: Object.fromEntries(articles.map((article) => [article.title, article.id])), flows, bookmark, dashboard, editor, reader, counter, linker, version };
}

/** Errors which the Directus app logs on its own, with or without extensions. */
const NOISE = /favicon|ResizeObserver loop|auth\/refresh/;

/**
 * A signed-in page of its own, for a test which needs another user, another screen or the clipboard, or which expects
 * an error in the console. `quiet(expected)` fails when the page logged an error or threw, as the fixture does for its
 * own page, but lets through the errors which match `expected`: the browser logs every request which is refused. A
 * test calls it at its end and closes the context. `warnings` holds what the page logged as a warning.
 */
export async function signedIn(browser: Browser, options: ContextOptions = {}, user: Credentials = ADMIN) {
	const context = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 1440, height: 900 }, ...options });
	await context.addCookies([{ name: 'license-banner-dismissed', value: 'true', url: BASE_URL }]);

	const response = await context.request.post('/auth/login', { data: { ...user, mode: 'session' } });
	if (!response.ok()) throw new Error(`Could not sign in to the sandbox as ${user.email}: ${response.status()}`);

	const page = await context.newPage();
	const errors: string[] = [];

	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(`console: ${message.text()} ${message.location().url ?? ''}`);
	});

	page.on('pageerror', (error) => errors.push(`page: ${String(error)}`));

	// Warnings are no failure for the fixture. A test which must not cause any reads them here.
	const warnings: string[] = [];

	page.on('console', (message) => {
		if (message.type() === 'warning') warnings.push(message.text());
	});

	const quiet = (expected?: RegExp) =>
		expect(
			errors.filter((error) => !NOISE.test(error) && !expected?.test(error)),
			'errors logged or thrown by the page',
		).toEqual([]);

	return { context, page, quiet, errors, warnings };
}

const TRACK = '/users/me/track/page';

/** Opens a page of the Data Studio and waits until the app has drawn it and the palette is on the page. */
export async function visit(page: Page, path: string) {
	await page.goto(`/admin${path}`);
	await page.locator('#directus-extension-command-palette').waitFor({ state: 'attached' });
	await page.locator('#app .private-view, #app main').first().waitFor();
	// The veil which the app lays over everything while it loads fades out for a moment longer.
	await expect(page.locator('#app .hydrating')).toHaveCount(0);
}

/** The handles on the palette in a page. */
export function palette(page: Page) {
	const panel = page.locator('.command-palette');
	const rows = panel.locator('.cp-row');

	return {
		panel,
		input: panel.locator('.cp-input'),
		rows,
		/** The row with exactly this text. */
		row: (name: string): Locator => panel.getByRole('option', { name, exact: true }),
		active: panel.locator('.cp-row.active'),
		headings: panel.locator('.cp-heading'),
		empty: panel.locator('.cp-empty'),
		back: panel.locator('.cp-back'),
		busy: panel.locator('.cp-busy'),
		status: panel.getByRole('status'),

		/** Presses the key and waits for the panel, with the focus in its input. */
		async open() {
			await page.keyboard.press(KEY);
			await expect(panel.locator('.cp-input')).toBeFocused();
		},

		/** The rows of the group with exactly this heading: for found items, the name of their collection. */
		found: (title: string): Locator =>
			panel
				.locator('[role="group"]')
				.filter({ has: page.locator('.cp-heading').getByText(title, { exact: true }) })
				.locator('.cp-row'),

		/** The headings of the groups which the list has drawn, from the top. */
		groups: () => panel.locator('.cp-heading').allInnerTexts(),

		/** Types into the input, all at once, as a paste does. */
		async type(text: string) {
			await panel.locator('.cp-input').fill(text);
		},
	};
}

/**
 * The requests a page makes to the API from now on, without those for files of the app, and without the one by which
 * the app notes the page a user is on, half a second after every navigation (app/src/router.ts:216-232).
 */
export function requests(page: Page) {
	const seen: string[] = [];

	page.on('request', (request) => {
		const url = new URL(request.url());
		if (!['xhr', 'fetch'].includes(request.resourceType()) || url.pathname.startsWith('/admin/') || url.pathname === TRACK) return;
		seen.push(`${request.method()} ${url.pathname}${decodeURIComponent(url.search)}`);
	});

	return seen;
}
