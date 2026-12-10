import { describe, expect, it } from 'vitest';
import type { Listed } from '../src/rows';
import { compareValues, sortRows, textOrder } from '../src/sort';

const order = textOrder('en-US');

const listOf = (values: unknown[]): Listed => ({
	items: values.map((value, index) => (value === undefined ? { id: index } : { id: index, at: value })),
	keys: values.map((_, index) => `k${index}`),
});

const sortedValues = (values: unknown[]) => sortRows(listOf(values), 'at', order).items.map((item) => (item as { at?: unknown }).at);
const sortedIds = (values: unknown[]) => sortRows(listOf(values), 'at', order).items.map((item) => (item as { id: number }).id);

describe('sortRows', () => {
	it('sorts numbers as numbers', () => {
		expect(sortedValues([10, 9, 100, -1, 2.5])).toEqual([-1, 2.5, 9, 10, 100]);
	});

	it('sorts text by the language, with numbers in it by their value', () => {
		expect(sortedValues(['b', 'a', 'c'])).toEqual(['a', 'b', 'c']);
		expect(sortedValues(['item 10', 'item 9', 'item 1'])).toEqual(['item 1', 'item 9', 'item 10']);
		expect(sortedValues(['Zebra', 'apple', 'Mango'])).toEqual(['apple', 'Mango', 'Zebra']);
	});

	it('sorts times and dates written as text', () => {
		expect(sortedValues(['17:30:00', '09:00:00', '12:15:00'])).toEqual(['09:00:00', '12:15:00', '17:30:00']);
		expect(sortedValues(['2026-03-01', '2025-12-24', '2026-01-15'])).toEqual(['2025-12-24', '2026-01-15', '2026-03-01']);
	});

	it('puts off before on', () => {
		expect(sortedValues([true, false, true])).toEqual([false, true, true]);
	});

	it('puts rows without a value last', () => {
		expect(sortedValues([null, 'b', undefined, 'a'])).toEqual(['a', 'b', null, undefined]);
		expect(sortedIds([null, 2, undefined, 1])).toEqual([3, 1, 0, 2]);
		expect(sortedValues([NaN, 1])).toEqual([1, NaN]);
	});

	it('is stable: equal values keep the order they had', () => {
		expect(sortedIds(['b', 'a', 'b', 'a', 'b'])).toEqual([1, 3, 0, 2, 4]);
		expect(sortedIds([undefined, undefined, undefined])).toEqual([0, 1, 2]);
		expect(sortedIds([1, 1, 1, 0])).toEqual([3, 0, 1, 2]);
	});

	it('puts lists and objects after what can be compared, in the order they had', () => {
		expect(sortedIds([{ x: 1 }, 'a', ['b'], 2])).toEqual([3, 1, 0, 2]);
	});

	it('compares a number with a text as text', () => {
		expect(sortedValues(['10', 9, '8'])).toEqual(['8', 9, '10']);
	});

	it('moves the keys with the rows', () => {
		const sorted = sortRows(listOf(['c', 'a', 'b']), 'at', order);
		expect(sorted.keys).toEqual(['k1', 'k2', 'k0']);
		expect(sorted.items.map((item) => (item as { id: number }).id)).toEqual([1, 2, 0]);
	});

	it('leaves the list it was given as it was, and keeps the rows themselves', () => {
		const before = listOf(['b', 'a']);
		const copy = structuredClone(before);
		const sorted = sortRows(before, 'at', order);
		expect(before).toEqual(copy);
		expect(sorted.items[0]).toBe(before.items[1]);
	});

	it('treats an element which is not a row as a row without a value', () => {
		const sorted = sortRows({ items: [null, { at: 'a' }, 'text'], keys: ['x', 'y', 'z'] }, 'at', order);
		expect(sorted.keys).toEqual(['y', 'x', 'z']);
	});

	it('sorts a sorted list into itself', () => {
		const once = sortRows(listOf([3, 1, null, 2]), 'at', order);
		expect(sortRows(once, 'at', order)).toEqual(once);
	});
});

describe('compareValues', () => {
	it('is zero for equal values', () => {
		expect(compareValues(1, 1, order)).toBe(0);
		expect(compareValues('a', 'a', order)).toBe(0);
		expect(compareValues(null, undefined, order)).toBe(0);
	});
});

describe('textOrder', () => {
	it('follows the language', () => {
		// Swedish puts "ä" after "z"; German puts it with "a".
		expect(textOrder('sv')('ä', 'z')).toBeGreaterThan(0);
		expect(textOrder('de')('ä', 'z')).toBeLessThan(0);
	});

	it('falls back for a language tag the runtime does not know', () => {
		for (const language of ['not a language', '', null, undefined]) expect(textOrder(language)('a', 'b')).toBeLessThan(0);
	});
});
