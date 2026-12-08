import { describe, expect, test } from 'vitest';
import { allOf, fill, held, keyFilter, THROUGH } from '../src/shared/filters';

describe('placeholders in a filter', () => {
	const values = { region: 'north', floor: 3, owner: { id: 'u-1' }, empty: null };

	test('{{ $THROUGH }} is the key of the item picked through', () => {
		expect(fill({ team: { _eq: '{{ $THROUGH }}' } }, {}, 'team-7')).toEqual({ team: { _eq: 'team-7' } });
		expect(fill({ team: { _eq: '{{$THROUGH}}' } }, {}, 'team-7')).toEqual({ team: { _eq: 'team-7' } });
	});

	test('the bare word is read too, for a filter written by hand', () => {
		expect(THROUGH).toBe('$THROUGH');
		expect(fill({ team: { _eq: '$THROUGH' } }, {}, 'team-7')).toEqual({ team: { _eq: 'team-7' } });
	});

	test('{{ field }} is the value of that field of the form, with its type', () => {
		expect(fill({ region: { _eq: '{{ region }}' }, floor: { _gte: '{{ floor }}' } }, values)).toEqual({ region: { _eq: 'north' }, floor: { _gte: 3 } });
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

	test('without an item picked through, $THROUGH is null', () => {
		expect(fill({ team: { _eq: '{{ $THROUGH }}' } }, values)).toEqual({ team: { _eq: null } });
	});

	test('every level is filled: lists, _and and _or, and relations', () => {
		const filter = { _and: [{ team: { id: { _eq: '{{ $THROUGH }}' } } }, { _or: [{ region: { _in: ['{{ region }}', 'south'] } }] }] };

		expect(fill(filter, values, '9')).toEqual({ _and: [{ team: { id: { _eq: '9' } } }, { _or: [{ region: { _in: ['north', 'south'] } }] }] });
	});

	test('what is no placeholder stays, the variables of Directus among it', () => {
		const filter = { owner: { _eq: '$CURRENT_USER' }, active: { _eq: true }, count: { _gt: 2 }, note: { _null: true } };
		expect(fill(filter, values, '9')).toEqual(filter);
	});

	test('the filter which is stored is not changed', () => {
		const stored = { team: { _eq: '{{ $THROUGH }}' } };
		fill(stored, {}, '9');
		expect(stored).toEqual({ team: { _eq: '{{ $THROUGH }}' } });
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
	const list = [
		{ collection: 'people', item: '1' },
		{ collection: 'people', item: 2 },
		{ collection: 'people', item: '3', via: { collection: 'teams', item: 'a' } },
		{ collection: 'people', item: '4', via: { collection: 'teams', item: 'b' } },
		{ collection: 'teams', item: '1' },
		{ collection: 'people', item: '1' },
		'broken',
	];

	test('a direct pick leaves out what was picked directly', () => {
		expect(held(list, 'people', null)).toEqual(['1', '2']);
	});

	test('a pick through an item leaves out only what was picked through that item', () => {
		expect(held(list, 'people', { collection: 'teams', item: 'a' })).toEqual(['3']);
		expect(held(list, 'people', { collection: 'teams', item: 'c' })).toEqual([]);
	});

	test('another collection has its own keys', () => {
		expect(held(list, 'teams', null)).toEqual(['1']);
	});
});
