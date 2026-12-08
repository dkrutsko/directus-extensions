// What the browser tests of Builder (JSON) share: the collections they run on, and how they reach the parts of the
// Data Studio the field opens. See ../../../sandbox/README.md.
import { type Api, expect, type openItem } from '../../../sandbox/support/fixtures.ts';

// The types of Playwright, by way of the fixtures: only the sandbox has Playwright installed, and a spec is checked
// from its folder, where a package of that name is not found.
export type Page = Parameters<typeof openItem>[0];
export type Locator = ReturnType<Page['locator']>;

export const MAIN = 'sandbox_json_relations';
export const TEAMS = 'sandbox_json_relations_teams';
export const PEOPLE = 'sandbox_json_relations_people';
export const GUESTS = 'sandbox_json_relations_guests';
export const DUTIES = 'sandbox_json_relations_duties';
export const ROSTER = 'sandbox_json_relations_roster';
export const VESSELS = 'sandbox_json_relations_vessels';
export const BERTHS = 'sandbox_json_relations_berths';
export const USERS = 'directus_users';

const ID = { field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } };

// The vessels and their berths have keys which are UUIDs, as the collections of most projects do.
const UUID = { field: 'id', type: 'uuid', schema: { is_primary_key: true }, meta: { hidden: true, special: ['uuid'] } };

export const ROLE = { field: 'role', name: 'role', type: 'string', meta: { field: 'role', type: 'string', interface: 'input', required: true, width: 'half' } };
export const WEIGHT = { field: 'weight', name: 'weight', type: 'integer', meta: { field: 'weight', type: 'integer', interface: 'input', width: 'half' } };

const relations = (field: string, options: Record<string, unknown>, meta: Record<string, unknown> = {}) => ({
	field,
	type: 'json',
	schema: {},
	meta: { interface: 'list-json-relations', display: 'json-relations-labels', special: ['cast-json'], options, ...meta },
});

/** The options of the fields of the main collection, by their key. */
export const FIELDS: Record<string, Record<string, unknown>> = {
	// Two collections, and people also through a team, by the Many to Many field `guests` of the team.
	links: { collections: [{ collection: TEAMS, children: [{ field: 'guests', collection: PEOPLE }] }, { collection: PEOPLE }] },
	// People of a team only, by the One to Many field `members`: the team is the step to them, and cannot be linked.
	members: { collections: [{ collection: TEAMS, selectable: false, children: [{ field: 'members', collection: PEOPLE }] }] },
	// Three levels: the duties of a member of a team. Only a duty can be linked.
	duties: {
		collections: [
			{
				collection: TEAMS,
				selectable: false,
				children: [{ field: 'members', collection: PEOPLE, selectable: false, children: [{ field: 'duties', collection: DUTIES }] }],
			},
		],
	},
	// A Many to Any field of the team, `roster`, which lists people and duties: a place for each of the two.
	roster: {
		collections: [
			{
				collection: TEAMS,
				selectable: false,
				children: [
					{ field: 'roster', collection: PEOPLE },
					{ field: 'roster', collection: DUTIES },
				],
			},
		],
	},
	// A field of this interface on the team, `contacts`, which links to people and duties: a place for each of the two.
	contacts: {
		collections: [
			{
				collection: TEAMS,
				selectable: false,
				children: [
					{ field: 'contacts', collection: PEOPLE },
					{ field: 'contacts', collection: DUTIES },
				],
			},
		],
	},
	one: { collections: [{ collection: PEOPLE }], maxItems: 1 },
	capped: { collections: [{ collection: PEOPLE }], maxItems: 3 },
	paged: { collections: [{ collection: PEOPLE }], limit: 2 },
	roles: { collections: [{ collection: PEOPLE, fields: [ROLE, WEIGHT] }], prefix: '{{ fields.role }}:' },
	maker: { collections: [{ collection: PEOPLE, template: '{{ name }} of {{ team.name }}' }], enableCreate: true, enableLink: true },
	frozen: { collections: [{ collection: TEAMS }, { collection: PEOPLE }], limit: 5, viewLimit: 2 },
	// Keys which are UUIDs: a vessel, or a berth of a vessel, by its One to Many field `berths`.
	fleet: { collections: [{ collection: VESSELS, children: [{ field: 'berths', collection: BERTHS }] }] },
	// A system collection: its items are not under `/items`, and have a page of their own module.
	staff: { collections: [{ collection: USERS, template: '{{ email }}' }], enableLink: true },
	// Nothing to pick and no order to change: entries are made, opened and removed.
	fixed: { collections: [{ collection: PEOPLE }], enableSelect: false, enableSort: false, enableCreate: true },
};

export interface World {
	teams: Record<'Harbour' | 'Lantern', string>;
	people: Record<'Ada' | 'Bram' | 'Cleo' | 'Dov' | 'Esme', string>;
	duties: Record<'Open the quay' | 'Log the arrivals' | 'Light the lamps', string>;
	vessels: Record<'Kestrel' | 'Marlin', string>;
	berths: Record<'North quay' | 'South quay' | 'Slip', string>;
}

/**
 * Makes the collections afresh: two teams, five people and three duties. Each person but Esme has a team of their
 * own, which the team lists as `members` (One to Many). A team also has `guests` (Many to Many): Cleo and Esme at
 * Harbour, Ada at Lantern. A person lists their `duties` (One to Many): two of Ada, one of Cleo. And a team has a
 * `roster` (Many to Any) of people and duties: Dov, Esme and the duty of Cleo at Harbour, nothing at Lantern. And
 * `contacts`, a field of this interface: Bram, Esme, a person who is no longer there and the first duty of Ada at
 * Harbour, nothing at Lantern.
 *
 * Beside them two vessels and three berths, whose keys are UUIDs: a vessel lists its `berths` (One to Many), two of
 * Kestrel and one of Marlin.
 */
export async function makeWorld(api: Api): Promise<World> {
	await api.drop(MAIN, ROSTER, GUESTS, DUTIES, PEOPLE, TEAMS, BERTHS, VESSELS);

	await api.post('/collections', {
		collection: TEAMS,
		meta: { icon: 'groups', display_template: '{{name}}' },
		schema: {},
		fields: [ID, { field: 'name', type: 'string', schema: {}, meta: { interface: 'input' } }],
	});

	await api.post('/collections', {
		collection: PEOPLE,
		meta: { icon: 'person', display_template: '{{name}}' },
		schema: {},
		fields: [
			ID,
			{ field: 'name', type: 'string', schema: {}, meta: { interface: 'input' } },
			{ field: 'team', type: 'integer', schema: {}, meta: { interface: 'select-dropdown-m2o', special: ['m2o'] } },
		],
	});

	await api.post('/collections', {
		collection: GUESTS,
		meta: { hidden: true, icon: 'import_export' },
		schema: {},
		fields: [
			ID,
			{ field: 'team', type: 'integer', schema: {}, meta: { hidden: true } },
			{ field: 'person', type: 'integer', schema: {}, meta: { hidden: true } },
		],
	});

	await api.post('/collections', {
		collection: DUTIES,
		meta: { icon: 'task_alt', display_template: '{{name}}' },
		schema: {},
		fields: [
			ID,
			{ field: 'name', type: 'string', schema: {}, meta: { interface: 'input' } },
			{ field: 'person', type: 'integer', schema: {}, meta: { interface: 'select-dropdown-m2o', special: ['m2o'] } },
		],
	});

	await api.post(`/fields/${PEOPLE}`, { field: 'duties', type: 'alias', meta: { interface: 'list-o2m', special: ['o2m'] } });
	await api.post('/relations', {
		collection: DUTIES,
		field: 'person',
		related_collection: PEOPLE,
		meta: { one_field: 'duties' },
		schema: { on_delete: 'SET NULL' },
	});

	await api.post(`/fields/${TEAMS}`, { field: 'members', type: 'alias', meta: { interface: 'list-o2m', special: ['o2m'] } });
	await api.post(`/fields/${TEAMS}`, { field: 'guests', type: 'alias', meta: { interface: 'list-m2m', special: ['m2m'] } });

	await api.post('/relations', {
		collection: PEOPLE,
		field: 'team',
		related_collection: TEAMS,
		meta: { one_field: 'members' },
		schema: { on_delete: 'SET NULL' },
	});
	await api.post('/relations', {
		collection: GUESTS,
		field: 'team',
		related_collection: TEAMS,
		meta: { one_field: 'guests', junction_field: 'person' },
		schema: { on_delete: 'SET NULL' },
	});
	await api.post('/relations', {
		collection: GUESTS,
		field: 'person',
		related_collection: PEOPLE,
		meta: { junction_field: 'team' },
		schema: { on_delete: 'SET NULL' },
	});

	await api.post('/collections', {
		collection: ROSTER,
		meta: { hidden: true, icon: 'import_export' },
		schema: {},
		fields: [
			ID,
			{ field: 'team', type: 'integer', schema: {}, meta: { hidden: true } },
			{ field: 'item', type: 'string', schema: {}, meta: { hidden: true } },
			{ field: 'collection', type: 'string', schema: {}, meta: { hidden: true } },
		],
	});

	await api.post(`/fields/${TEAMS}`, { field: 'roster', type: 'alias', meta: { interface: 'list-m2a', special: ['m2a'] } });
	await api.post('/relations', {
		collection: ROSTER,
		field: 'team',
		related_collection: TEAMS,
		meta: { one_field: 'roster', junction_field: 'item' },
		schema: { on_delete: 'SET NULL' },
	});
	await api.post('/relations', {
		collection: ROSTER,
		field: 'item',
		meta: { junction_field: 'team', one_collection_field: 'collection', one_allowed_collections: [PEOPLE, DUTIES] },
	});

	await api.post(`/fields/${TEAMS}`, relations('contacts', { collections: [{ collection: PEOPLE }, { collection: DUTIES }] }));

	const teams = await api.post<{ id: number }[]>(`/items/${TEAMS}`, [{ name: 'Harbour' }, { name: 'Lantern' }]);
	const [harbour, lantern] = teams.map((team) => team.id) as [number, number];

	const people = await api.post<{ id: number }[]>(`/items/${PEOPLE}`, [
		{ name: 'Ada', team: harbour },
		{ name: 'Bram', team: harbour },
		{ name: 'Cleo', team: lantern },
		{ name: 'Dov', team: lantern },
		{ name: 'Esme', team: null },
	]);

	const [ada, bram, cleo, dov, esme] = people.map((person) => person.id) as [number, number, number, number, number];

	await api.post(`/items/${GUESTS}`, [
		{ team: harbour, person: cleo },
		{ team: harbour, person: esme },
		{ team: lantern, person: ada },
	]);

	const duties = await api.post<{ id: number }[]>(`/items/${DUTIES}`, [
		{ name: 'Open the quay', person: ada },
		{ name: 'Log the arrivals', person: ada },
		{ name: 'Light the lamps', person: cleo },
	]);

	const [quay, arrivals, lamps] = duties.map((duty) => duty.id) as [number, number, number];

	await api.post(`/items/${ROSTER}`, [
		{ team: harbour, collection: PEOPLE, item: String(dov) },
		{ team: harbour, collection: PEOPLE, item: String(esme) },
		{ team: harbour, collection: DUTIES, item: String(lamps) },
	]);

	await api.patch(`/items/${TEAMS}/${harbour}`, {
		contacts: [person(String(bram)), person(String(esme), { fields: { note: 'On call' } }), person('999999'), duty(String(quay))],
	});

	await api.post('/collections', {
		collection: VESSELS,
		meta: { icon: 'sailing', display_template: '{{name}}' },
		schema: {},
		fields: [UUID, { field: 'name', type: 'string', schema: {}, meta: { interface: 'input' } }],
	});

	await api.post('/collections', {
		collection: BERTHS,
		meta: { icon: 'anchor', display_template: '{{name}}' },
		schema: {},
		fields: [
			UUID,
			{ field: 'name', type: 'string', schema: {}, meta: { interface: 'input' } },
			{ field: 'vessel', type: 'uuid', schema: {}, meta: { interface: 'select-dropdown-m2o', special: ['m2o'] } },
		],
	});

	await api.post(`/fields/${VESSELS}`, { field: 'berths', type: 'alias', meta: { interface: 'list-o2m', special: ['o2m'] } });
	await api.post('/relations', {
		collection: BERTHS,
		field: 'vessel',
		related_collection: VESSELS,
		meta: { one_field: 'berths' },
		schema: { on_delete: 'SET NULL' },
	});

	// Items which were made together come back in the order of their keys, which for a UUID is no order: by name, then.
	const keysOf = (made: { id: string; name: string }[]) => Object.fromEntries(made.map(({ id, name }) => [name, id]));

	const vessels = keysOf(await api.post(`/items/${VESSELS}`, [{ name: 'Kestrel' }, { name: 'Marlin' }])) as World['vessels'];

	const berths = keysOf(
		await api.post(`/items/${BERTHS}`, [
			{ name: 'North quay', vessel: vessels.Kestrel },
			{ name: 'South quay', vessel: vessels.Kestrel },
			{ name: 'Slip', vessel: vessels.Marlin },
		]),
	) as World['berths'];

	await api.post('/collections', {
		collection: MAIN,
		meta: { icon: 'link' },
		schema: {},
		fields: [
			ID,
			{ field: 'region', type: 'string', schema: {}, meta: { interface: 'input' } },
			...Object.entries(FIELDS).map(([field, options]) => relations(field, options, field === 'frozen' ? { readonly: true } : {})),
			{
				field: 'rows',
				type: 'json',
				schema: {},
				meta: {
					interface: 'list',
					special: ['cast-json'],
					options: {
						template: '{{ label }}',
						fields: [
							{ field: 'label', name: 'label', type: 'string', meta: { field: 'label', type: 'string', interface: 'input' } },
							{
								field: 'who',
								name: 'who',
								type: 'json',
								meta: {
									field: 'who',
									type: 'json',
									interface: 'list-json-relations',
									options: { collections: [{ collection: PEOPLE, fields: [ROLE] }], maxItems: 1 },
								},
							},
						],
					},
				},
			},
		],
	});

	return {
		teams: { Harbour: String(harbour), Lantern: String(lantern) },
		people: { Ada: String(ada), Bram: String(bram), Cleo: String(cleo), Dov: String(dov), Esme: String(esme) },
		duties: { 'Open the quay': String(quay), 'Log the arrivals': String(arrivals), 'Light the lamps': String(lamps) },
		vessels,
		berths,
	};
}

interface Link {
	collection: string;
	item: string;
	field?: string;
}

/** What an entry holds beside its item: `via`, the steps of the way to it, and whatever else is stored on it. */
type More = { via?: Link[] } & Record<string, unknown>;

/** An entry as the field stores it: `item` is the way to its item as one list, the steps first and the item itself last. */
const entry = (collection: string, key: string, { via = [], ...more }: More = {}) => ({ item: [...via, { collection, item: key }] as Link[], ...more });

export const team = (key: string, more: More = {}) => entry(TEAMS, key, more);
export const person = (key: string, more: More = {}) => entry(PEOPLE, key, more);
export const duty = (key: string, more: More = {}) => entry(DUTIES, key, more);
export const vessel = (key: string, more: More = {}) => entry(VESSELS, key, more);
export const berth = (key: string, more: More = {}) => entry(BERTHS, key, more);
export const user = (key: string, more: More = {}) => entry(USERS, key, more);

/** One step of the way of an entry: the item of another entry, and the field of it which lists what was picked next. */
export const step = (of: { item: Link[] }, field: string): Link => ({ ...of.item.at(-1)!, field });

/** The way of an entry which was picked through a team: by its guests, unless another field is named. */
export const from = (teamKey: string, field = 'guests') => ({ via: [step(team(teamKey), field)] });

/** Makes an item of the main collection and returns its key. */
export async function makeItem(api: Api, values: Record<string, unknown>): Promise<number> {
	return (await api.post<{ id: number }>(`/items/${MAIN}`, values)).id;
}

/** The value of one field of an item, as the API has it now. */
export const stored = async (api: Api, id: number, field: string) => (await api.get(`/items/${MAIN}/${id}?fields=${field}`))[field];

/** A field of the form, by its key: of the item page, or of a drawer. */
export const fieldOf = (within: Page | Locator, key: string): Locator =>
	('goto' in within ? within.locator('main') : within).locator(`.field[data-field="${key}"]`).first();

/** The rows of a field: one for each entry it draws. */
export const rowsOf = (field: Locator): Locator => field.locator('.jr-row');

/** The drawers which are open, the one on top last. */
export const drawers = (page: Page): Locator => page.locator('#dialog-outlet .v-drawer');
export const topDrawer = (page: Page): Locator => drawers(page).last();

/** Presses the button of a drawer which confirms it. */
export async function confirm(drawer: Locator) {
	await drawer.locator('.header-bar .v-button:has(i[data-icon="check"]) button').click();
}

/** Picks an entry of the menu which is open: the menu of the ways to add, or to replace. */
export async function choose(page: Page, label: string) {
	await page
		.locator('.v-menu-content .v-list-item')
		.filter({ hasText: new RegExp(`^\\s*${label}\\s*$`, 'i') })
		.click();
}

/** The rows of the picker which is open: the items on offer. */
export const offered = (page: Page): Locator => topDrawer(page).locator('.v-table tbody tr.table-row');

/** Selects the named items in the picker which is open, and confirms it. */
export async function pick(page: Page, ...names: string[]) {
	const drawer = topDrawer(page);
	for (const name of names) await drawer.locator('.v-table tbody tr.table-row').filter({ hasText: name }).locator('.v-checkbox').click();
	await confirm(drawer);
}

/** Selects the one item of a picker which takes one, and confirms it. */
export async function pickOne(page: Page, name: string) {
	const drawer = topDrawer(page);
	await drawer.locator('.v-table tbody tr.table-row').filter({ hasText: name }).click();
	await confirm(drawer);
}

/**
 * Drags a handle with the mouse, in steps as a hand does, until the row it moves is past another row, and lets go
 * there: with its upper edge above that row, or its lower edge below it.
 */
export async function drag(page: Page, handle: Locator, target: Locator, side: 'above' | 'below') {
	// The mouse of Playwright presses whatever is under it: the handle has to be on top, and no longer under a drawer
	// which is still sliding away.
	await expect
		.poll(() =>
			handle.evaluate((element) => {
				const box = element.getBoundingClientRect();
				const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
				return top !== null && element.contains(top);
			}),
		)
		.toBe(true);

	const from = (await handle.boundingBox())!;
	const to = (await target.boundingBox())!;
	const x = from.x + from.width / 2;
	const start = from.y + from.height / 2;
	const end = side === 'above' ? to.y + 2 : to.y + to.height - 2;

	// Every row which begins to glide is counted, from here to the end of the drag.
	const glides = () => page.evaluate(() => (window as unknown as { glides?: number }).glides ?? 0);

	await page.evaluate(() => {
		const counted = window as unknown as { glides?: number; counting?: boolean };
		counted.glides = 0;

		if (counted.counting) return;
		counted.counting = true;

		document.addEventListener(
			'transitionrun',
			(event) => {
				if (event.propertyName === 'transform' && (event.target as Element).matches('.jr-row, .jro-line')) counted.glides = (counted.glides ?? 0) + 1;
			},
			true,
		);
	});

	await page.mouse.move(x, start);
	await page.mouse.down();
	await page.mouse.move(x, (start + end) / 2, { steps: 6 });
	await page.mouse.move(x, end, { steps: 6 });

	// The rows which were passed glided out of the way, and have come to rest.
	await page.waitForTimeout(300);
	expect(await glides()).toBeGreaterThan(0);
	await page.evaluate(() => ((window as unknown as { glides?: number }).glides = 0));

	// After the drop none glides: each row is drawn where it landed, and one which slid there from where the drag left
	// it would be seen to jump first.
	await page.mouse.up();
	await page.waitForTimeout(300);
	expect(await glides()).toBe(0);
}

/** A user who is no administrator: how they sign in, and what they may read beside the main collection. */
export interface Reader {
	email: string;
	password: string;
	name: string;
	reads: string[];
}

/** Reads the people, and nothing else: not the teams, the duties or the junctions. */
export const READER: Reader = { email: 'reader@example.com', password: 'sandbox-reader', name: 'Sandbox JSON Relations reader', reads: [PEOPLE] };

/**
 * Reads the teams, the people, the duties and the roster, the junction of the Many to Any field, and so everything a
 * pick through a team needs, but for one thing: the junction of the guests is not theirs.
 */
export const PICKER: Reader = {
	email: 'picker@example.com',
	password: 'sandbox-picker',
	name: 'Sandbox JSON Relations picker',
	reads: [TEAMS, PEOPLE, DUTIES, ROSTER],
};

/**
 * Makes a user who is no administrator, afresh: one who may read and change the items of the main collection, and read
 * the collections they are made for.
 */
export async function makeReader(api: Api, { email, password, name, reads }: Reader = READER) {
	for (const user of await api.get<{ id: string }[]>(`/users?filter[email][_eq]=${email}&fields=id`)) await api.delete(`/users/${user.id}`);
	for (const role of await api.get<{ id: string }[]>(`/roles?filter[name][_eq]=${encodeURIComponent(name)}&fields=id`)) await api.delete(`/roles/${role.id}`);
	for (const policy of await api.get<{ id: string }[]>(`/policies?filter[name][_eq]=${encodeURIComponent(name)}&fields=id`)) {
		await api.delete(`/policies/${policy.id}`);
	}

	const policy = await api.post<{ id: string }>('/policies', { name, icon: 'badge', app_access: true, admin_access: false });
	const allow = (collection: string, action: string) => ({ policy: policy.id, collection, action, fields: ['*'], permissions: {}, validation: {} });

	await api.post('/permissions', [allow(MAIN, 'read'), allow(MAIN, 'update'), ...reads.map((collection) => allow(collection, 'read'))]);

	const role = await api.post<{ id: string }>('/roles', { name });
	await api.post('/access', { role: role.id, policy: policy.id });
	await api.post('/users', { email, password, role: role.id });
}

/** Signs the page in as a user who is no administrator. It was signed in as the administrator until then. */
export async function signIn(page: Page, { email, password }: Reader) {
	const signedIn = await page.context().request.post('/auth/login', { data: { email, password, mode: 'session' } });
	expect(signedIn.ok()).toBe(true);
}

/**
 * Waits until the app has stopped covering the page. It fades a cover out after it has loaded, and the mouse of
 * Playwright, unlike its clicks, does not wait for what it points at to be on top.
 */
export async function uncovered(page: Page) {
	await expect(page.locator('.hydrating')).toHaveCount(0);
}

/**
 * Saves the item which is open and waits until the API has it. The app takes its shortcut only while the focus is in
 * the form or nowhere (packages/composables/src/use-shortcut.ts:46-52 in Directus 11.17.4), and a stock drawer which
 * stays mounted, as that of the Repeater does, keeps the focus on the button which closed it. So every drawer has to
 * be gone first, and the focus is let go of, as a click on the page would.
 */
export async function save(page: Page) {
	await expect(drawers(page)).toHaveCount(0);
	await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

	const saved = page.waitForResponse((response) => response.request().method() === 'PATCH' && response.url().includes(`/items/${MAIN}/`));
	await page.keyboard.press('ControlOrMeta+s');
	expect((await saved).ok()).toBe(true);
}
