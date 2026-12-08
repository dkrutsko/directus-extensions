import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
	type Ask,
	BUILDER,
	collectionsIn,
	deepToAsk,
	type Field,
	fieldsToAsk,
	keysOf,
	listedKeys,
	listField,
	listFields,
	MOST_PAGES,
	type Relation,
	type Schema,
} from '../src/shared/through';

// The relations as `GET /relations` returns them, for teams with three kinds of fields which list something.
const RELATIONS: Relation[] = [
	// One to Many: people.team points to teams, which lists them as `members`.
	{ collection: 'people', field: 'team', related_collection: 'teams', meta: { one_field: 'members', junction_field: null } },
	// Many to Many: teams.guests, through teams_people.
	{ collection: 'teams_people', field: 'teams_id', related_collection: 'teams', meta: { one_field: 'guests', junction_field: 'people_id' } },
	{ collection: 'teams_people', field: 'people_id', related_collection: 'people', meta: { one_field: null, junction_field: 'teams_id' } },
	// Many to Any: teams.assets, through teams_assets, to people or rooms.
	{ collection: 'teams_assets', field: 'teams_id', related_collection: 'teams', meta: { one_field: 'assets', junction_field: 'item' } },
	{
		collection: 'teams_assets',
		field: 'item',
		related_collection: null,
		meta: { one_field: null, junction_field: 'teams_id', one_collection_field: 'collection', one_allowed_collections: ['people', 'rooms'] },
	},
	// A Many to One without a field at the other end: teams.lead points to people, who do not list it.
	{ collection: 'teams', field: 'lead', related_collection: 'people', meta: { one_field: null } },
	// One to Many again, a level down: duties.person points to people, who list them as `duties`.
	{ collection: 'duties', field: 'person', related_collection: 'people', meta: { one_field: 'duties' } },
	// A collection which lists its own: teams.parent, and `children` at the other end.
	{ collection: 'teams', field: 'parent', related_collection: 'teams', meta: { one_field: 'children' } },
];

/** The relations alone: a project without a field of this interface. */
const SCHEMA: Schema = { relations: RELATIONS, fields: [] };

const only = (relations: Relation[]): Schema => ({ relations, fields: [] });

describe('the fields of a collection which list items', () => {
	test('a One to Many and a Many to Many are such fields, each with the collection it lists', () => {
		expect(listFields(SCHEMA, 'teams').filter((list) => list.field !== 'assets')).toEqual([
			{ kind: 'o2m', field: 'members', collection: 'people', several: false },
			{ kind: 'm2m', field: 'guests', collection: 'people', junction: 'people_id', several: false },
			{ kind: 'o2m', field: 'children', collection: 'teams', several: false },
		]);
	});

	test('a Many to Any is such a field once for each collection it allows, in the order it allows them', () => {
		expect(listFields(SCHEMA, 'teams').filter((list) => list.field === 'assets')).toEqual([
			{ kind: 'm2a', field: 'assets', collection: 'people', junction: 'item', collectionField: 'collection', several: true },
			{ kind: 'm2a', field: 'assets', collection: 'rooms', junction: 'item', collectionField: 'collection', several: true },
		]);
	});

	test('the fields come in the order of the relations', () => {
		expect(listFields(SCHEMA, 'teams').map((list) => list.field)).toEqual(['members', 'guests', 'assets', 'assets', 'children']);
	});

	test('a Many to Any which allows one collection lists that one, and its name says which items are meant', () => {
		const one = RELATIONS.map((relation) =>
			relation.field === 'item' ? { ...relation, meta: { ...relation.meta, one_allowed_collections: ['rooms'] } } : relation,
		);

		expect(listField(only(one), 'teams', 'assets', 'rooms')).toEqual({
			kind: 'm2a',
			field: 'assets',
			collection: 'rooms',
			junction: 'item',
			collectionField: 'collection',
			several: false,
		});
	});

	test('a Many to Any which allows nothing, or the same collection twice, lists nothing, or that one once', () => {
		const allowing = (allowed: unknown) =>
			RELATIONS.map((relation) =>
				relation.field === 'item' ? { ...relation, meta: { ...relation.meta, one_allowed_collections: allowed as string[] } } : relation,
			);

		expect(listField(only(allowing(null)), 'teams', 'assets', 'rooms')).toBeNull();
		expect(listField(only(allowing([])), 'teams', 'assets', 'rooms')).toBeNull();
		expect(listFields(only(allowing(['rooms', 'rooms', '', 7])), 'teams').filter((list) => list.field === 'assets')).toHaveLength(1);
	});

	test('a field of a Many to Any is found for each collection of it, and for no other', () => {
		expect(listField(SCHEMA, 'teams', 'assets', 'rooms')?.collection).toBe('rooms');
		expect(listField(SCHEMA, 'teams', 'assets', 'people')?.collection).toBe('people');
		expect(listField(SCHEMA, 'teams', 'assets', 'duties')).toBeNull();
	});

	test('a field which lists one collection is not found for another', () => {
		expect(listField(SCHEMA, 'teams', 'members', 'people')?.field).toBe('members');
		expect(listField(SCHEMA, 'teams', 'members', 'rooms')).toBeNull();
	});

	test('the many side of a relation is no such field, with or without a field at the other end', () => {
		expect(listField(SCHEMA, 'people', 'team', 'teams')).toBeNull();
		expect(listField(SCHEMA, 'teams', 'lead', 'people')).toBeNull();
	});

	test('each collection has its own, and one without any has none', () => {
		expect(listFields(SCHEMA, 'people')).toEqual([{ kind: 'o2m', field: 'duties', collection: 'duties', several: false }]);
		expect(listFields(SCHEMA, 'duties')).toEqual([]);
		expect(listFields(SCHEMA, 'no_such')).toEqual([]);
	});

	test('one field is found by its key, and what is no field of the collection is not', () => {
		expect(listField(SCHEMA, 'teams', 'guests', 'people')).toMatchObject({ kind: 'm2m', field: 'guests', collection: 'people', junction: 'people_id' });
		expect(listField(SCHEMA, 'teams', 'name', 'people')).toBeNull();
		expect(listField(SCHEMA, 'people', 'members', 'people')).toBeNull();
	});

	test('a junction whose other side is missing lists nothing', () => {
		expect(listFields(only([RELATIONS[1]!]), 'teams')).toEqual([]);
	});
});

describe('a One to Many field', () => {
	const members = listField(SCHEMA, 'teams', 'members', 'people')!;

	test('asks for the keys of the items the field lists, and for all of them', () => {
		expect(fieldsToAsk(members, 'id')).toEqual(['members.id']);
		expect(fieldsToAsk(members, 'uuid')).toEqual(['members.uuid']);
		expect(deepToAsk(members)).toEqual({ members: { _limit: -1 } });
	});

	test('reads them as objects or as bare keys, as text, each once', () => {
		expect(keysOf(members, { members: [{ id: 4 }, { id: 7 }, 9, { id: 4 }] }, 'id')).toEqual(['4', '7', '9']);
		expect(keysOf(members, { members: [{ uuid: 'a-1' }] }, 'uuid')).toEqual(['a-1']);
	});

	test('an item without the field, or one the API did not return, has none', () => {
		expect(keysOf(members, {}, 'id')).toEqual([]);
		expect(keysOf(members, null, 'id')).toEqual([]);
		expect(keysOf(members, { members: null }, 'id')).toEqual([]);
	});
});

describe('a Many to Many field', () => {
	const guests = listField(SCHEMA, 'teams', 'guests', 'people')!;

	test('asks for the field of the junction which points to the items', () => {
		expect(fieldsToAsk(guests, 'id')).toEqual(['guests.people_id']);
		expect(deepToAsk(guests)).toEqual({ guests: { _limit: -1 } });
	});

	test('reads the key of each row, bare or as the item, and skips a row which points nowhere', () => {
		expect(keysOf(guests, { guests: [{ people_id: 4 }, { people_id: { id: 5 } }, { people_id: null }, 3] }, 'id')).toEqual(['4', '5']);
	});
});

describe('a Many to Any field', () => {
	const rooms = listField(SCHEMA, 'teams', 'assets', 'rooms')!;
	const people = listField(SCHEMA, 'teams', 'assets', 'people')!;

	test('asks for the collection and the item of each row, and only for the rows of its collection', () => {
		expect(fieldsToAsk(rooms, 'id')).toEqual(['assets.collection', 'assets.item']);
		expect(deepToAsk(rooms)).toEqual({ assets: { _limit: -1, _filter: { collection: { _eq: 'rooms' } } } });
		expect(deepToAsk(people)).toEqual({ assets: { _limit: -1, _filter: { collection: { _eq: 'people' } } } });
	});

	test('reads the keys of the rows of its collection, whatever else came back', () => {
		const item = {
			assets: [
				{ collection: 'rooms', item: '12' },
				{ collection: 'people', item: '4' },
				{ collection: 'rooms', item: { id: 14 } },
				{ collection: 'rooms', item: null },
				{ item: '99' },
				7,
			],
		};

		expect(keysOf(rooms, item, 'id')).toEqual(['12', '14']);
		expect(keysOf(people, item, 'id')).toEqual(['4']);
	});
});

// The fields as `GET /fields` returns them. Teams have two fields of this interface: `links`, which links to people,
// and to duties through a person, and `rooms`, which links to rooms alone. `notes` is JSON of another interface.
const builder = (collection: string, field: string, options: unknown): Field => ({ collection, field, meta: { interface: BUILDER, options } });

const LINKS = {
	collections: [{ collection: 'people', children: [{ field: 'duties', collection: 'duties' }] }],
};

const FIELDS: Field[] = [
	{ collection: 'teams', field: 'name', meta: { interface: 'input', options: null } },
	builder('teams', 'links', LINKS),
	{ collection: 'teams', field: 'notes', meta: { interface: 'list', options: { collections: ['people'] } } },
	builder('teams', 'rooms', { collections: ['rooms'] }),
	builder('people', 'links', { collections: ['teams'] }),
	{ collection: 'teams', field: 'bare' },
];

const WITH_LINKS: Schema = { relations: RELATIONS, fields: FIELDS };

describe('the id of the interface', () => {
	test('is the one the interface is defined with', () => {
		expect(readFileSync(new URL('../src/interface.ts', import.meta.url), 'utf8')).toContain(`id: '${BUILDER}'`);
	});
});

describe('the collections a Builder (JSON) field lists', () => {
	test('every place where an item can be picked, each once, in the order of the option', () => {
		const options = {
			collections: [
				'rooms',
				{ collection: 'teams', children: [{ field: 'members', collection: 'people', children: [{ field: 'duties', collection: 'duties' }] }] },
				{ collection: 'people' },
			],
		};

		expect(collectionsIn(options)).toEqual(['rooms', 'teams', 'people', 'duties']);
	});

	test('a place which is only a step does not count, and what is under it does', () => {
		const options = { collections: [{ collection: 'teams', selectable: false, children: [{ field: 'members', collection: 'people' }] }] };
		expect(collectionsIn(options)).toEqual(['people']);
	});

	test('a row under another which names no collection does not count, nor does one which is text', () => {
		expect(collectionsIn({ collections: [{ collection: 'teams', children: [{ field: 'members' }, 'people'] }] })).toEqual(['teams']);
	});

	test.each([[null], [undefined], ['teams'], [{}], [{ collections: 'teams' }], [{ collections: [null, 7, {}, { collection: ' ' }, { collection: 4 }] }]])(
		'options which name none list none: %j',
		(options) => {
			expect(collectionsIn(options)).toEqual([]);
		},
	);
});

describe('a Builder (JSON) field among the fields which list items', () => {
	test('it is such a field once for each collection it lists, after the relational ones, in the order of the fields', () => {
		expect(listFields(WITH_LINKS, 'teams').slice(-3)).toEqual([
			{ kind: 'json', field: 'links', collection: 'people', several: true },
			{ kind: 'json', field: 'links', collection: 'duties', several: true },
			{ kind: 'json', field: 'rooms', collection: 'rooms', several: false },
		]);

		expect(listFields(WITH_LINKS, 'teams').map((list) => list.field)).toEqual([
			'members',
			'guests',
			'assets',
			'assets',
			'children',
			'links',
			'links',
			'rooms',
		]);
	});

	test('each collection has its own, and a JSON field of another interface is none', () => {
		expect(listFields(WITH_LINKS, 'people').map((list) => [list.field, list.collection])).toEqual([
			['duties', 'duties'],
			['links', 'teams'],
		]);

		expect(listField(WITH_LINKS, 'teams', 'notes', 'people')).toBeNull();
		expect(listField(WITH_LINKS, 'teams', 'bare', 'people')).toBeNull();
	});

	test('it is found for each collection of it, and for no other', () => {
		expect(listField(WITH_LINKS, 'teams', 'links', 'duties')?.collection).toBe('duties');
		expect(listField(WITH_LINKS, 'teams', 'links', 'people')?.collection).toBe('people');
		expect(listField(WITH_LINKS, 'teams', 'links', 'rooms')).toBeNull();
	});

	test('one whose options name no collection lists nothing', () => {
		const empty: Schema = { relations: [], fields: [builder('teams', 'links', null), builder('teams', 'more', { collections: [] })] };
		expect(listFields(empty, 'teams')).toEqual([]);
	});

	test('two which nest through each other are both read', () => {
		const each: Schema = {
			relations: [],
			fields: [
				builder('teams', 'links', { collections: [{ collection: 'people', children: [{ field: 'links', collection: 'teams' }] }] }),
				builder('people', 'links', { collections: [{ collection: 'teams', children: [{ field: 'links', collection: 'people' }] }] }),
			],
		};

		expect(listFields(each, 'teams').map((list) => list.collection)).toEqual(['people', 'teams']);
		expect(listFields(each, 'people').map((list) => list.collection)).toEqual(['teams', 'people']);
	});

	test('a field which a relation names is the relation, whatever its interface says', () => {
		const both: Schema = { relations: RELATIONS, fields: [builder('teams', 'members', { collections: ['rooms'] })] };
		expect(listFields(both, 'teams').filter((list) => list.field === 'members')).toEqual([
			{ kind: 'o2m', field: 'members', collection: 'people', several: false },
		]);
	});
});

describe('a Builder (JSON) field', () => {
	const people = listField(WITH_LINKS, 'teams', 'links', 'people')!;
	const duties = listField(WITH_LINKS, 'teams', 'links', 'duties')!;

	test('asks for its value, and has no rows to ask all of', () => {
		expect(fieldsToAsk(people, 'id')).toEqual(['links']);
		expect(deepToAsk(people)).toEqual({});
	});

	test('reads the keys of the entries of its collection, however each was picked, each once', () => {
		const item = {
			links: [
				{ item: [{ collection: 'people', item: '4' }] },
				{
					item: [
						{ collection: 'people', item: '5', field: 'duties' },
						{ collection: 'duties', item: '9' },
					],
				},
				{ item: [{ collection: 'people', item: 7 }], fields: { role: 'Lead' } },
				{ item: [{ collection: 'people', item: '4' }] },
				{ item: [{ collection: 'rooms', item: '12' }] },
			],
		};

		expect(keysOf(people, item, 'id')).toEqual(['4', '7']);
		// The person a duty was picked through is a step on the way, and no link of the field.
		expect(keysOf(duties, item, 'id')).toEqual(['9']);
	});

	test('an entry the field cannot read is none', () => {
		const item = {
			links: [
				{ item: [{ collection: 'people' }] },
				{ collection: 'people', item: '4' },
				{ item: ['teams', { collection: 'people', item: '5' }] },
				'people',
				null,
				{ item: [{ collection: 'people', item: '6' }] },
			],
		};
		expect(keysOf(people, item, 'id')).toEqual(['6']);
	});

	test('a value which is text is read as JSON, and an empty one has none', () => {
		expect(keysOf(people, { links: '[{"item":[{"collection":"people","item":"4"}]}]' }, 'id')).toEqual(['4']);
		expect(keysOf(people, { links: null }, 'id')).toEqual([]);
		expect(keysOf(people, {}, 'id')).toEqual([]);
		expect(keysOf(people, null, 'id')).toEqual([]);
	});
});

describe('asking the API for the keys a field lists', () => {
	const members = listField(SCHEMA, 'teams', 'members', 'people')!;
	const rooms = listField(SCHEMA, 'teams', 'assets', 'rooms')!;
	const links = listField(WITH_LINKS, 'teams', 'links', 'people')!;

	/** An API whose team has so many members, and which returns at most `most` rows of a field for one request. */
	function api(total: number, most: number | null) {
		const asked: Parameters<Ask>[0][] = [];

		const ask: Ask = async (params) => {
			asked.push(params);

			const rows = params.deep['members'] ?? {};
			const limit = rows['_limit'] === -1 ? (most ?? total) : Math.min(Number(rows['_limit']), most ?? total);
			const offset = Number(rows['_offset'] ?? 0);

			return { members: Array.from({ length: total }, (_, index) => ({ id: index + 1 })).slice(offset, offset + limit) };
		};

		return { ask, asked };
	}

	test('a server which sets no limit is asked once, for every row', async () => {
		const { ask, asked } = api(250, null);

		expect(await listedKeys(members, 'id', null, ask)).toHaveLength(250);
		expect(asked).toEqual([{ fields: ['members.id'], deep: { members: { _limit: -1 } } }]);
	});

	test('a server with a limit is asked page by page, until a page is not full', async () => {
		const { ask, asked } = api(250, 100);

		const keys = await listedKeys(members, 'id', 100, ask);

		expect(keys).toHaveLength(250);
		expect(keys.slice(0, 2).concat(keys.slice(-1))).toEqual(['1', '2', '250']);
		expect(asked.map((params) => params.deep['members'])).toEqual([
			{ _limit: 100, _offset: 0 },
			{ _limit: 100, _offset: 100 },
			{ _limit: 100, _offset: 200 },
		]);
	});

	test('asked for every row at once, that server would have given the first hundred and said nothing', async () => {
		const { ask } = api(250, 100);
		expect(await listedKeys(members, 'id', null, ask)).toHaveLength(100);
	});

	test('a list which ends on a full page takes one more request, which comes back empty', async () => {
		const { ask, asked } = api(200, 100);

		expect(await listedKeys(members, 'id', 100, ask)).toHaveLength(200);
		expect(asked).toHaveLength(3);
	});

	test('a field which lists nothing is asked once', async () => {
		const { ask, asked } = api(0, 100);

		expect(await listedKeys(members, 'id', 100, ask)).toEqual([]);
		expect(asked).toHaveLength(1);
	});

	test('a page of a Many to Any is of the rows of its collection, and is full by what came back', async () => {
		const asked: Parameters<Ask>[0][] = [];

		const keys = await listedKeys(rooms, 'id', 2, async (params) => {
			asked.push(params);
			const page = [
				[
					{ collection: 'rooms', item: '12' },
					{ collection: 'rooms', item: '14' },
				],
				[{ collection: 'rooms', item: '15' }],
			];

			return { assets: page[asked.length - 1] ?? [] };
		});

		expect(keys).toEqual(['12', '14', '15']);
		expect(asked.map((params) => params.deep['assets'])).toEqual([
			{ _limit: 2, _offset: 0, _filter: { collection: { _eq: 'rooms' } } },
			{ _limit: 2, _offset: 2, _filter: { collection: { _eq: 'rooms' } } },
		]);
	});

	test('a Builder (JSON) field has no rows to page: its value is asked for once, whatever the limit', async () => {
		const asked: Parameters<Ask>[0][] = [];

		const keys = await listedKeys(links, 'id', 1, async (params) => {
			asked.push(params);
			return { links: [{ item: [{ collection: 'people', item: '4' }] }, { item: [{ collection: 'people', item: '5' }] }] };
		});

		expect(keys).toEqual(['4', '5']);
		expect(asked).toEqual([{ fields: ['links'], deep: {} }]);
	});

	test.each([[0], [-1], [2.5], [Number.NaN]])('a limit of %s is none', async (most) => {
		const { ask, asked } = api(3, null);

		expect(await listedKeys(members, 'id', most, ask)).toHaveLength(3);
		expect(asked[0]!.deep).toEqual({ members: { _limit: -1 } });
	});

	test('a server which never stops answering with full pages is not asked for ever', async () => {
		let requests = 0;

		await listedKeys(members, 'id', 1, async () => {
			requests++;
			return { members: [{ id: 1 }] };
		});

		expect(requests).toBe(MOST_PAGES);
	});
});
