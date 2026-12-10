import { describe, expect, it } from 'vitest';
import { ITEMS_KEPT, recentCommands, recentItems, recentKeys, rememberCommand, rememberItem, storageKey, type Store } from '../src/core/recents';

/** A storage in memory. */
function memory(initial: Record<string, string> = {}): Store & { data: Record<string, string> } {
	const data = { ...initial };
	return { data, getItem: (key) => data[key] ?? null, setItem: (key, value) => void (data[key] = value) };
}

/** A storage which a browser blocks: every access throws. */
const blocked: Store = {
	getItem() {
		throw new Error('The operation is insecure.');
	},
	setItem() {
		throw new Error('The quota has been exceeded.');
	},
};

const KEY = 'k';

describe('storageKey', () => {
	it('is one key for each list, project and user', () => {
		expect(storageKey('recent-commands', 'https://cms.example.com', 'a1')).toBe('directus-extension-command-palette:recent-commands:https%3A%2F%2Fcms.example.com:a1');
		expect(storageKey('recent-items', 'https://example.com/cms', 'user:2')).toBe('directus-extension-command-palette:recent-items:https%3A%2F%2Fexample.com%2Fcms:user%3A2');
	});

	it('differs for two users and for two projects', () => {
		const keys = [storageKey('recent-commands', 'https://a.example.com', '1'), storageKey('recent-commands', 'https://a.example.com', '2'), storageKey('recent-commands', 'https://b.example.com', '1')];
		expect(new Set(keys).size).toBe(3);
	});
});

describe('recent commands', () => {
	it('remembers the newest first, each once, up to the limit', () => {
		const store = memory();
		for (const id of ['a', 'b', 'c', 'a', 'd', 'e', 'f']) rememberCommand(store, KEY, id, 5);
		expect(recentCommands(store, KEY, 5)).toEqual(['f', 'e', 'd', 'a', 'c']);
		expect(JSON.parse(store.data[KEY]!)).toEqual(['f', 'e', 'd', 'a', 'c']);
	});

	it('reads nothing from an empty storage', () => {
		expect(recentCommands(memory(), KEY, 5)).toEqual([]);
	});

	it.each([
		['text which is not JSON', '{not json'],
		['an object', '{"a":1}'],
		['a number', '12'],
		['null', 'null'],
		['an empty text', ''],
	])('ignores %s', (_, stored) => {
		expect(recentCommands(memory({ [KEY]: stored }), KEY, 5)).toEqual([]);
	});

	it('skips the entries which are not ids and keeps the others', () => {
		const store = memory({ [KEY]: JSON.stringify(['a', 12, null, '', { id: 'x' }, ['b'], 'c', 'a']) });
		expect(recentCommands(store, KEY, 5)).toEqual(['a', 'c']);
	});

	it('cuts a list which is longer than the limit', () => {
		const store = memory({ [KEY]: JSON.stringify(['a', 'b', 'c', 'd', 'e', 'f', 'g']) });
		expect(recentCommands(store, KEY, 5)).toEqual(['a', 'b', 'c', 'd', 'e']);
	});

	it('writes over content which was malformed', () => {
		const store = memory({ [KEY]: 'nonsense' });
		rememberCommand(store, KEY, 'a', 5);
		expect(recentCommands(store, KEY, 5)).toEqual(['a']);
	});

	it('remembers nothing, and throws nothing, when the storage is blocked or missing', () => {
		expect(() => rememberCommand(blocked, KEY, 'a', 5)).not.toThrow();
		expect(recentCommands(blocked, KEY, 5)).toEqual([]);
		expect(() => rememberCommand(null, KEY, 'a', 5)).not.toThrow();
		expect(recentCommands(null, KEY, 5)).toEqual([]);
	});
});

describe('recent items', () => {
	it('remembers the newest first, each once', () => {
		const store = memory();
		rememberItem(store, KEY, { collection: 'articles', key: '1' });
		rememberItem(store, KEY, { collection: 'authors', key: '1' });
		rememberItem(store, KEY, { collection: 'articles', key: '2' });
		rememberItem(store, KEY, { collection: 'articles', key: '1' });

		expect(recentItems(store, KEY)).toEqual([
			{ collection: 'articles', key: '1' },
			{ collection: 'articles', key: '2' },
			{ collection: 'authors', key: '1' },
		]);
	});

	it('keeps fifty in all', () => {
		const store = memory();
		for (let index = 0; index < ITEMS_KEPT + 10; index++) rememberItem(store, KEY, { collection: 'articles', key: String(index) });
		const items = recentItems(store, KEY);
		expect(items).toHaveLength(ITEMS_KEPT);
		expect(items[0]).toEqual({ collection: 'articles', key: '59' });
	});

	it('skips the entries of the wrong shape and keeps the others, without what else they hold', () => {
		const stored = [
			{ collection: 'articles', key: '1', more: true },
			{ collection: 'articles', key: 2 },
			{ collection: '', key: '3' },
			{ collection: 'articles' },
			'articles/4',
			null,
			[],
			{ collection: 'articles', key: '1' },
			{ collection: 'authors', key: 'x' },
		];

		expect(recentItems(memory({ [KEY]: JSON.stringify(stored) }), KEY)).toEqual([
			{ collection: 'articles', key: '1' },
			{ collection: 'authors', key: 'x' },
		]);
	});

	it('ignores content which is not a list, and a blocked storage', () => {
		expect(recentItems(memory({ [KEY]: '"articles"' }), KEY)).toEqual([]);
		expect(recentItems(memory({ [KEY]: '[[[' }), KEY)).toEqual([]);
		expect(recentItems(blocked, KEY)).toEqual([]);
		expect(() => rememberItem(blocked, KEY, { collection: 'articles', key: '1' })).not.toThrow();
	});
});

describe('recentKeys', () => {
	const items = [
		{ collection: 'articles', key: '7' },
		{ collection: 'authors', key: '1' },
		...['6', '5', '4', '3', '2', '1'].map((key) => ({ collection: 'articles', key })),
	];

	it('gives the five newest of one collection', () => {
		expect(recentKeys(items, 'articles', null)).toEqual(['7', '6', '5', '4', '3']);
		expect(recentKeys(items, 'authors', null)).toEqual(['1']);
		expect(recentKeys(items, 'pages', null)).toEqual([]);
	});

	it('leaves out the item in view, and fills its place', () => {
		expect(recentKeys(items, 'articles', '6')).toEqual(['7', '5', '4', '3', '2']);
	});
});
