import { describe, expect, test } from 'vitest';
import {
	add,
	check,
	type Entry,
	identity,
	listOf,
	move,
	normalize,
	readEntry,
	readLink,
	readStep,
	removeAt,
	replaceAt,
	sameWay,
	setFields,
	valueOf,
	written,
} from '../src/shared/value';

const TEAM = { collection: 'teams', item: '3f0c9a52-6b1e-4c7d-9a0e-2d5f8b1c4e77' };
const LIMITS = { allowed: (entry: Entry) => ['teams', 'people'].includes(entry.collection), maxItems: null, allowDuplicates: false };

/** A step of a way: an item of the teams, through its field `members`. */
const through = (item: string, field = 'members') => ({ collection: 'teams', item, field });

describe('the empty value', () => {
	test('null, nothing and an empty list all read as no entries', () => {
		expect(listOf(null)).toEqual([]);
		expect(listOf(undefined)).toEqual([]);
		expect(listOf([])).toEqual([]);
		expect(listOf('')).toEqual([]);
	});

	test('an empty list goes out as null, so there is one empty state', () => {
		expect(valueOf([])).toBeNull();
		expect(valueOf(removeAt([TEAM], 0))).toBeNull();
		expect(normalize([])).toBeNull();
		expect(normalize(null)).toBeNull();
	});

	test('a list with entries goes out as a list, also with one entry', () => {
		expect(valueOf([TEAM])).toEqual([TEAM]);
	});
});

describe('reading a value', () => {
	test('a value which is text is read as JSON', () => {
		expect(listOf('[{"collection":"people","item":"4"}]')).toEqual([{ collection: 'people', item: '4' }]);
		expect(listOf('null')).toEqual([]);
	});

	test('what is not a list is kept as one entry which cannot be read', () => {
		expect(listOf({ key: 4, collection: 'people' })).toEqual([{ key: 4, collection: 'people' }]);
		expect(listOf('not json')).toEqual(['not json']);
		expect(readEntry(listOf('not json')[0])).toBeNull();
	});

	test('the list is a copy: changing it does not change what was stored', () => {
		const stored = [TEAM];
		listOf(stored).push('x');
		expect(stored).toEqual([TEAM]);
	});

	test('a key which arrives as a number is read as its text', () => {
		expect(readLink({ collection: 'people', item: 42 })).toEqual({ collection: 'people', item: '42' });
		expect(readEntry({ collection: 'people', item: 17, via: [{ collection: 'teams', item: 3, field: 'members' }] })).toEqual({
			collection: 'people',
			item: '17',
			via: [{ collection: 'teams', item: '3', field: 'members' }],
		});
	});

	test('the way of an entry is read step by step, from the first item', () => {
		const way = [through('1'), { collection: 'people', item: '4', field: 'duties' }];
		expect(readEntry({ collection: 'duties', item: '9', via: way })?.via).toEqual(way);
	});

	test('a step is a link and the name of a field', () => {
		expect(readStep({ collection: 'teams', item: '1', field: 'members' })).toEqual(through('1'));
		expect(readStep({ collection: 'teams', item: '1' })).toBeNull();
		expect(readStep({ collection: 'teams', item: '1', field: '' })).toBeNull();
		expect(readStep({ collection: 'teams', field: 'members' })).toBeNull();
	});

	test.each([
		['null', null],
		['a string', 'people:4'],
		['a list', ['people', '4']],
		['no collection', { item: '4' }],
		['an empty collection', { collection: '', item: '4' }],
		['no item', { collection: 'people' }],
		['an empty item', { collection: 'people', item: '' }],
		['an item which is an object', { collection: 'people', item: { id: 4 } }],
		['an item which is not a number', { collection: 'people', item: Number.NaN }],
		['the shape of the stock dropdown', { collection: 'people', key: 4 }],
	])('%s is not an entry', (_, raw) => {
		expect(readEntry(raw)).toBeNull();
	});

	test('a via which is there and is not a list of steps makes the entry unreadable', () => {
		expect(readEntry({ collection: 'people', item: '4', via: 'teams' })).toBeNull();
		expect(readEntry({ collection: 'people', item: '4', via: { collection: 'teams', item: '1', field: 'members' } })).toBeNull();
		expect(readEntry({ collection: 'people', item: '4', via: [{ collection: 'teams', item: '1' }] })).toBeNull();
		expect(readEntry({ collection: 'people', item: '4', via: [through('1'), 'broken'] })).toBeNull();
	});

	test('a via of null, and an empty one, are no via', () => {
		expect(readEntry({ collection: 'people', item: '4', via: null })).toEqual({ collection: 'people', item: '4' });
		expect(readEntry({ collection: 'people', item: '4', via: [] })).toEqual({ collection: 'people', item: '4' });
	});

	test('fields which is not an object is left out', () => {
		expect(readEntry({ collection: 'people', item: '4', fields: ['role'] })).toEqual({ collection: 'people', item: '4' });
		expect(readEntry({ collection: 'people', item: '4', fields: { role: 'backup' } })?.fields).toEqual({ role: 'backup' });
	});
});

describe('identity', () => {
	const direct = { collection: 'people', item: '4' };
	const viaOne = { ...direct, via: [through('1')] };
	const viaTwo = { ...direct, via: [through('2')] };

	test('the same item picked directly and through two teams is three entries', () => {
		expect(new Set([identity(direct), identity(viaOne), identity(viaTwo)]).size).toBe(3);
	});

	test('the same item through the same team by another field is another entry', () => {
		expect(identity({ ...direct, via: [through('1', 'guests')] })).not.toBe(identity(viaOne));
	});

	test('a longer way is another entry, and the order of its steps counts', () => {
		const first = { collection: 'x', item: '1', field: 'a' };
		const second = { collection: 'y', item: '2', field: 'b' };

		expect(identity({ ...direct, via: [first, second] })).not.toBe(identity({ ...direct, via: [first] }));
		expect(identity({ ...direct, via: [first, second] })).not.toBe(identity({ ...direct, via: [second, first] }));
	});

	test('the fields of an entry are no part of what it is', () => {
		expect(identity({ ...direct, fields: { role: 'lead' } })).toBe(identity(direct));
	});

	test('the same key in two collections is two entries', () => {
		expect(identity({ collection: 'teams', item: '4' })).not.toBe(identity(direct));
	});

	test('a key is not confused with a collection which ends like it', () => {
		expect(identity({ collection: 'a', item: 'b,c' })).not.toBe(identity({ collection: 'a,b', item: 'c' }));
	});

	test('two ways are the same when their steps are, one by one', () => {
		expect(sameWay([through('1')], [through('1')])).toBe(true);
		expect(sameWay(undefined, [])).toBe(true);
		expect(sameWay([through('1')], [through('2')])).toBe(false);
		expect(sameWay([through('1')], [through('1'), through('2')])).toBe(false);
		expect(sameWay([through('1')], undefined)).toBe(false);
	});
});

describe('adding', () => {
	const people = (...keys: string[]) => keys.map((item) => ({ collection: 'people', item }));

	test('entries go to the end, in the order given', () => {
		const result = add([TEAM], people('1', '2'), LIMITS);

		expect(result.list).toEqual([TEAM, ...people('1', '2')]);
		expect(result).toMatchObject({ added: 2, duplicates: 0, cut: 0 });
	});

	test('an entry the list holds is left out, and so is one which comes twice', () => {
		const result = add(people('1'), people('1', '2', '2'), LIMITS);

		expect(result.list).toEqual(people('1', '2'));
		expect(result).toMatchObject({ added: 1, duplicates: 2, cut: 0 });
	});

	test('with duplicates allowed they all go in', () => {
		const result = add(people('1'), people('1', '1'), { ...LIMITS, allowDuplicates: true });
		expect(result.list).toEqual(people('1', '1', '1'));
	});

	test('the same item through another team is not a duplicate', () => {
		const first = { collection: 'people', item: '1', via: [through('a')] };
		const second = { collection: 'people', item: '1', via: [through('b')] };

		expect(add([first], [second, first], LIMITS)).toMatchObject({ added: 1, duplicates: 1 });
	});

	test('a key stored as a number is the same entry as its text', () => {
		expect(add([{ collection: 'people', item: 1 }], people('1'), LIMITS)).toMatchObject({ added: 0, duplicates: 1 });
	});

	test('a selection which would go over the maximum is cut to what fits', () => {
		const result = add(people('1', '2'), people('3', '4', '5'), { ...LIMITS, maxItems: 3 });

		expect(result.list).toEqual(people('1', '2', '3'));
		expect(result).toMatchObject({ added: 1, cut: 2 });
	});

	test('a duplicate does not use up room', () => {
		const result = add(people('1'), people('1', '2'), { ...LIMITS, maxItems: 2 });
		expect(result).toMatchObject({ added: 1, duplicates: 1, cut: 0 });
	});

	test('a full list takes nothing, and an entry which cannot be read takes a place', () => {
		expect(add(['broken', TEAM], people('1'), { ...LIMITS, maxItems: 2 })).toMatchObject({ added: 0, cut: 1 });
	});

	test('a new entry is written with its link and its via, and nothing else', () => {
		expect(written({ collection: 'people', item: '1', via: [through('a')] })).toEqual({
			collection: 'people',
			item: '1',
			via: [through('a')],
		});

		expect(Object.keys(written({ collection: 'people', item: '1' }))).toEqual(['collection', 'item']);
	});

	test('the list given is not changed', () => {
		const list = people('1');
		add(list, people('2'), LIMITS);
		expect(list).toEqual(people('1'));
	});
});

describe('what this version does not know is kept', () => {
	const later = { collection: 'people', item: '1', note: 'added by a later version', fields: { role: 'lead', retired: true } };
	const list = [later, { collection: 'people', item: '2' }, 'broken'];

	test('through a move', () => {
		expect(move(list, 0, 2)).toEqual([list[1], 'broken', later]);
		expect(move(list, 0, 2)[2]).toBe(later);
	});

	test('through a removal of another entry', () => {
		expect(removeAt(list, 1)).toEqual([later, 'broken']);
	});

	test('through adding', () => {
		expect(add(list, [{ collection: 'teams', item: '9' }], LIMITS).list.slice(0, 3)).toEqual(list);
	});

	test('through a change of its fields, with the field the options no longer list', () => {
		expect(setFields(list, 0, { role: 'backup' })[0]).toEqual({ ...later, fields: { role: 'backup', retired: true } });
	});

	test('through a replacement: the entry keeps its place, its fields and its other keys', () => {
		expect(replaceAt(list, 0, { collection: 'people', item: '7' })[0]).toEqual({ ...later, item: '7' });
	});

	test('through normalizing', () => {
		expect(normalize(list)).toEqual(list);
	});
});

describe('moving and removing', () => {
	const list = ['a', 'b', 'c', 'd'];

	test('an entry moves down and up, and the others close the gap', () => {
		expect(move(list, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
		expect(move(list, 3, 1)).toEqual(['a', 'd', 'b', 'c']);
	});

	test.each([
		[-1, 2],
		[0, 4],
		[1, 1],
		[0.5, 2],
	])('a move from %s to %s changes nothing', (from, to) => {
		expect(move(list, from, to)).toEqual(list);
	});

	test('removing the last entry leaves the empty value', () => {
		expect(valueOf(removeAt(['a'], 0))).toBeNull();
	});
});

describe('replacing', () => {
	test('a via goes with the link it belonged to', () => {
		const picked = { collection: 'people', item: '1', via: [through('a')], fields: { role: 'lead' } };

		expect(replaceAt([picked], 0, { collection: 'people', item: '2' })).toEqual([{ collection: 'people', item: '2', fields: { role: 'lead' } }]);
		expect(replaceAt([{ collection: 'people', item: '2' }], 0, picked)[0]).toEqual({
			collection: 'people',
			item: '1',
			via: [through('a')],
		});
	});

	test('what could not be read is replaced by the new entry alone', () => {
		expect(replaceAt(['broken'], 0, { collection: 'people', item: '2' })).toEqual([{ collection: 'people', item: '2' }]);
	});
});

describe('the extra fields', () => {
	const entry = { collection: 'people', item: '1' };

	test('a value is set, and the key appears with it', () => {
		expect(setFields([entry], 0, { role: 'backup', weight: 2 })).toEqual([{ ...entry, fields: { role: 'backup', weight: 2 } }]);
	});

	test('null takes a value away, and with none left the key is gone', () => {
		const filled = { ...entry, fields: { role: 'backup', weight: 2 } };

		expect(setFields([filled], 0, { role: null })).toEqual([{ ...entry, fields: { weight: 2 } }]);
		expect(setFields([filled], 0, { role: null, weight: undefined })).toEqual([entry]);
		expect('fields' in (setFields([filled], 0, { role: null, weight: null })[0] as object)).toBe(false);
	});

	test('false, 0 and an empty text are values', () => {
		expect(setFields([entry], 0, { done: false, weight: 0, note: '' })[0]).toEqual({ ...entry, fields: { done: false, weight: 0, note: '' } });
	});

	test('only the entry named is touched', () => {
		const other = { collection: 'people', item: '2' };
		const next = setFields([entry, other], 0, { role: 'lead' });

		expect(next[1]).toBe(other);
	});
});

describe('checking a value against the options', () => {
	test('a value which fits has no problems', () => {
		expect(check([TEAM, { collection: 'people', item: '1', via: [through('1')] }], LIMITS)).toEqual([]);
		expect(check(null, LIMITS)).toEqual([]);
	});

	test('an entry which cannot be read', () => {
		expect(check([TEAM, 'broken'], LIMITS)).toEqual([{ index: 1, code: 'shape' }]);
	});

	test('an entry which the options have no place for is named, and stays', () => {
		const value = [TEAM, { collection: 'projects', item: '1' }];

		expect(check(value, LIMITS)).toEqual([{ index: 1, code: 'unlisted' }]);
		expect(normalize(value)).toEqual(value);
	});

	test('whether there is a place is asked of the options, with the entry as it was read', () => {
		const asked: Entry[] = [];
		check([{ collection: 'people', item: 4, via: [through('1')] }], { ...LIMITS, allowed: (entry) => (asked.push(entry), true) });

		expect(asked).toEqual([{ collection: 'people', item: '4', via: [through('1')] }]);
	});

	test('a duplicate names the entry it repeats, unless duplicates are allowed', () => {
		const value = [TEAM, { collection: 'people', item: '1' }, TEAM];

		expect(check(value, LIMITS)).toEqual([{ index: 2, code: 'duplicate', of: 0 }]);
		expect(check(value, { ...LIMITS, allowDuplicates: true })).toEqual([]);
	});

	test('every entry after the maximum is one too many', () => {
		const value = [1, 2, 3].map((item) => ({ collection: 'people', item }));

		expect(check(value, { ...LIMITS, maxItems: 1 })).toEqual([
			{ index: 1, code: 'over' },
			{ index: 2, code: 'over' },
		]);
	});
});

describe('normalizing', () => {
	test('keys become text, in the entry and in every step of its via', () => {
		expect(normalize([{ collection: 'people', item: 4, via: [{ collection: 'teams', item: 2, field: 'members' }] }])).toEqual([
			{ collection: 'people', item: '4', via: [{ collection: 'teams', item: '2', field: 'members' }] },
		]);
	});

	test('empty fields, a via of null and an empty via are left out', () => {
		expect(normalize([{ collection: 'people', item: '4', via: null, fields: {} }])).toEqual([{ collection: 'people', item: '4' }]);
		expect(normalize([{ collection: 'people', item: '4', via: [] }])).toEqual([{ collection: 'people', item: '4' }]);
	});

	test('what cannot be read is left as it is', () => {
		expect(normalize(['broken', { collection: 'people' }])).toEqual(['broken', { collection: 'people' }]);
	});
});
