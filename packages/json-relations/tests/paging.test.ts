import { describe, expect, test } from 'vitest';
import { landing, pageCount, pageWithin, shownOf } from '../src/shared/paging';
import { endpointOf, openable, routeOf } from '../src/shared/system';

describe('pages', () => {
	test('an empty value has one page, and a full page does not start another', () => {
		expect(pageCount(0, 15)).toBe(1);
		expect(pageCount(15, 15)).toBe(1);
		expect(pageCount(16, 15)).toBe(2);
	});

	test('the page stays one which exists, as after the last entry of the last page was removed', () => {
		expect(pageWithin(3, 30, 15)).toBe(2);
		expect(pageWithin(0, 30, 15)).toBe(1);
		expect(pageWithin(Number.NaN, 30, 15)).toBe(1);
		expect(pageWithin(2, 30, 15)).toBe(2);
	});

	test('while editing, one page of the value is shown', () => {
		expect(shownOf(8, false, 1, 3, null)).toEqual({ start: 0, end: 3, rest: 0 });
		expect(shownOf(8, false, 3, 3, null)).toEqual({ start: 6, end: 8, rest: 0 });
		expect(shownOf(8, false, 9, 3, 2)).toEqual({ start: 6, end: 8, rest: 0 });
	});

	test('read-only shows the first entries without pages, and says how many follow', () => {
		expect(shownOf(8, true, 2, 3, null)).toEqual({ start: 0, end: 8, rest: 0 });
		expect(shownOf(8, true, 1, 3, 5)).toEqual({ start: 0, end: 5, rest: 3 });
		expect(shownOf(2, true, 1, 3, 5)).toEqual({ start: 0, end: 2, rest: 0 });
	});
});

describe('where a dragged row lands', () => {
	// Four rows of 40 pixels with a gap of 8: their middles.
	const middles = [20, 68, 116, 164];

	test('it stays until its middle passes the middle of a neighbour', () => {
		expect(landing(middles, 1, 68)).toBe(1);
		expect(landing(middles, 1, 115)).toBe(1);
		expect(landing(middles, 1, 21)).toBe(1);
	});

	test('down past the middle of a row takes the place of that row', () => {
		expect(landing(middles, 1, 117)).toBe(2);
		expect(landing(middles, 0, 500)).toBe(3);
	});

	test('up past the middle of a row takes the place of that row', () => {
		expect(landing(middles, 2, 67)).toBe(1);
		expect(landing(middles, 3, -50)).toBe(0);
	});
});

describe('where the items of a collection are', () => {
	test('in the API', () => {
		expect(endpointOf('people')).toBe('/items/people');
		expect(endpointOf('directus_users')).toBe('/users');
		expect(endpointOf('directus_files')).toBe('/files');
	});

	test('in the Data Studio', () => {
		expect(routeOf('people', '4')).toBe('/content/people/4');
		expect(routeOf('people', 'a b/c')).toBe('/content/people/a%20b%2Fc');
		expect(routeOf('directus_users', 'u-1')).toBe('/users/u-1');
		expect(routeOf('directus_files', 'f-1')).toBe('/files/f-1');
		expect(routeOf('directus_roles', 'r-1')).toBeNull();
	});
});

describe('which keys may reach the drawer of an item', () => {
	test('the key of an item, whatever its type', () => {
		expect(openable('people', '42')).toBe(true);
		expect(openable('people', '3f0c9a52-6b1e-4c7d-9a0e-2d5f8b1c4e77')).toBe(true);
		expect(openable('directus_users', '3f0c9a52-6b1e-4c7d-9a0e-2d5f8b1c4e77')).toBe(true);
		expect(openable('people', 'a key/with a slash')).toBe(true);
	});

	test('not what the drawer reads as a new item, or what a path resolves away', () => {
		for (const key of ['', '+', '.', '..']) expect(openable('people', key), key).toBe(false);
	});

	test.each(['../flows/trigger/1', 'a?b', 'a#b', 'a%2Fb', 'a\\b', '. .', 'a\tb', 'a\u0000b'])(
		'not %j in a system collection, where the key goes into the path as it is',
		(key) => {
			expect(openable('directus_users', key)).toBe(false);
		},
	);
});
