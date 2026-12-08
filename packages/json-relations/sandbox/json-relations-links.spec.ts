// Browser tests of what a stock relational interface cannot do (see ../../../sandbox/README.md): picking through
// another item, fields on each link, use inside a Repeater, and a filter which reads the form.
import { expect, openItem, test } from '../../../sandbox/support/fixtures.ts';
import {
	choose,
	confirm,
	drawers,
	fieldOf,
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
	stored,
	team,
	topDrawer,
	type World,
} from './json-relations-support.ts';

let world: World;

test.beforeAll(async ({ api }) => {
	world = await makeWorld(api);
});

test('picking through a Many to Many field: a team first, then only its guests, and the entry remembers the team', async ({ page, api }) => {
	const { people, teams } = world;
	const id = await makeItem(api, {});

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'links');
	const through = 'Sandbox JSON Relations People from Sandbox JSON Relations Teams';

	await field.locator('.jr-add').click();
	await choose(page, through);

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
	await expect(rowsOf(field).first().locator('.jr-via')).toHaveText(/from\s*Harbour/);

	// Through Harbour again, Cleo is no longer on offer.
	await field.locator('.jr-add').click();
	await choose(page, through);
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

	expect(await stored(api, id, 'links')).toEqual([
		person(people.Cleo, { via: team(teams.Harbour) }),
		person(people.Esme, { via: team(teams.Harbour) }),
		person(people.Cleo),
	]);
});

test('picking through with a filter: {{ $THROUGH }} is the team which was picked, and there is no direct pick', async ({ page, api }) => {
	const { people, teams } = world;
	const id = await makeItem(api, {});

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'by_filter');

	// The one way to add needs no menu.
	await field.locator('.jr-add').click();
	await expect(page.locator('.v-menu-content .v-list-item')).toHaveCount(0);
	await pickOne(page, 'Lantern');

	// Those whose own team is Lantern.
	await expect(offered(page)).toHaveCount(2);
	await pick(page, 'Dov', 'Cleo');
	await expect(rowsOf(field)).toHaveCount(2);

	await save(page);

	const value = await stored(api, id, 'by_filter');
	expect(value).toHaveLength(2);
	expect(value).toEqual(expect.arrayContaining([person(people.Cleo, { via: team(teams.Lantern) }), person(people.Dov, { via: team(teams.Lantern) })]));
});

test('a team with nothing to pick from says so, and opens no empty picker', async ({ page, api }) => {
	const lonely = await api.post<{ id: number }>(`/items/sandbox_json_relations_teams`, { name: 'Orchard' });
	const id = await makeItem(api, {});

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'links');

	await field.locator('.jr-add').click();
	await choose(page, 'Sandbox JSON Relations People from Sandbox JSON Relations Teams');
	await pickOne(page, 'Orchard');

	await expect(page.getByText('Nothing of Sandbox JSON Relations People belongs to what was picked.')).toBeVisible();
	await expect(drawers(page)).toHaveCount(0);

	await api.delete(`/items/sandbox_json_relations_teams/${lonely.id}`);
});

test('fields on a link: edited in a drawer, kept in the value, shown as the prefix, and a required one is asked for', async ({ page, api }) => {
	const { people } = world;
	// A value of a field which the options no longer list stays through every edit.
	const id = await makeItem(api, { roles: [person(people.Ada, { fields: { retired: true } }), person(people.Bram)] });

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'roles');
	const ada = rowsOf(field).nth(0);

	await expect(ada.locator('.jr-prefix')).toHaveCount(0);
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

	// With one link, its fields are under it: no third drawer.
	await who.locator('.jr-inline .field[data-field="role"] input').fill('Lead');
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
			options: { collections: [PEOPLE], collectionSettings: [{ collection: PEOPLE, filter: { name: { _starts_with: '{{ region }}' } } }] },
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
