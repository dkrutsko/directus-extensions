import { describe, expect, test } from 'vitest';
import {
	add,
	check,
	type Entry,
	identity,
	keyText,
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

/** An entry as it is stored: the way to its item as one list, the item last, and whatever else it holds. */
const stored = (link: { collection: string; item: unknown }, via: unknown[] = [], more: Record<string, unknown> = {}) => ({
	item: [...via, { collection: link.collection, item: link.item }],
	...more,
});

const TEAM = stored({ collection: 'teams', item: '3f0c9a52-6b1e-4c7d-9a0e-2d5f8b1c4e77' });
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

describe('the key of an item', () => {
	test('text stays, and a number is read as its text', () => {
		expect(keyText('3f0c9a52-6b1e-4c7d-9a0e-2d5f8b1c4e77')).toBe('3f0c9a52-6b1e-4c7d-9a0e-2d5f8b1c4e77');
		expect(keyText(42)).toBe('42');
		expect(keyText(0)).toBe('0');
	});

	test.each([[''], [null], [undefined], [Number.NaN], [Infinity], [true], [{ id: 1 }], [[1]]])('%j is no key', (value) => {
		expect(keyText(value)).toBeNull();
	});
});

describe('reading a value', () => {
	test('a value which is text is read as JSON', () => {
		expect(listOf('[{"item":[{"collection":"people","item":"4"}]}]')).toEqual([stored({ collection: 'people', item: '4' })]);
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
		expect(readEntry(stored({ collection: 'people', item: 17 }, [{ collection: 'teams', item: 3, field: 'members' }]))).toEqual({
			collection: 'people',
			item: '17',
			via: [{ collection: 'teams', item: '3', field: 'members' }],
		});
	});

	test('the way of an entry is read step by step, from the first item', () => {
		const way = [through('1'), { collection: 'people', item: '4', field: 'duties' }];
		expect(readEntry(stored({ collection: 'duties', item: '9' }, way))).toEqual({ collection: 'duties', item: '9', via: way });
	});

	test('an entry which was picked directly is a list of its one item, and has no way', () => {
		expect(readEntry({ item: [{ collection: 'people', item: '4' }] })).toEqual({ collection: 'people', item: '4' });
	});

	test('a field on the item itself is not read: it lists nothing which was picked', () => {
		expect(readEntry({ item: [{ collection: 'people', item: '4', field: 'duties' }] })).toEqual({ collection: 'people', item: '4' });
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
		['no item', { collection: 'people' }],
		['an empty list of items', { item: [] }],
		['an item which is no list', { item: { collection: 'people', item: '4' } }],
		['a link alone, with no list', { collection: 'people', item: '4' }],
		['no collection', stored({ collection: undefined as unknown as string, item: '4' })],
		['an empty collection', stored({ collection: '', item: '4' })],
		['no key', { item: [{ collection: 'people' }] }],
		['an empty key', stored({ collection: 'people', item: '' })],
		['a key which is an object', stored({ collection: 'people', item: { id: 4 } })],
		['a key which is not a number', stored({ collection: 'people', item: Number.NaN })],
		['the shape of the stock dropdown', { item: [{ collection: 'people', key: 4 }] }],
	])('%s is not an entry', (_, raw) => {
		expect(readEntry(raw)).toBeNull();
	});

	test('a way of which one step cannot be read makes the entry unreadable', () => {
		const person = { collection: 'people', item: '4' };

		// A step has to name the field which lists what was picked next.
		expect(readEntry(stored(person, [{ collection: 'teams', item: '1' }]))).toBeNull();
		expect(readEntry(stored(person, [through('1'), 'broken']))).toBeNull();
		expect(readEntry(stored(person, [null]))).toBeNull();
		expect(readEntry({ item: [through('1'), 'people'] })).toBeNull();
	});

	test('fields which is not an object is left out', () => {
		expect(readEntry(stored({ collection: 'people', item: '4' }, [], { fields: ['role'] }))).toEqual({ collection: 'people', item: '4' });
		expect(readEntry(stored({ collection: 'people', item: '4' }, [], { fields: { role: 'backup' } }))?.fields).toEqual({ role: 'backup' });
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
	/** People as the field takes them from a picker, and as it stores them. */
	const people = (...keys: string[]) => keys.map((item) => ({ collection: 'people', item }));
	const held = (...keys: string[]) => people(...keys).map((person) => stored(person));

	test('entries go to the end, in the order given', () => {
		const result = add([TEAM], people('1', '2'), LIMITS);

		expect(result.list).toEqual([TEAM, ...held('1', '2')]);
		expect(result).toMatchObject({ added: 2, duplicates: 0, cut: 0 });
	});

	test('an entry the list holds is left out, and so is one which comes twice', () => {
		const result = add(held('1'), people('1', '2', '2'), LIMITS);

		expect(result.list).toEqual(held('1', '2'));
		expect(result).toMatchObject({ added: 1, duplicates: 2, cut: 0 });
	});

	test('with duplicates allowed they all go in', () => {
		const result = add(held('1'), people('1', '1'), { ...LIMITS, allowDuplicates: true });
		expect(result.list).toEqual(held('1', '1', '1'));
	});

	test('the same item through another team is not a duplicate', () => {
		const first = { collection: 'people', item: '1', via: [through('a')] };
		const second = { collection: 'people', item: '1', via: [through('b')] };

		expect(add([written(first)], [second, first], LIMITS)).toMatchObject({ added: 1, duplicates: 1 });
	});

	test('a key stored as a number is the same entry as its text', () => {
		expect(add([stored({ collection: 'people', item: 1 })], people('1'), LIMITS)).toMatchObject({ added: 0, duplicates: 1 });
	});

	test('a selection which would go over the maximum is cut to what fits', () => {
		const result = add(held('1', '2'), people('3', '4', '5'), { ...LIMITS, maxItems: 3 });

		expect(result.list).toEqual(held('1', '2', '3'));
		expect(result).toMatchObject({ added: 1, cut: 2 });
	});

	test('a duplicate does not use up room', () => {
		const result = add(held('1'), people('1', '2'), { ...LIMITS, maxItems: 2 });
		expect(result).toMatchObject({ added: 1, duplicates: 1, cut: 0 });
	});

	test('a full list takes nothing, and an entry which cannot be read takes a place', () => {
		expect(add(['broken', TEAM], people('1'), { ...LIMITS, maxItems: 2 })).toMatchObject({ added: 0, cut: 1 });
	});

	test('a new entry is written as the way to its item and the item last, and nothing else', () => {
		expect(written({ collection: 'people', item: '1', via: [through('a')] })).toEqual({
			item: [through('a'), { collection: 'people', item: '1' }],
		});

		expect(written({ collection: 'people', item: '1' })).toEqual({ item: [{ collection: 'people', item: '1' }] });
		// The item at the end names no field, and a step nothing but its link and its field.
		const way = written({ collection: 'people', item: '1', via: [{ ...through('a'), more: 1 } as never] })['item'] as object[];

		expect(Object.keys(way[0]!)).toEqual(['collection', 'item', 'field']);
		expect(Object.keys(way[1]!)).toEqual(['collection', 'item']);
	});

	test('its fields are written where it has some', () => {
		expect(written({ collection: 'people', item: '1', fields: { role: 'lead' } })).toEqual({
			...stored({ collection: 'people', item: '1' }),
			fields: { role: 'lead' },
		});
		expect('fields' in written({ collection: 'people', item: '1', fields: {} })).toBe(false);
	});

	test('what is written is read back as what it was', () => {
		const entry = { collection: 'duties', item: '9', via: [through('1'), { collection: 'people', item: '4', field: 'duties' }], fields: { role: 'lead' } };
		expect(readEntry(written(entry))).toEqual(entry);
	});

	test('the list given is not changed', () => {
		const list = held('1');
		add(list, people('2'), LIMITS);
		expect(list).toEqual(held('1'));
	});
});

describe('what this version does not know is kept', () => {
	const later = stored({ collection: 'people', item: '1' }, [], { note: 'added by a later version', fields: { role: 'lead', retired: true } });
	const list = [later, stored({ collection: 'people', item: '2' }), 'broken'];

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
		expect(replaceAt(list, 0, { collection: 'people', item: '7' })[0]).toEqual({ ...later, item: [{ collection: 'people', item: '7' }] });
		expect(Object.keys(replaceAt(list, 0, { collection: 'people', item: '7' })[0] as object)).toEqual(Object.keys(later));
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
	test('the way goes with the item it led to', () => {
		const picked = { collection: 'people', item: '1', via: [through('a')], fields: { role: 'lead' } };

		expect(replaceAt([written(picked)], 0, { collection: 'people', item: '2' })).toEqual([
			stored({ collection: 'people', item: '2' }, [], { fields: { role: 'lead' } }),
		]);

		// The fields are those of the place in the list, and not of what takes it.
		expect(replaceAt([stored({ collection: 'people', item: '2' })], 0, picked)[0]).toEqual(stored({ collection: 'people', item: '1' }, [through('a')]));
	});

	test('what could not be read is replaced by the new entry alone', () => {
		expect(replaceAt(['broken'], 0, { collection: 'people', item: '2' })).toEqual([stored({ collection: 'people', item: '2' })]);
	});
});

describe('the extra fields', () => {
	const entry = stored({ collection: 'people', item: '1' });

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
		const other = stored({ collection: 'people', item: '2' });
		const next = setFields([entry, other], 0, { role: 'lead' });

		expect(next[1]).toBe(other);
	});
});

describe('checking a value against the options', () => {
	test('a value which fits has no problems', () => {
		expect(check([TEAM, stored({ collection: 'people', item: '1' }, [through('1')])], LIMITS)).toEqual([]);
		expect(check(null, LIMITS)).toEqual([]);
	});

	test('an entry which cannot be read', () => {
		expect(check([TEAM, 'broken'], LIMITS)).toEqual([{ index: 1, code: 'shape' }]);
	});

	test('an entry which is a link, with no list of the way to it, cannot be read', () => {
		expect(check([{ collection: 'teams', item: '1' }], LIMITS)).toEqual([{ index: 0, code: 'shape' }]);
	});

	test('an entry which the options have no place for is named, and stays', () => {
		const value = [TEAM, stored({ collection: 'projects', item: '1' })];

		expect(check(value, LIMITS)).toEqual([{ index: 1, code: 'unlisted' }]);
		expect(normalize(value)).toEqual(value);
	});

	test('whether there is a place is asked of the options, with the entry as it was read', () => {
		const asked: Entry[] = [];
		check([stored({ collection: 'people', item: 4 }, [through('1')])], { ...LIMITS, allowed: (entry) => (asked.push(entry), true) });

		expect(asked).toEqual([{ collection: 'people', item: '4', via: [through('1')] }]);
	});

	test('a duplicate names the entry it repeats, unless duplicates are allowed', () => {
		const value = [TEAM, stored({ collection: 'people', item: '1' }), TEAM];

		expect(check(value, LIMITS)).toEqual([{ index: 2, code: 'duplicate', of: 0 }]);
		expect(check(value, { ...LIMITS, allowDuplicates: true })).toEqual([]);
	});

	test('every entry after the maximum is one too many', () => {
		const value = [1, 2, 3].map((item) => stored({ collection: 'people', item }));

		expect(check(value, { ...LIMITS, maxItems: 1 })).toEqual([
			{ index: 1, code: 'over' },
			{ index: 2, code: 'over' },
		]);
	});
});

describe('normalizing', () => {
	test('keys become text, in the item and in every step of the way to it', () => {
		expect(normalize([stored({ collection: 'people', item: 4 }, [{ collection: 'teams', item: 2, field: 'members' }])])).toEqual([
			stored({ collection: 'people', item: '4' }, [{ collection: 'teams', item: '2', field: 'members' }]),
		]);
	});

	test('empty fields are left out', () => {
		expect(normalize([stored({ collection: 'people', item: '4' }, [], { fields: {} })])).toEqual([stored({ collection: 'people', item: '4' })]);
	});

	test('a key this version does not know stays, on the entry and on a part of its way', () => {
		const value = [
			{
				item: [
					{ ...through('1'), note: 'kept' },
					{ collection: 'people', item: 4, since: 2020 },
				],
				seen: true,
			},
		];

		expect(normalize(value)).toEqual([
			{
				item: [
					{ ...through('1'), note: 'kept' },
					{ collection: 'people', item: '4', since: 2020 },
				],
				seen: true,
			},
		]);
	});

	test('what cannot be read is left as it is', () => {
		expect(normalize(['broken', { collection: 'people' }, { item: [] }])).toEqual(['broken', { collection: 'people' }, { item: [] }]);
	});
});
