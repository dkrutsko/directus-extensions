import { describe, expect, test } from 'vitest';
import { endpointOf, openable, refused, routeOf } from '../src/shared/system';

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

describe('which answers of the API are a refusal', () => {
	test.each([[400], [403], [404], [422]])('%s is one: asking again would get it again', (status) => {
		expect(refused(status)).toBe(true);
	});

	test.each([[408], [429], [500], [502], [503], [200], [undefined], [null], ['403']])('%s is none: the request may go better the next time', (status) => {
		expect(refused(status)).toBe(false);
	});
});
