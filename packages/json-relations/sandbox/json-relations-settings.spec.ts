// Browser tests of what surrounds the field (see ../../../sandbox/README.md): the display in a table, the options of
// the interface with the tree of Collections which is built there, and where the interface is offered.
import { expect, test } from '../../../sandbox/support/fixtures.ts';
import {
	confirm,
	drag,
	drawers,
	DUTIES,
	fieldOf,
	from,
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
		{ region: 'three', links: [person(people.Esme, from(teams.Lantern))], roles: null },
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

test('the options are a plain form under the tree of Collections, each stored under its key', async ({ page, api }) => {
	const drawer = drawers(page).first();
	const options = drawer.locator('.json-relations-options');
	const option = (key: string) => options.locator(`.field[data-field="${key}"]`).first();

	await page.goto(`/admin/settings/data-model/${MAIN}/roles`);
	await drawer.getByText('Interface', { exact: true }).first().click();

	// Every option is there at once: no section has to be opened.
	await expect(options.locator('.group-detail')).toHaveCount(0);
	await expect(option('enableSelect')).toContainText('Selecting Items');
	await expect(option('enableCreate')).toContainText('Creating Items');
	await expect(option('allowDuplicates')).toContainText('Allow Duplicates');
	await expect(option('enableLink')).toContainText('Item link');
	await expect(option('limit').locator('input')).toHaveValue('15');
	await expect(option('viewLimit').locator('input')).toHaveValue('-1');

	// Prefix and the label of the add button stand side by side, and Prefix names the extra field of the place.
	const [prefix, label] = [(await option('prefix').boundingBox())!, (await option('addLabel').boundingBox())!];
	expect(Math.abs(prefix.y - label.y)).toBeLessThan(2);
	expect(label.x).toBeGreaterThan(prefix.x + prefix.width - 1);
	await expect(option('prefix')).toContainText('Role');

	// It offers the extra fields and nothing else: they are all a prefix can name.
	await option('prefix').locator('i[data-icon="add_box"]').click();
	const menu = page.locator('.v-menu-content').filter({ hasText: 'Fields' }).last();
	await expect(menu.locator('.v-list-group')).toHaveCount(1);
	await expect(menu).not.toContainText('Item Key');
	await expect(menu).not.toContainText('Collection');
	await option('prefix').locator('i[data-icon="add_box"]').click();
	await expect(menu).toBeHidden();

	await option('maxItems').locator('input').fill('4');
	await option('addLabel').locator('input').fill('Add a person');

	// The one place of the field, with what it holds.
	const lines = options.locator('.jro-line');
	await expect(lines).toHaveCount(1);
	await expect(lines.first()).toContainText('Sandbox JSON Relations People');
	await expect(lines.first()).toContainText('2 extra fields');

	// Its drawer lists the two extra fields by their keys, and a row of them opens as the form of a field.
	await lines.first().click();
	const place = drawers(page).nth(1);
	const rows = fieldOf(place, 'fields').locator('.v-list-item');
	await expect(rows).toHaveCount(2);
	await expect(rows.nth(0)).toContainText('role');

	await rows.nth(1).click();
	const row = drawers(page).nth(2);
	await expect(fieldOf(row, 'field').locator('input')).toHaveValue('weight');
	await fieldOf(row, 'note').locator('input').fill('In kilograms');
	await confirm(row);
	await expect(drawers(page)).toHaveCount(2);

	await place.locator('.jro-confirm').click();
	await expect(drawers(page)).toHaveCount(1);

	// Saving the field.
	await confirm(drawer);
	await expect(drawers(page)).toHaveCount(0);

	expect((await api.get(`/fields/${MAIN}/roles`)).meta.options).toEqual({
		// The drawer of the stock Repeater writes the defaults of a row's switches along when it is confirmed.
		collections: [{ collection: PEOPLE, fields: [ROLE, { ...WEIGHT, meta: { ...WEIGHT.meta, note: 'In kilograms', required: false } }] }],
		prefix: '{{ fields.role }}:',
		maxItems: 4,
		addLabel: 'Add a person',
	});
});

test('building Collections: a collection, the list fields under it, and theirs, each offered once', async ({ page, api }) => {
	const drawer = drawers(page).first();
	const options = drawer.locator('.json-relations-options');
	const lines = options.locator('.jro-line');
	const place = drawers(page).nth(1);
	const choices = page.locator('.v-menu-content .v-list-item:not(:has(input))');

	/** Opens the dropdown of what a place is, in its drawer. */
	const openChoices = async (key: 'collection' | 'field') => fieldOf(place, key).locator('.v-select .v-input').first().click();

	await page.goto(`/admin/settings/data-model/${MAIN}/one`);
	await drawer.getByText('Interface', { exact: true }).first().click();
	await expect(lines).toHaveCount(1);

	// A collection: chosen from a dropdown with a search box, in which People, a place already, is not offered again.
	const title = place.locator('.header-bar .type-title');

	await options.locator('.jro-add').click();
	await expect(title).toHaveText('Collection');
	await expect(place.locator('.field[data-field="template"]')).toHaveCount(0);
	await openChoices('collection');

	const search = page.locator('.v-menu-content input');
	await search.fill('sandbox json relations');
	await expect(choices.filter({ hasText: 'Sandbox JSON Relations Teams' })).toHaveCount(1);
	await expect(choices.filter({ hasText: 'Sandbox JSON Relations People' })).toHaveCount(0);
	await choices.filter({ hasText: 'Sandbox JSON Relations Teams' }).click();

	// With a collection chosen, its template and filter are there. It is only a step: it cannot be linked.
	await expect(fieldOf(place, 'template')).toBeVisible();
	await expect(fieldOf(place, 'filter')).toBeVisible();
	await fieldOf(place, 'selectable').locator('.v-checkbox').click();
	await place.locator('.jro-confirm').click();

	await expect(lines).toHaveCount(2);
	await expect(lines.nth(1)).toContainText('Sandbox JSON Relations Teams');
	await expect(lines.nth(1)).toContainText('not selectable');

	// Under it: the fields of a team which list items, each with the collection it lists.
	await lines.nth(1).locator('.jro-add-field').click();
	await openChoices('field');
	// Until a field is chosen the drawer is named for what it asks for.
	await expect(title).toHaveText('Field');
	// A Many to Any field, the roster, is there once for each collection it lists, and so is a field of this interface, the contacts.
	await expect(choices).toHaveText([
		/Members → Sandbox JSON Relations People/,
		/Guests → Sandbox JSON Relations People/,
		/Roster → Sandbox JSON Relations People/,
		/Roster → Sandbox JSON Relations Duties/,
		/Contacts → Sandbox JSON Relations People/,
		/Contacts → Sandbox JSON Relations Duties/,
	]);
	await choices.filter({ hasText: 'Members' }).click();
	// The drawer of a place under another is named after the items which are picked there.
	await expect(title).toHaveText('Sandbox JSON Relations People');
	await place.locator('.jro-confirm').click();

	await expect(lines).toHaveCount(3);
	await expect(lines.nth(2)).toContainText('Members');
	await expect(lines.nth(2)).toHaveAttribute('data-depth', '1');

	// Members is a place there now, and is not offered a second time.
	await lines.nth(1).locator('.jro-add-field').click();
	await openChoices('field');
	await expect(choices).toHaveText([
		/Guests → Sandbox JSON Relations People/,
		/Roster → Sandbox JSON Relations People/,
		/Roster → Sandbox JSON Relations Duties/,
		/Contacts → Sandbox JSON Relations People/,
		/Contacts → Sandbox JSON Relations Duties/,
	]);

	// The duties of the roster become a place: its people stay on offer, the duties do not.
	await choices.filter({ hasText: 'Roster → Sandbox JSON Relations Duties' }).click();
	await expect(fieldOf(place, 'template')).toBeVisible();
	await place.locator('.jro-confirm').click();

	await expect(lines).toHaveCount(4);
	await expect(lines.nth(3)).toContainText('Roster');
	await expect(lines.nth(3)).toContainText('Sandbox JSON Relations Duties');
	// A duty lists nothing, so nothing goes under it.
	await expect(lines.nth(3).locator('.jro-add-field')).not.toHaveClass(/has-click/);

	await lines.nth(1).locator('.jro-add-field').click();
	await openChoices('field');
	await expect(choices).toHaveText([
		/Guests → Sandbox JSON Relations People/,
		/Roster → Sandbox JSON Relations People/,
		/Contacts → Sandbox JSON Relations People/,
		/Contacts → Sandbox JSON Relations Duties/,
	]);
	await page.keyboard.press('Escape');
	await place.locator('> .cancel button').click();
	await expect(drawers(page)).toHaveCount(1);

	// Opened again, the place shows what it is, and can become the other collection of its field or stay.
	await lines.nth(3).click();
	await expect(fieldOf(place, 'field').locator('input').first()).toHaveValue(/Roster → Sandbox JSON Relations Duties/);
	await expect(title).toHaveText('Sandbox JSON Relations Duties');
	await place.locator('> .cancel button').click();
	await expect(drawers(page)).toHaveCount(1);

	// Under the members: the field of a person which lists items. Under that there is nothing left to nest.
	await lines.nth(2).locator('.jro-add-field').click();
	await openChoices('field');
	await expect(choices).toHaveText([/Duties → Sandbox JSON Relations Duties/]);
	await choices.first().click();
	await place.locator('.jro-confirm').click();

	await expect(lines).toHaveCount(5);
	await expect(lines.nth(3)).toHaveAttribute('data-depth', '2');
	await expect(lines.nth(3).locator('.jro-add-field')).not.toHaveClass(/has-click/);
	await expect(lines.nth(4)).toContainText('Roster');

	// A place with places under it cannot become another one.
	await lines.nth(1).click();
	await expect(fieldOf(place, 'collection').locator('input')).toBeDisabled();
	await place.locator('> .cancel button').click();
	await expect(drawers(page)).toHaveCount(1);

	// The order of the collections is the order of the menu. A row is moved by its handle, with everything under it:
	// the teams are dragged above the people, and go first.
	await expect(lines.locator('.jro-up, .jro-down')).toHaveCount(0);
	await drag(page, lines.nth(1).locator('.jro-handle'), lines.nth(0), 'above');
	await expect(lines.nth(0)).toContainText('Sandbox JSON Relations Teams');
	await expect(lines.nth(1)).toContainText('Members');
	await expect(lines.nth(4)).toContainText('Sandbox JSON Relations People');
	// The drag opened no drawer of a place.
	await expect(drawers(page)).toHaveCount(1);

	// A row under another moves among the rows beside it: the roster above the members, which have a row under them.
	await drag(page, lines.nth(3).locator('.jro-handle'), lines.nth(1), 'above');
	await expect(lines.nth(1)).toContainText('Roster');
	await expect(lines.nth(2)).toContainText('Members');
	await expect(lines.nth(3)).toHaveAttribute('data-depth', '2');
	await expect(lines.nth(4)).toContainText('Sandbox JSON Relations People');

	// And back below them, dragged down past both of their rows.
	await drag(page, lines.nth(1).locator('.jro-handle'), lines.nth(3), 'below');
	await expect(lines.nth(1)).toContainText('Members');
	await expect(lines.nth(3)).toContainText('Roster');

	// The arrow keys on a handle move its row one place, and the handle keeps the focus. They stop at the ends.
	await lines.nth(0).locator('.jro-handle').focus();
	await page.keyboard.press('ArrowDown');
	await expect(lines.nth(0)).toContainText('Sandbox JSON Relations People');
	await expect(lines.nth(1)).toContainText('Sandbox JSON Relations Teams');
	await expect(lines.nth(1).locator('.jro-handle')).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(lines.nth(1)).toContainText('Sandbox JSON Relations Teams');
	await page.keyboard.press('ArrowUp');
	await expect(lines.nth(0)).toContainText('Sandbox JSON Relations Teams');
	await expect(lines.nth(0).locator('.jro-handle')).toBeFocused();

	await confirm(drawer);
	await expect(drawers(page)).toHaveCount(0);

	expect((await api.get(`/fields/${MAIN}/one`)).meta.options).toEqual({
		// A place under another stores its field, and the collection of the items which that lists.
		collections: [
			{
				collection: TEAMS,
				selectable: false,
				children: [
					{ field: 'members', collection: PEOPLE, children: [{ field: 'duties', collection: DUTIES }] },
					{ field: 'roster', collection: DUTIES },
				],
			},
			{ collection: PEOPLE },
		],
		maxItems: 1,
	});

	// Removing a place takes what is under it along.
	await page.goto(`/admin/settings/data-model/${MAIN}/one`);
	await drawer.getByText('Interface', { exact: true }).first().click();
	await lines.nth(1).locator('.jro-remove').click();
	await expect(lines).toHaveCount(3);
	await confirm(drawer);
	await expect(drawers(page)).toHaveCount(0);

	expect((await api.get(`/fields/${MAIN}/one`)).meta.options.collections).toEqual([
		{ collection: TEAMS, selectable: false, children: [{ field: 'roster', collection: DUTIES }] },
		{ collection: PEOPLE },
	]);

	// The field is put back as the other tests expect it.
	await api.patch(`/fields/${MAIN}/one`, { meta: { options: { collections: [{ collection: PEOPLE }], maxItems: 1 } } });
});

test('a template of a place is made of the fields of the collection which is picked there', async ({ page, api }) => {
	const drawer = drawers(page).first();
	const lines = drawer.locator('.json-relations-options .jro-line');
	const place = drawers(page).nth(1);

	await page.goto(`/admin/settings/data-model/${MAIN}/links`);
	await drawer.getByText('Interface', { exact: true }).first().click();

	// Teams, the guests of a team under it, and People.
	await expect(lines).toHaveCount(3);
	await expect(lines.nth(1)).toContainText('Guests');
	await expect(lines.nth(1)).toContainText('Sandbox JSON Relations People');

	// The guests are people: the stock template input offers the fields of a person.
	await lines.nth(1).click();
	await expect(fieldOf(place, 'field').locator('input')).toHaveValue('Guests → Sandbox JSON Relations People');
	await fieldOf(place, 'template').locator('.v-icon:has(i[data-icon^="add"])').first().click();
	await expect(page.locator('.v-menu-content .v-list-item', { hasText: 'Team' })).toHaveCount(1);
	await page.locator('.v-menu-content .v-list-item', { hasText: 'Name' }).first().click();
	await place.locator('.jro-confirm').click();

	await confirm(drawer);
	await expect(drawers(page)).toHaveCount(0);

	const stored = (await api.get(`/fields/${MAIN}/links`)).meta.options;
	// The row had only its field: saved from its form, it also says which collection that lists.
	expect(stored.collections).toEqual([
		{ collection: TEAMS, children: [{ field: 'guests', collection: PEOPLE, template: '{{name}}' }] },
		{ collection: PEOPLE },
	]);

	await api.patch(`/fields/${MAIN}/links`, {
		meta: { options: { collections: [{ collection: TEAMS, children: [{ field: 'guests' }] }, { collection: PEOPLE }] } },
	});
	expect(await makeItem(api, {})).toBeGreaterThan(0);
});

test('the interface is offered for a new JSON field with the relational interfaces, and for a field of a Repeater', async ({ page }) => {
	// A new field: the list of interfaces, by group.
	await page.goto(`/admin/settings/data-model/${MAIN}/+`);
	const relational = topDrawer(page).locator('.group', { hasText: 'Relational' });
	await expect(relational.getByText('Builder (JSON)', { exact: true })).toBeVisible();
	await expect(topDrawer(page).locator('.group', { hasText: 'Selection' }).getByText('Builder (JSON)', { exact: true })).toHaveCount(0);

	// A field of a Repeater: the options of `rows`, then the row of its field `who`.
	await page.goto(`/admin/settings/data-model/${MAIN}/rows`);
	await topDrawer(page).getByText('Interface', { exact: true }).first().click();
	await topDrawer(page).locator('.v-list-item', { hasText: 'who' }).first().click();

	const row = drawers(page).last();
	await row.getByText('Interface', { exact: true }).first().click();
	await expect(fieldOf(row, 'interface').locator('input')).toHaveValue('Builder (JSON)');

	// Its options are the same form and the same tree, inside the dialog of the Repeater's field.
	await expect(row.locator('.json-relations-options .jro-line')).toContainText('Sandbox JSON Relations People');
	await expect(row.locator('.json-relations-options .field[data-field="maxItems"] input')).toHaveValue('1');
});
