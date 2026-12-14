import { describe, expect, test } from 'vitest';
import { loadRecent, parseRecent, RECENT_KEPT, RECENT_KEY, RECENT_MOST, recentFor, saveRecent, withRecent, type Store } from '../src/recent';

/** A storage like the browser's, which the tests can look into. */
function memory(start: Record<string, string> = {}): Store & { data: Record<string, string> } {
	const data = { ...start };
	return { data, getItem: (key) => data[key] ?? null, setItem: (key, value) => void (data[key] = value) };
}

const refusing: Store = {
	getItem() {
		throw new Error('refused');
	},
	setItem() {
		throw new Error('refused');
	},
};

const many = (count: number) => Array.from({ length: count }, (_, index) => `#0000${index.toString(16).padStart(2, '0').toUpperCase()}`);

describe('parseRecent', () => {
	test('reads a list of hex colours, written out in full', () => {
		expect(parseRecent('["#1f6feb","2da44e","#abc","#00000080"]')).toEqual(['#1F6FEB', '#2DA44E', '#AABBCC', '#00000080']);
	});

	test('writes a colour with a full opacity as a solid one', () => {
		expect(parseRecent('["#1F6FEBFF"]')).toEqual(['#1F6FEB']);
	});

	test('leaves out what is no hex colour, and what is there twice', () => {
		expect(parseRecent('["#1F6FEB","red",12,null,{},["#000000"],"#1f6feb","var(--theme--primary)","#12345"]')).toEqual(['#1F6FEB']);
	});

	test('is empty for what is no list', () => {
		for (const text of [null, undefined, 12, {}, '', 'nonsense', '{"a":1}', '"#1F6FEB"', '12', 'null']) expect(parseRecent(text)).toEqual([]);
	});

	test('takes no more than are kept, and nothing from a text which is far too long', () => {
		expect(parseRecent(JSON.stringify(many(60)))).toHaveLength(RECENT_KEPT);
		expect(parseRecent(JSON.stringify(Array.from({ length: 800 }, () => '#123456')))).toEqual([]);
	});
});

describe('withRecent', () => {
	test('puts a colour first', () => {
		expect(withRecent(['#111111', '#222222'], '#333333')).toEqual(['#333333', '#111111', '#222222']);
	});

	test('moves one which is in the list to the front, however it is written', () => {
		expect(withRecent(['#111111', '#222222', '#333333'], '#222')).toEqual(['#222222', '#111111', '#333333']);
		expect(withRecent(['#111111', '#AABBCC'], 'aabbccff')).toEqual(['#AABBCC', '#111111']);
	});

	test('drops the oldest once the list is full', () => {
		const full = many(RECENT_KEPT);
		const next = withRecent(full, '#FFFFFF');

		expect(next).toHaveLength(RECENT_KEPT);
		expect(next[0]).toBe('#FFFFFF');
		expect(next).not.toContain(full[RECENT_KEPT - 1]);
	});

	test('leaves the list as it is for what is no hex colour, and hands out a list of its own', () => {
		const list = ['#111111'];

		expect(withRecent(list, 'red')).toEqual(list);
		expect(withRecent(list, null)).toEqual(list);
		expect(withRecent(list, 'red')).not.toBe(list);
	});
});

describe('the storage', () => {
	test('has the key which browsers already hold the list under', () => {
		expect(RECENT_KEY).toBe('directus-extension-color-picker:recent');
	});

	test('remembers colours under one key, newest first', () => {
		const store = memory();

		saveRecent(store, '#111111');
		saveRecent(store, '#222222');
		saveRecent(store, '#111111');

		expect(Object.keys(store.data)).toEqual([RECENT_KEY]);
		expect(loadRecent(store)).toEqual(['#111111', '#222222']);
	});

	test('writes nothing for what is no hex colour', () => {
		const store = memory();

		saveRecent(store, 'red');
		saveRecent(store, null);

		expect(store.data).toEqual({});
	});

	test('reads what someone else left under the key as nothing, and writes over it', () => {
		const store = memory({ [RECENT_KEY]: '<script>' });

		expect(loadRecent(store)).toEqual([]);
		saveRecent(store, '#123456');
		expect(loadRecent(store)).toEqual(['#123456']);
	});

	test('remembers nothing, and fails on nothing, where there is no storage or it refuses', () => {
		expect(loadRecent(null)).toEqual([]);
		expect(loadRecent(undefined)).toEqual([]);
		expect(loadRecent(refusing)).toEqual([]);

		expect(() => saveRecent(null, '#123456')).not.toThrow();
		expect(() => saveRecent(refusing, '#123456')).not.toThrow();
	});
});

describe('recentFor', () => {
	const list = ['#111111', '#22222280', '#333333', '#444444', '#555555', '#666666'];

	test('shows the newest, as many as the field asks for, and none for a field which asks for none', () => {
		expect(recentFor(list, [], true, 4)).toEqual(['#111111', '#22222280', '#333333', '#444444']);
		expect(recentFor(list, [], true, 2)).toEqual(['#111111', '#22222280']);
		expect(recentFor(list, [], true, 28)).toEqual(list);
		expect(recentFor(list, [], true, 0)).toEqual([]);
	});

	test('keeps more than a field shows at the most, so a field with presets among them still has its number', () => {
		expect(RECENT_KEPT).toBeGreaterThan(RECENT_MOST);

		const kept = many(RECENT_KEPT);
		expect(recentFor(kept, kept.slice(0, RECENT_KEPT - RECENT_MOST), true, RECENT_MOST)).toHaveLength(RECENT_MOST);
	});

	test('leaves out the colours which the field has as presets, and shows older ones in their place', () => {
		expect(recentFor(list, ['#111111', '#333'], true, 4)).toEqual(['#22222280', '#444444', '#555555', '#666666']);
	});

	test('drops the opacity where the field takes none, and shows what is then the same colour once', () => {
		expect(recentFor(['#222222', '#22222280', '#333333CC'], [], false, 4)).toEqual(['#222222', '#333333']);
		expect(recentFor(['#22222280'], ['#222222'], false, 4)).toEqual([]);
		expect(recentFor(['#22222280'], ['#222222'], true, 4)).toEqual(['#22222280']);
	});

	test('leaves out what is no hex colour', () => {
		expect(recentFor(['red', '#123456', ''], ['nonsense'], true, 4)).toEqual(['#123456']);
	});
});
