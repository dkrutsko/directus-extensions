import { describe, expect, test } from 'vitest';
import { allOf, fill, held, keyFilter } from '../src/shared/filters';

describe('placeholders in a filter', () => {
	const values = { region: 'north', floor: 3, owner: { id: 'u-1' }, empty: null };

	test('{{ field }} is the value of that field of the form, with its type', () => {
		expect(fill({ region: { _eq: '{{ region }}' }, floor: { _gte: '{{ floor }}' } }, values)).toEqual({ region: { _eq: 'north' }, floor: { _gte: 3 } });
		expect(fill({ region: { _eq: '{{region}}' } }, values)).toEqual({ region: { _eq: 'north' } });
	});

	test('a path reaches into a value which is an object', () => {
		expect(fill({ lead: { _eq: '{{ owner.id }}' } }, values)).toEqual({ lead: { _eq: 'u-1' } });
	});

	test('a placeholder inside a longer text is written into it', () => {
		expect(fill({ code: { _starts_with: '{{ region }}-{{ floor }}' } }, values)).toEqual({ code: { _starts_with: 'north-3' } });
	});

	test('a field without a value gives null, and nothing inside a text', () => {
		expect(fill({ a: { _eq: '{{ missing }}' }, b: { _eq: '{{ empty }}' }, c: { _eq: 'x{{ missing }}y' } }, values)).toEqual({
			a: { _eq: null },
			b: { _eq: null },
			c: { _eq: 'xy' },
		});
	});

	test('every level is filled: lists, _and and _or, and relations', () => {
		const filter = { _and: [{ team: { region: { _eq: '{{ region }}' } } }, { _or: [{ region: { _in: ['{{ region }}', 'south'] } }] }] };

		expect(fill(filter, values)).toEqual({ _and: [{ team: { region: { _eq: 'north' } } }, { _or: [{ region: { _in: ['north', 'south'] } }] }] });
	});

	test('what is no placeholder stays, the variables of Directus among it', () => {
		const filter = { owner: { _eq: '$CURRENT_USER' }, active: { _eq: true }, count: { _gt: 2 }, note: { _null: true } };
		expect(fill(filter, values)).toEqual(filter);
	});

	test('the filter which is stored is not changed', () => {
		const stored = { region: { _eq: '{{ region }}' } };
		fill(stored, values);
		expect(stored).toEqual({ region: { _eq: '{{ region }}' } });
	});

	test('no filter stays no filter', () => {
		expect(fill(null, values)).toBeNull();
		expect(fill(undefined, values)).toBeUndefined();
	});
});

describe('putting filters together', () => {
	test('none is none, one is itself, and several hold together', () => {
		expect(allOf()).toBeUndefined();
		expect(allOf(null, undefined, {})).toBeUndefined();
		expect(allOf(null, { a: { _eq: 1 } })).toEqual({ a: { _eq: 1 } });
		expect(allOf({ a: { _eq: 1 } }, undefined, { b: { _eq: 2 } })).toEqual({ _and: [{ a: { _eq: 1 } }, { b: { _eq: 2 } }] });
	});

	test('keys are kept in or kept out, and no keys filter nothing', () => {
		expect(keyFilter('id', ['1', '2'], true)).toEqual({ id: { _in: ['1', '2'] } });
		expect(keyFilter('uuid', ['a'], false)).toEqual({ uuid: { _nin: ['a'] } });
		expect(keyFilter('id', [], false)).toBeUndefined();
	});
});

describe('what the field already holds', () => {
	const through = (item: string, field = 'members') => ({ collection: 'teams', item, field });

	/** An entry as it is stored: the way to its item, then the item. */
	const entry = (collection: string, item: unknown, ...via: unknown[]) => ({ item: [...via, { collection, item }] });

	const list = [
		entry('people', '1'),
		entry('people', 2),
		entry('people', '3', through('a')),
		entry('people', '4', through('b')),
		entry('people', '5', through('a', 'guests')),
		entry('teams', '1'),
		entry('people', '1'),
		'broken',
	];

	test('a direct pick leaves out what was picked directly', () => {
		expect(held(list, 'people', [])).toEqual(['1', '2']);
	});

	test('a pick through an item leaves out only what was picked through that item, by that field', () => {
		expect(held(list, 'people', [through('a')])).toEqual(['3']);
		expect(held(list, 'people', [through('a', 'guests')])).toEqual(['5']);
		expect(held(list, 'people', [through('c')])).toEqual([]);
	});

	test('another collection has its own keys', () => {
		expect(held(list, 'teams', [])).toEqual(['1']);
	});
});
