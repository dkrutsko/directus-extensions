import { describe, expect, test } from 'vitest';
import { landing, scrollSpeed, shifts, slot, type Box } from '../src/drag';

// Four rows of 50 with a gap of 8: they start at 0, 58, 116 and 174.
const even: Box[] = [0, 58, 116, 174].map((start) => ({ start, size: 50 }));

// The second row is open and tall: 0-50, 58-358, 366-416.
const uneven: Box[] = [
	{ start: 0, size: 50 },
	{ start: 58, size: 300 },
	{ start: 366, size: 50 },
];

describe('landing', () => {
	test('is the place of the row while the pointer has not passed the middle of a neighbour', () => {
		expect(landing(25, even, 0)).toBe(0);
		expect(landing(82, even, 0)).toBe(0);
		expect(landing(140, even, 2)).toBe(2);
		expect(landing(84, even, 2)).toBe(2);
	});

	test('moves down by one for every middle the pointer has passed', () => {
		expect(landing(84, even, 0)).toBe(1);
		expect(landing(142, even, 0)).toBe(2);
		expect(landing(200, even, 0)).toBe(3);
	});

	test('moves up likewise', () => {
		expect(landing(82, even, 2)).toBe(1);
		expect(landing(24, even, 2)).toBe(0);
		expect(landing(24, even, 3)).toBe(0);
	});

	test('is the first or the last place beyond the ends of the list', () => {
		expect(landing(-500, even, 2)).toBe(0);
		expect(landing(5000, even, 1)).toBe(3);
	});

	test('counts the middle of a tall row, not its start', () => {
		expect(landing(200, uneven, 0)).toBe(0);
		expect(landing(209, uneven, 0)).toBe(1);
		expect(landing(392, uneven, 0)).toBe(2);
	});

	test('is 0 for a list of one', () => {
		expect(landing(999, [{ start: 0, size: 50 }], 0)).toBe(0);
	});
});

describe('shifts', () => {
	test('moves nothing while the row is in its place', () => {
		expect(shifts(even, 1, 1, 8)).toEqual([0, 0, 0, 0]);
	});

	test('moves the rows in between up when the row goes down', () => {
		expect(shifts(even, 0, 2, 8)).toEqual([0, -58, -58, 0]);
		expect(shifts(even, 1, 3, 8)).toEqual([0, 0, -58, -58]);
	});

	test('moves the rows in between down when the row goes up', () => {
		expect(shifts(even, 3, 1, 8)).toEqual([0, 58, 58, 0]);
		expect(shifts(even, 2, 0, 8)).toEqual([58, 58, 0, 0]);
	});

	test('moves them by the size of the dragged row', () => {
		expect(shifts(uneven, 1, 2, 8)).toEqual([0, 0, -308]);
		expect(shifts(uneven, 0, 2, 8)).toEqual([0, -58, -58]);
	});
});

describe('slot', () => {
	test('is the place of the row itself when it has not moved', () => {
		expect(slot(even, 1, 1)).toEqual({ start: 58, size: 50 });
	});

	test('is where the gap opens when the other rows have made room', () => {
		// Row 0 dragged to the end: rows 1 to 3 move up by 58, and the gap is where row 3 ended.
		expect(slot(even, 0, 3)).toEqual({ start: 174, size: 50 });
		// Row 3 dragged to the start: rows 0 to 2 move down, and the gap is where row 0 started.
		expect(slot(even, 3, 0)).toEqual({ start: 0, size: 50 });
		expect(slot(even, 2, 1)).toEqual({ start: 58, size: 50 });
	});

	test('fits rows of different heights', () => {
		// The short first row below the tall one: the tall row moves up to 0-300, and the gap is 308-358.
		expect(slot(uneven, 0, 1)).toEqual({ start: 308, size: 50 });
		// The tall row to the end: the last row moves up to 58-108, and the gap is 116-416.
		expect(slot(uneven, 1, 2)).toEqual({ start: 116, size: 300 });
		// The tall row to the start: the first row moves down to 308-358, and the gap is 0-300.
		expect(slot(uneven, 1, 0)).toEqual({ start: 0, size: 300 });
	});

	test('never overlaps a row which was pushed aside', () => {
		for (const boxes of [even, uneven]) {
			for (let from = 0; from < boxes.length; from++) {
				for (let to = 0; to < boxes.length; to++) {
					const gap = slot(boxes, from, to);
					const moved = shifts(boxes, from, to, 8);

					boxes.forEach((box, at) => {
						if (at === from) return;
						const start = box.start + moved[at]!;
						const apart = start + box.size <= gap.start - 8 + 0.001 || start >= gap.start + gap.size + 8 - 0.001;
						expect(apart, `${from} to ${to}, row ${at}`).toBe(true);
					});
				}
			}
		}
	});
});

describe('scrollSpeed', () => {
	test('is 0 away from the edges', () => {
		expect(scrollSpeed(400, 0, 800)).toBe(0);
		expect(scrollSpeed(56, 0, 800)).toBe(0);
		expect(scrollSpeed(744, 0, 800)).toBe(0);
	});

	test('scrolls towards the start near the start, faster the nearer', () => {
		expect(scrollSpeed(40, 0, 800)).toBeLessThan(0);
		expect(scrollSpeed(10, 0, 800)).toBeLessThan(scrollSpeed(40, 0, 800));
		expect(scrollSpeed(-50, 0, 800)).toBe(-18);
	});

	test('scrolls towards the end near the end', () => {
		expect(scrollSpeed(760, 0, 800)).toBeGreaterThan(0);
		expect(scrollSpeed(795, 0, 800)).toBeGreaterThan(scrollSpeed(760, 0, 800));
		expect(scrollSpeed(900, 0, 800)).toBe(18);
	});

	test('measures from the edges of the scrolling area, not of the window', () => {
		expect(scrollSpeed(110, 100, 700)).toBeLessThan(0);
		expect(scrollSpeed(690, 100, 700)).toBeGreaterThan(0);
		expect(scrollSpeed(400, 100, 700)).toBe(0);
	});

	test('does not scroll an area too small to have a middle', () => {
		expect(scrollSpeed(10, 0, 100)).toBe(0);
	});
});
