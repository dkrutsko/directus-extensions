import { describe, expect, test } from 'vitest';
import {
	allowed,
	allPlaces,
	count,
	creatable,
	fieldsOfAll,
	missing,
	PAGE_SIZE,
	placeOf,
	placesAlong,
	readDisplayOptions,
	readFields,
	readOptions,
	sourcesOf,
	titleOf,
	wayTo,
} from '../src/shared/options';
import { BUILDER, type Field, type Relation } from '../src/shared/through';

// Teams list people as `members` (One to Many) and as `guests` (Many to Many), and people and rooms as `assets` (Many
// to Any). People list their `duties`, and rooms list nothing.
const RELATIONS: Relation[] = [
	{ collection: 'people', field: 'team', related_collection: 'teams', meta: { one_field: 'members' } },
	{ collection: 'teams_people', field: 'teams_id', related_collection: 'teams', meta: { one_field: 'guests', junction_field: 'people_id' } },
	{ collection: 'teams_people', field: 'people_id', related_collection: 'people', meta: { junction_field: 'teams_id' } },
	{ collection: 'duties', field: 'person', related_collection: 'people', meta: { one_field: 'duties' } },
	{ collection: 'teams_assets', field: 'teams_id', related_collection: 'teams', meta: { one_field: 'assets', junction_field: 'item' } },
	{
		collection: 'teams_assets',
		field: 'item',
		related_collection: null,
		meta: { junction_field: 'teams_id', one_collection_field: 'collection', one_allowed_collections: ['people', 'rooms'] },
	},
];

// Teams also have `links`, a field of this interface which links to people and to rooms.
const FIELDS: Field[] = [{ collection: 'teams', field: 'links', meta: { interface: BUILDER, options: { collections: ['people', { collection: 'rooms' }] } } }];

const read = (stored: unknown) => readOptions(stored, { relations: RELATIONS, fields: FIELDS });

describe('the options of a field', () => {
	test('a field which sets nothing gets every default', () => {
		expect(read({})).toEqual({
			places: [],
			maxItems: null,
			enableSelect: true,
			enableCreate: false,
			enableLink: false,
			enableSort: true,
			allowDuplicates: false,
			limit: PAGE_SIZE,
			viewLimit: null,
			prefix: null,
			addLabel: null,
		});
	});

	test('what is not an object reads as no options', () => {
		expect(read(null).places).toEqual([]);
		expect(read('x').limit).toBe(PAGE_SIZE);
	});

	test('a switch takes only true and false', () => {
		expect(read({ enableSelect: false, enableCreate: true, enableSort: 'no', allowDuplicates: 1 })).toMatchObject({
			enableSelect: false,
			enableCreate: true,
			enableSort: true,
			allowDuplicates: false,
		});
	});

	test.each([
		[1, 1],
		['3', 3],
		[' 12 ', 12],
		[0, null],
		[-1, null],
		[2.5, null],
		['15abc', null],
		['', null],
		[null, null],
		[true, null],
	])('a number of entries out of %j is %j', (stored, value) => {
		expect(count(stored)).toBe(value);
	});

	test('the maximum is a number from 1 up or no limit, and a page is never empty', () => {
		expect(read({ maxItems: 1 }).maxItems).toBe(1);
		expect(read({ maxItems: 0 }).maxItems).toBeNull();
		expect(read({ limit: 0 }).limit).toBe(PAGE_SIZE);
		expect(read({ limit: 5 }).limit).toBe(5);
	});

	test('-1 entries shown when read-only is all of them', () => {
		expect(read({ viewLimit: -1 }).viewLimit).toBeNull();
		expect(read({ viewLimit: 4 }).viewLimit).toBe(4);
	});

	test('a text which is empty is no text', () => {
		expect(read({ prefix: '  ', addLabel: '' })).toMatchObject({ prefix: null, addLabel: null });
		expect(read({ prefix: '{{ fields.role }}:', addLabel: 'Add owner' })).toMatchObject({ prefix: '{{ fields.role }}:', addLabel: 'Add owner' });
	});
});

describe('the places of Collections', () => {
	const ROLE = { field: 'role', name: 'role', type: 'string', meta: { interface: 'input' } };

	const options = read({
		collections: [
			{
				collection: 'teams',
				template: '{{ name }}',
				selectable: false,
				children: [
					{
						field: 'members',
						collection: 'people',
						filter: { active: { _eq: true } },
						fields: [ROLE],
						children: [
							{ field: 'duties', collection: 'duties', template: '{{ title }}' },
							{ field: 'no_such', collection: 'people' },
						],
					},
					{ field: 'guests', collection: 'people' },
					{ field: 'members', collection: 'people', template: '{{ ignored }}' },
					{ field: 'name', collection: 'people' },
				],
			},
			{ collection: 'rooms', children: [{ field: 'members', collection: 'people' }] },
			{ collection: 'teams', template: '{{ ignored }}' },
			{ template: 'no collection' },
			'people',
			7,
		],
	});

	const paths = (places: { path: string }[]) => places.map((place) => place.path);

	test('a collection at the top, and under it the fields which list items, as deep as they go', () => {
		expect(paths(allPlaces(options.places))).toEqual([
			'teams',
			'teams.members:people',
			'teams.members:people.duties:duties',
			'teams.guests:people',
			'rooms',
			'people',
		]);
	});

	test('each place knows the collection of the items which are picked there', () => {
		expect(allPlaces(options.places).map((place) => place.collection)).toEqual(['teams', 'people', 'duties', 'people', 'rooms', 'people']);
	});

	test('a place is read with its defaults: selectable, and no template, filter or fields', () => {
		const guests = allPlaces(options.places).find((place) => place.path === 'teams.guests:people')!;

		expect(guests).toMatchObject({ field: 'guests', collection: 'people', template: null, filter: null, selectable: true, fields: [], children: [] });
		expect(guests.list).toMatchObject({ field: 'guests', collection: 'people', junction: 'people_id' });
		expect(guests.parent?.path).toBe('teams');
	});

	test('what a row sets is read: a template, a filter, the switch and the extra fields', () => {
		const [teams, members] = allPlaces(options.places);

		expect(teams).toMatchObject({ template: '{{ name }}', selectable: false, field: null, list: null, parent: null });
		expect(members).toMatchObject({ filter: { active: { _eq: true } }, fields: [{ field: 'role', name: 'Role', type: 'string' }] });
	});

	test('a place is there once: the first row of a collection, or of a field under a place, counts', () => {
		expect(options.places.filter((place) => place.collection === 'teams')).toHaveLength(1);
		expect(options.places[0]!.template).toBe('{{ name }}');
		expect(options.places[0]!.children.filter((place) => place.field === 'members')[0]!.template).toBeNull();
	});

	test('a field which lists no items is no place, and neither is what is under it', () => {
		expect(paths(allPlaces(options.places))).not.toContain('teams.name:people');
		expect(paths(allPlaces(options.places))).not.toContain('teams.members:people.no_such:people');
		// Rooms list nothing, so `members` is no field of theirs.
		expect(options.places.find((place) => place.path === 'rooms')!.children).toEqual([]);
	});

	test('a collection which is only its name is a place with every default', () => {
		expect(options.places.at(-1)).toMatchObject({ path: 'people', collection: 'people', selectable: true, children: [] });
	});

	test('an empty filter is no filter', () => {
		expect(read({ collections: [{ collection: 'people', filter: {} }] }).places[0]!.filter).toBeNull();
	});

	test('what is not a list is no places', () => {
		expect(read({ collections: 'people' }).places).toEqual([]);
		expect(read({ collections: { collection: 'people' } }).places).toEqual([]);
	});

	test('the way to a place starts at its collection', () => {
		const duties = allPlaces(options.places).find((place) => place.path === 'teams.members:people.duties:duties')!;
		expect(paths(wayTo(duties))).toEqual(['teams', 'teams.members:people', 'teams.members:people.duties:duties']);
	});

	test('the ways to add are the places where an item can be picked, in the order of the option', () => {
		expect(paths(sourcesOf(options))).toEqual(['teams.members:people', 'teams.members:people.duties:duties', 'teams.guests:people', 'rooms', 'people']);
	});

	test('an item can be created only in a collection which can be picked directly', () => {
		expect(paths(creatable(options))).toEqual(['rooms', 'people']);
	});

	test('the extra fields of every place, each key once', () => {
		const both = read({
			collections: [
				{
					collection: 'teams',
					fields: [ROLE],
					children: [
						{
							field: 'members',
							collection: 'people',
							fields: [
								{ field: 'share', type: 'integer' },
								{ ...ROLE, name: 'Other' },
							],
						},
					],
				},
			],
		});

		expect(fieldsOfAll(both.places).map((field) => [field.field, field.name])).toEqual([
			['role', 'Role'],
			['share', 'Share'],
		]);
	});
});

describe('a Many to Any field among the places', () => {
	const { places } = read({
		collections: [
			{
				collection: 'teams',
				selectable: false,
				children: [
					{ field: 'assets', collection: 'rooms', template: '{{ number }}' },
					{ field: 'assets', collection: 'people', children: [{ field: 'duties', collection: 'duties' }] },
					{ field: 'assets', collection: 'rooms', template: '{{ ignored }}' },
					{ field: 'assets', collection: 'duties' },
					{ field: 'members', collection: 'people' },
				],
			},
		],
	});

	const team = { collection: 'teams', item: '1', field: 'assets' };

	test('it is a place once for each collection it lists, each with its own settings', () => {
		expect(allPlaces(places).map((place) => [place.path, place.collection, place.template])).toEqual([
			['teams', 'teams', null],
			['teams.assets:rooms', 'rooms', '{{ number }}'],
			['teams.assets:people', 'people', null],
			['teams.assets:people.duties:duties', 'duties', null],
			['teams.members:people', 'people', null],
		]);
	});

	test('a collection it does not list is no place', () => {
		expect(allPlaces(places).some((place) => place.collection === 'duties' && place.parent?.path === 'teams')).toBe(false);
	});

	test('a row which names no collection is no place, whatever its field lists', () => {
		const bare = read({
			collections: [{ collection: 'teams', children: [{ field: 'assets' }, { field: 'members' }, { field: 'assets', collection: 'people' }] }],
		});
		expect(allPlaces(bare.places).map((place) => place.path)).toEqual(['teams', 'teams.assets:people']);
	});

	test('a field which lists one collection is found with that collection named, and not with another', () => {
		const named = read({
			collections: [
				{
					collection: 'teams',
					children: [
						{ field: 'members', collection: 'people' },
						{ field: 'guests', collection: 'rooms' },
					],
				},
			],
		});

		expect(allPlaces(named.places).map((place) => place.path)).toEqual(['teams', 'teams.members:people']);
	});

	test('an entry belongs to the place of the field and of its own collection', () => {
		expect(placeOf(places, { collection: 'rooms', item: '12', via: [team] })?.path).toBe('teams.assets:rooms');
		expect(placeOf(places, { collection: 'people', item: '4', via: [team] })?.path).toBe('teams.assets:people');
		// The same person through another field of the team is at another place.
		expect(placeOf(places, { collection: 'people', item: '4', via: [{ ...team, field: 'members' }] })?.path).toBe('teams.members:people');
	});

	test('and so does one which was picked a field further down', () => {
		const duty = { collection: 'duties', item: '9', via: [team, { collection: 'people', item: '4', field: 'duties' }] };

		expect(placesAlong(places, duty).map((place) => place?.path)).toEqual(['teams', 'teams.assets:people', 'teams.assets:people.duties:duties']);
		// Rooms list no duties: the way leaves the places at the room.
		expect(placeOf(places, { ...duty, via: [team, { collection: 'rooms', item: '12', field: 'duties' }] })).toBeNull();
	});

	test('a collection the field lists which is no place has none', () => {
		const only = read({ collections: [{ collection: 'teams', children: [{ field: 'assets', collection: 'rooms' }] }] });
		expect(placeOf(only.places, { collection: 'people', item: '4', via: [team] })).toBeNull();
	});
});

describe('a Builder (JSON) field among the places', () => {
	const { places } = read({
		collections: [
			{
				collection: 'teams',
				selectable: false,
				children: [
					{ field: 'links', collection: 'rooms', template: '{{ number }}' },
					{ field: 'links', collection: 'people', children: [{ field: 'duties', collection: 'duties' }] },
					{ field: 'links', collection: 'duties' },
					{ field: 'assets', collection: 'rooms' },
				],
			},
		],
	});

	const team = { collection: 'teams', item: '1', field: 'links' };

	test('it is a place once for each collection it lists, and what the items list goes under it', () => {
		expect(allPlaces(places).map((place) => [place.path, place.collection, place.template])).toEqual([
			['teams', 'teams', null],
			['teams.links:rooms', 'rooms', '{{ number }}'],
			['teams.links:people', 'people', null],
			['teams.links:people.duties:duties', 'duties', null],
			['teams.assets:rooms', 'rooms', null],
		]);
	});

	test('the place knows that the keys are in the value of the field', () => {
		expect(allPlaces(places).map((place) => place.list?.kind ?? null)).toEqual([null, 'json', 'json', 'o2m', 'm2a']);
	});

	test('a row which names no collection is no place', () => {
		const bare = read({ collections: [{ collection: 'teams', children: [{ field: 'links' }] }] });
		expect(allPlaces(bare.places).map((place) => place.path)).toEqual(['teams']);
	});

	test('an entry belongs to the place of the field and of its own collection', () => {
		expect(placeOf(places, { collection: 'rooms', item: '12', via: [team] })?.path).toBe('teams.links:rooms');
		expect(placeOf(places, { collection: 'people', item: '4', via: [team] })?.path).toBe('teams.links:people');
		// The same room through the Many to Any field of the team is at another place.
		expect(placeOf(places, { collection: 'rooms', item: '12', via: [{ ...team, field: 'assets' }] })?.path).toBe('teams.assets:rooms');
	});

	test('and so does one which was picked a field further down', () => {
		const duty = { collection: 'duties', item: '9', via: [team, { collection: 'people', item: '4', field: 'duties' }] };
		expect(placesAlong(places, duty).map((place) => place?.path)).toEqual(['teams', 'teams.links:people', 'teams.links:people.duties:duties']);
	});

	test('without the fields of the project there is no such place, and its entries have none', () => {
		const bare = readOptions(
			{ collections: [{ collection: 'teams', children: [{ field: 'links', collection: 'people' }] }] },
			{ relations: RELATIONS, fields: [] },
		);

		expect(allPlaces(bare.places).map((place) => place.path)).toEqual(['teams']);
		expect(placeOf(bare.places, { collection: 'people', item: '4', via: [team] })).toBeNull();
	});
});

describe('the place of an entry', () => {
	const { places } = read({
		collections: [
			{
				collection: 'teams',
				selectable: false,
				template: '{{ name }}',
				children: [
					{ field: 'members', collection: 'people', children: [{ field: 'duties', collection: 'duties' }] },
					{ field: 'guests', collection: 'people', selectable: false },
				],
			},
			{ collection: 'people', template: '{{ full_name }}' },
		],
	});

	const team = (item: string, field: string) => ({ collection: 'teams', item, field });

	test('a direct pick belongs to the place of its collection', () => {
		expect(placeOf(places, { collection: 'people', item: '4' })?.path).toBe('people');
		expect(placeOf(places, { collection: 'teams', item: '1' })?.path).toBe('teams');
	});

	test('a pick through a field belongs to the place of that field, not to that of its collection', () => {
		const picked = { collection: 'people', item: '4', via: [team('1', 'members')] };

		expect(placeOf(places, picked)?.path).toBe('teams.members:people');
		expect(placeOf(places, { ...picked, via: [team('1', 'guests')] })?.path).toBe('teams.guests:people');
	});

	test('a pick two fields down', () => {
		const duty = { collection: 'duties', item: '9', via: [team('1', 'members'), { collection: 'people', item: '4', field: 'duties' }] };
		expect(placeOf(places, duty)?.path).toBe('teams.members:people.duties:duties');
	});

	test('the places it passed on the way come first, each for the template of its item', () => {
		const duty = { collection: 'duties', item: '9', via: [team('1', 'members'), { collection: 'people', item: '4', field: 'duties' }] };

		expect(placesAlong(places, duty).map((place) => place?.path)).toEqual(['teams', 'teams.members:people', 'teams.members:people.duties:duties']);
		expect(placesAlong(places, duty)[0]?.template).toBe('{{ name }}');
		// The person on the way is drawn as a member of the team, not as the people of the second collection.
		expect(placesAlong(places, duty)[1]?.template).toBeNull();
	});

	test.each([
		['a collection which is no place', { collection: 'rooms', item: '1' }],
		['a field which is no place', { collection: 'people', item: '4', via: [team('1', 'visitors')] }],
		['a collection which the field does not list', { collection: 'rooms', item: '4', via: [team('1', 'members')] }],
		['a way which starts at another collection', { collection: 'people', item: '4', via: [{ collection: 'rooms', item: '1', field: 'members' }] }],
		[
			'a way with a step too many',
			{
				collection: 'duties',
				item: '9',
				via: [team('1', 'members'), { collection: 'people', item: '4', field: 'duties' }, { collection: 'duties', item: '9', field: 'more' }],
			},
		],
		[
			'a way whose second step is of the wrong collection',
			{ collection: 'duties', item: '9', via: [team('1', 'members'), { collection: 'rooms', item: '4', field: 'duties' }] },
		],
	])('%s has no place', (_, entry) => {
		expect(placeOf(places, entry)).toBeNull();
		expect(allowed(places, entry)).toBe(false);
	});

	test('the places which are still there are found up to where the way leaves them', () => {
		const stray = { collection: 'rooms', item: '4', via: [team('1', 'members')] };
		expect(placesAlong(places, stray).map((place) => place?.path ?? null)).toEqual(['teams', null]);
	});

	test('an entry is allowed where its place can be picked at', () => {
		expect(allowed(places, { collection: 'people', item: '4' })).toBe(true);
		expect(allowed(places, { collection: 'people', item: '4', via: [team('1', 'members')] })).toBe(true);
		// A team itself, and a guest of one, have a place which is only a step.
		expect(allowed(places, { collection: 'teams', item: '1' })).toBe(false);
		expect(allowed(places, { collection: 'people', item: '4', via: [team('1', 'guests')] })).toBe(false);
	});
});

describe('edit fields', () => {
	test('a row in the shape of a Directus field is read as it is', () => {
		const row = { field: 'role', name: 'Role', type: 'string', meta: { interface: 'input', width: 'half', required: true } };
		expect(readFields([row])).toEqual([row]);
	});

	test('a row the stock Repeater made has its key for a name, which is made into a title', () => {
		const row = { field: 'start_date', name: 'start_date', type: 'date', meta: { field: 'start_date', type: 'date', interface: 'datetime' } };
		expect(readFields([row])[0]).toMatchObject({ field: 'start_date', name: 'Start Date', type: 'date' });
	});

	test('a row without a key, and one with the key of an earlier row, are left out', () => {
		expect(readFields([{ name: 'No key' }, { field: 'role' }, { field: 'role', type: 'integer' }, 'broken', null])).toEqual([
			{ field: 'role', name: 'Role', type: 'string', meta: {} },
		]);
	});

	test('the key and the type are also found in meta', () => {
		expect(readFields([{ meta: { field: 'weight', type: 'integer' } }])[0]).toMatchObject({ field: 'weight', type: 'integer', name: 'Weight' });
	});

	test('what is not a list is no fields', () => {
		expect(readFields({ field: 'role' })).toEqual([]);
		expect(readFields(null)).toEqual([]);
	});

	test.each([
		['role', 'Role'],
		['start_date', 'Start Date'],
		['startDate', 'Start Date'],
		['on-call  lead', 'On Call Lead'],
	])('the key %s reads %s', (key, title) => {
		expect(titleOf(key)).toBe(title);
	});
});

describe('required extra fields', () => {
	const fields = readFields([
		{ field: 'role', type: 'string', meta: { required: true } },
		{ field: 'weight', type: 'integer', meta: { required: true } },
		{ field: 'note', type: 'string', meta: {} },
		{ field: 'loose', type: 'string', meta: { required: 'yes' } },
	]);

	const keys = (values: Record<string, unknown> | undefined) => missing(fields, values).map((field) => field.field);

	test('one which has no value is missing, whatever else the entry holds', () => {
		expect(keys({ role: 'Lead', note: 'x' })).toEqual(['weight']);
		expect(keys({ role: 'Lead', weight: 2 })).toEqual([]);
	});

	test('an entry without any values misses every required one', () => {
		expect(keys(undefined)).toEqual(['role', 'weight']);
		expect(keys({})).toEqual(['role', 'weight']);
	});

	test('null and empty text are no value; zero and false are', () => {
		expect(keys({ role: null, weight: 0 })).toEqual(['role']);
		expect(keys({ role: '', weight: false })).toEqual(['role']);
	});

	test('only the switch itself makes a field required', () => {
		expect(keys({ role: 'Lead', weight: 1 })).not.toContain('loose');
	});
});

describe('the options of the display', () => {
	test('labels and three of them unless set otherwise', () => {
		expect(readDisplayOptions({})).toEqual({ format: 'labels', limit: 3 });
		expect(readDisplayOptions(null)).toEqual({ format: 'labels', limit: 3 });
		expect(readDisplayOptions({ format: 'count', limit: '5' })).toEqual({ format: 'count', limit: 5 });
		expect(readDisplayOptions({ format: 'chips', limit: 0 })).toEqual({ format: 'labels', limit: 3 });
	});
});
