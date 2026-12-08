// Browser tests of the field for a user who is no administrator (see ../../../sandbox/README.md): what such a user may
// not read is shown as such, is not asked for and is not offered, and what they may read works as for anyone.
import { expect, openItem, test } from '../../../sandbox/support/fixtures.ts';
import {
	drawers,
	fieldOf,
	MAIN,
	makeItem,
	makeReader,
	makeWorld,
	offered,
	PEOPLE,
	person,
	pick,
	READER,
	rowsOf,
	save,
	stored,
	team,
	TEAMS,
	topDrawer,
	type World,
} from './json-relations-support.ts';

let world: World;

test.beforeAll(async ({ api }) => {
	world = await makeWorld(api);
	await makeReader(api);
});

test('a user who may read the people and not the teams: what is theirs to read works, the rest is shown as it is and never asked for', async ({
	page,
	api,
}) => {
	const { people, teams } = world;
	const id = await makeItem(api, { links: [team(teams.Harbour), person(people.Ada)], maker: [person(people.Dov)] });

	// The page is signed in as the administrator: from here on it is the reader.
	const signedIn = await page.context().request.post('/auth/login', { data: { ...READER, mode: 'session' } });
	expect(signedIn.ok()).toBe(true);

	const asked: string[] = [];
	const refused: string[] = [];

	page.on('request', (request) => asked.push(new URL(request.url()).pathname));
	page.on('response', (response) => {
		if (response.status() >= 400 && response.url().includes('/items/')) refused.push(`${response.status()} ${new URL(response.url()).pathname}`);
	});

	await openItem(page, MAIN, id);
	const field = fieldOf(page, 'links');
	const rows = rowsOf(field);

	// A person is drawn as for anyone. A team is not theirs to read: its key, greyed, and nothing to open.
	await expect(rows).toHaveCount(2);
	await expect(rows.nth(1)).toContainText('Ada');
	await expect(rows.nth(0).locator('.jr-unavailable')).toContainText(teams.Harbour);
	await expect(rows.nth(0).locator('.jr-unavailable')).toContainText('unavailable');
	await expect(rows.nth(0)).not.toHaveClass(/clickable/);
	await expect(rows.nth(1)).toHaveClass(/clickable/);

	// The field offers three ways to add to an administrator: teams, people through a team, and people. Two of them
	// lead through the teams, so the reader has one, and with one there is a button and no menu.
	await field.locator('.jr-add').click();
	await expect(page.locator('.v-menu-content .v-list-item')).toHaveCount(0);
	await expect(topDrawer(page)).toBeVisible();
	await expect(offered(page).filter({ hasText: 'Bram' })).toHaveCount(1);
	await pick(page, 'Bram');
	await expect(drawers(page)).toHaveCount(0);
	await expect(rows).toHaveCount(3);

	// A template which names a field of a team draws what the reader may read of it, and costs no label.
	const maker = fieldOf(page, 'maker');
	await expect(rowsOf(maker).first()).toContainText('Dov of');
	await expect(rowsOf(maker).first().locator('.jr-unavailable')).toHaveCount(0);

	// An item is made in a collection only by who may make one there.
	await expect(maker.locator('.jr-add')).toBeVisible();
	await expect(maker.locator('.jr-create')).toHaveCount(0);

	// A person opens, as for anyone. Whether it can be changed there is the stock drawer's to say, by what the reader may do.
	await rows.nth(1).click();
	await expect(fieldOf(topDrawer(page), 'name').locator('input')).toHaveValue('Ada');
	await topDrawer(page).locator('> .cancel button').click();
	await expect(drawers(page)).toHaveCount(0);

	await save(page);
	expect(await stored(api, id, 'links')).toEqual([team(teams.Harbour), person(people.Ada), person(people.Bram)]);

	// Nothing was asked of the teams, and the API refused nothing which the field asked for.
	expect(asked.filter((path) => path.includes(`/items/${TEAMS}`))).toEqual([]);
	expect(asked.some((path) => path.includes(`/items/${PEOPLE}`))).toBe(true);
	expect(refused).toEqual([]);
});
