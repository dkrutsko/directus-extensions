// Browser tests of what a stock relational interface cannot do (see ../../../sandbox/README.md): picking through the
// list fields of another item, as deep as they go, fields on each link, use inside a Repeater, and a filter which reads
// the form. And that the drawers of the field slide in and out as the app's own do.
import { expect, openItem, test } from '../../../sandbox/support/fixtures.ts';
import {
	choose,
	confirm,
	drawers,
	duty,
	fieldOf,
	from,
	MAIN,
	makeItem,
	makeWorld,
	offered,
	type Page,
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
	type World,
} from './json-relations-support.ts';

let world: World;

test.beforeAll(async ({ api }) => {
	world = await makeWorld(api);
});

test('picking through a Many to Many field: a team first, then only its guests, and the entry remembers the way', async ({ page, api }) => {
	const { people, teams } = world;
	const id = await makeItem(api, {});

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'links');
	const guests = 'Sandbox JSON Relations Teams › Guests';

	// The menu lists the places of the options, each by the way to it.
	await field.locator('.jr-add').click();
	await expect(page.locator('.v-menu-content .v-list-item')).toHaveText([
		/^\s*Sandbox JSON Relations Teams\s*$/,
		/Teams › Guests/,
		/^\s*Sandbox JSON Relations People\s*$/,
	]);
	await choose(page, guests);

	// The first picker is of teams, and takes one.
	await expect(offered(page)).toHaveCount(2);
	await pickOne(page, 'Harbour');

	// The second is of people: the two guests of Harbour, and nobody else.
	await expect(offered(page)).toHaveCount(2);
	await expect(offered(page).filter({ hasText: 'Cleo' })).toHaveCount(1);
	await expect(offered(page).filter({ hasText: 'Esme' })).toHaveCount(1);
	await pick(page, 'Cleo');

	await expect(drawers(page)).toHaveCount(0);
	await expect(rowsOf(field)).toHaveCount(1);
	await expect(rowsOf(field).first().locator('.jr-via')).toHaveText(/^\(\s*Harbour\s*\)$/);

	// Through Harbour again, Cleo is no longer on offer.
	await field.locator('.jr-add').click();
	await choose(page, guests);
	await pickOne(page, 'Harbour');
	await expect(offered(page)).toHaveCount(1);
	await pick(page, 'Esme');
	await expect(rowsOf(field)).toHaveCount(2);

	// Picked directly she still is: that is another entry.
	await field.locator('.jr-add').click();
	await choose(page, 'Sandbox JSON Relations People');
	await expect(offered(page)).toHaveCount(5);
	await pick(page, 'Cleo');
	await expect(rowsOf(field)).toHaveCount(3);

	await save(page);

	expect(await stored(api, id, 'links')).toEqual([person(people.Cleo, from(teams.Harbour)), person(people.Esme, from(teams.Harbour)), person(people.Cleo)]);
});

test('picking through a Builder (JSON) field of another item: a place for each collection it links to, and only what it links to is offered', async ({
	page,
	api,
}) => {
	const { people, teams, duties } = world;
	const id = await makeItem(api, {});

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'contacts');

	// The field of the team links to two collections, so each place says which one is meant.
	await field.locator('.jr-add').click();
	await expect(page.locator('.v-menu-content .v-list-item')).toHaveText([
		/Teams › Contacts \(Sandbox JSON Relations People\)/,
		/Teams › Contacts \(Sandbox JSON Relations Duties\)/,
	]);
	await choose(page, 'Sandbox JSON Relations Teams › Contacts \\(Sandbox JSON Relations People\\)');
	await pickOne(page, 'Harbour');

	// The people Harbour links to: the one who is no longer there is not offered, and neither is its duty.
	await expect(offered(page)).toHaveCount(2);
	await expect(offered(page).filter({ hasText: 'Bram' })).toHaveCount(1);
	await expect(offered(page).filter({ hasText: 'Esme' })).toHaveCount(1);
	await pick(page, 'Bram', 'Esme');
	await expect(rowsOf(field)).toHaveCount(2);

	// The duties it links to are another place.
	await field.locator('.jr-add').click();
	await choose(page, 'Sandbox JSON Relations Teams › Contacts \\(Sandbox JSON Relations Duties\\)');
	await pickOne(page, 'Harbour');
	await expect(offered(page)).toHaveCount(1);
	await pick(page, 'Open the quay');

	await expect(drawers(page)).toHaveCount(0);
	await expect(rowsOf(field)).toHaveCount(3);
	await expect(rowsOf(field).nth(2).locator('.jr-via')).toHaveText(/^\(\s*Harbour\s*\)$/);

	// A team which links to nothing: the field says so.
	await field.locator('.jr-add').click();
	await choose(page, 'Sandbox JSON Relations Teams › Contacts \\(Sandbox JSON Relations People\\)');
	await pickOne(page, 'Lantern');
	await expect(page.getByText('Contacts (Sandbox JSON Relations People): nothing is listed there for what was picked.')).toBeVisible();
	await expect(drawers(page)).toHaveCount(0);

	await save(page);

	// The value has the same shape as for any other field of a team: the step names the field, the entry the collection.
	expect(await stored(api, id, 'contacts')).toEqual([
		person(people.Bram, from(teams.Harbour, 'contacts')),
		person(people.Esme, from(teams.Harbour, 'contacts')),
		duty(duties['Open the quay'], from(teams.Harbour, 'contacts')),
	]);

	// Read back, each entry is found at its place: nothing is marked as no longer allowed.
	await page.reload();
	await expect(rowsOf(fieldOf(page, 'contacts'))).toHaveCount(3);
	await expect(fieldOf(page, 'contacts').locator('.jr-warning')).toHaveCount(0);
	await expect(rowsOf(fieldOf(page, 'contacts')).first()).toContainText('Bram');
});

test('picking through a Many to Any field: a place for each collection it lists, and only the rows of that one are offered', async ({ page, api }) => {
	const { people, teams, duties } = world;
	const id = await makeItem(api, {});

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'roster');

	// The field lists two collections, so each place says which one is meant.
	await field.locator('.jr-add').click();
	await expect(page.locator('.v-menu-content .v-list-item')).toHaveText([
		/Teams › Roster \(Sandbox JSON Relations People\)/,
		/Teams › Roster \(Sandbox JSON Relations Duties\)/,
	]);
	await choose(page, 'Sandbox JSON Relations Teams › Roster \\(Sandbox JSON Relations People\\)');
	await pickOne(page, 'Harbour');

	// The people on the roster of Harbour: its duty is not among them, and neither are its members.
	await expect(offered(page)).toHaveCount(2);
	await expect(offered(page).filter({ hasText: 'Dov' })).toHaveCount(1);
	await expect(offered(page).filter({ hasText: 'Esme' })).toHaveCount(1);
	await pick(page, 'Dov');
	await expect(rowsOf(field)).toHaveCount(1);

	// The duties on the same roster are another place.
	await field.locator('.jr-add').click();
	await choose(page, 'Sandbox JSON Relations Teams › Roster \\(Sandbox JSON Relations Duties\\)');
	await pickOne(page, 'Harbour');
	await expect(offered(page)).toHaveCount(1);
	await pick(page, 'Light the lamps');

	await expect(drawers(page)).toHaveCount(0);
	await expect(rowsOf(field)).toHaveCount(2);
	await expect(rowsOf(field).nth(1).locator('.jr-via')).toHaveText(/^\(\s*Harbour\s*\)$/);

	// A roster with nobody on it: the field says so.
	await field.locator('.jr-add').click();
	await choose(page, 'Sandbox JSON Relations Teams › Roster \\(Sandbox JSON Relations People\\)');
	await pickOne(page, 'Lantern');
	await expect(page.getByText('Roster (Sandbox JSON Relations People): nothing is listed there for what was picked.')).toBeVisible();
	await expect(drawers(page)).toHaveCount(0);

	await save(page);

	expect(await stored(api, id, 'roster')).toEqual([
		person(people.Dov, from(teams.Harbour, 'roster')),
		duty(duties['Light the lamps'], from(teams.Harbour, 'roster')),
	]);

	// Read back, each entry is found at its place: nothing is marked as no longer allowed.
	await page.reload();
	await expect(rowsOf(fieldOf(page, 'roster'))).toHaveCount(2);
	await expect(fieldOf(page, 'roster').locator('.jr-warning')).toHaveCount(0);
	await expect(rowsOf(fieldOf(page, 'roster')).first()).toContainText('Dov');
});

test('a place which is only a step: the members of a team can be linked, the team cannot', async ({ page, api }) => {
	const { people, teams } = world;
	const id = await makeItem(api, {});

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'members');

	// The one place where an item can be picked needs no menu.
	await field.locator('.jr-add').click();
	await expect(page.locator('.v-menu-content .v-list-item')).toHaveCount(0);
	await pickOne(page, 'Lantern');

	// Those whose own team is Lantern, by its One to Many field.
	await expect(offered(page)).toHaveCount(2);
	await pick(page, 'Dov', 'Cleo');
	await expect(rowsOf(field)).toHaveCount(2);

	// One collection to link, so it is not named on each entry.
	await expect(rowsOf(field).first().locator('.jr-collection')).toHaveCount(0);

	await save(page);

	const value = await stored(api, id, 'members');
	expect(value).toHaveLength(2);
	expect(value).toEqual(expect.arrayContaining([person(people.Cleo, from(teams.Lantern, 'members')), person(people.Dov, from(teams.Lantern, 'members'))]));
});

test('three levels: a team, one of its members, then the duties of that member', async ({ page, api }) => {
	const { people, teams, duties } = world;
	const id = await makeItem(api, {});

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'duties');

	await field.locator('.jr-add').click();
	await pickOne(page, 'Harbour');

	// The members of Harbour, one of whom is picked on the way.
	await expect(offered(page)).toHaveCount(2);
	await pickOne(page, 'Ada');

	// Her two duties, of which any number is linked.
	await expect(offered(page)).toHaveCount(2);
	await pick(page, 'Open the quay', 'Log the arrivals');

	await expect(drawers(page)).toHaveCount(0);
	await expect(rowsOf(field)).toHaveCount(2);
	await expect(rowsOf(field).first().locator('.jr-via')).toHaveText(/^\(\s*Harbour\s*→\s*Ada\s*\)$/);

	// A member without duties: the field says so, and opens no empty picker.
	await field.locator('.jr-add').click();
	await pickOne(page, 'Harbour');
	await pickOne(page, 'Bram');
	await expect(page.getByText('Duties: nothing is listed there for what was picked.')).toBeVisible();
	await expect(drawers(page)).toHaveCount(0);

	await save(page);

	const way = { via: [step(team(teams.Harbour), 'members'), step(person(people.Ada), 'duties')] };
	const value = await stored(api, id, 'duties');

	expect(value).toHaveLength(2);
	expect(value).toEqual(expect.arrayContaining([duty(duties['Open the quay'], way), duty(duties['Log the arrivals'], way)]));
});

test('a team with nothing to pick from says so, and opens no empty picker', async ({ page, api }) => {
	const lonely = await api.post<{ id: number }>(`/items/${TEAMS}`, { name: 'Orchard' });
	const id = await makeItem(api, {});

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'links');

	await field.locator('.jr-add').click();
	await choose(page, 'Sandbox JSON Relations Teams › Guests');
	await pickOne(page, 'Orchard');

	await expect(page.getByText('Guests: nothing is listed there for what was picked.')).toBeVisible();
	await expect(drawers(page)).toHaveCount(0);

	await api.delete(`/items/${TEAMS}/${lonely.id}`);
});

/**
 * Counts the drawers which slide in and out from here on. The app marks a drawer with a class while it does, and one
 * which is mounted open, or taken away to close it, never gets either.
 */
async function countSlides(page: Page) {
	await page.evaluate(() => {
		const seen = { in: new WeakSet<Element>(), out: new WeakSet<Element>() };
		const counter = window as unknown as { slides: { in: number; out: number } };
		counter.slides = { in: 0, out: 0 };

		const look = (node: Node) => {
			if (!(node instanceof Element)) return;

			for (const [way, mark] of [
				['in', 'dialog-enter-active'],
				['out', 'dialog-leave-active'],
			] as const) {
				if (node.classList.contains(mark) && !seen[way].has(node)) {
					seen[way].add(node);
					counter.slides[way]++;
				}
			}
		};

		new MutationObserver((records) => {
			for (const record of records) {
				look(record.target);
				record.addedNodes.forEach(look);
			}
		}).observe(document.getElementById('dialog-outlet')!, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
	});

	return () => page.evaluate(() => (window as unknown as { slides: { in: number; out: number } }).slides);
}

test('the drawers of the field slide in and out, the first time as every time after', async ({ page, api }) => {
	const { people } = world;
	const id = await makeItem(api, { maker: [person(people.Ada)] });

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'links');
	const slides = await countSlides(page);

	// The picker, twice, closed once by its cross and once by a pick.
	await field.locator('.jr-add').click();
	await choose(page, 'Sandbox JSON Relations People');
	await expect(offered(page)).toHaveCount(5);
	await expect.poll(slides).toEqual({ in: 1, out: 0 });

	await topDrawer(page).locator('> .cancel button').click();
	await expect(drawers(page)).toHaveCount(0);
	await expect.poll(slides).toEqual({ in: 1, out: 1 });

	await field.locator('.jr-add').click();
	await choose(page, 'Sandbox JSON Relations People');
	await pick(page, 'Bram');
	await expect(drawers(page)).toHaveCount(0);
	await expect.poll(slides).toEqual({ in: 2, out: 2 });

	// Both steps of a pick through a team.
	await field.locator('.jr-add').click();
	await choose(page, 'Sandbox JSON Relations Teams › Guests');
	await pickOne(page, 'Harbour');
	await expect(offered(page).filter({ hasText: 'Esme' })).toHaveCount(1);
	await pick(page, 'Esme');
	await expect(drawers(page)).toHaveCount(0);
	await expect.poll(slides).toEqual({ in: 4, out: 4 });

	// The drawer of an item.
	await rowsOf(fieldOf(page, 'maker')).first().click();
	await expect(fieldOf(topDrawer(page), 'name').locator('input')).toHaveValue('Ada');
	await expect.poll(slides).toEqual({ in: 5, out: 4 });

	await topDrawer(page).locator('> .cancel button').click();
	await expect(drawers(page)).toHaveCount(0);
	await expect.poll(slides).toEqual({ in: 5, out: 5 });
});

test('fields on a link: edited in a drawer, kept in the value, shown as the prefix, and a required one is asked for', async ({ page, api }) => {
	const { people } = world;
	// A value of a field which the options no longer list stays through every edit.
	const id = await makeItem(api, { roles: [person(people.Ada, { fields: { retired: true } }), person(people.Bram)] });

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'roles');
	const ada = rowsOf(field).nth(0);
	const bram = rowsOf(field).nth(1);

	// Role is required and neither has one: nothing refuses such an entry, so each row says what it needs.
	await expect(ada.locator('.jr-prefix')).toHaveCount(0);
	await expect(ada.locator('.jr-warning')).toBeVisible();
	await expect(bram.locator('.jr-warning')).toBeVisible();

	// The app has one timer for every tooltip of the page, and whatever is drawn again with one stops it
	// (app/src/directives/tooltip.ts:29-51 in Directus 11.17.4). A page which has just loaded still draws, so the
	// pointer comes back until the tooltip is there.
	await expect(async () => {
		await page.mouse.move(0, 0);
		await ada.locator('.jr-warning').hover();
		await expect(page.locator('#tooltip')).toContainText('Needs a value: Role.', { timeout: 1500 });
	}).toPass();

	await ada.locator('.jr-fields').click();

	const drawer = topDrawer(page);
	const role = fieldOf(drawer, 'role').locator('input');
	const weight = fieldOf(drawer, 'weight').locator('input');

	// Role is required: without it the drawer stays, and says so.
	await weight.fill('2');
	await drawer.locator('.jr-save-fields').click();
	await expect(drawer.locator('.validation-errors, .v-notice.danger').first()).toBeVisible();
	await expect(drawers(page)).toHaveCount(1);

	await role.fill('Lead');
	await drawer.locator('.jr-save-fields').click();
	await expect(drawers(page)).toHaveCount(0);

	await expect(ada.locator('.jr-prefix')).toHaveText('Lead:');
	await expect(ada.locator('.jr-warning')).toHaveCount(0);
	await expect(bram.locator('.jr-warning')).toBeVisible();
	// The drawer opened the fields, not the item.
	await expect(ada).toContainText('Ada');

	await save(page);
	expect(await stored(api, id, 'roles')).toEqual([person(people.Ada, { fields: { retired: true, role: 'Lead', weight: 2 } }), person(people.Bram)]);

	// A value which is taken away leaves the value, and the drawer shows what is stored.
	await ada.locator('.jr-fields').click();
	await expect(fieldOf(topDrawer(page), 'role').locator('input')).toHaveValue('Lead');
	await fieldOf(topDrawer(page), 'weight').locator('input').fill('');
	await topDrawer(page).locator('.jr-save-fields').click();
	await expect(drawers(page)).toHaveCount(0);

	await save(page);
	expect(await stored(api, id, 'roles')).toEqual([person(people.Ada, { fields: { retired: true, role: 'Lead' } }), person(people.Bram)]);
});

test('inside a Repeater: a row holds a single link with a field, picked and edited in the drawer of the row', async ({ page, api }) => {
	const { people } = world;
	const id = await makeItem(api, {});

	await openItem(page, MAIN, id);
	const repeater = fieldOf(page, 'rows');

	await repeater.getByRole('button', { name: 'Create New' }).click();
	const row = topDrawer(page);
	await fieldOf(row, 'label').locator('input').fill('Morning round');

	// The interface sits in the form of the row, and opens its picker on top of the row's drawer.
	const who = fieldOf(row, 'who');
	await expect(who.locator('.jr-single')).toBeVisible();
	await who.locator('.jr-add').click();
	await expect(drawers(page)).toHaveCount(2);
	await pickOne(page, 'Dov');
	await expect(drawers(page)).toHaveCount(1);

	await expect(rowsOf(who)).toHaveCount(1);
	await expect(rowsOf(who).first()).toContainText('Dov');

	// With one link, its fields are under it: no third drawer. The form there refuses nothing, so the link says that
	// its role is still needed, until it has one.
	await expect(who.locator('.jr-warning')).toBeVisible();
	await who.locator('.jr-inline .field[data-field="role"] input').fill('Lead');
	await expect(who.locator('.jr-warning')).toHaveCount(0);
	await expect(drawers(page)).toHaveCount(1);

	await confirm(row);
	await expect(drawers(page)).toHaveCount(0);
	await save(page);

	expect(await stored(api, id, 'rows')).toEqual([{ label: 'Morning round', who: [person(people.Dov, { fields: { role: 'Lead' } })] }]);

	// Opened again, the row shows what it holds, and the link can be replaced without losing its field.
	await repeater.locator('.v-list-item').first().click();
	const again = fieldOf(topDrawer(page), 'who');
	await expect(rowsOf(again).first()).toContainText('Dov');
	await expect(again.locator('.jr-inline .field[data-field="role"] input')).toHaveValue('Lead');

	await again.locator('.jr-replace').click();
	await pickOne(page, 'Esme');
	await expect(rowsOf(again).first()).toContainText('Esme');
	await confirm(topDrawer(page));
	await save(page);

	expect(await stored(api, id, 'rows')).toEqual([{ label: 'Morning round', who: [person(people.Esme, { fields: { role: 'Lead' } })] }]);
});

test('a filter of the field reads the form: {{ field }} is the value which is in it right now', async ({ page, api }) => {
	// A field of its own, so the filter is the only thing this test adds.
	await api.post(`/fields/${MAIN}`, {
		field: 'by_region',
		type: 'json',
		schema: {},
		meta: {
			interface: 'list-json-relations',
			special: ['cast-json'],
			options: { collections: [{ collection: PEOPLE, filter: { name: { _starts_with: '{{ region }}' } } }] },
		},
	});

	const id = await makeItem(api, { region: 'C' });

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'by_region');

	await field.locator('.jr-add').click();
	await expect(offered(page)).toHaveCount(1);
	await expect(offered(page).first()).toContainText('Cleo');
	await topDrawer(page).locator('.header-bar .v-button:has(i[data-icon="close"]) button, > .cancel button').first().click();
	await expect(drawers(page)).toHaveCount(0);

	// Not saved yet, and the picker already follows it.
	await fieldOf(page, 'region').locator('input').fill('D');
	await field.locator('.jr-add').click();
	await expect(offered(page)).toHaveCount(1);
	await expect(offered(page).first()).toContainText('Dov');
});
