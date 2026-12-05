// Browser tests of the Status Grid interface in the sandbox Directus (see ../../../sandbox/README.md): the links of
// the cells. What a click follows and when, the drawer of an item, an address in a new tab and one of an app, the
// tooltip, a read-only field, and a link which is refused.
import { expect, openItem, test } from '../../../sandbox/support/fixtures.ts';

// The page of a test, as the fixture's own helper takes it.
type Page = Parameters<typeof openItem>[0];

const COLLECTION = 'sandbox_status_grid_links';
const DISKS = 'sandbox_status_grid_disks';

const STATES = [
	{ name: 'ok', label: 'Healthy', color: '#2ECDA7' },
	{ name: 'warn', label: 'Degraded', color: '#FFA439' },
	{ name: 'down', label: 'Down', color: '#E35169' },
];

const grid = (field: string, options: object, meta: object = {}) => ({
	field,
	type: 'json',
	schema: {},
	meta: { interface: 'status-grid', special: ['cast-json'], options: { states: STATES, cellSize: 40, gap: 6, ...options }, ...meta },
});

let id: number;
let disk: number;

test.beforeAll(async ({ api }) => {
	await api.drop(COLLECTION, DISKS);

	await api.post('/collections', {
		collection: DISKS,
		meta: { icon: 'storage' },
		schema: {},
		fields: [
			{ field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } },
			{ field: 'title', type: 'string', schema: {}, meta: { interface: 'input' } },
		],
	});

	disk = (await api.post(`/items/${DISKS}`, { title: 'Disk 4, rack B' })).id;

	await api.post('/collections', {
		collection: COLLECTION,
		meta: { icon: 'grid_view' },
		schema: {},
		fields: [
			{ field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } },
			grid('links', {}),
			grid('sized', { resize: true }),
			grid('frozen', {}, { readonly: true }),
			grid('script', {}),
			grid('bare', {}),
			grid('system', {}),
		],
	});

	const user = (await api.get('/users/me')).id;

	// Six cells: none, an item, a page of the sandbox itself, an app, an item of a collection which is not there,
	// and an item whose id names none.
	const cells = [
		'ok',
		{ use: 'ok', link: { collection: DISKS, id: String(disk) } },
		{ use: 'ok', link: '/server/ping' },
		{ use: 'ok', link: 'slack://channel?team=T1&id=C1' },
		{ use: 'ok', link: { collection: 'sandbox_status_grid_nowhere', id: '1' } },
		{ use: 'ok', link: { collection: DISKS, id: '+' } },
	];

	id = (
		await api.post(`/items/${COLLECTION}`, {
			links: { cells },
			sized: { cells: [{ use: 'ok', link: 'slack://channel?team=T1&id=C1' }, 'ok'] },
			frozen: { cells },
			script: { cells: [{ use: 'ok', link: 'javascript:alert(1)' }] },
			// The sandbox is served by `http:`, where a browser cannot open the scheme `https:` with nothing after it.
			bare: { cells: [{ use: 'ok', link: 'https:' }] },
			// Items of a system collection: a user by its key, and two whose id is a path to another place.
			system: {
				cells: [
					{ use: 'ok', link: { collection: 'directus_users', id: user } },
					{ use: 'ok', link: { collection: 'directus_users', id: '../server/ping?probe=1' } },
					{ use: 'ok', link: { collection: 'directus_users', id: '%2e%2e/server/ping' } },
				],
			},
		})
	).id;
});

test.afterAll(async ({ api }) => {
	await api.drop(COLLECTION, DISKS);
});

async function open(page: Page) {
	await openItem(page, COLLECTION, id);
	await page.waitForLoadState('networkidle');
}

const field = (page: Page, name: string) => page.locator(`main .field[data-field="${name}"] .status-grid`);
const cell = (page: Page, name: string, index: number) => field(page, name).locator(`.sg-cell[data-index="${index}"]`);
const wheel = (page: Page) => page.getByRole('menu', { name: /: the brush$/ });
const legend = (page: Page, name: string) => field(page, name).locator('.sg-legend li');
const key = (page: Page, name: string, label: string) => field(page, name).locator('button.sg-key', { hasText: label });
const drawerOf = (page: Page) => page.locator('#dialog-outlet .v-drawer');

/** Puts the pointer on a cell, which scrolls its field into view, and says where its middle is. */
async function middle(page: Page, name: string, index: number) {
	const target = cell(page, name, index);
	await target.hover();
	const box = await target.boundingBox();
	if (!box) throw new Error(`cell ${index} of ${name} is not drawn`);
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Keeps what the page asks the browser to open, and opens nothing: an address of an app has nowhere to go in a test. */
async function watch(page: Page) {
	await page.evaluate(() => {
		const opened: unknown[][] = [];
		(window as unknown as { opened: unknown[][] }).opened = opened;
		window.open = (...asked: unknown[]) => {
			opened.push(asked);
			return null;
		};
	});

	return () => page.evaluate(() => (window as unknown as { opened: unknown[][] }).opened);
}

/**
 * Counts the drawers which slide in from here on. The app marks a drawer with a class while it does, and one which
 * is put on the page already open never has it: it is simply there.
 */
async function countSlides(page: Page) {
	await page.evaluate(() => {
		const seen = new WeakSet<Element>();
		const counter = window as unknown as { slides: number };
		counter.slides = 0;

		const look = (node: Node) => {
			if (!(node instanceof Element) || seen.has(node) || !node.classList.contains('dialog-enter-active')) return;
			seen.add(node);
			counter.slides++;
		};

		new MutationObserver((records) => {
			for (const record of records) {
				look(record.target);
				record.addedNodes.forEach(look);
			}
		}).observe(document.getElementById('dialog-outlet')!, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
	});

	return () => page.evaluate(() => (window as unknown as { slides: number }).slides);
}

test('the drawer of an item slides in the first time it opens, as it does every time after', async ({ page }) => {
	await open(page);
	const slides = await countSlides(page);

	for (const time of [1, 2, 3]) {
		await cell(page, 'links', 1).click();
		await expect(drawerOf(page).locator('.field[data-field="title"] input')).toHaveValue('Disk 4, rack B');
		expect(await slides(), `the drawer slid in, time ${time}`).toBe(time);

		await page.keyboard.press('Escape');
		await expect(drawerOf(page)).toHaveCount(0);
	}
});

test('a click without a brush follows the link of a cell: an item opens in a drawer which cannot be edited', async ({ page }) => {
	await open(page);

	await expect(cell(page, 'links', 1)).toHaveClass(/sg-linked/);
	await expect(cell(page, 'links', 1)).toHaveCSS('cursor', 'pointer');
	await cell(page, 'links', 1).click();

	const title = drawerOf(page).locator('.field[data-field="title"] input');
	await expect(title).toHaveValue('Disk 4, rack B');
	await expect(title).toBeDisabled();

	// The drawer is the item's alone: nothing of it is written into the field, and the form has no change to save.
	await page.keyboard.press('Escape');
	await expect(drawerOf(page)).toHaveCount(0);
	await expect(legend(page, 'links')).toHaveText(['Healthy6', 'Degraded0', 'Down0']);
});

test('an address opens in a new tab which has no hold of the form, and one of an app is opened the same way', async ({ page, context }) => {
	await open(page);

	// A page: the browser opens it, beside the form.
	const [tab] = await Promise.all([context.waitForEvent('page'), cell(page, 'links', 2).click()]);
	await tab.waitForLoadState();
	expect(new URL(tab.url()).pathname).toBe('/server/ping');
	expect(await tab.evaluate(() => window.opener)).toBeNull();
	await tab.close();
	await expect(field(page, 'links').locator('.sg-cell')).toHaveCount(6);

	// An app: it is asked for exactly as it was written, in a tab of its own, so the form is never asked whether
	// it may be left.
	const opened = await watch(page);
	await cell(page, 'links', 3).click();
	await cell(page, 'links', 2).click();

	expect(await opened()).toEqual([
		['slack://channel?team=T1&id=C1', '_blank', 'noopener,noreferrer'],
		['/server/ping', '_blank', 'noopener,noreferrer'],
	]);
});

test('with a brush a click paints and follows nothing, and the keys follow a link where the cell has one', async ({ page }) => {
	await open(page);
	const opened = await watch(page);

	await key(page, 'links', 'Down').click();
	await expect(cell(page, 'links', 3)).not.toHaveClass(/sg-linked/);
	await cell(page, 'links', 3).click();
	await expect(legend(page, 'links')).toHaveText(['Healthy5', 'Degraded0', 'Down1']);
	expect(await opened()).toEqual([]);

	// Enter with the brush paints as well.
	await cell(page, 'links', 2).focus();
	await page.keyboard.press('Enter');
	await expect(legend(page, 'links')).toHaveText(['Healthy4', 'Degraded0', 'Down2']);
	expect(await opened()).toEqual([]);

	// The brush is put away: Enter and Space follow the link, and on a cell without one Enter opens the wheel.
	await page.keyboard.press('Escape');
	await page.keyboard.press('Enter');
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press(' ');
	expect((await opened()).map(([address]) => address)).toEqual(['/server/ping', 'slack://channel?team=T1&id=C1']);

	await page.keyboard.press('Home');
	await page.keyboard.press('Enter');
	await expect(wheel(page)).toBeVisible();
	await page.keyboard.press('Escape');

	// The cells which were painted kept their links.
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('Enter');
	expect(await opened()).toHaveLength(3);
});

test('a link which leads nowhere is not offered: a collection which is not there, and an id which names no item', async ({ page }) => {
	await open(page);
	const opened = await watch(page);

	for (const index of [0, 4, 5]) {
		await expect(cell(page, 'links', index), `cell ${index}`).not.toHaveClass(/sg-linked/);
		await cell(page, 'links', index).click();
	}

	await expect(drawerOf(page)).toHaveCount(0);
	expect(await opened()).toEqual([]);

	// A screen reader is told of the links which are offered, and of no other.
	await expect(cell(page, 'links', 1)).toHaveAttribute('aria-label', 'Cell 2 of 6: Healthy, link');
	await expect(cell(page, 'links', 2)).toHaveAttribute('aria-label', 'Cell 3 of 6: Healthy, link to /server/ping');
	await expect(cell(page, 'links', 3)).toHaveAttribute('aria-label', 'Cell 4 of 6: Healthy, link to slack://channel');
	await expect(cell(page, 'links', 4)).toHaveAttribute('aria-label', 'Cell 5 of 6: Healthy');
});

test('an item of a system collection is offered by its key, and never by an id which is a path to another place', async ({ page }) => {
	const asked: string[] = [];
	page.on('request', (request) => asked.push(new URL(request.url()).pathname));

	await open(page);

	await expect(cell(page, 'system', 0)).toHaveClass(/sg-linked/);
	await expect(cell(page, 'system', 1)).not.toHaveClass(/sg-linked/);
	await expect(cell(page, 'system', 2)).not.toHaveClass(/sg-linked/);

	// Such a cell is a cell like any other: a click and Enter open nothing, and nothing is asked of the place its id
	// names. Without a brush Enter opens the wheel there, as on any cell without a link.
	await cell(page, 'system', 1).click();
	await cell(page, 'system', 2).click();
	await cell(page, 'system', 1).focus();
	await page.keyboard.press('Enter');
	await expect(wheel(page)).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(drawerOf(page)).toHaveCount(0);

	// The user opens, in the drawer.
	await cell(page, 'system', 0).click();
	await expect(drawerOf(page).locator('.field[data-field="email"] input')).toHaveValue('admin@example.com');
	await page.keyboard.press('Escape');
	await expect(drawerOf(page)).toHaveCount(0);

	expect(asked.filter((path) => path.includes('/server/ping'))).toEqual([]);
});

test('the tooltip says where an address leads, and nothing of an item', async ({ page }) => {
	await open(page);

	const tip = page.locator('.sg-tip');
	await middle(page, 'links', 0);
	await cell(page, 'links', 2).hover();
	await expect(tip).toHaveText('Healthy · ↗ /server/ping');
	await cell(page, 'links', 3).hover();
	await expect(tip).toHaveText('Healthy · ↗ slack://channel');
	await cell(page, 'links', 1).hover();
	await expect(tip).toHaveText('Healthy');
});

test('a read-only field follows links, by a click and by the keys, and nothing in it can be changed', async ({ page }) => {
	await open(page);
	const opened = await watch(page);

	const frozen = field(page, 'frozen');

	// Its cells are buttons, so the keys reach the links, and the ones without a link say that they do nothing.
	await expect(frozen.getByRole('group', { name: 'Frozen' })).toBeVisible();
	await expect(frozen.locator('.sg-cell[role="button"]')).toHaveCount(6);
	await expect(frozen.locator('.sg-cell[aria-disabled="true"]')).toHaveCount(3);
	await expect(frozen.locator('button.sg-key')).toHaveCount(0);

	await cell(page, 'frozen', 3).click();
	await cell(page, 'frozen', 2).focus();
	await page.keyboard.press('Enter');
	expect((await opened()).map(([address]) => address)).toEqual(['slack://channel?team=T1&id=C1', '/server/ping']);

	await cell(page, 'frozen', 1).click();
	await expect(drawerOf(page).locator('.field[data-field="title"] input')).toHaveValue('Disk 4, rack B');
	await page.keyboard.press('Escape');
	await expect(drawerOf(page)).toHaveCount(0);

	// No wheel, for a right click or for Enter on a cell without a link. The click is made where the cell is: the
	// cell says that nothing can be done to it, and a click which is aimed at such an element waits for it in vain.
	const first = await cell(page, 'frozen', 0).boundingBox();
	await page.mouse.click(first!.x + first!.width / 2, first!.y + first!.height / 2, { button: 'right' });
	await cell(page, 'frozen', 0).focus();
	await page.keyboard.press('Enter');
	await expect(wheel(page)).toHaveCount(0);
});

test('a drag from a cell with a link resizes it and follows nothing; a press which does not move follows', async ({ page }) => {
	await open(page);
	const opened = await watch(page);

	const from = await middle(page, 'sized', 0);
	await page.mouse.down();
	await page.mouse.move(from.x - 30, from.y + 30, { steps: 8 });
	await page.mouse.up();

	await expect(field(page, 'sized').locator('.sg-look')).toHaveCount(1);
	expect(await opened()).toEqual([]);

	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.up();
	expect((await opened()).map(([address]) => address)).toEqual(['slack://channel?team=T1&id=C1']);
});

test('a press which strays within its cell follows no link, and a key which is held down follows it once', async ({ page }) => {
	await open(page);
	const opened = await watch(page);

	// The cells of this field are not resized, so a press which wanders does nothing at all.
	const at = await middle(page, 'links', 3);
	await page.mouse.down();
	await page.mouse.move(at.x + 10, at.y + 4, { steps: 5 });
	await page.mouse.up();
	expect(await opened()).toEqual([]);

	// Held down, a key is told again and again.
	await cell(page, 'links', 3).focus();
	await page.keyboard.down('Enter');
	await page.keyboard.down('Enter');
	await page.keyboard.down('Enter');
	await page.keyboard.up('Enter');
	expect((await opened()).map(([address]) => address)).toEqual(['slack://channel?team=T1&id=C1']);
});

test('over a cell with a link the pointer is the hand, also where a drag would resize the cell', async ({ page }) => {
	await open(page);

	await expect(cell(page, 'sized', 0)).toHaveClass(/sg-sized/);
	await expect(cell(page, 'sized', 0)).toHaveCSS('cursor', 'pointer');
	await expect(cell(page, 'sized', 1)).toHaveCSS('cursor', 'nesw-resize');

	// With a brush a click paints, and the pointer says so: it is the crosshair of the frame.
	await key(page, 'sized', 'Down').click();
	await expect(cell(page, 'sized', 0)).toHaveCSS('cursor', 'crosshair');
});

test('an address which would run a script is refused, and the field says so', async ({ page }) => {
	await open(page);

	await expect(field(page, 'script').locator('.sg-error-detail')).toHaveText('Cell 1: a link cannot be a "javascript:" address.');
});

test('an address which the browser could open on one site and not on another is refused on both, and the field says so', async ({ page }) => {
	await open(page);

	await expect(field(page, 'bare').locator('.sg-error-detail')).toHaveText('Cell 1: "https:" is not an address a link can open.');
	await expect(field(page, 'bare').locator('.sg-cell')).toHaveCount(0);
});
