// Browser tests of what surrounds the field (see ../../../sandbox/README.md): the display in a table, the form of the
// interface's options, and where the interface is offered.
import { expect, test } from '../../../sandbox/support/fixtures.ts';
import {
	confirm,
	drawers,
	fieldOf,
	MAIN,
	makeItem,
	makeWorld,
	PEOPLE,
	person,
	ROLE,
	team,
	TEAMS,
	topDrawer,
	WEIGHT,
	type World,
} from './json-relations-support.ts';

let world: World;

test.beforeAll(async ({ api }) => {
	world = await makeWorld(api);
});

test('the display draws the labels of a table with one request for each collection, and sums up what does not fit', async ({ page, api }) => {
	const { people, teams } = world;

	await api.post(`/items/${MAIN}`, [
		{
			region: 'one',
			links: [team(teams.Harbour), person(people.Ada), person(people.Bram), person(people.Cleo), person(people.Dov)],
			roles: [person(people.Ada, { fields: { role: 'Lead' } })],
		},
		{ region: 'two', links: [person(people.Ada), person('99999')], roles: [person(people.Esme), person(people.Bram)] },
		{ region: 'three', links: [person(people.Esme, { via: team(teams.Lantern) })], roles: null },
		{ region: 'four', links: null, roles: [person(people.Cleo)] },
	]);

	// `capped` is shown as a number.
	await api.patch(`/fields/${MAIN}/capped`, { meta: { display_options: { format: 'count' } } });
	await api.patch(`/items/${MAIN}`, { query: { filter: { region: { _eq: 'one' } } }, data: { capped: [person(people.Ada), person(people.Bram)] } });

	await api.post('/presets', {
		collection: MAIN,
		layout: 'tabular',
		layout_query: { tabular: { fields: ['region', 'links', 'roles', 'capped'], sort: ['id'] } },
		layout_options: { tabular: { widths: { links: 520, roles: 300 } } },
	});

	const asked: string[] = [];
	page.on('request', (request) => {
		const url = decodeURIComponent(request.url());
		if (url.includes('[_in]')) asked.push(url.includes(`/items/${PEOPLE}?`) ? 'people' : url.includes(`/items/${TEAMS}?`) ? 'teams' : 'other');
	});

	await page.goto(`/admin/content/${MAIN}`);
	const rowOf = (region: string) => page.locator('main .v-table tbody tr.table-row').filter({ hasText: region });

	// Three labels, then how many more.
	const first = rowOf('one').locator('.json-relations-labels').first();
	await expect(first.locator('.jrl-chip')).toHaveCount(3);
	await expect(first.locator('.jrl-chip').nth(0)).toHaveText('Harbour');
	await expect(first.locator('.jrl-chip').nth(1)).toHaveText('Ada');
	await expect(first.locator('.jrl-more')).toHaveText('+2 more');

	// The prefix of the field, and an item which is not there by its key.
	await expect(rowOf('one').locator('.json-relations-labels').nth(1)).toHaveText(/Lead:\s*Ada/);
	await expect(rowOf('two').locator('.jrl-off')).toHaveText('99999');
	await expect(rowOf('three').locator('.jrl-chip')).toHaveText('Esme');
	await expect(rowOf('four').locator('.jrl-chip')).toHaveText('Cleo');

	// The number of entries, in the app's own words.
	await expect(rowOf('one').locator('.jrl-count')).toHaveText('2 Items');

	// Four rows and eleven labels: the people in one request, the team in another.
	expect(asked.filter((entry) => entry !== 'other').sort()).toEqual(['people', 'teams']);
});

test('the options form: every option in its section, stored under its key, and Edit Fields in the shape of a field', async ({ page, api }) => {
	const drawer = topDrawer(page);
	const option = (key: string) => drawer.locator(`.json-relations-options .field[data-field="${key}"]`).first();
	const openSection = async (name: string) => drawer.locator('.json-relations-options .group-detail > .toggle-btn', { hasText: name }).click();

	await page.goto(`/admin/settings/data-model/${MAIN}/roles`);
	await drawer.getByText('Interface', { exact: true }).first().click();

	// Collections is open, the other sections are closed until asked for.
	await expect(option('collections')).toBeVisible();
	await expect(option('collectionSettings')).toBeVisible();
	await expect(option('maxItems')).toBeHidden();

	await openSection('Items');
	await expect(option('enableSelect')).toContainText('Selecting Items');
	await expect(option('enableCreate')).toContainText('Creating Items');
	await expect(option('allowDuplicates')).toContainText('Allow Duplicates');
	await expect(option('enableLink')).toContainText('Item link');
	await option('maxItems').locator('input').fill('4');

	await openSection('Display');
	await expect(option('limit').locator('input')).toHaveValue('15');
	await expect(option('viewLimit').locator('input')).toHaveValue('-1');
	// Prefix shows the template which is stored, with the extra field by its name.
	await expect(option('prefix')).toContainText('Role');
	await option('addLabel').locator('input').fill('Add a person');

	// Edit Fields lists the two fields by their keys, and a row opens as the form of a field.
	await openSection('Extra Fields');
	const rows = option('fields').locator('.v-list-item');
	await expect(rows).toHaveCount(2);
	await expect(rows.nth(0)).toContainText('role');

	await rows.nth(1).click();
	const row = drawers(page).last();
	await expect(fieldOf(row, 'field').locator('input')).toHaveValue('weight');
	await fieldOf(row, 'note').locator('input').fill('In kilograms');
	await confirm(row);

	// Saving the field.
	await confirm(drawers(page).first());
	await expect(drawers(page)).toHaveCount(0);

	const { options } = (await api.get(`/fields/${MAIN}/roles`)).meta;

	expect(options).toEqual({
		collections: [PEOPLE],
		prefix: '{{ fields.role }}:',
		maxItems: 4,
		addLabel: 'Add a person',
		// The drawer of the stock Repeater writes the defaults of a row's switches along when it is confirmed.
		fields: [ROLE, { ...WEIGHT, meta: { ...WEIGHT.meta, note: 'In kilograms', required: false } }],
	});
});

test('Collection Settings: a row picks one of the collections of the field, and its template and fields follow that collection', async ({ page, api }) => {
	const drawer = topDrawer(page);
	const option = (key: string) => drawer.locator(`.json-relations-options .field[data-field="${key}"]`).first();

	await page.goto(`/admin/settings/data-model/${MAIN}/links`);
	await drawer.getByText('Interface', { exact: true }).first().click();

	const rows = option('collectionSettings').locator('.v-list-item');
	await expect(rows).toHaveCount(1);
	await rows.first().click();

	const row = drawers(page).last();

	// The collection is chosen among the two of the field.
	await fieldOf(row, 'collection').locator('.v-select, .v-input').first().click();
	await expect(page.locator('.v-menu-content .v-list-item')).toHaveCount(2);
	await page.keyboard.press('Escape');

	// The stock field picker lists the fields of the through collection, and holds the one which is stored.
	await expect(fieldOf(row, 'through').locator('input')).toHaveValue('Sandbox JSON Relations Teams');
	await expect(fieldOf(row, 'throughField').locator('input')).toHaveValue('Guests');

	// The stock template input knows the fields of the collection of the row.
	await fieldOf(row, 'template').locator('.v-icon:has(i[data-icon^="add"])').first().click();
	await page.locator('.v-menu-content .v-list-item', { hasText: 'Name' }).first().click();
	await confirm(row);

	await confirm(drawers(page).first());
	await expect(drawers(page)).toHaveCount(0);

	const { options } = (await api.get(`/fields/${MAIN}/links`)).meta;
	expect(options.collectionSettings).toHaveLength(1);
	expect(options.collectionSettings[0]).toMatchObject({ collection: PEOPLE, through: TEAMS, throughField: 'guests', template: '{{name}}' });
	expect(options.collections).toEqual([TEAMS, PEOPLE]);
});

test('the interface is offered for a new JSON field with the relational interfaces, and for a field of a Repeater', async ({ page }) => {
	// A new field: the list of interfaces, by group.
	await page.goto(`/admin/settings/data-model/${MAIN}/+`);
	const relational = topDrawer(page).locator('.group', { hasText: 'Relational' });
	await expect(relational.getByText('Relations (JSON)', { exact: true })).toBeVisible();
	await expect(topDrawer(page).locator('.group', { hasText: 'Selection' }).getByText('Relations (JSON)', { exact: true })).toHaveCount(0);

	// A field of a Repeater: the options of `rows`, then the row of its field `who`.
	await page.goto(`/admin/settings/data-model/${MAIN}/rows`);
	await topDrawer(page).getByText('Interface', { exact: true }).first().click();
	await topDrawer(page).locator('.v-list-item', { hasText: 'who' }).first().click();

	const row = drawers(page).last();
	await row.getByText('Interface', { exact: true }).first().click();
	await expect(fieldOf(row, 'interface').locator('input')).toHaveValue('Relations (JSON)');

	// Its options are the same form, inside the dialog of the Repeater's field.
	await expect(row.locator('.json-relations-options .field[data-field="collections"]')).toBeVisible();
});
