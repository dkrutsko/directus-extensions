// Browser tests of the command palette in the sandbox Directus (see ../../../sandbox/README.md). They cover what the
// unit tests cannot: that the built bundle starts on every page of a real Data Studio, takes its key and nothing else's,
// lists what this user has on this page, finds items through the API, and runs what is chosen.
import { expect, test } from '../../../sandbox/support/fixtures.ts';
import { ARTICLES, AUTHORS, BASE_URL, BOOKMARK, DASHBOARD, FLOWS, HOME, KEY, LINKS, LONG_BOOKMARK, MAC, NOTES, OTHER_KEY, palette, removeAll, requests, seed, signedIn, visit, type Page, type Seeded } from './support.ts';

let project: Seeded;

/** The page of an article. */
const article = (title: string) => `/content/${ARTICLES}/${project.ids[title]}`;

test.beforeAll(async ({ api }) => {
	project = await seed(api);
});

test.afterAll(async ({ api }) => {
	await removeAll(api);
});

//----------------------------------------------------------------------------//
// Opening and closing                                                        //
//----------------------------------------------------------------------------//

test.describe('opening and closing', () => {
	test('the key opens the palette on every page, with the focus in its input, and closes it again', async ({ page }) => {
		const { panel, input } = palette(page);

		for (const path of [`/content/${ARTICLES}`, article('Orchard notes'), '/users', '/files', '/insights', '/settings/data-model', '/command-palette']) {
			await visit(page, path);
			// The page of the module opens the palette by itself.
			if (path !== '/command-palette') await page.keyboard.press(KEY);
			await expect(input, path).toBeFocused();
			await expect(panel).toHaveCount(1);

			await page.keyboard.press(KEY);
			await expect(panel, path).toHaveCount(0);
		}
	});

	test('works although the module bar does not show the module', async ({ page, api }) => {
		// The sandbox leaves the module bar as the app sets it up, where a module of an extension is not shown.
		const bar: { id: string; enabled: boolean }[] | null = (await api.get('/settings')).module_bar;
		expect(bar?.some((part) => part.id === 'command-palette' && part.enabled) ?? false).toBe(false);

		await visit(page, '/users');
		await expect(page.locator('.module-bar a[href$="/admin/command-palette"]')).toHaveCount(0);
		await palette(page).open();
	});

	test('the other modifier is left alone: Control+K on a Mac, the Windows key elsewhere', async ({ page }) => {
		await visit(page, article('Orchard notes'));
		const title = page.locator('main .field[data-field="title"] input');
		await title.click();
		await title.press('End');
		await page.keyboard.press(OTHER_KEY);

		await expect(palette(page).panel).toHaveCount(0);
		// On a Mac, Control+K in a text field deletes to the end of the line: at the end of the line, nothing.
		await expect(title).toHaveValue('Orchard notes');
	});

	test('an editor which has the focus keeps the key, and the palette takes it when nothing has', async ({ page }) => {
		await visit(page, article('Orchard notes'));
		const editor = page.locator('main .field[data-field="body"] .CodeMirror');
		const text = () => editor.evaluate((element) => (element as HTMLElement & { CodeMirror: { getValue(): string } }).CodeMirror.getValue());
		await expect.poll(text).toBe('Plain text.');

		// In the editor: the key is the editor's shortcut for a link.
		await editor.locator('.CodeMirror-code').click();
		await page.keyboard.press(KEY);
		await expect.poll(text).toContain('](url)');
		await expect(palette(page).panel).toHaveCount(0);

		// With nothing focused the app would run the same shortcut: the palette opens instead, and the text stays.
		await visit(page, article('Paper lanterns'));
		await expect.poll(text).toBe('Plain text.');
		await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
		await palette(page).open();
		await page.keyboard.press('Escape');
		expect(await text()).toBe('Plain text.');

		// The same key sent by a script reaches all its listeners in one go, with no time in between for the palette to
		// take the focus: the app's shortcut would still run if the key did not stop at the window.
		await page.evaluate((mac) => {
			const send = (type: string, key: string) => document.body.dispatchEvent(new KeyboardEvent(type, { key, code: key === 'k' ? 'KeyK' : '', metaKey: mac, ctrlKey: !mac, bubbles: true, cancelable: true }));
			send('keydown', mac ? 'Meta' : 'Control');
			send('keydown', 'k');
			send('keyup', 'k');
		}, MAC);

		await expect(palette(page).input).toBeFocused();
		expect(await text()).toBe('Plain text.');
	});

	test('opens from a plain input, leaves its value alone, and gives the focus back on Escape and on a click outside', async ({ page }) => {
		await visit(page, article('Orchard notes'));
		const title = page.locator('main .field[data-field="title"] input');
		const { panel, input } = palette(page);
		await title.click();

		await palette(page).open();
		await page.keyboard.press('Escape');
		await expect(panel).toHaveCount(0);
		await expect(title).toBeFocused();
		await expect(title).toHaveValue('Orchard notes');

		await palette(page).open();
		// The backdrop of the app's dialog, left of the panel.
		await page.mouse.click(40, 450);
		await expect(panel).toHaveCount(0);
		await expect(title).toBeFocused();

		// A click inside the panel which is not on a row closes nothing, and the keys still reach the input.
		await palette(page).open();
		await panel.locator('.cp-foot').click();
		await expect(input).toBeFocused();
	});

	test('starts at the root list with an empty input at every opening', async ({ page }) => {
		const { input, row, back, open } = palette(page);
		await visit(page, '/users');
		await open();
		await input.fill('search quarry art');
		await row('Search Quarry Articles…').click();
		await expect(back).toBeVisible();
		await input.fill('lantern');

		await page.keyboard.press(KEY);
		await expect(input).toHaveCount(0);
		await open();
		await expect(input).toHaveValue('');
		await expect(back).toHaveCount(0);
		await expect(input).toHaveAttribute('placeholder', 'Type a command or search…');
	});

	test('lies above the navigation drawer of a narrow screen', async ({ browser }) => {
		const { context, page, quiet } = await signedIn(browser, { viewport: { width: 390, height: 800 } });

		try {
			await visit(page, `/content/${ARTICLES}`);
			// A browser which was never here starts a narrow window with the navigation drawer open.
			const drawer = page.locator('#dialog-outlet .container.left');
			await expect(drawer).toBeVisible();

			await palette(page).open();
			const { panel } = palette(page);
			const box = (await panel.boundingBox())!;
			expect(box.x).toBe(0);
			expect(box.width).toBe(390);

			// What a finger would hit in the middle of the panel and of its list is the panel.
			for (const y of [box.y + 20, box.y + box.height / 2, box.y + box.height - 10]) {
				expect(await page.evaluate(([x, top]) => document.elementFromPoint(x!, top!)?.closest('.command-palette') !== null, [195, y])).toBe(true);
			}

			// One Escape closes the palette, and not the drawer under it.
			await page.keyboard.press('Escape');
			await expect(panel).toHaveCount(0);
			await expect(drawer).toBeVisible();

			// The page of the module opens the palette before the app has drawn its drawers: Escape is still the palette's.
			await visit(page, '/command-palette');
			await expect(palette(page).input).toBeFocused();
			await expect(page.locator('#dialog-outlet .container.left')).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(panel).toHaveCount(0);
			await expect(page.locator('#dialog-outlet .container.left')).toBeVisible();

			await quiet();
		} finally {
			await context.close();
		}
	});

	test('one palette and one listener after signing out and in again without a reload', async ({ page }) => {
		const { panel, input, row, open } = palette(page);
		// The app notes the page a user is on half a second after they arrive. Signing out before that, by any means,
		// leaves it with a refused request, so the test waits for it.
		const noted = page.waitForResponse((response) => response.url().endsWith('/users/me/track/page'));
		await visit(page, '/users');
		await noted;
		await page.evaluate(() => ((window as unknown as { sameLoad: boolean }).sameLoad = true));

		await open();
		await input.fill('log out');
		await row('Sign Out').click();
		await page.waitForURL(/\/admin\/login/);

		// Nobody is signed in: the key does nothing, and is the page's and the browser's as on any other site.
		await page.locator('input[type="email"]').waitFor();
		await page.evaluate(() => document.body.addEventListener('keydown', (event) => event.key.toLowerCase() === 'k' && ((window as unknown as { untouched: boolean }).untouched = !event.defaultPrevented)));
		await page.keyboard.press(KEY);
		await page.waitForTimeout(200);
		await expect(panel).toHaveCount(0);
		expect(await page.evaluate(() => (window as unknown as { untouched?: boolean }).untouched)).toBe(true);

		await page.locator('input[type="email"]').fill('admin@example.com');
		await page.locator('input[type="password"]').fill('sandbox');
		await page.locator('button[type="submit"]').click();
		await page.locator('#app .private-view').first().waitFor();
		expect(await page.evaluate(() => (window as unknown as { sameLoad?: boolean }).sameLoad)).toBe(true);

		// Two listeners would open and close it in one press.
		await open();
		await expect(panel).toHaveCount(1);
		await expect(page.locator('#directus-extension-command-palette')).toHaveCount(1);
		await page.keyboard.press(KEY);
		await expect(panel).toHaveCount(0);
	});
});

//----------------------------------------------------------------------------//
// The root list                                                              //
//----------------------------------------------------------------------------//

test.describe('the root list', () => {
	test('asks the API for nothing when it opens, and once per pause in typing for the items of the collection in view', async ({ page }) => {
		const { input, rows, row, found, groups, open } = palette(page);
		await visit(page, `/content/${ARTICLES}`);
		await page.waitForLoadState('networkidle');
		const seen = requests(page);

		await open();
		await expect(rows.first()).toBeVisible();
		await page.waitForTimeout(600);
		expect(seen).toEqual([]);

		// One character filters the commands and asks for nothing.
		await input.pressSequentially('l');
		await page.waitForTimeout(600);
		expect(seen).toEqual([]);

		// Three more keys in one go: one request for all of them, with the app's full-text search, for five items.
		await input.pressSequentially('ant', { delay: 30 });
		await expect(found('Quarry Articles').first()).toBeVisible();
		await page.waitForTimeout(600);
		expect(seen).toHaveLength(1);
		expect(seen[0]).toContain(`GET /items/${ARTICLES}?`);
		expect(seen[0]).toContain('search=lant');
		expect(seen[0]).toContain('limit=5');
		expect(seen[0]).toContain('fields[]=id&fields[]=title');
		expect(seen[0]).not.toContain('summary');

		// The items come after every group of commands, drawn through the display template of the collection.
		await expect(row(`Quarry Articles: ${BOOKMARK}`)).toBeVisible();
		await expect(found('Quarry Articles')).toHaveText(['Paper lanterns', 'Harbour lanterns', 'Lantern walk']);
		expect(await groups()).toEqual(expect.arrayContaining(['Bookmarks', 'Quarry Articles']));
		expect((await groups()).at(-1)).toBe('Quarry Articles');
	});

	test('has the context of the page first, then the recent commands, then the other groups', async ({ page }) => {
		const { headings, rows, row, input, active, open } = palette(page);
		await visit(page, '/users');
		await page.evaluate(() => localStorage.clear());

		// Choose a command, so that there is a recent one.
		await open();
		await input.fill('file lib');
		await row('File Library').click();
		await page.waitForURL(/\/admin\/files/);

		await visit(page, article('Orchard notes'));
		await open();
		await expect(headings.first()).toHaveText('Context');
		await expect(rows.first()).toHaveClass(/active/);
		await expect(rows.first()).toHaveText('Copy API URL');

		// The groups in their order, found by walking down group by group.
		const group = () => active.evaluate((element) => document.getElementById(element.parentElement!.getAttribute('aria-labelledby')!)!.textContent!);
		const seen = [await group()];

		for (let step = 0; step < 12 && seen.at(-1) !== 'Account'; step++) {
			await page.keyboard.press('Alt+ArrowDown');
			seen.push(await group());
		}

		expect(seen).toEqual(['Context', 'Recent', 'Collections', 'Bookmarks', 'Users', 'Files', 'Insights', 'Settings', 'Account']);
	});

	test('is a short menu while nothing is typed: the rows which go somewhere, and no row which searches, creates or configures', async ({ page }) => {
		const { panel, input, rows, open } = palette(page);
		await visit(page, '/users');
		await page.evaluate(() => localStorage.clear());
		await open();

		const names = async () => {
			const all = new Set<string>();

			// The list draws the rows near its visible part: scroll through it to read them all.
			for (let top = 0; top < 4000; top += 200) {
				await panel.locator('.cp-list').evaluate((element, to) => (element.scrollTop = to), top);
				await page.waitForTimeout(30);
				for (const name of await rows.allInnerTexts()) all.add(name.trim());
			}

			return [...all];
		};

		const listed = await names();
		expect(listed).toEqual(
			expect.arrayContaining(['Quarry Articles', 'Quarry Authors', 'Quarry Home', `Quarry Articles: ${BOOKMARK}`, 'File Library', 'Insights', DASHBOARD, 'Data Model', 'Access Policies', 'My Profile', 'Switch to dark theme', 'Sign Out']),
		);
		expect(listed.filter((name) => /^(Search|Create|Configure|Upload) /.test(name))).toEqual([]);
		// The page in view is not offered.
		expect(listed).not.toContain('User Directory');

		// Typing finds the others. A singleton is opened and configured, never searched or created.
		await input.fill('quarry art');
		await expect(rows).toHaveText(['Quarry Articles', 'Search Quarry Articles…', 'Create Quarry Article', 'Configure Quarry Articles', `Quarry Articles: ${BOOKMARK}`]);
		await input.fill('create item quarry au');
		await expect(rows.first()).toHaveText('Create item in Quarry Authors');
		await input.fill('quarry home');
		await expect(rows).toHaveText(['Quarry Home', 'Configure Quarry Home']);
	});

	test('names the pages of Settings as the app does, and opens them', async ({ page }) => {
		const { input, rows, row, open } = palette(page);
		await visit(page, '/users');

		// The names as the navigation of Settings shows them, read from the app.
		const names = await page.evaluate(() => {
			const translate = (document.getElementById('app') as unknown as { __vue_app__: { config: { globalProperties: { $t(key: string): string } } } }).__vue_app__.config.globalProperties.$t;
			return ['settings_data_model', 'settings_flows', 'settings_roles', 'settings_permissions', 'settings_project', 'settings_appearance', 'settings_presets', 'settings_translations', 'marketplace', 'extensions'].map((key) => translate(key));
		});

		expect(names).toContain('Access Policies');
		await open();

		for (const name of names) {
			await input.fill(name);
			await expect(row(name), name).toBeVisible();
		}

		// The sandbox runs without websockets, so the app has no System Logs page, and neither has the palette.
		await input.fill('system logs');
		await expect(row('System Logs')).toHaveCount(0);

		await input.fill('access pol');
		await row('Access Policies').click();
		await page.waitForURL(/\/admin\/settings\/policies/);
	});

	test('ranks while typing: the best group first, its first row highlighted, hidden words found', async ({ page }) => {
		const { input, rows, headings, active, row, empty, open } = palette(page);
		await visit(page, '/users');
		await open();

		await input.fill('quarry au');
		await expect(headings.first()).toHaveText('Collections');
		await expect(rows.first()).toHaveText('Quarry Authors');
		await expect(active).toHaveText('Quarry Authors');
		await expect(headings.filter({ hasText: 'Recent' })).toHaveCount(0);

		await input.fill('log out');
		await expect(row('Sign Out')).toBeVisible();
		await input.fill('appearance');
		await expect(row('Switch to dark theme')).toBeVisible();

		// Two letters the wrong way round still find it.
		await input.fill('sing out');
		await expect(row('Sign Out')).toBeVisible();

		// The first letters of each word are enough, and a hidden word goes with words of the name.
		await input.fill('con qua au');
		await expect(rows).toHaveText(['Configure Quarry Authors']);
		await input.fill('new quarry art');
		await expect(active).toHaveText('Create Quarry Article');

		// A row whose name holds the words comes before the rows which need a hidden word for them: a bookmark with five
		// more words in its name before the dashboard, which is found by its hidden "dashboard" and would score more.
		await input.fill('quarry dashboard');
		await expect(rows).toHaveText([`Quarry Regions: ${LONG_BOOKMARK}`, DASHBOARD]);
		await input.fill('data model');
		await expect(rows.first()).toHaveText('Data Model');
		await expect(rows.nth(1)).toHaveText(/^Configure /);

		// Letters which no name holds.
		await input.fill('zqzqzq');
		await expect(rows).toHaveCount(0);
		await expect(empty).toHaveText('Nothing matches');
	});

	test('says that nothing matches only once the search of the collection in view has answered', async ({ page }) => {
		const { input, empty, busy, rows, open } = palette(page);
		await visit(page, `/content/${ARTICLES}`);

		// Hold the answer back, to look at the palette while it waits.
		let release = () => {};
		const held = new Promise<void>((resolve) => (release = resolve));

		await page.route(new RegExp(`/items/${ARTICLES}\\?.*search=zqzqzq`), async (route) => {
			await held;
			await route.continue();
		});

		await open();
		await input.fill('zqzqzq');
		await expect(rows).toHaveCount(0);
		await expect(empty).toHaveText('Searching…');
		await expect(busy).toBeVisible();
		await page.waitForTimeout(500);
		await expect(empty).toHaveText('Searching…');

		release();
		await expect(empty).toHaveText('Nothing matches');
		await expect(busy).toHaveCount(0);
	});

	test('offers a bookmark by its collection and its name, finds it typed as it is drawn, opens it, and leaves out the one in view', async ({ page }) => {
		const { input, row, rows, active, open } = palette(page);
		const name = `Quarry Articles: ${BOOKMARK}`;
		await visit(page, '/users');
		await open();
		await input.fill(BOOKMARK);
		await expect(row(name)).toBeVisible();

		// A row is found by its name as it is drawn, with its signs: the colon of a bookmark, the ellipsis of a search.
		for (const typed of [name, name.toLowerCase(), 'quarry articles:', 'Search Quarry Articles…']) {
			await input.fill(typed);
			await expect(active, typed).toHaveText(typed === name.toLowerCase() ? name : typed === 'quarry articles:' ? 'Quarry Articles' : typed);
		}

		// Nothing but signs is nothing typed: the list is the menu it opens with.
		await input.fill('…');
		await expect(rows.first()).not.toHaveText(/^Search /);
		await expect(palette(page).headings.first()).toHaveText(/Recent|Collections/);

		await input.fill(name);
		await expect(active).toHaveText(name);
		await page.keyboard.press('Enter');

		await page.waitForURL(new RegExp(`/admin/content/${ARTICLES}\\?bookmark=${project.bookmark}$`));
		await expect(page.locator('.header-bar .title h1')).toHaveText(BOOKMARK);

		await open();
		await input.fill('quarry articles');
		// The collection without the bookmark is another page, and is offered.
		await expect(row('Quarry Articles')).toBeVisible();
		await expect(row(name)).toHaveCount(0);
	});

	test('does not offer the collection whose list is in view', async ({ page }) => {
		const { input, row, rows, open } = palette(page);
		await visit(page, `/content/${ARTICLES}`);
		await open();
		// Everything which fits the collection's name, without the row which would open the page in view.
		await input.fill('quarry art');
		await expect(rows).toHaveText(['Search Quarry Articles…', 'Create Quarry Article', 'Configure Quarry Articles', `Quarry Articles: ${BOOKMARK}`]);
		// Another collection has its row.
		await input.fill('quarry au');
		await expect(row('Quarry Authors')).toBeVisible();
	});

	test('draws only the rows near the visible part of the list', async ({ page }) => {
		const { panel, rows, input, active, open } = palette(page);
		await visit(page, '/users');
		await open();

		// Every row which holds an "a": more than the window shows.
		await input.fill('a');
		const all = Number(await rows.first().getAttribute('aria-setsize'));
		expect(all).toBeGreaterThan(30);
		const drawn = await rows.count();
		expect(drawn).toBeLessThan(all);
		expect(drawn).toBeLessThanOrEqual(24);

		// Up from the first row is the last one: it is drawn, highlighted and in view, and the first one is gone.
		await page.keyboard.press('ArrowUp');
		await expect(active).toHaveAttribute('aria-posinset', String(all));
		await expect(active).toBeInViewport({ ratio: 1 });
		await expect(panel.locator('.cp-row[aria-posinset="1"]')).toHaveCount(0);
		expect(await rows.count()).toBeLessThanOrEqual(24);
	});
});

//----------------------------------------------------------------------------//
// A user with few rights                                                     //
//----------------------------------------------------------------------------//

test('a user who may read one collection has its rows and their own account, and nothing else', async ({ browser }) => {
	const { context, page, quiet } = await signedIn(browser, {}, project.editor);

	try {
		const { input, rows, row, headings, empty, open } = palette(page);
		await visit(page, article('Orchard notes'));
		await open();

		await expect(headings).toHaveText(['Context', 'Collections', 'Bookmarks', 'Users', 'Account']);
		// The app lets every user read their own user, which is what the Users module needs.
		await expect(rows).toHaveText(['Copy API URL', 'Copy link to this item', 'Copy ID', 'Quarry Articles', `Quarry Articles: ${BOOKMARK}`, 'User Directory', 'My Profile', 'Sign Out']);

		// Typing finds the search of the collection, and nothing which creates, configures or changes the theme.
		await input.fill('quarry art');
		await expect(rows).toHaveText(['Quarry Articles', 'Search Quarry Articles…', `Quarry Articles: ${BOOKMARK}`]);

		for (const hidden of ['create', 'configure', 'data model', 'dark', 'upload', 'insights', 'ping']) {
			await input.fill(hidden);
			await expect(empty, hidden).toHaveText('Nothing matches');
			await expect(rows, hidden).toHaveCount(0);
		}

		// Items are found with this user's own rights.
		await input.fill('search quarry');
		await row('Search Quarry Articles…').click();
		await input.fill('lantern');
		await expect(rows).toHaveText(['Paper lanterns', 'Harbour lanterns', 'Lantern walk']);

		await quiet();
	} finally {
		await context.close();
	}
});

test('a search asks only for the fields the user may read, and draws the rest of the display template as missing', async ({ browser }) => {
	const { context, page, quiet } = await signedIn(browser, {}, project.reader);

	try {
		const { input, rows, row, headings, panel, open } = palette(page);
		await visit(page, `/content/${NOTES}`);
		const seen = requests(page);

		// The items of the collection in view. The template is "{{name}} ({{secret}})", and `secret` is not this user's to read.
		await open();
		await input.fill('gamma');
		await expect(headings.last()).toHaveText('Quarry Notes');
		await expect(rows.filter({ hasText: 'Gamma' })).toHaveCount(2);
		await expect(rows.filter({ hasText: 'Gamma ridge' })).toHaveText(/^Gamma ridge \(.*\)$/);
		await expect(panel).not.toContainText('north face');
		await expect(panel.locator('.cp-note')).toHaveCount(0);

		// The search of the collection, and what it opens.
		await input.fill('search quarry notes');
		await row('Search Quarry Notes…').click();
		await input.fill('pass');
		await expect(rows).toHaveCount(1);
		await expect(rows.first()).toContainText('Gamma pass');
		await expect(panel.locator('.cp-note')).toHaveCount(0);

		const asked = seen.filter((request) => request.includes(`/items/${NOTES}?`));
		expect(asked).toHaveLength(2);
		for (const request of asked) {
			expect(request).toContain('fields[]=id&fields[]=name');
			expect(request).not.toContain('secret');
		}

		// Nothing was refused: the console is clean. (The item is not opened here: the app's own item page asks for
		// every field of the template for its title, and is refused that for this user.)
		await quiet();
	} finally {
		await context.close();
	}
});

test('a part of the display template which the user cannot read through is drawn as missing, without a warning', async ({ browser }) => {
	// The template is "{{label}} / {{region}}". `region` points to another collection and is drawn by the stock display
	// of related values. This user may read the field, but nothing of the collection it points to.
	const { context, page, quiet, warnings } = await signedIn(browser, {}, project.linker);

	try {
		const { input, rows, row, headings, panel, open } = palette(page);
		await visit(page, `/content/${LINKS}`);
		const seen = requests(page);
		warnings.length = 0;

		// The items of the collection in view: the part is the app's mark for a missing value, never the key of the region.
		await open();
		await input.fill('gamma');
		await expect(headings.last()).toHaveText('Quarry Links');
		await expect(rows.filter({ hasText: 'Gamma link' })).toHaveText('Gamma link / --');

		// The search of the collection.
		await input.fill('search quarry links');
		await row('Search Quarry Links…').click();
		await input.fill('delta');
		await expect(rows).toHaveText(['Delta link / --']);
		await expect(panel.locator('.cp-note')).toHaveCount(0);

		// Only what this user may read was asked for, and the field which leads nowhere for them was not.
		const asked = seen.filter((request) => request.includes(`/items/${LINKS}?`));
		expect(asked).toHaveLength(2);
		for (const request of asked) {
			expect(request).toContain('fields[]=id&fields[]=label');
			expect(request).not.toContain('region');
		}

		// The stock display was handed nothing it complains about: no warning, and no error.
		expect(warnings).toEqual([]);
		await quiet();
	} finally {
		await context.close();
	}
});

test('an administrator sees the same part drawn by its display', async ({ page }) => {
	const { input, rows, open } = palette(page);
	await visit(page, `/content/${LINKS}`);
	await open();
	await input.fill('gamma');
	await expect(rows.filter({ hasText: 'Gamma link' })).toHaveText('Gamma link / Northfell NF');
});

test('an item is its key when the user may read no field of the display template', async ({ browser }) => {
	const { context, page, quiet } = await signedIn(browser, {}, project.counter);

	try {
		const { input, rows, row, open } = palette(page);
		await visit(page, '/users');
		const seen = requests(page);

		await open();
		await input.fill('search quarry notes');
		await row('Search Quarry Notes…').click();
		// All this user can search by is the key.
		await input.fill('1');
		await expect(rows.first()).toHaveText(/^\d+$/);

		const asked = seen.filter((request) => request.includes(`/items/${NOTES}?`));
		expect(asked).toHaveLength(1);
		expect(asked[0]).toContain('fields[]=id&limit=20');
		await quiet();
	} finally {
		await context.close();
	}
});

//----------------------------------------------------------------------------//
// The keyboard                                                               //
//----------------------------------------------------------------------------//

test.describe('the keyboard', () => {
	test('up and down go through all rows and wrap around, and Alt goes group by group', async ({ page }) => {
		const { panel, input, rows, row, active, busy, open } = palette(page);
		// On the page of an article. Two collections, a bookmark and a dashboard of the spec's own fit "quarry a".
		await visit(page, article('Orchard notes'));
		await open();
		await input.fill('quarry a');
		await expect(row('Quarry Articles')).toBeVisible();
		await expect(busy).toHaveCount(0);

		// A list of three groups which is short enough to be drawn whole.
		const names = await rows.allInnerTexts();
		const sizes = await panel.locator('[role="group"]').evaluateAll((groups) => groups.map((group) => group.querySelectorAll('.cp-row').length));
		await expect(rows.first()).toHaveAttribute('aria-setsize', String(names.length));
		expect(sizes.length).toBeGreaterThanOrEqual(3);
		expect(sizes.reduce((sum, size) => sum + size)).toBe(names.length);
		const at = (place: number) => expect(active).toHaveAttribute('aria-posinset', String(place));

		await expect(active).toHaveText(names[0]!);
		await page.keyboard.press('ArrowDown');
		await expect(active).toHaveText(names[1]!);
		await page.keyboard.press('ArrowUp');
		await page.keyboard.press('ArrowUp');
		await at(names.length);
		await expect(active).toHaveText(names.at(-1)!);
		await page.keyboard.press('ArrowDown');
		await at(1);

		// With Alt: the first row of the next group, and of the one before, around the ends too.
		await page.keyboard.press('Alt+ArrowDown');
		await at(sizes[0]! + 1);
		await expect(active).toHaveText(names[sizes[0]!]!);
		await page.keyboard.press('Alt+ArrowDown');
		await at(sizes[0]! + sizes[1]! + 1);
		await page.keyboard.press('Alt+ArrowUp');
		await at(sizes[0]! + 1);
		await page.keyboard.press('Alt+ArrowUp');
		await at(1);
		await page.keyboard.press('Alt+ArrowUp');
		await at(names.length - sizes.at(-1)! + 1);
		await page.keyboard.press('Alt+ArrowDown');
		await at(1);

		// The input says which row is highlighted.
		await expect(input).toHaveAttribute('aria-activedescendant', (await active.getAttribute('id'))!);
		await expect(active).toHaveAttribute('aria-selected', 'true');
	});

	test('hovering highlights a row, and the pointer leaving the list keeps it', async ({ page }) => {
		const { panel, rows, active, open } = palette(page);
		await visit(page, '/users');
		await open();
		const third = rows.nth(2);
		const name = await third.innerText();

		await third.hover();
		await expect(active).toHaveText(name);
		await panel.locator('.cp-foot').hover();
		await page.mouse.move(20, 20);
		await expect(active).toHaveText(name);
	});

	test('the highlight stays on its row when found items arrive, and Enter runs that row', async ({ page }) => {
		const { input, rows, active, headings, open } = palette(page);
		await visit(page, `/content/${ARTICLES}`);

		let release = () => {};
		const held = new Promise<void>((resolve) => (release = resolve));

		await page.route(new RegExp(`/items/${ARTICLES}\\?.*search=quarry(\\+|%20)home`), async (route) => {
			await held;
			await route.continue();
		});

		// Two commands fit, and one article will. The highlight is moved to the second command before the article comes.
		await open();
		await input.fill('quarry home');
		await expect(rows).toHaveText(['Quarry Home', 'Configure Quarry Home']);
		await page.keyboard.press('ArrowDown');
		await expect(active).toHaveText('Configure Quarry Home');

		release();
		await expect(headings).toHaveText(['Collections', 'Quarry Articles']);
		await expect(rows).toHaveText(['Quarry Home', 'Configure Quarry Home', 'Quarry homestead']);
		await expect(active).toHaveText('Configure Quarry Home');

		await page.keyboard.press('Enter');
		await page.waitForURL(new RegExp(`/admin/settings/data-model/${HOME}$`));
	});

	test('found items take the highlight when no command had it', async ({ page }) => {
		const { input, rows, active, open } = palette(page);
		await visit(page, `/content/${ARTICLES}`);
		await open();
		// A word of an article which no command can fit, the spec's own or anyone else's.
		await input.fill('quarrystone');
		await expect(rows).toHaveText(['Quarrystone ledger']);
		await expect(active).toHaveText('Quarrystone ledger');
		await page.keyboard.press('Enter');
		await page.waitForURL(new RegExp(`/admin/content/${ARTICLES}/${project.ids['Quarrystone ledger']}$`));
	});

	test('the Enter which ends the composition of an input method runs nothing', async ({ page }) => {
		const { panel, input, active, open } = palette(page);
		await visit(page, '/users');
		await open();
		await input.fill('quarry authors');
		await expect(active).toHaveText('Quarry Authors');

		// What a browser sends for the Enter which accepts a composed character.
		await input.evaluate((element) => {
			element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
			element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, isComposing: true, bubbles: true, cancelable: true }));
			element.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '図書' }));
			// Safari sends the Enter after the composition has ended, not marked as a part of it.
			element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
		});

		await page.waitForTimeout(300);
		await expect(panel).toBeVisible();
		expect(page.url()).toContain('/admin/users');

		// A plain Enter runs the row.
		await page.keyboard.press('Enter');
		await page.waitForURL(new RegExp(`/admin/content/${AUTHORS}$`));
		await expect(panel).toHaveCount(0);
	});

	test('Tab stays inside the panel', async ({ page }) => {
		const { panel, input, row, open } = palette(page);
		await visit(page, '/users');
		await open();
		await input.fill('search quarry art');
		await row('Search Quarry Articles…').click();

		// In the search of a collection the panel has two stops: the button which goes back, and the input.
		for (let press = 0; press < 6; press++) {
			await page.keyboard.press(press % 3 === 2 ? 'Shift+Tab' : 'Tab');
			expect(await page.evaluate(() => document.activeElement?.closest('.command-palette') !== null), `press ${press + 1}`).toBe(true);
		}

		await expect(panel).toBeVisible();
	});

	test('a row which goes somewhere opens in a new tab with the modifier and Enter, or the modifier and a click', async ({ page, context }) => {
		const { panel, input, row, active, open } = palette(page);
		await visit(page, '/users');
		await open();
		await input.fill('quarry authors');
		await expect(active).toHaveText('Quarry Authors');

		const [byKey] = await Promise.all([context.waitForEvent('page'), page.keyboard.press('ControlOrMeta+Enter')]);
		await byKey.waitForURL(new RegExp(`/admin/content/${AUTHORS}$`));
		await byKey.close();
		// This tab stays where it was, and the palette is closed.
		expect(page.url()).toContain('/admin/users');
		await expect(panel).toHaveCount(0);

		await open();
		await input.fill('quarry home');
		const [byClick] = await Promise.all([context.waitForEvent('page'), row('Quarry Home').click({ modifiers: ['ControlOrMeta'] })]);
		await byClick.waitForURL(new RegExp(`/admin/content/${HOME}$`));
		await byClick.close();
		expect(page.url()).toContain('/admin/users');
	});
});

//----------------------------------------------------------------------------//
// The search of one collection                                               //
//----------------------------------------------------------------------------//

test.describe('the search of a collection', () => {
	test('searches that collection alone, twenty items at most, and opens what is chosen', async ({ page }) => {
		const { panel, input, rows, row, back, headings, empty, status, open } = palette(page);
		await visit(page, '/users');
		await page.evaluate(() => localStorage.clear());
		await open();
		await input.fill('search quarry art');
		await expect(row('Search Quarry Articles…')).toHaveClass(/active/);
		await page.keyboard.press('Enter');

		await expect(input).toHaveValue('');
		await expect(input).toHaveAttribute('placeholder', 'Search Quarry Articles…');
		await expect(back).toHaveAccessibleName('Back');
		await expect(empty).toHaveText('Type to search Quarry Articles');
		await expect(status).toHaveText('Search Quarry Articles');
		await expect(panel.locator('.cp-foot')).toContainText('Back');

		const seen = requests(page);
		await input.pressSequentially('tide', { delay: 30 });
		await expect(rows.first()).toHaveText('Tide table 1');
		await expect(rows.first()).toHaveClass(/active/);
		await expect(rows.first()).toHaveAttribute('aria-setsize', '20');
		await expect(headings).toHaveText(['Quarry Articles']);
		// A screen reader is told the number once typing has stopped.
		await expect(status).toHaveText('20 results');

		expect(seen).toHaveLength(1);
		expect(seen[0]).toContain(`GET /items/${ARTICLES}?`);
		expect(seen[0]).toContain('search=tide');
		expect(seen[0]).toContain('limit=20');

		// The commands are not searched here.
		await input.fill('sign out');
		await expect(empty).toHaveText('Nothing found');

		await input.fill('orchard');
		await expect(rows).toHaveText(['Orchard notes']);
		await page.keyboard.press('Enter');
		await page.waitForURL(new RegExp(`/admin/content/${ARTICLES}/${project.ids['Orchard notes']}$`));
		await expect(panel).toHaveCount(0);
	});

	test('goes back with its button, with Backspace in the empty input, and with Escape, which closes at the root', async ({ page }) => {
		const { panel, input, row, back, open } = palette(page);
		await visit(page, '/users');
		await open();

		const enter = async () => {
			await input.fill('search quarry art');
			await row('Search Quarry Articles…').click();
			await expect(back).toBeVisible();
			await expect(input).toBeFocused();
		};

		await enter();
		await back.click();
		await expect(back).toHaveCount(0);
		await expect(input).toBeFocused();
		await expect(input).toHaveAttribute('placeholder', 'Type a command or search…');

		// Backspace takes a letter first, and goes back once nothing is left.
		await enter();
		await input.fill('t');
		await page.keyboard.press('Backspace');
		await expect(back).toBeVisible();
		await page.keyboard.press('Backspace');
		await expect(back).toHaveCount(0);

		await enter();
		await page.keyboard.press('Escape');
		await expect(back).toHaveCount(0);
		await expect(panel).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(panel).toHaveCount(0);
	});

	test('lists the items opened from it before, in one request, and not the item in view', async ({ page }) => {
		const { input, rows, row, headings, empty, open } = palette(page);
		await visit(page, '/users');
		await page.evaluate(() => localStorage.clear());

		const search = async () => {
			await open();
			await input.fill('search quarry art');
			await row('Search Quarry Articles…').click();
		};

		// Open two items from the search.
		for (const [typed, title] of [
			['slate', 'Slate roofs'],
			['quiet', 'Quiet mornings'],
		] as const) {
			await search();
			await input.fill(typed);
			await row(title).click();
			await page.waitForURL(new RegExp(`/${project.ids[title]}$`));
		}

		// From another page both are listed, the newest first, fetched in one request by their keys.
		await visit(page, '/files');
		const seen = requests(page);
		await search();
		await expect(headings).toHaveText(['Recent']);
		await expect(rows).toHaveText(['Quiet mornings', 'Slate roofs']);
		expect(seen.filter((request) => request.includes(`/items/${ARTICLES}`))).toHaveLength(1);
		expect(seen.join('\n')).toContain('filter[id][_in]');

		// On the page of one of them, that one is left out.
		await visit(page, article('Quiet mornings'));
		await search();
		await expect(rows).toHaveText(['Slate roofs']);

		// One which was deleted is gone from the list, and nothing is said about it.
		await page.evaluate(
			([collection]) => {
				const key = Object.keys(localStorage).find((name) => name.includes(':recent-items:'))!;
				localStorage.setItem(key, JSON.stringify([{ collection, key: '987654' }]));
			},
			[ARTICLES],
		);

		await visit(page, '/files');
		await search();
		await expect(empty).toHaveText('Type to search Quarry Articles');
		await expect(rows).toHaveCount(0);
	});

	test('searches users and files, and names an item without a display template by its key', async ({ page }) => {
		const { input, rows, row, open } = palette(page);
		await visit(page, `/content/${ARTICLES}`);
		await open();
		await input.fill('search users');
		await row('Search Users…').click();
		await expect(input).toHaveAttribute('placeholder', 'Search Users…');
		await input.fill('admin');
		// The app's own template of a user: first and last name.
		await expect(rows.first()).toContainText('Admin User');
		await page.keyboard.press('Enter');
		await page.waitForURL(/\/admin\/users\/[0-9a-f-]{36}$/);

		await open();
		await input.fill('search quarry auth');
		await row('Search Quarry Authors…').click();
		await input.fill('maren');
		await expect(rows).toHaveCount(1);
		await expect(rows.first()).toHaveText(/^\d+$/);
	});

	test('shows one quiet line when the search fails, and no dialog', async ({ browser }) => {
		const { context, page, quiet } = await signedIn(browser);

		try {
			const { panel, input, rows, row, open } = palette(page);
			await visit(page, '/users');
			await page.route(new RegExp(`/items/${ARTICLES}\\?`), (route) => route.fulfill({ status: 500, json: { errors: [{ message: 'Out of order', extensions: { code: 'INTERNAL_SERVER_ERROR' } }] } }));

			await open();
			await input.fill('search quarry art');
			await row('Search Quarry Articles…').click();
			await input.fill('lantern');

			await expect(panel.locator('.cp-note')).toHaveText('The search failed');
			await expect(panel.locator('.cp-heading')).toHaveText(['Quarry Articles']);
			await expect(rows).toHaveCount(0);
			await expect(page.locator('#dialog-outlet .v-card')).toHaveCount(0);

			// The root list of a page of the collection: the commands stay, and the group of the items has the line.
			await visit(page, article('Orchard notes'));
			await open();
			await input.fill('quarry lantern');
			await expect(panel.locator('.cp-note')).toHaveText('The search failed');
			await expect(rows).toHaveText([`Quarry Articles: ${BOOKMARK}`]);
			await expect(panel.locator('.cp-heading')).toHaveText(['Bookmarks', 'Quarry Articles']);

			// The browser logs each of the refused requests, and the palette the reason.
			await quiet(/status of 500/);
		} finally {
			await context.close();
		}
	});
});

//----------------------------------------------------------------------------//
// Context: copying                                                           //
//----------------------------------------------------------------------------//

test.describe('the context of the page', () => {
	test('copies the API URL, the link and the id of the item in view, and says so', async ({ browser }) => {
		const { context, page, quiet } = await signedIn(browser, { permissions: ['clipboard-read', 'clipboard-write'] });

		try {
			const { panel, row, open } = palette(page);
			const id = project.ids['Orchard notes'];
			const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
			const toast = (text: string) => page.locator('.notifications-group .notification-item').filter({ hasText: text });
			await visit(page, article('Orchard notes'));

			await open();
			await row('Copy API URL').click();
			await expect(panel).toHaveCount(0);
			await expect(toast('Copied').first()).toBeVisible();
			expect(await clipboard()).toBe(`${BASE_URL}/items/${ARTICLES}/${id}`);

			await open();
			await row('Copy link to this item').click();
			await expect(panel).toHaveCount(0);
			expect(await clipboard()).toBe(`${BASE_URL}/admin/content/${ARTICLES}/${id}`);

			await open();
			await row('Copy ID').click();
			await expect(panel).toHaveCount(0);
			expect(await clipboard()).toBe(String(id));

			// On the list, the endpoint of the collection, and nothing of an item.
			await visit(page, `/content/${ARTICLES}`);
			await open();
			await expect(row('Copy link to this item')).toHaveCount(0);
			await expect(row('Copy ID')).toHaveCount(0);
			await row('Copy API URL').click();
			await expect(panel).toHaveCount(0);
			expect(await clipboard()).toBe(`${BASE_URL}/items/${ARTICLES}`);

			await quiet();
		} finally {
			await context.close();
		}
	});

	test('says when copying fails, and stays open', async ({ page }) => {
		const { panel, row, open } = palette(page);
		await visit(page, article('Orchard notes'));
		// A browser which keeps the clipboard from the page.
		await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) }, configurable: true }));

		await open();
		await row('Copy ID').click();
		await expect(page.locator('.notifications-group .notification-item').filter({ hasText: 'Copy Failed' })).toBeVisible();
		await expect(panel).toBeVisible();
	});

	test('offers neither the link, the id nor a flow for an item which does not exist yet', async ({ page }) => {
		const { headings, rows, input, open } = palette(page);
		await visit(page, `/content/${ARTICLES}/+`);
		await open();
		await expect(headings.first()).toHaveText('Context');
		await expect(rows.first()).toHaveText('Copy API URL');
		await expect(headings.nth(1)).not.toHaveText('Context');
		await expect(rows.nth(1)).not.toHaveText(/Copy|Run/);

		await input.fill('run');
		await expect(rows.filter({ hasText: /^Run / })).toHaveCount(0);
	});

	test('offers on an item the flows for items, and on the list those which need no selection', async ({ page }) => {
		const { rows, input, empty, busy, open } = palette(page);
		const flows = rows.filter({ hasText: /^Run / });
		await visit(page, article('Orchard notes'));
		await open();
		await input.fill('run sandbox');
		await expect(flows).toHaveText([`Run ${FLOWS.plain}`, `Run ${FLOWS.selection}`, `Run ${FLOWS.broken}`, `Run ${FLOWS.confirmed}`]);

		await visit(page, `/content/${ARTICLES}`);
		await open();
		await input.fill('run sandbox');
		await expect(flows).toHaveText([`Run ${FLOWS.list}`]);

		// No flow is for the authors.
		await visit(page, `/content/${AUTHORS}`);
		await open();
		await input.fill('run sandbox');
		await expect(rows.first().or(empty)).toBeVisible();
		await expect(busy).toHaveCount(0);
		await expect(flows).toHaveCount(0);
	});
});

//----------------------------------------------------------------------------//
// Flows                                                                      //
//----------------------------------------------------------------------------//

test.describe('running a flow', () => {
	/** The bodies of the requests which trigger a flow, as the page sends them. */
	const triggers = (page: Page) => {
		const sent: { flow: string; body: unknown }[] = [];

		page.on('request', (request) => {
			const [, flow] = /\/flows\/trigger\/([^/?]+)/.exec(request.url()) ?? [];
			if (flow && request.method() === 'POST') sent.push({ flow, body: request.postDataJSON() });
		});

		return sent;
	};

	test('triggers a flow on the item in view, says so, and closes', async ({ page }) => {
		const { panel, input, row, headings, open } = palette(page);
		const id = project.ids['Orchard notes'];
		await visit(page, article('Orchard notes'));
		await page.evaluate(() => localStorage.clear());
		const sent = triggers(page);

		await open();
		await input.fill('run sandbox');
		await row(`Run ${FLOWS.plain}`).click();

		await expect(page.locator('.notifications-group .notification-item').filter({ hasText: `Flow "${FLOWS.plain}" triggered successfully` })).toBeVisible();
		await expect(panel).toHaveCount(0);
		expect(sent).toEqual([{ flow: project.flows.plain, body: { collection: ARTICLES, keys: [String(id)] } }]);

		// A row of Context is not a recent command: it belongs to this page. It is neither listed as one nor remembered.
		await open();
		await expect(headings.first()).toHaveText('Context');
		await expect(headings.nth(1)).toHaveText('Collections');
		expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('directus-extension-command-palette:')))).toEqual([]);
	});

	test('triggers a flow of the list with the collection alone', async ({ page }) => {
		const { panel, input, row, open } = palette(page);
		await visit(page, `/content/${ARTICLES}`);
		const sent = triggers(page);

		await open();
		await input.fill('run sandbox');
		await row(`Run ${FLOWS.list}`).click();
		await expect(panel).toHaveCount(0);
		expect(sent).toEqual([{ flow: project.flows.list, body: { collection: ARTICLES } }]);
	});

	test('asks what the flow asks before it runs: Cancel and Escape go back to the palette, and it runs once', async ({ page }) => {
		const { panel, input, row, open } = palette(page);
		const id = project.ids['Paper lanterns'];
		await visit(page, article('Paper lanterns'));
		const sent = triggers(page);
		const dialog = page.locator('#dialog-outlet .command-palette-confirm');
		const run = dialog.locator('.v-card-actions .v-button').last().locator('button');
		const reason = dialog.locator('.field[data-field="reason"] input');

		const choose = async () => {
			await input.fill('run sandbox arch');
			await row(`Run ${FLOWS.confirmed}`).click();
			await expect(dialog).toBeVisible();
		};

		await open();
		await choose();

		// The flow's own question, its field, and the app's own words on the buttons.
		await expect(dialog.locator('.v-card-title')).toHaveText('Archive this article?');
		await expect(dialog.locator('.field[data-field="reason"]')).toContainText('Reason');
		await expect(run).toHaveText('Run Flow on Current Item');
		await expect(run).toBeDisabled();
		// The first field has the focus, as in the app's own dialog.
		await expect(reason).toBeFocused();

		// Nothing was sent, and the keys which would run it do nothing while the field is empty.
		await page.keyboard.press('ControlOrMeta+Enter');
		await page.waitForTimeout(200);
		expect(sent).toEqual([]);

		// Cancel: back in the palette, as it was.
		await dialog.locator('.v-card-actions .v-button').first().locator('button').click();
		await expect(dialog).toHaveCount(0);
		await expect(panel).toBeVisible();
		await expect(input).toBeFocused();
		await expect(input).toHaveValue('run sandbox arch');

		// Escape: the same, one level at a time.
		await choose();
		await page.keyboard.press('Escape');
		await expect(dialog).toHaveCount(0);
		await expect(panel).toBeVisible();
		await expect(input).toBeFocused();
		expect(sent).toEqual([]);

		// Filled in, it runs: once, however often the button is pressed.
		await choose();
		await reason.fill('Out of date');
		await expect(run).toBeEnabled();
		await run.dblclick();

		await expect(page.locator('.notifications-group .notification-item').filter({ hasText: `Flow "${FLOWS.confirmed}" triggered successfully` })).toBeVisible();
		await expect(dialog).toHaveCount(0);
		await expect(panel).toHaveCount(0);
		expect(sent).toEqual([{ flow: project.flows.confirmed, body: { reason: 'Out of date', collection: ARTICLES, keys: [String(id)] } }]);
	});

	test('offers and triggers no flow while a version of the item is open, as the app itself', async ({ page }) => {
		const { rows, input, row, empty, busy, open } = palette(page);
		const flows = rows.filter({ hasText: /^Run / });
		// The panel of flows in the sidebar of the app's own item page.
		const panelOfTheApp = page.locator('#app').getByText('Flows', { exact: true });
		const sent = triggers(page);

		for (const version of [project.version, 'draft']) {
			await visit(page, `${article('Orchard notes')}?version=${version}`);
			await expect(page.locator('main .v-form .field').first()).toBeVisible();
			await expect(panelOfTheApp, version).toHaveCount(0);

			await open();
			// The rest of the context is there: what is copied is the item's.
			await expect(row('Copy ID')).toBeVisible();
			await input.fill('run sandbox');
			await expect(rows.first().or(empty)).toBeVisible();
			await expect(busy).toHaveCount(0);
			await expect(flows, version).toHaveCount(0);
			await input.fill('run');
			await page.waitForTimeout(500);
			await expect(busy).toHaveCount(0);
			await expect(flows, version).toHaveCount(0);
			await page.keyboard.press('Escape');
		}

		expect(sent).toEqual([]);

		// The item itself has its flows, in the app and in the palette.
		await visit(page, article('Orchard notes'));
		await expect(panelOfTheApp.first()).toBeVisible();
		await open();
		await input.fill('run sandbox');
		await expect(flows).toHaveCount(4);
	});

	test('shows the error of the app when a flow cannot be triggered, and stays open', async ({ browser, api }) => {
		const { context, page, quiet } = await signedIn(browser);

		try {
			const { panel, input, row, open } = palette(page);
			await visit(page, article('Orchard notes'));
			const sent = triggers(page);
			// The page has loaded the flow. Switched off now, the API refuses to trigger it.
			await api.patch(`/flows/${project.flows.broken}`, { status: 'inactive' });

			await open();
			await input.fill('run sandbox brok');
			await row(`Run ${FLOWS.broken}`).click();

			const error = page.locator('#dialog-outlet .v-card').filter({ hasText: 'FORBIDDEN' });
			await expect(error).toBeVisible();
			await expect(panel).toBeVisible();
			expect(sent).toHaveLength(1);
			await expect(page.locator('.notifications-group .notification-item').filter({ hasText: 'triggered successfully' })).toHaveCount(0);

			// The error is the app's own dialog, closed by its button. The palette is still there, with the focus.
			await error.locator('.v-card-actions button').last().click();
			await expect(error).toHaveCount(0);
			await expect(panel).toBeVisible();
			await expect(input).toBeFocused();
			await page.keyboard.press('Escape');
			await expect(panel).toHaveCount(0);

			await quiet(/status of 403/);
		} finally {
			await api.patch(`/flows/${project.flows.broken}`, { status: 'active' });
			await context.close();
		}
	});
});

//----------------------------------------------------------------------------//
// The account                                                                //
//----------------------------------------------------------------------------//

test('switching the theme saves the other appearance for the user, and the app changes at once', async ({ page, api }) => {
	const { panel, input, row, open } = palette(page);
	const { appearance } = await api.get('/users/me?fields=appearance');

	try {
		await api.patch('/users/me', { appearance: 'light' });
		await visit(page, '/users');
		await expect(page.locator('body')).toHaveClass(/light/);

		await open();
		await input.fill('dark');
		await row('Switch to dark theme').click();

		await expect(page.locator('body')).toHaveClass(/dark/);
		await expect(panel).toHaveCount(0);
		expect((await api.get('/users/me?fields=appearance')).appearance).toBe('dark');

		// Now the row offers the way back.
		await open();
		await input.fill('theme');
		await row('Switch to light theme').click();
		await expect(page.locator('body')).toHaveClass(/light/);
		expect((await api.get('/users/me?fields=appearance')).appearance).toBe('light');
	} finally {
		await api.patch('/users/me', { appearance });
	}
});

//----------------------------------------------------------------------------//
// What is remembered                                                         //
//----------------------------------------------------------------------------//

test.describe('recent commands', () => {
	test('lists a chosen command first under Recent at the next opening, five at most', async ({ page }) => {
		const { panel, input, rows, row, headings, open } = palette(page);
		await visit(page, '/users');
		await page.evaluate(() => localStorage.clear());

		for (const [typed, name] of [
			['quarry auth', 'Quarry Authors'],
			['insights', 'Insights'],
			['file lib', 'File Library'],
			['access pol', 'Access Policies'],
			['data model', 'Data Model'],
			['my prof', 'My Profile'],
		] as const) {
			await open();
			await input.fill(typed);
			await row(name).click();
			await expect(panel).toHaveCount(0);
		}

		// The newest first. The sixth, the oldest, is forgotten. On Files, the page in view is left out: File Library.
		await visit(page, '/files');
		await open();
		await expect(headings.first()).toHaveText('Recent');
		await expect(headings.nth(1)).toHaveText('Collections');
		expect((await rows.allInnerTexts()).slice(0, 4)).toEqual(['My Profile', 'Data Model', 'Access Policies', 'Insights']);

		// A recent command runs as in its own group.
		await rows.first().click();
		await page.waitForURL(/\/admin\/users\/[0-9a-f-]{36}$/);

		const stored = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('directus-extension-command-palette:')));
		expect(stored).toHaveLength(1);
		expect(stored[0]![0]).toMatch(new RegExp(`^directus-extension-command-palette:recent-commands:${encodeURIComponent(BASE_URL)}:[0-9a-f-]{36}$`));
		expect(JSON.parse(stored[0]![1])).toEqual(['account:profile', 'settings:/settings/data-model', 'settings:/settings/policies', 'files', 'insights']);
	});

	test('opens as ever when the storage holds nonsense', async ({ page }) => {
		const { rows, headings, open } = palette(page);
		await visit(page, '/users');

		// The id of the user, as the first key the palette wrote has it.
		await open();
		await palette(page).input.fill('insights');
		await palette(page).row('Insights').click();
		await page.waitForURL(/\/admin\/insights/);

		await page.evaluate(() => {
			const commands = Object.keys(localStorage).find((name) => name.includes(':recent-commands:'))!;
			localStorage.setItem(commands, '{"not": "a list"');
			localStorage.setItem(commands.replace(':recent-commands:', ':recent-items:'), JSON.stringify([12, null, { collection: 5 }, 'x']));
		});

		await visit(page, '/users');
		await open();
		await expect(headings.first()).toHaveText('Collections');
		await expect(rows.first()).toBeVisible();
		await page.keyboard.press(KEY);

		// Entries of the wrong shape are skipped one by one; the good one among them is listed.
		await page.evaluate(() => {
			const commands = Object.keys(localStorage).find((name) => name.includes(':recent-commands:'))!;
			localStorage.setItem(commands, JSON.stringify([7, { id: 'files' }, 'no-such-command', 'files', null]));
		});

		await open();
		await expect(headings.first()).toHaveText('Recent');
		await expect(rows.first()).toHaveText('File Library');
		await expect(headings.nth(1)).toHaveText('Collections');
	});

	test('keeps the recent commands of two users of one browser apart', async ({ page, context }) => {
		const { panel, input, rows, row, headings, open } = palette(page);
		await visit(page, '/users');
		await page.evaluate(() => localStorage.clear());
		await open();
		await input.fill('quarry art');
		await row('Quarry Articles').click();
		await page.waitForURL(new RegExp(`/admin/content/${ARTICLES}$`));

		// The same browser, another user.
		const response = await context.request.post('/auth/login', { data: { ...project.editor, mode: 'session' } });
		expect(response.ok()).toBe(true);
		await visit(page, '/users');
		await open();
		await expect(rows.first()).toBeVisible();
		await expect(headings.filter({ hasText: 'Recent' })).toHaveCount(0);
		await input.fill('my prof');
		await row('My Profile').click();
		await expect(panel).toHaveCount(0);

		expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes(':recent-commands:')).length)).toBe(2);
	});
});

//----------------------------------------------------------------------------//
// The page of the module                                                     //
//----------------------------------------------------------------------------//

test('the page of the module explains the palette, names the key of this platform and opens the palette', async ({ page }) => {
	const { panel, input } = palette(page);
	await visit(page, '/command-palette');
	await expect(input).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(panel).toHaveCount(0);

	const main = page.locator('.command-palette-page');
	await expect(page.locator('.header-bar .title h1')).toHaveText('Command Palette');
	await expect(main.locator('kbd')).toHaveText(MAC ? '⌘K' : 'Ctrl+K');
	await expect(main).toContainText('your own permissions');

	await main.getByRole('button', { name: 'Open the command palette' }).click();
	await expect(input).toBeFocused();
});
