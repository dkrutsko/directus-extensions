import { describe, expect, test } from 'vitest';
import { count, creatable, PAGE_SIZE, readDisplayOptions, readFields, readOptions, sourcesOf, titleOf } from '../src/shared/options';

describe('the options of a field', () => {
	test('a field which sets nothing gets every default', () => {
		const options = readOptions({});

		expect(options).toMatchObject({
			collections: [],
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
			fields: [],
		});

		expect(options.settings.size).toBe(0);
	});

	test('what is not an object reads as no options', () => {
		expect(readOptions(null).collections).toEqual([]);
		expect(readOptions('x').limit).toBe(PAGE_SIZE);
	});

	test('the collections keep their order, each once, and only names count', () => {
		expect(readOptions({ collections: ['people', 'teams', 'people', '', 4, null] }).collections).toEqual(['people', 'teams']);
		expect(readOptions({ collections: 'people' }).collections).toEqual([]);
	});

	test('a switch takes only true and false', () => {
		expect(readOptions({ enableSelect: false, enableCreate: true, enableSort: 'no', allowDuplicates: 1 })).toMatchObject({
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
	])('a number of entries out of %j is %j', (stored, read) => {
		expect(count(stored)).toBe(read);
	});

	test('the maximum is a number from 1 up or no limit, and a page is never empty', () => {
		expect(readOptions({ maxItems: 1 }).maxItems).toBe(1);
		expect(readOptions({ maxItems: 0 }).maxItems).toBeNull();
		expect(readOptions({ limit: 0 }).limit).toBe(PAGE_SIZE);
		expect(readOptions({ limit: 5 }).limit).toBe(5);
	});

	test('-1 entries shown when read-only is all of them', () => {
		expect(readOptions({ viewLimit: -1 }).viewLimit).toBeNull();
		expect(readOptions({ viewLimit: 4 }).viewLimit).toBe(4);
	});

	test('a text which is empty is no text', () => {
		expect(readOptions({ prefix: '  ', addLabel: '' })).toMatchObject({ prefix: null, addLabel: null });
		expect(readOptions({ prefix: '{{ fields.role }}:', addLabel: 'Add owner' })).toMatchObject({ prefix: '{{ fields.role }}:', addLabel: 'Add owner' });
	});
});

describe('collection settings', () => {
	const options = readOptions({
		collections: ['teams', 'people', 'rooms'],
		collectionSettings: [
			{ collection: 'people', template: '{{ name }}', filter: { active: { _eq: true } }, through: 'teams', throughField: 'members' },
			{ collection: 'people', template: '{{ ignored }}' },
			{ collection: 'rooms', direct: false, through: 'teams', throughFilter: { team: { _eq: '{{ $THROUGH }}' } } },
			{ template: 'no collection' },
			'broken',
		],
	});

	test('a row is read with its defaults: picked directly, and no template or filter', () => {
		expect(options.settings.get('rooms')).toEqual({
			collection: 'rooms',
			template: null,
			filter: null,
			direct: false,
			through: 'teams',
			throughField: null,
			throughFilter: { team: { _eq: '{{ $THROUGH }}' } },
		});

		expect(options.settings.get('people')?.direct).toBe(true);
	});

	test('the first row of a collection counts, and a row without a collection does not', () => {
		expect(options.settings.get('people')?.template).toBe('{{ name }}');
		expect([...options.settings.keys()]).toEqual(['people', 'rooms']);
	});

	test('an empty filter is no filter', () => {
		expect(readOptions({ collectionSettings: [{ collection: 'people', filter: {} }] }).settings.get('people')?.filter).toBeNull();
	});

	test('the ways to add follow the order of Collections: the direct pick, then the pick through', () => {
		expect(sourcesOf(options)).toEqual([
			{ collection: 'teams', through: null },
			{ collection: 'people', through: null },
			{ collection: 'people', through: 'teams' },
			{ collection: 'rooms', through: 'teams' },
		]);
	});

	test('picking through needs a field or a filter which says what belongs', () => {
		const bare = readOptions({ collections: ['people'], collectionSettings: [{ collection: 'people', through: 'teams' }] });
		expect(sourcesOf(bare)).toEqual([{ collection: 'people', through: null }]);
	});

	test('a row of a collection which is not among Collections adds no way to pick', () => {
		const stray = readOptions({ collections: ['teams'], collectionSettings: [{ collection: 'people', through: 'teams', throughField: 'members' }] });
		expect(sourcesOf(stray)).toEqual([{ collection: 'teams', through: null }]);
	});

	test('an item can be created only in a collection which is picked directly', () => {
		expect(creatable(options)).toEqual(['teams', 'people']);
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
		expect(readOptions({ fields: null }).fields).toEqual([]);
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

describe('the options of the display', () => {
	test('labels and three of them unless set otherwise', () => {
		expect(readDisplayOptions({})).toEqual({ format: 'labels', limit: 3 });
		expect(readDisplayOptions(null)).toEqual({ format: 'labels', limit: 3 });
		expect(readDisplayOptions({ format: 'count', limit: '5' })).toEqual({ format: 'count', limit: 5 });
		expect(readDisplayOptions({ format: 'chips', limit: 0 })).toEqual({ format: 'labels', limit: 3 });
	});
});
