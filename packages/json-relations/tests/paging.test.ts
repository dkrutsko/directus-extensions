import { describe, expect, test } from 'vitest';
import { landing, pageCount, pageWithin, roomOf, shownOf } from '../src/shared/paging';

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
	// Four rows of 40 pixels with a gap of 8.
	const rows = [0, 48, 96, 144].map((top) => ({ top, bottom: top + 40 }));

	test('it stays until its leading edge passes the middle of a neighbour', () => {
		expect(landing(rows, 1, 0)).toBe(1);
		// Down: its lower edge, at 88, has 28 to go to the middle of the next row, at 116.
		expect(landing(rows, 1, 28)).toBe(1);
		// Up: its upper edge, at 48, has 28 to go to the middle of the row before, at 20.
		expect(landing(rows, 1, -28)).toBe(1);
	});

	test('down past the middle of a row takes the place of that row', () => {
		expect(landing(rows, 1, 29)).toBe(2);
		expect(landing(rows, 0, 500)).toBe(3);
	});

	test('up past the middle of a row takes the place of that row', () => {
		expect(landing(rows, 2, -29)).toBe(1);
		expect(landing(rows, 3, -500)).toBe(0);
	});

	test('a tall row lands by its edge, however far away its middle is', () => {
		// A row of 40 pixels, then one with two rows under it, 136 pixels in all.
		const tree = [
			{ top: 0, bottom: 40 },
			{ top: 48, bottom: 184 },
		];

		// The tall one goes above the short one once its upper edge is over the middle of that, 29 pixels up.
		expect(landing(tree, 1, -28)).toBe(1);
		expect(landing(tree, 1, -29)).toBe(0);
		// The short one goes below once its lower edge is under the middle of the tall one, at 116.
		expect(landing(tree, 0, 76)).toBe(0);
		expect(landing(tree, 0, 77)).toBe(1);
	});

	test('a row which is not among them stays where it is', () => {
		expect(landing(rows, 7, 100)).toBe(7);
		expect(landing([], 0, 100)).toBe(0);
	});

	test('the rows it passes make room for it: its height and the gap beside it', () => {
		expect(roomOf(rows, 0)).toBe(48);
		expect(roomOf(rows, 3)).toBe(48);
		expect(roomOf([{ top: 0, bottom: 40 }], 0)).toBe(40);
		expect(roomOf(rows, 9)).toBe(0);
	});
});
