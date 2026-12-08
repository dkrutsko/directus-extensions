import { describe, expect, test } from 'vitest';
import { type Relation, throughPlan } from '../src/shared/through';

// The relations as `GET /relations` returns them, for teams with three ways to list what belongs to them.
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
	// Something else entirely.
	{ collection: 'rooms', field: 'floor', related_collection: 'floors', meta: { one_field: 'rooms' } },
];

describe('a One to Many field', () => {
	const plan = throughPlan(RELATIONS, 'teams', 'members', 'people', 'id')!;

	test('asks for the keys of the items the field lists', () => {
		expect(plan.fields).toEqual(['members.id']);
	});

	test('reads them as objects or as bare keys, as text, each once', () => {
		expect(plan.keys({ members: [{ id: 4 }, { id: 7 }, 9, { id: 4 }] })).toEqual(['4', '7', '9']);
	});

	test('an item without the field, or one the API did not return, has none', () => {
		expect(plan.keys({})).toEqual([]);
		expect(plan.keys(null)).toEqual([]);
		expect(plan.keys({ members: null })).toEqual([]);
	});

	test('the key of the target need not be called id', () => {
		const other = throughPlan(RELATIONS, 'teams', 'members', 'people', 'uuid')!;

		expect(other.fields).toEqual(['members.uuid']);
		expect(other.keys({ members: [{ uuid: 'a-1' }] })).toEqual(['a-1']);
	});
});

describe('a Many to Many field', () => {
	const plan = throughPlan(RELATIONS, 'teams', 'guests', 'people', 'id')!;

	test('asks for the field of the junction which points to the items', () => {
		expect(plan.fields).toEqual(['guests.people_id']);
	});

	test('reads the key of each row, bare or as the item, and skips a row which points nowhere', () => {
		expect(plan.keys({ guests: [{ people_id: 4 }, { people_id: { id: 5 } }, { people_id: null }, 3] })).toEqual(['4', '5']);
	});
});

describe('a Many to Any field', () => {
	const plan = throughPlan(RELATIONS, 'teams', 'assets', 'people', 'id')!;

	test('asks for the collection and the item of each row', () => {
		expect(plan.fields).toEqual(['assets.collection', 'assets.item']);
	});

	test('only the rows of the target count', () => {
		const item = {
			assets: [
				{ collection: 'people', item: '4' },
				{ collection: 'rooms', item: '4' },
				{ collection: 'people', item: { id: 6 } },
			],
		};

		expect(plan.keys(item)).toEqual(['4', '6']);
	});

	test('a target which the field does not allow has no plan', () => {
		expect(throughPlan(RELATIONS, 'teams', 'assets', 'floors', 'id')).toBeNull();
	});
});

describe('a field which does not list the target', () => {
	test.each([
		['a field which is no relation', 'teams', 'name', 'people'],
		['a One to Many of another collection', 'teams', 'members', 'rooms'],
		['a Many to Many to another collection', 'teams', 'guests', 'rooms'],
		['the same field name on another collection', 'floors', 'members', 'people'],
		['the many side of a relation', 'people', 'team', 'teams'],
	])('%s has no plan', (_, through, field, target) => {
		expect(throughPlan(RELATIONS, through, field, target, 'id')).toBeNull();
	});

	test('a junction whose other side is missing has no plan', () => {
		expect(throughPlan([RELATIONS[1]!], 'teams', 'guests', 'people', 'id')).toBeNull();
	});
});
