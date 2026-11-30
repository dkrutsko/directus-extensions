// Browser tests of the Status Grid interface in the sandbox Directus (see ../../../sandbox/README.md): a user who is
// not the administrator. Every other spec is signed in as one who may read and change everything, so only here is a
// link held back for want of a permission, and a field read-only because the user may not change it.
import { expect, openItem, test } from '../../../sandbox/support/fixtures.ts';
import { BASE_URL } from '../../../sandbox/support/sandbox.ts';

// The page of a test, as the fixture's own helper takes it, and the browser it belongs to.
type Page = Parameters<typeof openItem>[0];
type Browser = NonNullable<ReturnType<ReturnType<Page['context']>['browser']>>;

const COLLECTION = 'sandbox_status_grid_users';
const SEEN = 'sandbox_status_grid_seen';
const UNSEEN = 'sandbox_status_grid_unseen';

// The user of these tests, and the policy which says what they may do.
const GUEST = { email: 'status-grid-guest@example.com', password: 'sandbox-guest' };
const POLICY = 'Status Grid guest';

// What the fixture leaves out of the errors of a test's page, for the page of the guest.
const NOISE = /favicon|ResizeObserver loop|auth\/refresh/;

const STATES = [
	{ name: 'ok', label: 'Healthy', color: '#2ECDA7' },
	{ name: 'warn', label: 'Degraded', color: '#FFA439' },
	{ name: 'down', label: 'Down', color: '#E35169' },
];

const grid = (field: string) => ({
	field,
	type: 'json',
	schema: {},
	meta: { interface: 'status-grid', special: ['cast-json'], options: { states: STATES, cellSize: 40, gap: 6 } },
});

const titled = (collection: string) => ({
	collection,
	meta: { icon: 'storage' },
	schema: {},
	fields: [
		{ field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } },
		{ field: 'title', type: 'string', schema: {}, meta: { interface: 'input' } },
	],
});

type Api = Parameters<Parameters<typeof test.beforeAll>[0]>[0]['api'];

/** Removes the user and the policy of an earlier run, so a run can follow one which broke off. */
async function dropGuest(api: Api) {
	const users = await api.get<{ id: string }[]>(`/users?filter[email][_eq]=${encodeURIComponent(GUEST.email)}&fields=id`);
	for (const user of users) await api.delete(`/users/${user.id}`);

	const policies = await api.get<{ id: string }[]>(`/policies?filter[name][_eq]=${encodeURIComponent(POLICY)}&fields=id`);
	for (const policy of policies) await api.delete(`/policies/${policy.id}`);
}

let id: number;
let seen: number;
let unseen: number;

test.beforeAll(async ({ api }) => {
	await dropGuest(api);
	await api.drop(COLLECTION, SEEN, UNSEEN);

	await api.post('/collections', titled(SEEN));
	await api.post('/collections', titled(UNSEEN));
	seen = (await api.post(`/items/${SEEN}`, { title: 'Disk 4, rack B' })).id;
	unseen = (await api.post(`/items/${UNSEEN}`, { title: 'Not for a guest' })).id;

	await api.post('/collections', {
		collection: COLLECTION,
		meta: { icon: 'grid_view' },
		schema: {},
		fields: [
			{ field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } },
			grid('free'),
			grid('held'),
			grid('links'),
		],
	});

	id = (
		await api.post(`/items/${COLLECTION}`, {
			free: { cells: ['ok', 'ok', 'down'] },
			held: { cells: ['ok', 'ok', 'down'] },
			// An item of a collection the guest may read, one of a collection they may not, and an address.
			links: {
				cells: [
					{ use: 'ok', link: { collection: SEEN, id: String(seen) } },
					{ use: 'ok', link: { collection: UNSEEN, id: String(unseen) } },
					{ use: 'ok', link: '/server/ping' },
				],
			},
		})
	).id;

	// The guest may use the Data Studio, read the item with the status grids and the one collection its links lead
	// to, and change a single field.
	const policy = await api.post<{ id: string }>('/policies', { name: POLICY, icon: 'grid_view', app_access: true, admin_access: false });

	await api.post('/permissions', [
		{ policy: policy.id, collection: COLLECTION, action: 'read', fields: ['*'], permissions: {}, validation: {} },
		{ policy: policy.id, collection: COLLECTION, action: 'update', fields: ['free'], permissions: {}, validation: {} },
		{ policy: policy.id, collection: SEEN, action: 'read', fields: ['*'], permissions: {}, validation: {} },
	]);

	await api.post('/users', { ...GUEST, first_name: 'Guest', last_name: 'Status Grid', policies: [{ policy: policy.id }] });
});

test.afterAll(async ({ api }) => {
	await dropGuest(api);
	await api.drop(COLLECTION, SEEN, UNSEEN);
});

/**
 * A page of its own which is signed in as the guest, with the item open. What the page logs or throws is kept in
 * `errors`, as the fixture keeps it for the page of a test: the caller checks it and closes the page.
 */
async function asGuest(browser: Browser) {
	const context = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 1280, height: 720 } });
	await context.addCookies([{ name: 'license-banner-dismissed', value: 'true', url: BASE_URL }]);

	const response = await context.request.post('/auth/login', { data: { ...GUEST, mode: 'session' } });
	if (!response.ok()) throw new Error(`Could not sign in as the guest: ${response.status()}`);

	const page = await context.newPage();
	const errors: string[] = [];

	// Read as the fixture reads them: with the address an error came from, which is where a request that failed
	// is named, and not in its text.
	const keep = (error: string) => {
		if (!NOISE.test(error)) errors.push(error);
	};

	page.on('console', (message) => {
		if (message.type() === 'error') keep(`console: ${message.text()} ${message.location().url ?? ''}`);
	});
	page.on('pageerror', (error) => keep(`page: ${String(error)}`));

	await openItem(page, COLLECTION, id);
	await page.waitForLoadState('networkidle');

	return { page, errors, close: () => context.close() };
}

const field = (page: Page, name: string) => page.locator(`main .field[data-field="${name}"] .status-grid`);
const cell = (page: Page, name: string, index: number) => field(page, name).locator(`.sg-cell[data-index="${index}"]`);
const wheel = (page: Page) => page.getByRole('menu', { name: /: the brush$/ });
const legend = (page: Page, name: string) => field(page, name).locator('.sg-legend li');
const drawerOf = (page: Page) => page.locator('#dialog-outlet .v-drawer');

test('a link to an item is offered to who may read its collection, and to nobody else; an address is offered to everyone', async ({ page, browser }) => {
	// The administrator may read both collections.
	await openItem(page, COLLECTION, id);
	for (const index of [0, 1, 2]) await expect(cell(page, 'links', index), `cell ${index}, administrator`).toHaveClass(/sg-linked/);

	const guest = await asGuest(browser);

	try {
		await expect(cell(guest.page, 'links', 0)).toHaveClass(/sg-linked/);
		await expect(cell(guest.page, 'links', 1)).not.toHaveClass(/sg-linked/);
		await expect(cell(guest.page, 'links', 2)).toHaveClass(/sg-linked/);

		// A screen reader is told of the links which are offered, and of no other.
		await expect(cell(guest.page, 'links', 0)).toHaveAttribute('aria-label', 'Cell 1 of 3: Healthy, link');
		await expect(cell(guest.page, 'links', 1)).toHaveAttribute('aria-label', 'Cell 2 of 3: Healthy');
		await expect(cell(guest.page, 'links', 2)).toHaveAttribute('aria-label', 'Cell 3 of 3: Healthy, link to /server/ping');

		// The cell which is no link says that nothing can be done to it, so the click is made where it is: nothing
		// opens, and nothing is asked of the collection.
		const asked: string[] = [];
		guest.page.on('request', (request) => asked.push(new URL(request.url()).pathname));

		const box = (await cell(guest.page, 'links', 1).boundingBox())!;
		await guest.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
		await expect(drawerOf(guest.page)).toHaveCount(0);
		expect(asked.filter((path) => path.includes(UNSEEN))).toEqual([]);

		await cell(guest.page, 'links', 0).click();
		await expect(drawerOf(guest.page).locator('.field[data-field="title"] input')).toHaveValue('Disk 4, rack B');
		await guest.page.keyboard.press('Escape');
		await expect(drawerOf(guest.page)).toHaveCount(0);

		expect(guest.errors, 'errors logged or thrown by the page of the guest').toEqual([]);
	} finally {
		await guest.close();
	}
});

test('a field which the user may read and not change is a reading, and one they may change takes the brush and is saved', async ({ browser, api }) => {
	const guest = await asGuest(browser);

	try {
		// Read-only by permission, and without links: one picture, which says what it holds.
		const held = field(guest.page, 'held');
		await expect(held.getByRole('img', { name: 'Held: 3 cells. 2 Healthy, 1 Down' })).toBeVisible();
		await expect(held.locator('button.sg-key')).toHaveCount(0);
		await expect(held.locator('.sg-cell[tabindex]')).toHaveCount(0);
		await cell(guest.page, 'held', 0).click({ button: 'right' });
		await expect(wheel(guest.page)).toHaveCount(0);
		await expect(legend(guest.page, 'held')).toHaveText(['Healthy2', 'Degraded0', 'Down1']);

		// Read-only with links: buttons, so the keys reach the links, and nothing to paint with.
		await expect(field(guest.page, 'links').locator('.sg-cell[role="button"]')).toHaveCount(3);
		await expect(field(guest.page, 'links').locator('button.sg-key')).toHaveCount(0);

		// The one field the guest may change.
		await field(guest.page, 'free').locator('button.sg-key', { hasText: 'Degraded' }).click();
		await cell(guest.page, 'free', 1).click();
		await expect(legend(guest.page, 'free')).toHaveText(['Healthy1', 'Degraded1', 'Down1']);
		await guest.page.keyboard.press('ControlOrMeta+s');

		await expect.poll(async () => (await api.get(`/items/${COLLECTION}/${id}`)).free).toEqual({ cells: ['ok', 'warn', 'down'] });
		expect((await api.get(`/items/${COLLECTION}/${id}`)).held).toEqual({ cells: ['ok', 'ok', 'down'] });

		expect(guest.errors, 'errors logged or thrown by the page of the guest').toEqual([]);
	} finally {
		await guest.close();
	}
});
