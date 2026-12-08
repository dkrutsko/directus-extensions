// The smoke test of the demo of Builder (JSON) (../demo/demo.mjs): the sandbox builds it from its definition, every
// field of its form draws the interface, also the one inside the Repeater's rows, and every value in its table and in
// each bookmark of the table is drawn by the display. ../../../sandbox/README.md, "Demos", has how demos work.
import { checkDemo } from '../../../sandbox/support/demo.ts';
import { expect, test } from '../../../sandbox/support/fixtures.ts';

test('the demo builds, and every field and every column draws its links', async ({ page, api }) => {
	await checkDemo(page, api, 'json-relations', {
		interfaces: { 'list-json-relations': '.json-relations' },
		displays: { 'json-relations-labels': '.json-relations-labels' },
	});
});

test('the demo shows what its notes say: people of a team, a duty three levels down, a roster, contacts, a prefix, and what is no longer there', async ({
	page,
	api,
}) => {
	const first = (await api.get('/items/demo_json_relations?sort=id&limit=1&fields=id'))[0].id;
	await page.goto(`/admin/content/demo_json_relations/${first}`);
	await page.locator('main .v-form .field').first().waitFor();

	const closed = page.locator('main .group-detail > .toggle-btn:has(.v-divider:not(.active))');
	while ((await closed.count()) > 0) await closed.first().click();

	const rows = (key: string) => page.locator(`main .field[data-field="${key}"] .jr-row`);

	// The owner: a team, two people of another team, and one picked directly, with the template of the field.
	await expect(rows('owner')).toHaveCount(4);
	await expect(rows('owner').nth(0)).toContainText('Harbour');
	await expect(rows('owner').nth(1)).toContainText('Dov Halloran (Lamplighter)');
	await expect(rows('owner').nth(1).locator('.jr-via')).toHaveText(/^\(\s*Lantern\s*\)$/);

	// A duty which was picked through a team and one of its members says so, in that order.
	await expect(rows('duties').nth(0)).toContainText('Open the quay');
	await expect(rows('duties').nth(0).locator('.jr-via')).toHaveText(/^\(\s*Harbour\s*→\s*Ada Lindqvist/);

	// The roster of a team is a Many to Any field: a person and a duty from it are each at a place of their own.
	await expect(rows('roster')).toHaveCount(3);
	await expect(rows('roster').nth(0)).toContainText('Dov Halloran (Lamplighter)');
	await expect(rows('roster').nth(1)).toContainText('Plot the route');
	await expect(rows('roster').nth(1).locator('.jr-via')).toHaveText(/^\(\s*Harbour\s*\)$/);
	await expect(page.locator('main .field[data-field="roster"] .jr-warning')).toHaveCount(0);

	// The contacts of a team are a field of this interface: what was picked through it is at a place as well.
	await expect(rows('contacts')).toHaveCount(3);
	await expect(rows('contacts').nth(0)).toContainText('Esme Tanaka (Signaller)');
	await expect(rows('contacts').nth(1)).toContainText('Answer the signals');
	await expect(rows('contacts').nth(1).locator('.jr-via')).toHaveText(/^\(\s*Harbour\s*\)$/);
	await expect(page.locator('main .field[data-field="contacts"] .jr-warning')).toHaveCount(0);

	// The fields of an entry are those of the place it was picked at: a share for a team, a role for a member.
	await expect(rows('roles_by_place').nth(0).locator('.jr-prefix')).toHaveText('40:');
	await expect(rows('roles_by_place').nth(2).locator('.jr-prefix')).toHaveText('Lead:');

	await expect(rows('roles').nth(0).locator('.jr-prefix')).toHaveText('Lead:');
	// The role is required there: the entry which has one is not marked, the one without is.
	await expect(rows('roles').nth(0).locator('.jr-warning')).toHaveCount(0);
	await expect(rows('roles').nth(2).locator('.jr-warning')).toBeVisible();
	await expect(rows('paged')).toHaveCount(3);
	await expect(page.locator('main .field[data-field="archive"] .jr-rest')).toHaveText('and 3 more');

	// A person who was deleted, and a team in a field of people.
	await expect(rows('left_behind').nth(1).locator('.jr-unavailable')).toContainText('999');
	await expect(rows('left_behind').nth(2).locator('.jr-warning')).toBeVisible();

	// The rows of the Repeater: the link of the first is drawn by the interface, in the drawer of the row.
	await page.locator('main .field[data-field="stops"] .v-list-item').first().click();
	const who = page.locator('#dialog-outlet .v-drawer .field[data-field="who"]');
	await expect(who.locator('.jr-row')).toContainText('Dov Halloran');
	await expect(who.locator('.jr-inline .field[data-field="role"]')).toBeVisible();
});
