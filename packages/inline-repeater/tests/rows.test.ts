import { describe, expect, it } from 'vitest';
import {
	afterOutside,
	appendRow,
	copyOf,
	fitKeys,
	heldOrder,
	insertRow,
	isRow,
	keyMaker,
	moveRow,
	readValue,
	removeRow,
	replaceRow,
	sameValue,
	startOpen,
	toStored,
	type Listed,
	type RowState,
	type SetAside,
} from '../src/rows';

const list = (...names: string[]): Listed => ({ items: names.map((name) => ({ name })), keys: names.map((name) => `k-${name}`) });
const names = ({ items }: Listed) => items.map((item) => (item as { name: string }).name).join('');
const keyed = ({ items, keys }: Listed) => items.map((item, index) => `${keys[index]}=${(item as { name: string }).name}`);

describe('readValue', () => {
	it('is empty for null, a missing value and an empty list', () => {
		for (const value of [null, undefined, []]) expect(readValue(value)).toEqual({ state: 'empty', items: [] });
	});

	it('gives one row per element, in order', () => {
		const value = [{ a: 1 }, { a: 2 }, { a: 3 }];
		const reading = readValue(value);
		expect(reading.state).toBe('rows');
		expect(reading.items).toEqual(value);
	});

	it('keeps elements which are not objects, as they are', () => {
		expect(readValue([null, 'text', 4, [1], { a: 1 }]).items).toEqual([null, 'text', 4, [1], { a: 1 }]);
	});

	it('calls everything else incompatible, and throws on nothing', () => {
		for (const value of ['text', '', '[]', 0, 7, true, false, {}, { 0: { a: 1 }, length: 1 }, Symbol('x'), () => 1]) {
			expect(readValue(value)).toEqual({ state: 'incompatible', items: [] });
		}
	});
});

describe('isRow', () => {
	it('is true for plain objects only', () => {
		expect(isRow({})).toBe(true);
		expect(isRow({ a: 1 })).toBe(true);
		for (const value of [null, undefined, [], [{}], 'a', 1, true]) expect(isRow(value)).toBe(false);
	});
});

describe('toStored', () => {
	it('stores a list without rows as null, never as an empty list', () => {
		expect(toStored([])).toBeNull();
		expect(toStored(removeRow(list('a'), 'k-a').items)).toBeNull();
	});

	it('stores the rows in their order, as a list of its own', () => {
		const items = [{ a: 1 }, { a: 2 }];
		expect(toStored(items)).toEqual(items);
		expect(toStored(items)).not.toBe(items);
	});
});

describe('sameValue', () => {
	it('compares JSON values by what they hold', () => {
		expect(sameValue([{ a: 1, b: [1, { c: null }] }], [{ b: [1, { c: null }], a: 1 }])).toBe(true);
		expect(sameValue(null, null)).toBe(true);
		expect(sameValue('a', 'a')).toBe(true);
	});

	it('tells apart what differs', () => {
		expect(sameValue([{ a: 1 }], [{ a: 2 }])).toBe(false);
		expect(sameValue([1, 2], [2, 1])).toBe(false);
		expect(sameValue([1], [1, 2])).toBe(false);
		expect(sameValue({ a: 1 }, { a: 1, b: undefined })).toBe(false);
		expect(sameValue({ a: undefined }, { b: undefined })).toBe(false);
		expect(sameValue(null, undefined)).toBe(false);
		expect(sameValue([], {})).toBe(false);
		expect(sameValue(null, {})).toBe(false);
		expect(sameValue(0, '0')).toBe(false);
	});
});

describe('row keys', () => {
	it('never gives the same key twice', () => {
		const mint = keyMaker('f');
		const made = Array.from({ length: 100 }, mint);
		expect(new Set(made).size).toBe(100);
		expect(made[0]).toBe('f-1');
	});

	it('keeps the keys by position when the value is replaced from outside', () => {
		const mint = keyMaker('n');
		expect(fitKeys(['a', 'b', 'c'], 3, mint)).toEqual(['a', 'b', 'c']);
		expect(fitKeys(['a', 'b', 'c'], 2, mint)).toEqual(['a', 'b']);
		expect(fitKeys(['a', 'b'], 4, mint)).toEqual(['a', 'b', 'n-1', 'n-2']);
		expect(fitKeys([], 0, mint)).toEqual([]);
	});

	it('gives new rows new keys, never one which was dropped', () => {
		const mint = keyMaker('n');
		const grown = fitKeys([], 2, mint);
		const shrunk = fitKeys(grown, 1, mint);
		expect(fitKeys(shrunk, 2, mint)).toEqual(['n-1', 'n-3']);
	});
});

describe('startOpen', () => {
	const keys = ['a', 'b', 'c'];
	const items = ['text', { name: 'x' }, { name: 'y' }];

	it('opens nothing, the first row or all rows', () => {
		expect(startOpen(keys, [{}, {}, {}], 'closed')).toEqual([]);
		expect(startOpen(keys, [{}, {}, {}], 'first')).toEqual(['a']);
		expect(startOpen(keys, [{}, {}, {}], 'all')).toEqual(['a', 'b', 'c']);
	});

	it('only opens what has a form: the first row object, or all of them', () => {
		expect(startOpen(keys, items, 'first')).toEqual(['b']);
		expect(startOpen(keys, items, 'all')).toEqual(['b', 'c']);
		expect(startOpen(keys, [null, 3, 'x'], 'all')).toEqual([]);
		expect(startOpen([], [], 'all')).toEqual([]);
	});
});

describe('afterOutside: the rows after a value which the field did not write', () => {
	const LIST = [{ name: 'a' }, { name: 'b' }, { name: 'c' }];

	// The field shows the page's stand-in for a moment (one row with a new key, nothing open), and has the rows of
	// the list before it set aside.
	const during: SetAside = { item: '+', value: [{ name: 'stand-in' }], keys: ['k1'], shown: null, open: [] };
	const aside: SetAside = { item: 7, value: LIST, keys: ['k1', 'k2', 'k3'], shown: ['k3', 'k1', 'k2'], open: ['k1', 'k3'] };

	it('takes back what was set aside when the same list returns to the same item', () => {
		const after = afterOutside(during, aside, 7, structuredClone(LIST), 3, keyMaker('n'));
		expect(after).toEqual({ keys: ['k1', 'k2', 'k3'], shown: ['k3', 'k1', 'k2'], open: ['k1', 'k3'] });
	});

	it('compares the lists by what they hold, not by which object they are', () => {
		const reordered = [{ name: 'a' }, { name: 'b' }, { name: 'c' }].map((row) => ({ ...row }));
		expect(afterOutside(during, aside, 7, reordered, 3, keyMaker('n')).open).toEqual(['k1', 'k3']);
		expect(afterOutside(during, { ...aside, value: null }, 7, undefined, 0, keyMaker('n')).open).toEqual(['k1', 'k3']);
	});

	it('starts closed on another item, even one which holds the very same rows', () => {
		const after = afterOutside(during, aside, 8, structuredClone(LIST), 3, keyMaker('n'));
		expect(after).toEqual({ keys: ['k1', 'n-1', 'n-2'], shown: null, open: [] });

		// A key which only looks the same is another item too.
		expect(afterOutside(during, aside, '7', LIST, 3, keyMaker('n')).open).toEqual([]);
		expect(afterOutside(during, aside, undefined, LIST, 3, keyMaker('n')).open).toEqual([]);
	});

	it('starts closed, with the keys by position, when the same item gets other data', () => {
		const changed = [{ name: 'a' }, { name: 'B' }, { name: 'c' }];
		expect(afterOutside(during, aside, 7, changed, 3, keyMaker('n'))).toEqual({ keys: ['k1', 'n-1', 'n-2'], shown: null, open: [] });

		// Also when the list only lost or gained a row, or changed its order.
		expect(afterOutside(during, aside, 7, LIST.slice(0, 2), 2, keyMaker('n')).open).toEqual([]);
		expect(afterOutside(during, aside, 7, [...LIST].reverse(), 3, keyMaker('n')).open).toEqual([]);
	});

	it('closes the rows which were open when the list is replaced, and keeps their keys by position', () => {
		const state: SetAside = { item: 7, value: LIST, keys: ['k1', 'k2', 'k3'], shown: ['k2', 'k1', 'k3'], open: ['k2'] };
		expect(afterOutside(state, null, 7, [{ name: 'x' }, { name: 'y' }], 2, keyMaker('n'))).toEqual({ keys: ['k1', 'k2'], shown: null, open: [] });
		expect(afterOutside(state, null, 7, null, 0, keyMaker('n'))).toEqual({ keys: [], shown: null, open: [] });
	});

	describe('a field whose rows start open', () => {
		const first = (keys: string[]) => keys.slice(0, 1);

		it('opens the rows it is told to when the list is one of its own', () => {
			expect(afterOutside(during, aside, 8, structuredClone(LIST), 3, keyMaker('n'), first)).toEqual({ keys: ['k1', 'n-1', 'n-2'], shown: null, open: ['k1'] });
			expect(afterOutside(during, aside, 8, structuredClone(LIST), 3, keyMaker('n'), (keys) => keys).open).toEqual(['k1', 'n-1', 'n-2']);
			expect(afterOutside(during, null, 8, null, 0, keyMaker('n'), first).open).toEqual([]);
		});

		it('leaves a list which is back as the user left it, closed rows included', () => {
			expect(afterOutside(during, aside, 7, structuredClone(LIST), 3, keyMaker('n'), (keys) => keys).open).toEqual(['k1', 'k3']);
			expect(afterOutside(during, { ...aside, open: [] }, 7, structuredClone(LIST), 3, keyMaker('n'), (keys) => keys).open).toEqual([]);
		});
	});

	it('never opens a row for a list it has nothing set aside for', () => {
		expect(afterOutside({ item: undefined, value: undefined, keys: [], shown: null, open: [] }, null, 7, LIST, 3, keyMaker('n'))).toEqual({ keys: ['n-1', 'n-2', 'n-3'], shown: null, open: [] });
	});

	describe('a new item which is saved', () => {
		// The rows a user typed into a new item, two of them open.
		const typed: SetAside = { item: '+', value: LIST, keys: ['k1', 'k2', 'k3'], shown: null, open: ['k1', 'k3'] };
		const kept: RowState = { keys: ['k1', 'k2', 'k3'], shown: null, open: ['k1', 'k3'] };

		it('keeps its rows open when the same list arrives under the key of the item it made', () => {
			expect(afterOutside(typed, null, 12, structuredClone(LIST), 3, keyMaker('n'))).toEqual(kept);
		});

		it('keeps them as well when the page showed something else in between', () => {
			const between: SetAside = { item: '+', value: null, keys: [], shown: null, open: [] };
			expect(afterOutside(between, typed, 12, structuredClone(LIST), 3, keyMaker('n'))).toEqual(kept);

			const withDefault: SetAside = { item: '+', value: [{ name: 'default' }], keys: ['k1'], shown: null, open: [] };
			expect(afterOutside(withDefault, typed, 'a-uuid', structuredClone(LIST), 3, keyMaker('n'))).toEqual(kept);
		});

		it('starts closed when what arrives is not what was typed', () => {
			const changed = [{ name: 'a' }, { name: 'b' }, { name: 'C' }];
			expect(afterOutside(typed, null, 12, changed, 3, keyMaker('n'))).toEqual({ keys: ['k1', 'k2', 'k3'], shown: null, open: [] });
			expect(afterOutside({ ...typed, value: null, keys: [], open: [] }, typed, 12, changed, 3, keyMaker('n')).open).toEqual([]);
		});
	});

	it('never takes a saved item for a new one: its rows do not follow to another item', () => {
		const one: SetAside = { item: 7, value: LIST, keys: ['k1', 'k2', 'k3'], shown: null, open: ['k2'] };
		const between: SetAside = { item: '+', value: null, keys: [], shown: null, open: [] };

		// Straight to the other item, and by way of what the page shows while it loads.
		expect(afterOutside(one, null, 8, structuredClone(LIST), 3, keyMaker('n')).open).toEqual([]);
		expect(afterOutside(between, one, 8, structuredClone(LIST), 3, keyMaker('n')).open).toEqual([]);
	});

	it('prefers the list of this very item to the one the page showed while it loaded', () => {
		// The stand-in holds the same rows as the item (its value is the field's default), under the key of a new item.
		const standIn: SetAside = { item: '+', value: LIST, keys: ['s1', 's2', 's3'], shown: null, open: [] };
		expect(afterOutside(standIn, aside, 7, structuredClone(LIST), 3, keyMaker('n'))).toEqual({ keys: ['k1', 'k2', 'k3'], shown: ['k3', 'k1', 'k2'], open: ['k1', 'k3'] });
	});
});

describe('row operations keep each row with its key', () => {
	it('append and insert', () => {
		expect(keyed(appendRow(list('a', 'b'), { name: 'c' }, 'new'))).toEqual(['k-a=a', 'k-b=b', 'new=c']);
		expect(keyed(insertRow(list('a', 'b'), 1, { name: 'c' }, 'new'))).toEqual(['k-a=a', 'new=c', 'k-b=b']);
		expect(keyed(insertRow(list('a', 'b'), 0, { name: 'c' }, 'new'))).toEqual(['new=c', 'k-a=a', 'k-b=b']);
		expect(keyed(insertRow(list('a'), 99, { name: 'c' }, 'new'))).toEqual(['k-a=a', 'new=c']);
		expect(keyed(insertRow(list('a'), -5, { name: 'c' }, 'new'))).toEqual(['new=c', 'k-a=a']);
	});

	it('remove', () => {
		expect(keyed(removeRow(list('a', 'b', 'c'), 'k-a'))).toEqual(['k-b=b', 'k-c=c']);
		expect(keyed(removeRow(list('a', 'b', 'c'), 'k-b'))).toEqual(['k-a=a', 'k-c=c']);
		expect(removeRow(list('a'), 'k-a')).toEqual({ items: [], keys: [] });
	});

	it('remove of a key which is not there changes nothing', () => {
		const before = list('a', 'b');
		expect(removeRow(before, 'nope')).toBe(before);
		expect(replaceRow(before, 'nope', {})).toBe(before);
	});

	it('replace', () => {
		const after = replaceRow(list('a', 'b'), 'k-b', { name: 'B' });
		expect(keyed(after)).toEqual(['k-a=a', 'k-b=B']);
	});

	it('move up and down, so that what hangs on a key follows the row', () => {
		const before = list('a', 'b', 'c', 'd');
		expect(keyed(moveRow(before, 0, 1))).toEqual(['k-b=b', 'k-a=a', 'k-c=c', 'k-d=d']);
		expect(keyed(moveRow(before, 2, 1))).toEqual(['k-a=a', 'k-c=c', 'k-b=b', 'k-d=d']);
		expect(names(moveRow(before, 0, 3))).toBe('bcda');
		expect(names(moveRow(before, 3, 0))).toBe('dabc');
		expect(names(moveRow(before, 1, 2))).toBe('acbd');
	});

	it('a move to where the row is, or of a row which is not there, changes nothing', () => {
		const before = list('a', 'b');
		expect(moveRow(before, 1, 1)).toBe(before);
		expect(moveRow(before, 5, 0)).toBe(before);
		expect(moveRow(before, -1, 0)).toBe(before);
	});

	it('a move past an end stops at the end', () => {
		expect(names(moveRow(list('a', 'b', 'c'), 0, 99))).toBe('bca');
		expect(names(moveRow(list('a', 'b', 'c'), 2, -99))).toBe('cab');
	});

	it('never changes the list it was given', () => {
		const before = list('a', 'b', 'c');
		const copy = structuredClone(before);
		appendRow(before, {}, 'x');
		insertRow(before, 1, {}, 'x');
		removeRow(before, 'k-b');
		replaceRow(before, 'k-b', {});
		moveRow(before, 0, 2);
		expect(before).toEqual(copy);
	});

	it('keeps keys which the definitions do not know, since rows are never rebuilt', () => {
		const before: Listed = { items: [{ name: 'a', extra: { deep: [1] } }, { name: 'b' }], keys: ['x', 'y'] };
		expect(moveRow(before, 0, 1).items[1]).toBe(before.items[0]);
		expect(removeRow(before, 'y').items[0]).toBe(before.items[0]);
	});
});

describe('copyOf', () => {
	it('copies a row with everything in it, sharing nothing', () => {
		const row = { a: 1, list: [{ b: 2 }], inner: { c: [3] }, none: null };
		const copy = copyOf(row);
		expect(copy).toEqual(row);
		expect(copy).not.toBe(row);
		expect(copy.list).not.toBe(row.list);
		expect(copy.list[0]).not.toBe(row.list[0]);
		expect(copy.inner.c).not.toBe(row.inner.c);
	});
});

describe('heldOrder', () => {
	const held = (...keys: string[]) => new Set(keys);

	it('is the stored order when nothing is held', () => {
		expect(heldOrder(['c', 'a', 'b'], ['a', 'b', 'c'], held())).toEqual(['a', 'b', 'c']);
	});

	it('keeps a held row in its slot and sorts the others around it', () => {
		// "a" was edited to sort last, but it is open at the top of the list.
		expect(heldOrder(['a', 'b', 'c'], ['b', 'c', 'a'], held('a'))).toEqual(['a', 'b', 'c']);
		// The others were out of order, and are put right around the held one.
		expect(heldOrder(['c', 'b', 'a'], ['a', 'b', 'c'], held('b'))).toEqual(['a', 'b', 'c']);
		expect(heldOrder(['c', 'a', 'b'], ['a', 'b', 'c'], held('c'))).toEqual(['c', 'a', 'b']);
	});

	it('holds several rows at once', () => {
		expect(heldOrder(['d', 'c', 'b', 'a'], ['a', 'b', 'c', 'd'], held('d', 'b'))).toEqual(['d', 'a', 'b', 'c']);
	});

	it('lets go of a row which is no longer held', () => {
		const shown = heldOrder(['a', 'b', 'c'], ['b', 'c', 'a'], held('a'));
		expect(heldOrder(shown, ['b', 'c', 'a'], held())).toEqual(['b', 'c', 'a']);
	});

	it('drops a row which was removed, and the held rows move up with the list', () => {
		expect(heldOrder(['x', 'a', 'b', 'c'], ['b', 'c', 'a'], held('a'))).toEqual(['a', 'b', 'c']);
	});

	it('shows a new row where it is stored: an added one last, a copy after the row it was made of', () => {
		expect(heldOrder(['a', 'b'], ['a', 'b', 'new'], held('new'))).toEqual(['a', 'b', 'new']);
		expect(heldOrder(['a', 'b', 'c'], ['a', 'copy', 'b', 'c'], held('copy'))).toEqual(['a', 'copy', 'b', 'c']);
		expect(heldOrder(['a', 'b'], ['new', 'a', 'b'], held())).toEqual(['new', 'a', 'b']);
	});

	it('always shows every stored row exactly once', () => {
		const stored = ['a', 'b', 'c', 'd', 'e'];
		const shown = heldOrder(['e', 'x', 'c', 'a'], stored, held('e', 'c', 'gone'));
		expect([...shown].sort()).toEqual(stored);
	});
});
