import { describe, expect, test } from 'vitest';
import {
	afterOutside,
	appendRow,
	arrive,
	asText,
	copyOf,
	fitKeys,
	heldOrder,
	insertRow,
	isRow,
	keyMaker,
	moveRow,
	NOTHING_KEPT,
	own,
	readValue,
	removeRow,
	replaceRow,
	sameValue,
	startOpen,
	toStored,
	type Kept,
	type Listed,
	type RowState,
	type SetAside,
	type Written,
} from '../src/rows';

const list = (...names: string[]): Listed => ({ items: names.map((name) => ({ name })), keys: names.map((name) => `k-${name}`) });
const names = ({ items }: Listed) => items.map((item) => (item as { name: string }).name).join('');
const keyed = ({ items, keys }: Listed) => items.map((item, index) => `${keys[index]}=${(item as { name: string }).name}`);

describe('readValue', () => {
	test('is empty for null, a missing value and an empty list', () => {
		for (const value of [null, undefined, []]) expect(readValue(value)).toEqual({ state: 'empty', items: [] });
	});

	test('gives one row per element, in order', () => {
		const value = [{ a: 1 }, { a: 2 }, { a: 3 }];
		const reading = readValue(value);
		expect(reading.state).toBe('rows');
		expect(reading.items).toEqual(value);
	});

	test('keeps elements which are not objects, as they are', () => {
		expect(readValue([null, 'text', 4, [1], { a: 1 }]).items).toEqual([null, 'text', 4, [1], { a: 1 }]);
	});

	test('calls everything else incompatible, and throws on nothing', () => {
		for (const value of ['text', '', '[]', 0, 7, true, false, {}, { 0: { a: 1 }, length: 1 }, Symbol('x'), () => 1]) {
			expect(readValue(value)).toEqual({ state: 'incompatible', items: [] });
		}
	});
});

describe('asText', () => {
	test('is text as it is, anything else as JSON, and nothing as no text', () => {
		expect(asText('video')).toBe('video');
		expect(asText(3)).toBe('3');
		expect(asText({ a: [1] })).toBe('{"a":[1]}');
		expect(asText(null)).toBe('');
		expect(asText(undefined)).toBe('');
	});
});

describe('isRow', () => {
	test('is true for plain objects only', () => {
		expect(isRow({})).toBe(true);
		expect(isRow({ a: 1 })).toBe(true);
		for (const value of [null, undefined, [], [{}], 'a', 1, true]) expect(isRow(value)).toBe(false);
	});
});

describe('toStored', () => {
	test('stores a list without rows as null, never as an empty list', () => {
		expect(toStored([])).toBeNull();
		expect(toStored(removeRow(list('a'), 'k-a').items)).toBeNull();
	});

	test('stores the rows in their order, as a list of its own', () => {
		const items = [{ a: 1 }, { a: 2 }];
		expect(toStored(items)).toEqual(items);
		expect(toStored(items)).not.toBe(items);
	});
});

describe('sameValue', () => {
	test('compares JSON values by what they hold', () => {
		expect(sameValue([{ a: 1, b: [1, { c: null }] }], [{ b: [1, { c: null }], a: 1 }])).toBe(true);
		expect(sameValue(null, null)).toBe(true);
		expect(sameValue('a', 'a')).toBe(true);
	});

	test('tells apart what differs', () => {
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
	test('never gives the same key twice', () => {
		const mint = keyMaker('f');
		const made = Array.from({ length: 100 }, mint);
		expect(new Set(made).size).toBe(100);
		expect(made[0]).toBe('f-1');
	});

	test('keeps the keys by position when the value is replaced from outside', () => {
		const mint = keyMaker('n');
		expect(fitKeys(['a', 'b', 'c'], 3, mint)).toEqual(['a', 'b', 'c']);
		expect(fitKeys(['a', 'b', 'c'], 2, mint)).toEqual(['a', 'b']);
		expect(fitKeys(['a', 'b'], 4, mint)).toEqual(['a', 'b', 'n-1', 'n-2']);
		expect(fitKeys([], 0, mint)).toEqual([]);
	});

	test('gives new rows new keys, never one which was dropped', () => {
		const mint = keyMaker('n');
		const grown = fitKeys([], 2, mint);
		const shrunk = fitKeys(grown, 1, mint);
		expect(fitKeys(shrunk, 2, mint)).toEqual(['n-1', 'n-3']);
	});
});

describe('startOpen', () => {
	const keys = ['a', 'b', 'c'];
	const items = ['text', { name: 'x' }, { name: 'y' }];

	test('opens nothing, the first row or all rows', () => {
		expect(startOpen(keys, [{}, {}, {}], 'closed')).toEqual([]);
		expect(startOpen(keys, [{}, {}, {}], 'first')).toEqual(['a']);
		expect(startOpen(keys, [{}, {}, {}], 'opened')).toEqual(['a', 'b', 'c']);
	});

	test('only opens what has a form: the first row object, or all of them', () => {
		expect(startOpen(keys, items, 'first')).toEqual(['b']);
		expect(startOpen(keys, items, 'opened')).toEqual(['b', 'c']);
		expect(startOpen(keys, [null, 3, 'x'], 'opened')).toEqual([]);
		expect(startOpen([], [], 'opened')).toEqual([]);
	});
});

describe('afterOutside: the rows after a value which the field did not write', () => {
	const LIST = [{ name: 'a' }, { name: 'b' }, { name: 'c' }];

	// The field shows the page's stand-in for a moment (one row with a new key, nothing open), and has the rows of
	// the list before it set aside.
	const during: SetAside = { item: '+', value: [{ name: 'stand-in' }], keys: ['k1'], shown: null, open: [] };
	const aside: SetAside = { item: 7, value: LIST, keys: ['k1', 'k2', 'k3'], shown: ['k3', 'k1', 'k2'], open: ['k1', 'k3'] };

	test('takes back what was set aside when the same list returns to the same item', () => {
		const after = afterOutside(during, aside, 7, structuredClone(LIST), 3, keyMaker('n'));
		expect(after).toEqual({ keys: ['k1', 'k2', 'k3'], shown: ['k3', 'k1', 'k2'], open: ['k1', 'k3'] });
	});

	test('compares the lists by what they hold, not by which object they are', () => {
		const reordered = [{ name: 'a' }, { name: 'b' }, { name: 'c' }].map((row) => ({ ...row }));
		expect(afterOutside(during, aside, 7, reordered, 3, keyMaker('n')).open).toEqual(['k1', 'k3']);
		expect(afterOutside(during, { ...aside, value: null }, 7, undefined, 0, keyMaker('n')).open).toEqual(['k1', 'k3']);
	});

	test('starts closed on another item, even one which holds the very same rows', () => {
		const after = afterOutside(during, aside, 8, structuredClone(LIST), 3, keyMaker('n'));
		expect(after).toEqual({ keys: ['k1', 'n-1', 'n-2'], shown: null, open: [] });

		// A key which only looks the same is another item too.
		expect(afterOutside(during, aside, '7', LIST, 3, keyMaker('n')).open).toEqual([]);
		expect(afterOutside(during, aside, undefined, LIST, 3, keyMaker('n')).open).toEqual([]);
	});

	test('starts closed, with the keys by position, when the same item gets other data', () => {
		const changed = [{ name: 'a' }, { name: 'B' }, { name: 'c' }];
		expect(afterOutside(during, aside, 7, changed, 3, keyMaker('n'))).toEqual({ keys: ['k1', 'n-1', 'n-2'], shown: null, open: [] });

		// Also when the list only lost or gained a row, or changed its order.
		expect(afterOutside(during, aside, 7, LIST.slice(0, 2), 2, keyMaker('n')).open).toEqual([]);
		expect(afterOutside(during, aside, 7, [...LIST].reverse(), 3, keyMaker('n')).open).toEqual([]);
	});

	test('closes the rows which were open when the list is replaced, and keeps their keys by position', () => {
		const state: SetAside = { item: 7, value: LIST, keys: ['k1', 'k2', 'k3'], shown: ['k2', 'k1', 'k3'], open: ['k2'] };
		expect(afterOutside(state, null, 7, [{ name: 'x' }, { name: 'y' }], 2, keyMaker('n'))).toEqual({ keys: ['k1', 'k2'], shown: null, open: [] });
		expect(afterOutside(state, null, 7, null, 0, keyMaker('n'))).toEqual({ keys: [], shown: null, open: [] });
	});

	describe('a field whose rows start open', () => {
		const first = (keys: string[]) => keys.slice(0, 1);

		test('opens the rows it is told to when the list is one of its own', () => {
			expect(afterOutside(during, aside, 8, structuredClone(LIST), 3, keyMaker('n'), first)).toEqual({
				keys: ['k1', 'n-1', 'n-2'],
				shown: null,
				open: ['k1'],
			});
			expect(afterOutside(during, aside, 8, structuredClone(LIST), 3, keyMaker('n'), (keys) => keys).open).toEqual(['k1', 'n-1', 'n-2']);
			expect(afterOutside(during, null, 8, null, 0, keyMaker('n'), first).open).toEqual([]);
		});

		test('leaves a list which is back as the user left it, closed rows included', () => {
			expect(afterOutside(during, aside, 7, structuredClone(LIST), 3, keyMaker('n'), (keys) => keys).open).toEqual(['k1', 'k3']);
			expect(afterOutside(during, { ...aside, open: [] }, 7, structuredClone(LIST), 3, keyMaker('n'), (keys) => keys).open).toEqual([]);
		});
	});

	test('never opens a row for a list it has nothing set aside for', () => {
		expect(afterOutside({ item: undefined, value: undefined, keys: [], shown: null, open: [] }, null, 7, LIST, 3, keyMaker('n'))).toEqual({
			keys: ['n-1', 'n-2', 'n-3'],
			shown: null,
			open: [],
		});
	});

	describe('a new item which is saved', () => {
		// The rows a user typed into a new item, two of them open.
		const typed: SetAside = { item: '+', value: LIST, keys: ['k1', 'k2', 'k3'], shown: null, open: ['k1', 'k3'] };
		const kept: RowState = { keys: ['k1', 'k2', 'k3'], shown: null, open: ['k1', 'k3'] };

		test('keeps its rows open when the same list arrives under the key of the item it made', () => {
			expect(afterOutside(typed, null, 12, structuredClone(LIST), 3, keyMaker('n'))).toEqual(kept);
		});

		test('keeps them as well when the page showed something else in between', () => {
			const between: SetAside = { item: '+', value: null, keys: [], shown: null, open: [] };
			expect(afterOutside(between, typed, 12, structuredClone(LIST), 3, keyMaker('n'))).toEqual(kept);

			const withDefault: SetAside = { item: '+', value: [{ name: 'default' }], keys: ['k1'], shown: null, open: [] };
			expect(afterOutside(withDefault, typed, 'a-uuid', structuredClone(LIST), 3, keyMaker('n'))).toEqual(kept);
		});

		test('starts closed when what arrives is not what was typed', () => {
			const changed = [{ name: 'a' }, { name: 'b' }, { name: 'C' }];
			expect(afterOutside(typed, null, 12, changed, 3, keyMaker('n'))).toEqual({ keys: ['k1', 'k2', 'k3'], shown: null, open: [] });
			expect(afterOutside({ ...typed, value: null, keys: [], open: [] }, typed, 12, changed, 3, keyMaker('n')).open).toEqual([]);
		});
	});

	test('never takes a saved item for a new one: its rows do not follow to another item', () => {
		const one: SetAside = { item: 7, value: LIST, keys: ['k1', 'k2', 'k3'], shown: null, open: ['k2'] };
		const between: SetAside = { item: '+', value: null, keys: [], shown: null, open: [] };

		// Straight to the other item, and by way of what the page shows while it loads.
		expect(afterOutside(one, null, 8, structuredClone(LIST), 3, keyMaker('n')).open).toEqual([]);
		expect(afterOutside(between, one, 8, structuredClone(LIST), 3, keyMaker('n')).open).toEqual([]);
	});

	test('prefers the list of this very item to the one the page showed while it loaded', () => {
		// The stand-in holds the same rows as the item (its value is the field's default), under the key of a new item.
		const standIn: SetAside = { item: '+', value: LIST, keys: ['s1', 's2', 's3'], shown: null, open: [] };
		expect(afterOutside(standIn, aside, 7, structuredClone(LIST), 3, keyMaker('n'))).toEqual({
			keys: ['k1', 'k2', 'k3'],
			shown: ['k3', 'k1', 'k2'],
			open: ['k1', 'k3'],
		});
	});
});

describe('own', () => {
	test('is the value under a key of the row itself, and nothing for one it only inherits', () => {
		expect(own({ a: 1 }, 'a')).toBe(1);
		expect(own({ a: null }, 'a')).toBeNull();
		expect(own({}, 'a')).toBeUndefined();
		for (const key of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) expect(own({}, key)).toBeUndefined();
		expect(own({ constructor: 'x' }, 'constructor')).toBe('x');
	});
});

describe('arrive: what a value which arrives is', () => {
	const LIST = [{ name: 'a' }, { name: 'b' }];
	const mint = () => keyMaker('n');

	// Item 5 with two rows, the second of them open.
	const shown: Kept = { ...NOTHING_KEPT, items: LIST, keys: ['k1', 'k2'], open: ['k2'], item: 5, value: LIST };

	test('takes back what the field wrote: its keys, and its rows as the objects they are', () => {
		const changed = [LIST[0], { name: 'c' }];
		const written: Written = { items: changed, keys: ['k1', 'k2'], shown: ['k2', 'k1'], value: [...changed] };
		const before: Kept = { ...shown, aside: { keys: ['x'], shown: null, open: [], item: 4, value: [{}] } };

		const { kind, kept } = arrive(before, written, structuredClone(written.value), 5, false, mint());

		expect(kind).toBe('own');
		expect(kept.items).toBe(changed);
		expect(kept.items[0]).toBe(LIST[0]);
		expect(kept).toMatchObject({ keys: ['k1', 'k2'], shown: ['k2', 'k1'], open: ['k2'], item: 5, standIn: false, aside: null });
	});

	test('changes nothing for the same data of the same item: the rows stay the objects they were', () => {
		const copy = structuredClone(LIST);
		const { kind, kept } = arrive(shown, null, copy, 5, false, mint());

		expect(kind).toBe('same');
		expect(kept.items).toBe(LIST);
		expect(kept.keys).toBe(shown.keys);
		expect(kept.value).toBe(copy);
		expect(kept.open).toEqual(['k2']);
	});

	test('does not take what was written for the same data when the value is another', () => {
		const written: Written = { items: [{ name: 'z' }], keys: ['k9'], shown: null, value: [{ name: 'z' }] };
		expect(arrive(shown, written, structuredClone(LIST), 5, false, mint()).kind).toBe('same');
	});

	test('reads another item, other data or another number of rows as replaced from outside', () => {
		expect(arrive(shown, null, structuredClone(LIST), 6, false, mint()).kind).toBe('outside');
		expect(arrive(shown, null, [{ name: 'a' }, { name: 'x' }], 5, false, mint()).kind).toBe('outside');
		expect(arrive(shown, null, [{ name: 'a' }], 5, false, mint()).kind).toBe('outside');
		expect(arrive(shown, null, null, 5, false, mint()).kind).toBe('outside');
	});

	test('closes the rows of a list of its own, keeps their keys by position, and sets the list it replaced aside', () => {
		const { kept } = arrive(shown, null, [{ name: 'x' }, { name: 'y' }, { name: 'z' }], 5, false, mint());

		expect(kept).toMatchObject({ keys: ['k1', 'k2', 'n-1'], shown: null, open: [], item: 5, standIn: false });
		expect(kept.aside).toEqual({ keys: ['k1', 'k2'], shown: null, open: ['k2'], item: 5, value: LIST });
	});

	test('opens the rows a field starts with, for a list of its own', () => {
		const first = (keys: string[], items: readonly unknown[]) => (items.length > 0 ? keys.slice(0, 1) : []);
		expect(arrive(shown, null, [{ name: 'x' }], 6, false, mint(), first).kept.open).toEqual(['k1']);
		expect(arrive(shown, null, null, 6, false, mint(), first).kept.open).toEqual([]);
	});

	test('keeps the open rows through a save: the default value while the page loads, then the saved list', () => {
		const loading = arrive(shown, null, null, '+', true, mint());
		expect(loading.kept).toMatchObject({ keys: [], open: [], standIn: true });

		const back = arrive(loading.kept, null, structuredClone(LIST), 5, false, mint());
		expect(back.kept).toMatchObject({ keys: ['k1', 'k2'], open: ['k2'], standIn: false, aside: null });
	});

	test('keeps them as well when the saved list arrives twice, the first time under the key of an item which is loading', () => {
		// A page which also waits for the permissions of the item: the default, the list as a new item, the list.
		const first = arrive(shown, null, null, '+', true, mint());
		const second = arrive(first.kept, null, structuredClone(LIST), '+', true, mint());
		expect(second.kept.standIn).toBe(true);
		expect(second.kept.aside).toMatchObject({ item: 5, open: ['k2'] });

		const third = arrive(second.kept, null, structuredClone(LIST), 5, false, mint());
		expect(third.kept).toMatchObject({ keys: ['k1', 'k2'], open: ['k2'], aside: null });
	});

	test('keeps them through any number of values while the page loads, also when the default has rows', () => {
		let kept = arrive(shown, null, [{ name: 'default' }], '+', true, mint()).kept;
		kept = arrive(kept, null, null, '+', true, mint()).kept;
		kept = arrive(kept, null, structuredClone(LIST), '+', true, mint()).kept;

		expect(arrive(kept, null, structuredClone(LIST), 5, false, mint()).kept.open).toEqual(['k2']);
	});

	test('never opens the rows of one item in another: the next item starts closed, and nothing stays set aside', () => {
		const loading = arrive(shown, null, null, '+', true, mint());
		const other = arrive(loading.kept, null, structuredClone(LIST), 6, false, mint());

		expect(other.kept).toMatchObject({ open: [], item: 6, aside: null });

		// Back on the first item, by way of the page loading again: it is a list of its own by now.
		const again = arrive(arrive(other.kept, null, null, '+', true, mint()).kept, null, structuredClone(LIST), 5, false, mint());
		expect(again.kept.open).toEqual([]);
	});

	test('keeps the rows which were typed into a new item open through its first save', () => {
		const typed: Kept = { ...NOTHING_KEPT, items: LIST, keys: ['k1', 'k2'], open: ['k1'], item: '+', value: LIST };
		const loading = arrive(typed, null, null, '+', true, mint());
		const saved = arrive(loading.kept, null, structuredClone(LIST), 'a-uuid', false, mint());

		expect(saved.kept).toMatchObject({ keys: ['k1', 'k2'], open: ['k1'], item: 'a-uuid' });
	});

	test('works without the word that the page is loading: one value between is bridged', () => {
		const between = arrive(shown, null, null, '+', false, mint());
		expect(arrive(between.kept, null, structuredClone(LIST), 5, false, mint()).kept.open).toEqual(['k2']);
	});

	test('starts from nothing', () => {
		expect(arrive(NOTHING_KEPT, null, undefined, undefined, false, mint()).kind).toBe('same');
		expect(arrive(NOTHING_KEPT, null, structuredClone(LIST), 5, false, mint()).kept).toMatchObject({ keys: ['n-1', 'n-2'], open: [], aside: null });
	});
});

describe('row operations keep each row with its key', () => {
	test('append and insert', () => {
		expect(keyed(appendRow(list('a', 'b'), { name: 'c' }, 'new'))).toEqual(['k-a=a', 'k-b=b', 'new=c']);
		expect(keyed(insertRow(list('a', 'b'), 1, { name: 'c' }, 'new'))).toEqual(['k-a=a', 'new=c', 'k-b=b']);
		expect(keyed(insertRow(list('a', 'b'), 0, { name: 'c' }, 'new'))).toEqual(['new=c', 'k-a=a', 'k-b=b']);
		expect(keyed(insertRow(list('a'), 99, { name: 'c' }, 'new'))).toEqual(['k-a=a', 'new=c']);
		expect(keyed(insertRow(list('a'), -5, { name: 'c' }, 'new'))).toEqual(['new=c', 'k-a=a']);
	});

	test('remove', () => {
		expect(keyed(removeRow(list('a', 'b', 'c'), 'k-a'))).toEqual(['k-b=b', 'k-c=c']);
		expect(keyed(removeRow(list('a', 'b', 'c'), 'k-b'))).toEqual(['k-a=a', 'k-c=c']);
		expect(removeRow(list('a'), 'k-a')).toEqual({ items: [], keys: [] });
	});

	test('remove of a key which is not there changes nothing', () => {
		const before = list('a', 'b');
		expect(removeRow(before, 'nope')).toBe(before);
		expect(replaceRow(before, 'nope', {})).toBe(before);
	});

	test('replace', () => {
		const after = replaceRow(list('a', 'b'), 'k-b', { name: 'B' });
		expect(keyed(after)).toEqual(['k-a=a', 'k-b=B']);
	});

	test('move up and down, so that what hangs on a key follows the row', () => {
		const before = list('a', 'b', 'c', 'd');
		expect(keyed(moveRow(before, 0, 1))).toEqual(['k-b=b', 'k-a=a', 'k-c=c', 'k-d=d']);
		expect(keyed(moveRow(before, 2, 1))).toEqual(['k-a=a', 'k-c=c', 'k-b=b', 'k-d=d']);
		expect(names(moveRow(before, 0, 3))).toBe('bcda');
		expect(names(moveRow(before, 3, 0))).toBe('dabc');
		expect(names(moveRow(before, 1, 2))).toBe('acbd');
	});

	test('a move past either end stops at the end', () => {
		const before = list('a', 'b', 'c');
		expect(names(moveRow(before, 0, 99))).toBe('bca');
		expect(names(moveRow(before, 2, -5))).toBe('cab');
		expect(moveRow(before, 2, 99)).toBe(before);
	});

	test('a move to where the row is, or of a row which is not there, changes nothing', () => {
		const before = list('a', 'b');
		expect(moveRow(before, 1, 1)).toBe(before);
		expect(moveRow(before, 5, 0)).toBe(before);
		expect(moveRow(before, -1, 0)).toBe(before);
	});

	test('a move past an end stops at the end', () => {
		expect(names(moveRow(list('a', 'b', 'c'), 0, 99))).toBe('bca');
		expect(names(moveRow(list('a', 'b', 'c'), 2, -99))).toBe('cab');
	});

	test('never changes the list it was given', () => {
		const before = list('a', 'b', 'c');
		const copy = structuredClone(before);
		appendRow(before, {}, 'x');
		insertRow(before, 1, {}, 'x');
		removeRow(before, 'k-b');
		replaceRow(before, 'k-b', {});
		moveRow(before, 0, 2);
		expect(before).toEqual(copy);
	});

	test('keeps keys which the definitions do not know, since rows are never rebuilt', () => {
		const before: Listed = { items: [{ name: 'a', extra: { deep: [1] } }, { name: 'b' }], keys: ['x', 'y'] };
		expect(moveRow(before, 0, 1).items[1]).toBe(before.items[0]);
		expect(removeRow(before, 'y').items[0]).toBe(before.items[0]);
	});
});

describe('copyOf', () => {
	test('copies a row with everything in it, sharing nothing', () => {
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

	test('is the stored order when nothing is held', () => {
		expect(heldOrder(['c', 'a', 'b'], ['a', 'b', 'c'], held())).toEqual(['a', 'b', 'c']);
	});

	test('keeps a held row in its slot and sorts the others around it', () => {
		// "a" was edited to sort last, but it is open at the top of the list.
		expect(heldOrder(['a', 'b', 'c'], ['b', 'c', 'a'], held('a'))).toEqual(['a', 'b', 'c']);
		// The others were out of order, and are put right around the held one.
		expect(heldOrder(['c', 'b', 'a'], ['a', 'b', 'c'], held('b'))).toEqual(['a', 'b', 'c']);
		expect(heldOrder(['c', 'a', 'b'], ['a', 'b', 'c'], held('c'))).toEqual(['c', 'a', 'b']);
	});

	test('holds several rows at once', () => {
		expect(heldOrder(['d', 'c', 'b', 'a'], ['a', 'b', 'c', 'd'], held('d', 'b'))).toEqual(['d', 'a', 'b', 'c']);
	});

	test('lets go of a row which is no longer held', () => {
		const shown = heldOrder(['a', 'b', 'c'], ['b', 'c', 'a'], held('a'));
		expect(heldOrder(shown, ['b', 'c', 'a'], held())).toEqual(['b', 'c', 'a']);
	});

	test('drops a row which was removed, and the held rows move up with the list', () => {
		expect(heldOrder(['x', 'a', 'b', 'c'], ['b', 'c', 'a'], held('a'))).toEqual(['a', 'b', 'c']);
	});

	test('shows a new row where it is stored: an added one last, a copy after the row it was made of', () => {
		expect(heldOrder(['a', 'b'], ['a', 'b', 'new'], held('new'))).toEqual(['a', 'b', 'new']);
		expect(heldOrder(['a', 'b', 'c'], ['a', 'copy', 'b', 'c'], held('copy'))).toEqual(['a', 'copy', 'b', 'c']);
		expect(heldOrder(['a', 'b'], ['new', 'a', 'b'], held())).toEqual(['new', 'a', 'b']);
	});

	test('always shows every stored row exactly once', () => {
		const stored = ['a', 'b', 'c', 'd', 'e'];
		const shown = heldOrder(['e', 'x', 'c', 'a'], stored, held('e', 'c', 'gone'));
		expect([...shown].sort()).toEqual(stored);
	});
});
