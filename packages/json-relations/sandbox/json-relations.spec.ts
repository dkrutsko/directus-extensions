// Browser tests of the Builder (JSON) interface in the sandbox Directus (see ../../../sandbox/README.md): the built
// bundle loads, and entries are drawn, added, reordered, removed, opened, changed and made.
import { expect, openItem, test } from '../../../sandbox/support/fixtures.ts';
import {
	berth,
	BERTHS,
	choose,
	confirm,
	drag,
	drawers,
	fieldOf,
	from,
	MAIN,
	makeItem,
	makeWorld,
	offered,
	PEOPLE,
	person,
	pick,
	pickOne,
	rowsOf,
	save,
	step,
	stored,
	team,
	TEAMS,
	topDrawer,
	user,
	USERS,
	vessel,
	VESSELS,
	type World,
	uncovered,
} from './json-relations-support.ts';

let world: World;

test.beforeAll(async ({ api }) => {
	world = await makeWorld(api);
});

test('the bundle loads: the entries are drawn with their labels, and each collection is asked once', async ({ page, api }) => {
	const { people, teams } = world;
	const id = await makeItem(api, {
		links: [team(teams.Harbour), person(people.Ada), person(people.Cleo, from(teams.Lantern)), person(people.Esme)],
	});

	const asked: string[] = [];
	page.on('request', (request) => {
		const url = decodeURIComponent(request.url());
		if (url.includes('[_in]')) asked.push(url.includes(`/items/${PEOPLE}?`) ? 'people' : url.includes(`/items/${TEAMS}?`) ? 'teams' : 'other');
	});

	await openItem(page, MAIN, id);
	const rows = rowsOf(fieldOf(page, 'links'));

	await expect(rows).toHaveCount(4);
	await expect(rows.nth(0)).toContainText('Harbour');
	await expect(rows.nth(1)).toContainText('Ada');
	await expect(rows.nth(2)).toContainText('Cleo');
	await expect(rows.nth(2).locator('.jr-via')).toHaveText(/^\(\s*Lantern\s*\)$/);
	await expect(rows.nth(3)).toContainText('Esme');

	// With two collections to choose from, each entry says which it is of.
	await expect(rows.nth(0).locator('.jr-collection')).toBeVisible();
	await expect(rowsOf(fieldOf(page, 'one'))).toHaveCount(0);

	// Three people and the two teams (one linked, one picked through): one request for the people, one for the teams.
	expect(asked.sort()).toEqual(['people', 'teams']);
});

test('adding: the menu lists the ways to add, the picker leaves out what the field holds, and the value is saved', async ({ page, api }) => {
	const { people, teams } = world;
	const id = await makeItem(api, { links: [person(people.Ada)] });

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'links');

	await field.locator('.jr-add').click();
	await expect(page.locator('.v-menu-content .v-list-item')).toHaveCount(3);
	await choose(page, 'Sandbox JSON Relations People');

	// Ada is in the field already.
	await expect(offered(page)).toHaveCount(4);
	await expect(offered(page).filter({ hasText: 'Ada' })).toHaveCount(0);

	await pick(page, 'Cleo', 'Bram');
	await expect(drawers(page)).toHaveCount(0);
	await expect(rowsOf(field)).toHaveCount(3);

	await field.locator('.jr-add').click();
	await choose(page, 'Sandbox JSON Relations Teams');
	await pick(page, 'Lantern');
	await expect(rowsOf(field)).toHaveCount(4);
	await expect(rowsOf(field).nth(3)).toContainText('Lantern');

	await save(page);

	// In the order of the picker for what was picked together, after what was there, each key as text.
	const value = await stored(api, id, 'links');
	expect(value.slice(0, 1)).toEqual([person(people.Ada)]);
	expect(value.slice(1, 3)).toEqual(expect.arrayContaining([person(people.Bram), person(people.Cleo)]));
	expect(value[3]).toEqual(team(teams.Lantern));
});

test('a selection which goes over the maximum is cut to what fits, with a notice, and a full field takes no more', async ({ page, api }) => {
	const { people } = world;
	const id = await makeItem(api, { capped: [person(people.Ada), person(people.Bram)] });

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'capped');

	// One place is left, so the picker takes one item.
	await field.locator('.jr-add').click();
	await pickOne(page, 'Cleo');
	await expect(rowsOf(field)).toHaveCount(3);
	await expect(field.locator('.jr-add button')).toBeDisabled();

	// With two places left, three picked are cut to two.
	await rowsOf(field).nth(2).locator('.jr-remove').click();
	await rowsOf(field).nth(1).locator('.jr-remove').click();
	await expect(rowsOf(field)).toHaveCount(1);

	await field.locator('.jr-add').click();
	await pick(page, 'Bram', 'Cleo', 'Dov');
	await expect(rowsOf(field)).toHaveCount(3);
	await expect(page.getByText('2 of 3 added: the field takes at most 3.')).toBeVisible();

	await save(page);
	expect(await stored(api, id, 'capped')).toHaveLength(3);
});

test('reordering: by dragging a handle, and with the arrow keys on it', async ({ page, api }) => {
	const { people, teams } = world;
	// A key this version does not know rides along through every move.
	const ada = person(people.Ada, { note: 'kept' });
	const id = await makeItem(api, { links: [ada, person(people.Bram), team(teams.Harbour)] });

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'links');
	const rows = rowsOf(field);
	await expect(rows.nth(0)).toContainText('Ada');
	await uncovered(page);

	// Ada is dragged below the team.
	await drag(page, rows.nth(0).locator('.jr-handle'), rows.nth(2), 'below');

	await expect(rows.nth(0)).toContainText('Bram');
	await expect(rows.nth(1)).toContainText('Harbour');
	await expect(rows.nth(2)).toContainText('Ada');

	// The drag opened no drawer.
	await expect(drawers(page)).toHaveCount(0);

	// The arrow keys on the handle of Ada move her up twice, and the handle keeps the focus.
	await rows.nth(2).locator('.jr-handle').focus();
	await page.keyboard.press('ArrowUp');
	await expect(rows.nth(1)).toContainText('Ada');
	await expect(rows.nth(1).locator('.jr-handle')).toBeFocused();
	await page.keyboard.press('ArrowUp');
	await expect(rows.nth(0)).toContainText('Ada');
	await page.keyboard.press('ArrowDown');
	await expect(rows.nth(1)).toContainText('Ada');

	await save(page);
	expect(await stored(api, id, 'links')).toEqual([person(people.Bram), ada, team(teams.Harbour)]);
});

test('removing: the entry goes, and the last one leaves null, not an empty list', async ({ page, api }) => {
	const { people } = world;
	const id = await makeItem(api, { links: [person(people.Ada), person(people.Bram)] });

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'links');

	await rowsOf(field).nth(0).locator('.jr-remove').click();
	await expect(rowsOf(field)).toHaveCount(1);
	await expect(rowsOf(field).nth(0)).toContainText('Bram');

	await rowsOf(field).nth(0).locator('.jr-remove').click();
	await expect(rowsOf(field)).toHaveCount(0);
	await expect(field.locator('.v-notice')).toContainText('No items');

	await save(page);
	expect(await stored(api, id, 'links')).toBeNull();
});

test('a maximum of 1 is a Many to One: one item, replaced or removed, and no list to add to', async ({ page, api }) => {
	const { people } = world;
	const id = await makeItem(api, {});

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'one');

	await expect(field.locator('.jr-single')).toBeVisible();
	await field.locator('.jr-add').click();
	await pickOne(page, 'Ada');

	await expect(rowsOf(field)).toHaveCount(1);
	await expect(rowsOf(field).first()).toContainText('Ada');
	await expect(field.locator('.jr-add')).toHaveCount(0);
	await expect(field.locator('.jr-handle')).toHaveCount(0);

	await field.locator('.jr-replace').click();
	await expect(offered(page).filter({ hasText: 'Ada' })).toHaveCount(0);
	await pickOne(page, 'Bram');
	await expect(rowsOf(field)).toHaveCount(1);
	await expect(rowsOf(field).first()).toContainText('Bram');

	await save(page);
	expect(await stored(api, id, 'one')).toEqual([person(people.Bram)]);

	await field.locator('.jr-remove').click();
	await expect(field.locator('.jr-add')).toBeVisible();
	await save(page);
	expect(await stored(api, id, 'one')).toBeNull();
});

test('pages: the field shows one page of the value, and stays on a page which exists', async ({ page, api }) => {
	const { people } = world;
	const id = await makeItem(api, { paged: [people.Ada, people.Bram, people.Cleo, people.Dov, people.Esme].map((key) => person(key)) });

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'paged');

	await expect(rowsOf(field)).toHaveCount(2);
	await expect(rowsOf(field).nth(0)).toContainText('Ada');

	await field.locator('.v-pagination button', { hasText: '3' }).click();
	await expect(rowsOf(field)).toHaveCount(1);
	await expect(rowsOf(field).nth(0)).toContainText('Esme');

	// The last entry of the last page goes: the page before it is shown.
	await rowsOf(field).nth(0).locator('.jr-remove').click();
	await expect(rowsOf(field)).toHaveCount(2);
	await expect(rowsOf(field).nth(0)).toContainText('Cleo');

	await save(page);
	expect(await stored(api, id, 'paged')).toHaveLength(4);
});

test('opening an entry shows its item, and what is saved in the drawer is saved at once', async ({ page, api }) => {
	const { people } = world;
	const id = await makeItem(api, { maker: [person(people.Dov)] });

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'maker');
	const row = rowsOf(field).first();

	// The template of the field, with a field of the related team.
	await expect(row).toContainText('Dov of Lantern');
	await expect(row.locator('a.jr-link')).toHaveAttribute('href', `/admin/content/${PEOPLE}/${people.Dov}`);

	await row.click();
	const drawer = topDrawer(page);
	const name = fieldOf(drawer, 'name').locator('input');

	await expect(name).toHaveValue('Dov');
	await expect(drawer.locator('.jr-at-once')).toBeVisible();

	// The notice sits on the middle line of the button beside it.
	const notice = (await drawer.locator('.jr-at-once').boundingBox())!;
	const button = (await drawer.locator('.header-bar .v-button:has(i[data-icon="check"])').boundingBox())!;
	expect(Math.abs(notice.y + notice.height / 2 - (button.y + button.height / 2))).toBeLessThanOrEqual(1);

	await name.fill('Dov Halloran');
	await confirm(drawer);

	// Saved without saving the item the field is on, and the label follows.
	await expect.poll(async () => (await api.get(`/items/${PEOPLE}/${people.Dov}`)).name).toBe('Dov Halloran');
	await expect(row).toContainText('Dov Halloran of Lantern');
	await expect(drawers(page)).toHaveCount(0);

	await api.patch(`/items/${PEOPLE}/${people.Dov}`, { name: 'Dov' });
});

test('creating: the new item is saved at once and linked', async ({ page, api }) => {
	const id = await makeItem(api, {});

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'maker');

	await field.locator('.jr-create').click();
	const drawer = topDrawer(page);
	await fieldOf(drawer, 'name').locator('input').fill('Fern');
	await confirm(drawer);

	await expect(rowsOf(field)).toHaveCount(1);
	await expect(rowsOf(field).first()).toContainText('Fern');

	const made = await api.get<{ id: number }[]>(`/items/${PEOPLE}?filter[name][_eq]=Fern&fields=id`);
	expect(made).toHaveLength(1);

	await save(page);
	expect(await stored(api, id, 'maker')).toEqual([person(String(made[0]!.id))]);

	await api.delete(`/items/${PEOPLE}/${made[0]!.id}`);
});

test('what cannot be loaded or read stays, is marked, and can be removed', async ({ page, api }) => {
	const { people, teams } = world;
	const gone = person('99999');
	const stray = { item: [{ collection: 'sandbox_json_relations_no_such', item: '1' }] };
	const id = await makeItem(api, { one: [person(people.Ada), team(teams.Harbour)], links: [gone, 'not an entry', stray, person(people.Ada)] });

	await openItem(page, MAIN, id);
	const rows = rowsOf(fieldOf(page, 'links'));

	await expect(rows).toHaveCount(4);
	await expect(rows.nth(0).locator('.jr-unavailable')).toContainText('99999');
	await expect(rows.nth(0).locator('.jr-unavailable')).toContainText('unavailable');
	await expect(rows.nth(1)).toContainText('Unreadable entry');
	await expect(rows.nth(2).locator('.jr-warning')).toBeVisible();
	await expect(rows.nth(3)).toContainText('Ada');

	// A row with nothing behind it opens nothing.
	await rows.nth(0).click();
	await expect(drawers(page)).toHaveCount(0);

	// A value with more than the maximum of 1 is drawn as the list it is, and the entry of a collection which is not
	// allowed is marked.
	const over = rowsOf(fieldOf(page, 'one'));
	await expect(over).toHaveCount(2);
	await expect(over.nth(1).locator('.jr-warning')).toBeVisible();

	await rows.nth(0).locator('.jr-remove').click();
	await expect(rows).toHaveCount(3);

	await save(page);
	expect(await stored(api, id, 'links')).toEqual(['not an entry', stray, person(people.Ada)]);
});

test('a read-only field lists what it is told to, changes nothing, and still opens its items', async ({ page, api }) => {
	const { people, teams } = world;
	const id = await makeItem(api, { frozen: [team(teams.Harbour), person(people.Ada), person(people.Bram), person(people.Cleo)] });

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'frozen');

	await expect(rowsOf(field)).toHaveCount(2);
	await expect(field.locator('.jr-rest')).toHaveText('and 2 more');
	await expect(field.locator('.jr-handle, .jr-remove, .jr-add, .v-pagination')).toHaveCount(0);

	await rowsOf(field).nth(1).click();
	const drawer = topDrawer(page);
	await expect(fieldOf(drawer, 'name').locator('input')).toHaveValue('Ada');
	await expect(fieldOf(drawer, 'name').locator('input')).toBeDisabled();
	await expect(drawer.locator('.jr-at-once')).toHaveCount(0);
});

test('keys which are UUIDs: linked, picked through, labelled with one request for each collection, opened and stored as they are', async ({ page, api }) => {
	const { vessels, berths } = world;
	const id = await makeItem(api, { fleet: [vessel(vessels.Marlin)] });

	const asked: string[] = [];
	page.on('request', (request) => {
		const url = decodeURIComponent(request.url());
		if (url.includes('[_in]') && !url.includes('fields[]=berths'))
			asked.push(url.includes(`/items/${BERTHS}?`) ? 'berths' : url.includes(`/items/${VESSELS}?`) ? 'vessels' : 'other');
	});

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'fleet');
	const rows = rowsOf(field);

	await expect(rows).toHaveCount(1);
	await expect(rows.nth(0)).toContainText('Marlin');

	// Directly: the vessel which the field holds is not offered again.
	await field.locator('.jr-add').click();
	await choose(page, 'Sandbox JSON Relations Vessels');
	await expect(offered(page)).toHaveCount(1);
	await pick(page, 'Kestrel');
	await expect(rows).toHaveCount(2);

	// Through a vessel: only its berths are offered, by their keys.
	await field.locator('.jr-add').click();
	await choose(page, 'Sandbox JSON Relations Vessels › Berths');
	await pickOne(page, 'Kestrel');
	await expect(offered(page)).toHaveCount(2);
	await expect(offered(page).filter({ hasText: 'Slip' })).toHaveCount(0);
	await pick(page, 'South quay');
	await expect(drawers(page)).toHaveCount(0);

	await expect(rows).toHaveCount(3);
	await expect(rows.nth(2)).toContainText('South quay');
	await expect(rows.nth(2).locator('.jr-via')).toHaveText(/^\(\s*Kestrel\s*\)$/);

	// An entry opens its item by its key.
	await rows.nth(2).click();
	await expect(fieldOf(topDrawer(page), 'name').locator('input')).toHaveValue('South quay');
	await topDrawer(page).locator('> .cancel button').click();
	await expect(drawers(page)).toHaveCount(0);

	await save(page);
	expect(await stored(api, id, 'fleet')).toEqual([
		vessel(vessels.Marlin),
		vessel(vessels.Kestrel),
		berth(berths['South quay'], { via: [step(vessel(vessels.Kestrel), 'berths')] }),
	]);

	// Opened anew, three labels of two collections are two requests.
	asked.length = 0;
	await openItem(page, MAIN, id);
	await expect(rowsOf(fieldOf(page, 'fleet')).nth(2)).toContainText('South quay');
	expect(asked.sort()).toEqual(['berths', 'vessels']);
});

test('a system collection: its items are asked for where the API has them, and link to the page of their module', async ({ page, api }) => {
	const me = await api.get<{ id: string; email: string }>('/users/me?fields=id,email');
	const id = await makeItem(api, {});

	const asked: string[] = [];
	page.on('request', (request) => asked.push(new URL(request.url()).pathname));

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'staff');
	const row = rowsOf(field).first();

	// The stock picker of the users, and the label by the template of the place.
	await field.locator('.jr-add').click();
	await pick(page, me.email);
	await expect(drawers(page)).toHaveCount(0);

	await expect(rowsOf(field)).toHaveCount(1);
	await expect(row).toContainText(me.email);
	await expect(row.locator('a.jr-link')).toHaveAttribute('href', `/admin/users/${me.id}`);

	// The label came from where the API has the users, which is not under the items.
	expect(asked.filter((path) => path.includes(`/items/${USERS}`))).toEqual([]);
	expect(asked).toContain('/users');

	// It opens in the stock drawer of an item, as any other.
	await row.click();
	await expect(fieldOf(topDrawer(page), 'email').locator('input')).toHaveValue(me.email);
	await topDrawer(page).locator('> .cancel button').click();
	await expect(drawers(page)).toHaveCount(0);

	await save(page);
	expect(await stored(api, id, 'staff')).toEqual([user(me.id)]);
});

test('with selecting and sorting switched off, entries are only made, opened and removed', async ({ page, api }) => {
	const { people } = world;
	const id = await makeItem(api, { fixed: [person(people.Ada), person(people.Bram)] });

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'fixed');

	await expect(rowsOf(field)).toHaveCount(2);
	await expect(field.locator('.jr-handle')).toHaveCount(0);
	await expect(field.locator('.jr-add')).toHaveCount(0);
	await expect(field.locator('.jr-create')).toBeVisible();
	await expect(field.locator('.jr-remove')).toHaveCount(2);

	await rowsOf(field).first().click();
	await expect(fieldOf(topDrawer(page), 'name').locator('input')).toHaveValue('Ada');
});
