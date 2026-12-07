// Browser tests of the Status Grid interface in the sandbox Directus (see ../../../sandbox/README.md): a finger, as
// Chromium emulates a touch screen. A finger differs from a mouse in what the browser sends for it: its click arrives
// when it is lifted, at the place where it is lifted, and it has no hover. No device was tried.
import { expect, openItem, test } from '../../../sandbox/support/fixtures.ts';
import { ADMIN, BASE_URL } from '../../../sandbox/support/sandbox.ts';

// The page of a test, as the fixture's own helper takes it, and the browser it belongs to.
type Page = Parameters<typeof openItem>[0];
type Browser = NonNullable<ReturnType<ReturnType<Page['context']>['browser']>>;

const COLLECTION = 'sandbox_status_grid_touch';

// What the fixture leaves out of the errors of a test's page, for the page with the touch screen.
const NOISE = /favicon|ResizeObserver loop|auth\/refresh/;

const STATES = [
	{ name: 'ok', label: 'Healthy', color: '#2ECDA7' },
	{ name: 'warn', label: 'Degraded', color: '#FFA439' },
	{ name: 'down', label: 'Down', color: '#E35169' },
];

const grid = (field: string, options: object = {}) => ({
	field,
	type: 'json',
	schema: {},
	meta: { interface: 'status-grid', special: ['cast-json'], options: { states: STATES, cellSize: 44, gap: 6, ...options } },
});

let id: number;

test.beforeAll(async ({ api }) => {
	await api.drop(COLLECTION);

	await api.post('/collections', {
		collection: COLLECTION,
		meta: { icon: 'grid_view' },
		schema: {},
		fields: [
			{ field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } },
			grid('paint'),
			grid('sizes', { resize: true }),
		],
	});

	id = (
		await api.post(`/items/${COLLECTION}`, {
			paint: { cells: Array.from({ length: 8 }, () => 'ok') },
			sizes: { cells: ['ok', 'ok', 'ok'] },
		})
	).id;
});

test.afterAll(async ({ api }) => {
	await api.drop(COLLECTION);
});

/**
 * A page of its own with a touch screen, with the item open, and a finger on it. What the page logs or throws is kept
 * in `errors`, as the fixture keeps it for the page of a test: the caller checks it and closes the page. The window is
 * wide, so the navigation of the app stands beside the form and not over it.
 */
async function withTouch(browser: Browser) {
	const context = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 1440, height: 900 }, hasTouch: true });
	await context.addCookies([{ name: 'license-banner-dismissed', value: 'true', url: BASE_URL }]);

	const response = await context.request.post('/auth/login', { data: { ...ADMIN, mode: 'session' } });
	if (!response.ok()) throw new Error(`Could not sign in to the sandbox: ${response.status()}`);

	const page = await context.newPage();
	const errors: string[] = [];

	const keep = (error: string) => {
		if (!NOISE.test(error)) errors.push(error);
	};

	page.on('console', (message) => {
		if (message.type() === 'error') keep(`console: ${message.text()} ${message.location().url ?? ''}`);
	});
	page.on('pageerror', (error) => keep(`page: ${String(error)}`));

	await openItem(page, COLLECTION, id);
	await page.waitForLoadState('networkidle');

	// The finger is the browser's own: what it sends for a touch is what the page is told, the click at the end too.
	const session = await context.newCDPSession(page);
	type Point = { x: number; y: number };
	const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) => session.send('Input.dispatchTouchEvent', { type, touchPoints: points });

	const finger = {
		down: (at: Point) => send('touchStart', [at]),
		move: (at: Point) => send('touchMove', [at]),
		up: () => send('touchEnd', []),
		async tap(at: Point) {
			await send('touchStart', [at]);
			await send('touchEnd', []);
		},
	};

	return { page, errors, finger, close: () => context.close() };
}

const field = (page: Page, name: string) => page.locator(`main .field[data-field="${name}"] .status-grid`);
const cell = (page: Page, name: string, index: number) => field(page, name).locator(`.sg-cell[data-index="${index}"]`);
const wheel = (page: Page) => page.getByRole('menu', { name: /: the brush$/ });
const legend = (page: Page, name: string) => field(page, name).locator('.sg-legend li');
const picked = (page: Page, name: string) => field(page, name).locator('.sg-key.sg-picked');

async function middle(target: ReturnType<Page['locator']>) {
	await target.scrollIntoViewIfNeeded();
	const box = await target.boundingBox();
	if (!box) throw new Error('nothing to touch: the element is not drawn');
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('a long press of a finger opens the wheel, and lifting the finger leaves it open: a tap picks, and a tap paints', async ({ browser }) => {
	const touch = await withTouch(browser);
	const { page, finger } = touch;

	try {
		// The wheel opens under the finger, with its middle there. The click of the finger which is lifted lands on
		// that middle, and is not a click on it: the wheel is still there.
		await finger.down(await middle(cell(page, 'paint', 2)));
		await expect(wheel(page)).toBeVisible();
		await finger.up();
		await page.waitForTimeout(500);
		await expect(wheel(page)).toBeVisible();

		await finger.tap(await middle(wheel(page).getByRole('menuitemradio', { name: 'Down' })));
		await expect(wheel(page)).toBeHidden();
		await expect(picked(page, 'paint')).toHaveText('Down0');

		await finger.tap(await middle(cell(page, 'paint', 0)));
		await expect(legend(page, 'paint')).toHaveText(['Healthy7', 'Degraded0', 'Down1']);

		// With a brush a long press opens the wheel as well, and lifting the finger does not put the brush away.
		await finger.down(await middle(cell(page, 'paint', 5)));
		await expect(wheel(page)).toBeVisible();
		await finger.up();
		await page.waitForTimeout(500);
		await expect(wheel(page)).toBeVisible();
		await expect(picked(page, 'paint')).toHaveText('Down1');
		await expect(legend(page, 'paint')).toHaveText(['Healthy7', 'Degraded0', 'Down1']);

		// A tap on the middle is a click of its own, and does put it away.
		await finger.tap(await middle(wheel(page).getByRole('menuitem', { name: 'No brush' })));
		await expect(wheel(page)).toBeHidden();
		await expect(picked(page, 'paint')).toHaveCount(0);

		expect(touch.errors, 'errors logged or thrown by the page with the touch screen').toEqual([]);
	} finally {
		await touch.close();
	}
});

test('a finger shows no tooltip on a cell, and the size while it resizes one', async ({ browser }) => {
	const touch = await withTouch(browser);
	const { page, finger } = touch;

	try {
		const tip = page.locator('.sg-tip');

		// A tap without a brush on a cell without a link opens nothing and shows nothing.
		await finger.tap(await middle(cell(page, 'paint', 1)));
		await page.waitForTimeout(200);
		await expect(tip).toHaveCount(0);
		await expect(wheel(page)).toBeHidden();

		// A drag down and to the left makes the cell smaller, and the tooltip says by how much while it lasts.
		const from = await middle(cell(page, 'sizes', 1));
		await finger.down(from);
		for (let step = 1; step <= 10; step++) await finger.move({ x: from.x - step * 4, y: from.y + step * 4 });

		// The tooltip is the size alone, and the size the cell has. The moves of a finger reach the page a moment after
		// they were sent, so the size is read once it has stopped changing.
		let shown = '';

		await expect(async () => {
			const before = shown;
			shown = (await tip.textContent()) ?? '';
			expect(shown).toMatch(/^\d+%$/);
			expect(shown).toBe(before);
		}).toPass();

		await expect(cell(page, 'sizes', 1)).toHaveAttribute('aria-label', `Cell 2 of 3: Healthy, ${shown}`);
		expect(Number.parseInt(shown, 10)).toBeLessThan(100);

		await finger.up();
		await expect(tip).toHaveCount(0);
		await expect(cell(page, 'sizes', 1)).toHaveAttribute('aria-label', `Cell 2 of 3: Healthy, ${shown}`);

		expect(touch.errors, 'errors logged or thrown by the page with the touch screen').toEqual([]);
	} finally {
		await touch.close();
	}
});

test('a long press of a finger at the bottom of the window, where the wheel opens away from the finger, leaves the wheel open as well', async ({ browser }) => {
	const touch = await withTouch(browser);
	const { page, finger } = touch;

	try {
		// The window ends just under the cells of the second field, so the wheel has no room around the finger and
		// is moved up.
		const box = (await cell(page, 'sizes', 2).boundingBox())!;
		await page.setViewportSize({ width: 1440, height: Math.round(box.y + box.height + 6) });

		const at = await middle(cell(page, 'sizes', 2));
		await finger.down(at);
		await expect(wheel(page)).toBeVisible();

		const disc = (await page.locator('.sg-wheel').boundingBox())!;
		expect(disc.y + disc.height, 'the wheel ends above the finger').toBeLessThan(at.y);

		// The click of the finger which is lifted lands beside the wheel, and is not a click beside it.
		await finger.up();
		await page.waitForTimeout(500);
		await expect(wheel(page)).toBeVisible();

		await finger.tap(await middle(wheel(page).getByRole('menuitemradio', { name: 'Degraded' })));
		await expect(wheel(page)).toBeHidden();
		await expect(picked(page, 'sizes')).toHaveText('Degraded0');

		// A device asks for the menu of the browser by the same long press, where the finger is, which is on the
		// veil here. That is no right click beside the wheel: the wheel stays, and the brush with it.
		await finger.down(at);
		await expect(wheel(page)).toBeVisible();
		await page.locator('.sg-veil').dispatchEvent('contextmenu', { clientX: at.x, clientY: at.y, button: 0, bubbles: true, cancelable: true });
		await expect(wheel(page)).toBeVisible();
		await expect(picked(page, 'sizes')).toHaveText('Degraded0');

		// A tap beside an open wheel still closes it, and picks nothing.
		await finger.up();
		await page.waitForTimeout(500);
		await finger.tap({ x: 20, y: 20 });
		await expect(wheel(page)).toBeHidden();
		await expect(page.locator('.sg-veil')).toHaveCount(0);
		await expect(picked(page, 'sizes')).toHaveText('Degraded0');

		expect(touch.errors, 'errors logged or thrown by the page with the touch screen').toEqual([]);
	} finally {
		await touch.close();
	}
});

test('with a brush a finger which drags paints the cells it crosses, and the cells take the drag from the page only while they have a use for it', async ({
	browser,
}) => {
	const touch = await withTouch(browser);
	const { page, finger } = touch;

	try {
		const taken = (name: string) =>
			field(page, name)
				.locator('.sg-frame')
				.evaluate((frame) => getComputedStyle(frame).touchAction);

		// Without a brush and without sizes to change, a drag over the cells is the page's, which scrolls by it:
		// it paints nothing. Where cells can be resized, the drag is theirs.
		expect(await taken('paint')).toBe('auto');
		expect(await taken('sizes')).toBe('none');

		const from = await middle(cell(page, 'paint', 1));
		const to = await middle(cell(page, 'paint', 5));
		const drag = async () => {
			await finger.down(from);
			for (let step = 1; step <= 12; step++) await finger.move({ x: from.x + ((to.x - from.x) * step) / 12, y: from.y });
			await finger.up();
		};

		await drag();
		await expect(legend(page, 'paint')).toHaveText(['Healthy8', 'Degraded0', 'Down0']);

		// With a brush the drag is the cells': every cell from the first to the last is painted.
		await finger.tap(await middle(field(page, 'paint').locator('button.sg-key', { hasText: 'Down' })));
		await expect(picked(page, 'paint')).toHaveText('Down0');
		expect(await taken('paint')).toBe('none');

		await drag();
		await expect(legend(page, 'paint')).toHaveText(['Healthy3', 'Degraded0', 'Down5']);

		expect(touch.errors, 'errors logged or thrown by the page with the touch screen').toEqual([]);
	} finally {
		await touch.close();
	}
});
