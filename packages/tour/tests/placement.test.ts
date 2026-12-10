import { describe, expect, test } from 'vitest';
import {
	DOCKED_MIN,
	GAP,
	MARGIN,
	NARROW,
	PADDING,
	boundsOf,
	cutOut,
	ease,
	grow,
	highlightOf,
	holePath,
	intersect,
	mix,
	morph,
	outlinesOf,
	place,
	scrollFor,
	together,
	visiblePart,
} from '../src/placement';
import type { Rect, Size } from '../src/placement';
import type { Align, Direction, Side } from '../src/tour';

const WINDOW: Size = { width: 1440, height: 900 };
const BOX: Size = { width: 320, height: 160 };

/** A target in the middle of the window, with room for the box on every side. */
const MIDDLE: Rect = { x: 600, y: 400, width: 240, height: 60 };

const placed = (overrides: { target?: Rect | null; box?: Size; viewport?: Size; side?: Side; align?: Align; direction?: Direction }) =>
	place({ target: MIDDLE, box: BOX, viewport: WINDOW, side: 'auto', align: 'start', direction: 'ltr', ...overrides });

const overlaps = (a: Rect, b: Rect) => intersect(a, b) !== null;
const boxAt = ({ x, y }: { x: number; y: number }, box: Size = BOX): Rect => ({ x, y, ...box });

const inside = (rect: Rect, viewport: Size) =>
	rect.x >= MARGIN && rect.y >= MARGIN && rect.x + rect.width <= viewport.width - MARGIN && rect.y + rect.height <= viewport.height - MARGIN;

describe('what two rectangles share', () => {
	test('is the part in both', () => {
		expect(intersect({ x: 0, y: 0, width: 100, height: 100 }, { x: 50, y: 20, width: 100, height: 40 })).toEqual({ x: 50, y: 20, width: 50, height: 40 });
	});

	test('is the smaller one when it lies inside the other', () => {
		const small = { x: 10, y: 10, width: 5, height: 5 };
		expect(intersect(small, { x: 0, y: 0, width: 100, height: 100 })).toEqual(small);
	});

	test('is nothing when they are apart or only touch', () => {
		expect(intersect({ x: 0, y: 0, width: 10, height: 10 }, { x: 20, y: 0, width: 10, height: 10 })).toBeNull();
		expect(intersect({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 0, width: 10, height: 10 })).toBeNull();
		expect(intersect({ x: 0, y: 0, width: 10, height: 10 }, { x: 0, y: 10, width: 10, height: 10 })).toBeNull();
	});
});

describe('the rectangle around several', () => {
	test('reaches from the first edge to the last, both ways', () => {
		expect(
			boundsOf([
				{ x: 10, y: 50, width: 30, height: 10 },
				{ x: 0, y: 20, width: 20, height: 100 },
			]),
		).toEqual({ x: 0, y: 20, width: 40, height: 100 });
	});

	test('is the one when there is one, and none for none', () => {
		expect(boundsOf([MIDDLE])).toEqual(MIDDLE);
		expect(boundsOf([])).toBeNull();
	});
});

// A form as Directus lays it out: two columns of 300 with 32 between them, rows of 60 with 40 between them.
const cell = (column: 'left' | 'right' | 'full', row: number, height = 60): Rect => ({
	x: column === 'right' ? 432 : 100,
	y: 100 + row * 100,
	width: column === 'full' ? 632 : 300,
	height,
});

describe('the fields which are highlighted together', () => {
	test('are both of two side by side, and both of two above each other', () => {
		expect(together([cell('left', 0), cell('right', 0)], [])).toEqual([0, 1]);
		expect(together([cell('full', 0), cell('full', 1)], [])).toEqual([0, 1]);
		expect(together([cell('left', 0), cell('left', 1)], [cell('right', 0), cell('right', 1)])).toEqual([0, 1]);
	});

	test('are all of a block, whatever the order they were named in', () => {
		const block = [cell('right', 1), cell('full', 0), cell('left', 1), cell('full', 2)];
		expect(together(block, [cell('full', 3)])).toEqual([0, 1, 2, 3]);
	});

	test('include a narrow field under a wide one, which it touches for a part of its width', () => {
		expect(together([cell('full', 0), cell('left', 1)], [cell('right', 1)])).toEqual([0, 1]);
		expect(together([cell('right', 0), cell('full', 1)], [cell('left', 0)])).toEqual([0, 1]);
	});

	test('are not two with another field between them', () => {
		expect(together([cell('full', 0), cell('full', 2)], [cell('full', 1)])).toEqual([0]);
		expect(together([cell('full', 0), cell('full', 2)], [cell('left', 1)])).toEqual([0]);
		expect(together([cell('left', 0), cell('left', 2)], [cell('left', 1), cell('right', 1)])).toEqual([0]);
	});

	test('are two with only room between them', () => {
		// The row between them holds one narrow field, on the other side.
		expect(together([cell('left', 0), cell('left', 2)], [cell('right', 1)])).toEqual([0, 1]);
	});

	test('are not two which only meet at a corner', () => {
		expect(together([cell('left', 0), cell('right', 1)], [])).toEqual([0]);
		expect(together([cell('left', 0), cell('right', 1)], [cell('right', 0), cell('left', 1)])).toEqual([0]);
	});

	test('are joined through a field which is named too', () => {
		// The first and the third only hang together through the second.
		expect(together([cell('full', 0), cell('full', 1), cell('full', 2)], [])).toEqual([0, 1, 2]);
		expect(together([cell('left', 0), cell('full', 1), cell('right', 2)], [cell('right', 0), cell('left', 2)])).toEqual([0, 1, 2]);
	});

	test('are the larger set when the named fields fall into two', () => {
		const fields = [cell('full', 0), cell('full', 2), cell('full', 3), cell('full', 4)];
		expect(together(fields, [cell('full', 1)])).toEqual([1, 2, 3]);
	});

	test('are the set with the field named first when two sets are as large', () => {
		expect(together([cell('full', 3), cell('full', 0)], [cell('full', 1)])).toEqual([0]);
		expect(together([cell('full', 2), cell('full', 0), cell('full', 3), cell('full', 1)], [])).toEqual([0, 1, 2, 3]);
	});

	test('are the one when one is named, and none when none is', () => {
		expect(together([cell('full', 0)], [cell('full', 1)])).toEqual([0]);
		expect(together([], [cell('full', 1)])).toEqual([]);
	});

	test('count fields which lie over each other, or touch, as next to each other', () => {
		expect(
			together(
				[
					{ x: 0, y: 0, width: 100, height: 50 },
					{ x: 0, y: 50, width: 100, height: 50 },
				],
				[],
			),
		).toEqual([0, 1]);
		expect(
			together(
				[
					{ x: 0, y: 0, width: 100, height: 60 },
					{ x: 50, y: 40, width: 100, height: 60 },
				],
				[],
			),
		).toEqual([0, 1]);
	});
});

describe('the cut-out for fields which are highlighted together', () => {
	test('is one field, a little larger on every side', () => {
		expect(highlightOf([MIDDLE], [])).toEqual([grow(MIDDLE, PADDING)]);
		expect(highlightOf([MIDDLE], [], 0)).toEqual([MIDDLE]);
	});

	test('is the rectangle around them when that holds no other field', () => {
		const row = [cell('left', 0), cell('right', 0)];
		expect(highlightOf(row, [cell('full', 1)])).toEqual([grow({ x: 100, y: 100, width: 632, height: 60 }, PADDING)]);

		const column = [cell('left', 0), cell('left', 1)];
		expect(highlightOf(column, [cell('right', 0), cell('right', 1)])).toEqual([grow({ x: 100, y: 100, width: 300, height: 160 }, PADDING)]);
	});

	test('is one tidy box around two fields of unequal height in a row', () => {
		expect(highlightOf([cell('left', 0, 60), cell('right', 0, 140)], [])).toEqual([grow({ x: 100, y: 100, width: 632, height: 140 }, PADDING)]);
	});

	test('is none without a field', () => {
		expect(highlightOf([], [MIDDLE])).toEqual([]);
	});

	test('leaves out a field the step does not name: the fields themselves, and the room between them', () => {
		const wide = cell('full', 0);
		const narrow = cell('left', 1);
		const shape = highlightOf([wide, narrow], [cell('right', 1)]);

		expect(shape).toEqual([
			grow(wide, PADDING),
			grow(narrow, PADDING),
			// From the bottom of the wide one to the top of the narrow one, as wide as the narrow one and its padding.
			{ x: 100 - PADDING, y: 160, width: 300 + 2 * PADDING, height: 40 },
		]);

		// Together they are one area, in the shape of an L, and the other field is not in it.
		const [outline, ...more] = outlinesOf(shape);
		expect(more).toEqual([]);
		expect(outline).toHaveLength(6);
		expect(shape.some((rect) => intersect(rect, cell('right', 1)) !== null)).toBe(false);
	});

	test('joins two beside each other across the room between them', () => {
		const shape = highlightOf([cell('left', 0), cell('right', 0), cell('right', 1)], [cell('left', 1)]);

		expect(shape).toContainEqual({ x: 400, y: 100 - PADDING, width: 32, height: 60 + 2 * PADDING });
		expect(shape).toContainEqual({ x: 432 - PADDING, y: 160, width: 300 + 2 * PADDING, height: 40 });
		expect(outlinesOf(shape)).toHaveLength(1);
		expect(shape.some((rect) => intersect(rect, cell('left', 1)) !== null)).toBe(false);
	});

	test('does not join two across a field which lies between them', () => {
		// Both are named with the field between them left out, as `together` would never hand them over.
		const shape = highlightOf([cell('full', 0), cell('full', 2)], [cell('full', 1)]);
		expect(shape).toEqual([grow(cell('full', 0), PADDING), grow(cell('full', 2), PADDING)]);
	});
});

describe('the cut-out as it shows', () => {
	const padded = [grow(MIDDLE, PADDING)];

	test('is the shape as it is while nothing cuts it', () => {
		expect(cutOut(padded, MIDDLE, [], WINDOW)).toEqual(padded);
	});

	test('ends where the window ends', () => {
		const atEdge = { x: 0, y: 880, width: 300, height: 60 };
		expect(cutOut([grow(atEdge, PADDING)], atEdge, [], WINDOW)).toEqual([{ x: 0, y: 880 - PADDING, width: 300 + PADDING, height: 20 + PADDING }]);
	});

	test('ends where a scrolling part of the page cuts the target off', () => {
		const scroller = { x: 280, y: 60, width: 800, height: 840 };
		const half = { x: 300, y: 20, width: 400, height: 100 };

		expect(cutOut([grow(half, PADDING)], half, [scroller], WINDOW)).toEqual([{ x: 300 - PADDING, y: 60, width: 400 + 2 * PADDING, height: 60 + PADDING }]);
	});

	test('is cut by every part which clips the target', () => {
		const outer = { x: 0, y: 100, width: 1440, height: 800 };
		const inner = { x: 400, y: 0, width: 300, height: 900 };
		const target = { x: 350, y: 50, width: 400, height: 100 };

		expect(cutOut([grow(target, PADDING)], target, [inner, outer], WINDOW)).toEqual([{ x: 400, y: 100, width: 300, height: 50 + PADDING }]);
	});

	test('is none when the target is scrolled out of sight', () => {
		const scroller = { x: 280, y: 60, width: 800, height: 840 };
		const gone = (target: Rect, clips: Rect[]) => cutOut([grow(target, PADDING)], target, clips, WINDOW);

		expect(gone({ x: 300, y: -200, width: 400, height: 100 }, [scroller])).toEqual([]);
		// Not even where only the room around the target would still show.
		expect(gone({ x: 300, y: -43, width: 400, height: 100 }, [scroller])).toEqual([]);
		expect(gone({ x: 300, y: 2000, width: 400, height: 100 }, [])).toEqual([]);
	});

	test('is none without a target', () => {
		expect(cutOut(padded, null, [], WINDOW)).toEqual([]);
	});

	test('keeps the parts of a shape which show, and drops the ones which do not', () => {
		const scroller = { x: 0, y: 200, width: 1440, height: 700 };
		const above = { x: 100, y: 100, width: 300, height: 60 };
		const below = { x: 100, y: 220, width: 300, height: 60 };

		expect(cutOut([above, below], boundsOf([above, below]), [scroller], WINDOW)).toEqual([below]);
	});

	test('what can be seen of a target is the target cut by the same parts', () => {
		expect(visiblePart(MIDDLE, [], WINDOW)).toEqual(MIDDLE);
		expect(visiblePart({ x: -10, y: -10, width: 50, height: 50 }, [], WINDOW)).toEqual({ x: 0, y: 0, width: 40, height: 40 });
		expect(visiblePart(MIDDLE, [{ x: 0, y: 0, width: 100, height: 100 }], WINDOW)).toBeNull();
	});
});

describe('the outline of what rectangles cover', () => {
	const corners = (rects: Rect[]) => outlinesOf(rects).map((outline) => outline.map(({ x, y }) => `${x},${y}`).join(' '));

	test('is the four corners of one, clockwise', () => {
		expect(corners([{ x: 10, y: 20, width: 30, height: 40 }])).toEqual(['10,20 40,20 40,60 10,60']);
	});

	test('is one outline around two which overlap or touch', () => {
		const touching = corners([
			{ x: 0, y: 0, width: 100, height: 50 },
			{ x: 0, y: 50, width: 40, height: 50 },
		]);
		expect(touching).toHaveLength(1);
		expect(new Set(touching[0]!.split(' '))).toEqual(new Set(['0,0', '100,0', '100,50', '40,50', '40,100', '0,100']));

		const overlapping = corners([
			{ x: 0, y: 0, width: 60, height: 60 },
			{ x: 40, y: 40, width: 60, height: 60 },
		]);
		expect(overlapping).toHaveLength(1);
		expect(overlapping[0]!.split(' ')).toHaveLength(8);
	});

	test('is the outline of the larger one when one lies inside the other, or of one when two are the same', () => {
		expect(
			corners([
				{ x: 0, y: 0, width: 100, height: 100 },
				{ x: 20, y: 20, width: 10, height: 10 },
			]),
		).toEqual(['0,0 100,0 100,100 0,100']);
		expect(corners([MIDDLE, MIDDLE])).toHaveLength(1);
	});

	test('is two outlines for two which are apart', () => {
		expect(
			corners([
				{ x: 0, y: 0, width: 10, height: 10 },
				{ x: 50, y: 0, width: 10, height: 10 },
			]),
		).toHaveLength(2);
	});

	test('has a second outline around a gap inside', () => {
		const ring = [
			{ x: 0, y: 0, width: 90, height: 30 },
			{ x: 0, y: 60, width: 90, height: 30 },
			{ x: 0, y: 0, width: 30, height: 90 },
			{ x: 60, y: 0, width: 30, height: 90 },
		];

		const outlines = corners(ring);
		expect(outlines).toHaveLength(2);
		expect(outlines.map((outline) => new Set(outline.split(' ')))).toContainEqual(new Set(['30,30', '60,30', '60,60', '30,60']));
	});

	test('has no corner on a straight side, however many rectangles end there', () => {
		const row = [0, 1, 2, 3].map((at) => ({ x: at * 50, y: 0, width: 50, height: 20 }));
		expect(corners(row)).toEqual(['0,0 200,0 200,20 0,20']);
	});

	test('is none for rectangles without an area, and for none', () => {
		expect(
			outlinesOf([
				{ x: 10, y: 10, width: 0, height: 50 },
				{ x: 10, y: 10, width: 50, height: -4 },
			]),
		).toEqual([]);
		expect(outlinesOf([])).toEqual([]);
	});
});

describe('the outline of the dimming', () => {
	test('is the whole window when there is no cut-out', () => {
		expect(holePath(WINDOW, [], 6)).toBe('M0 0H1440V900H0Z');
		expect(holePath(WINDOW, [{ x: 10, y: 10, width: 0, height: 50 }], 6)).toBe('M0 0H1440V900H0Z');
	});

	test('is the window and the cut-out with rounded corners', () => {
		expect(holePath(WINDOW, [{ x: 100, y: 200, width: 300, height: 80 }], 6)).toBe(
			'M0 0H1440V900H0Z' + 'M100 206A6 6 0 0 1 106 200L394 200A6 6 0 0 1 400 206L400 274A6 6 0 0 1 394 280L106 280A6 6 0 0 1 100 274Z',
		);
	});

	test('has square corners without a radius', () => {
		expect(holePath(WINDOW, [{ x: 100, y: 200, width: 300, height: 80 }], 0)).toBe('M0 0H1440V900H0Z' + 'M100 200L400 200L400 280L100 280Z');
	});

	test('never rounds more than half of the shorter side', () => {
		expect(holePath(WINDOW, [{ x: 0, y: 0, width: 100, height: 10 }], 50)).toContain('A5 5 0 0 1');
	});

	test('rounds the corner inside an L the other way', () => {
		const path = holePath(
			WINDOW,
			[
				{ x: 0, y: 0, width: 200, height: 50 },
				{ x: 0, y: 50, width: 80, height: 50 },
			],
			6,
		);

		expect(path.match(/A6 6 0 0 1/g)).toHaveLength(5);
		expect(path.match(/A6 6 0 0 0/g)).toHaveLength(1);
		expect(path).toContain('A6 6 0 0 0 80 56');
	});

	test('has one outline for each part of a cut-out which is apart from the rest', () => {
		const path = holePath(
			WINDOW,
			[
				{ x: 0, y: 0, width: 50, height: 50 },
				{ x: 100, y: 0, width: 50, height: 50 },
			],
			6,
		);
		expect(path.match(/M/g)).toHaveLength(3);
		expect(path.match(/Z/g)).toHaveLength(3);
	});

	test('holds nothing a style could trip over, whatever the numbers are', () => {
		const odd = [
			{ x: 10.123456, y: 20.5, width: 99.99999, height: 33.333333 },
			{ x: 10.123456, y: 53.833333, width: 40.000001, height: 12.3456789 },
		];

		const path = holePath({ width: 1280.5, height: 719.999 }, odd, 6.6666);
		expect(path).toMatch(/^[MHVLAZ0-9. -]+$/);
		expect(path).not.toMatch(/\d\.\d{3}/);
		expect(path).not.toMatch(/NaN|Infinity|e/);
	});
});

describe('on the way from one cut-out to the next', () => {
	const from = { x: 0, y: 0, width: 100, height: 50 };
	const to = { x: 200, y: 100, width: 300, height: 150 };

	test('it starts at the first and ends at the second', () => {
		expect(mix(from, to, 0)).toEqual(from);
		expect(mix(from, to, 1)).toEqual(to);
	});

	test('it is in between in between', () => {
		expect(mix(from, to, 0.5)).toEqual({ x: 100, y: 50, width: 200, height: 100 });
	});

	test('it does not run past either end', () => {
		expect(mix(from, to, -1)).toEqual(from);
		expect(mix(from, to, 3)).toEqual(to);
	});

	test('a shape of one rectangle goes as that rectangle goes', () => {
		expect(morph([from], [to], 0)).toEqual([from]);
		expect(morph([from], [to], 0.5)).toEqual([mix(from, to, 0.5)]);
		expect(morph([from], [to], 1)).toEqual([to]);
	});

	test('a shape of several is exactly the one at each end, whichever has more', () => {
		const three = [to, { x: 200, y: 250, width: 100, height: 50 }, { x: 200, y: 300, width: 100, height: 50 }];

		expect(outlinesOf(morph([from], three, 0))).toEqual(outlinesOf([from]));
		expect(morph([from], three, 1)).toEqual(three);
		expect(outlinesOf(morph(three, [from], 0))).toEqual(outlinesOf(three));
		expect(outlinesOf(morph(three, [from], 1))).toEqual(outlinesOf([from]));
	});

	test('a cut-out which comes from nothing opens from the middle of where it will be', () => {
		expect(morph([], [to], 0)).toEqual([{ x: 350, y: 175, width: 0, height: 0 }]);
		expect(morph([], [to], 0.5)).toEqual([{ x: 275, y: 137.5, width: 150, height: 75 }]);
		expect(morph([], [to], 1)).toEqual([to]);
	});

	test('a cut-out which goes closes onto its own middle', () => {
		expect(morph([to], [], 0)).toEqual([to]);
		expect(morph([to], [], 1)).toEqual([{ x: 350, y: 175, width: 0, height: 0 }]);
		expect(holePath(WINDOW, morph([to], [], 1), 6)).toBe(holePath(WINDOW, [], 6));
	});

	test('nothing stays nothing', () => {
		expect(morph([], [], 0.5)).toEqual([]);
	});

	test('the pace is slow at both ends, even in the middle, and never outside the way', () => {
		expect(ease(0)).toBe(0);
		expect(ease(1)).toBe(1);
		expect(ease(0.5)).toBe(0.5);
		expect(ease(0.1)).toBeLessThan(0.1);
		expect(ease(0.9)).toBeGreaterThan(0.9);
		expect(ease(-2)).toBe(0);
		expect(ease(7)).toBe(1);

		for (let part = 0; part < 1; part += 0.05) expect(ease(part + 0.05)).toBeGreaterThan(ease(part));
	});
});

describe('how far a part of the page scrolls to show a target', () => {
	const view: Rect = { x: 300, y: 60, width: 1000, height: 800 };

	test('is not at all while the target shows in full', () => {
		expect(scrollFor({ x: 400, y: 100, width: 300, height: 60 }, view)).toEqual({ x: 0, y: 0 });
		expect(scrollFor({ x: 300, y: 60, width: 1000, height: 800 }, view)).toEqual({ x: 0, y: 0 });
	});

	test('puts a target below the view into its middle', () => {
		const target = { x: 400, y: 1500, width: 300, height: 100 };
		const { y } = scrollFor(target, view);

		expect(y).toBe(1500 - (60 + 350));
		expect(target.y - y + target.height / 2).toBe(view.y + view.height / 2);
	});

	test('puts a target above the view into its middle too, and one which is cut off at an edge', () => {
		expect(scrollFor({ x: 400, y: -500, width: 300, height: 100 }, view).y).toBe(-500 - 410);
		expect(scrollFor({ x: 400, y: 800, width: 300, height: 100 }, view).y).toBe(800 - 410);
		expect(scrollFor({ x: 400, y: 20, width: 300, height: 100 }, view).y).toBe(20 - 410);
	});

	test('puts a target taller than half the view with its top a margin under the top of the view', () => {
		expect(scrollFor({ x: 400, y: 900, width: 300, height: 500 }, view).y).toBe(900 - 60 - MARGIN);
		expect(scrollFor({ x: 400, y: 900, width: 300, height: 2000 }, view).y).toBe(900 - 60 - MARGIN);
	});

	test('moves sideways no further than it has to', () => {
		expect(scrollFor({ x: 1200, y: 100, width: 300, height: 60 }, view)).toEqual({ x: 1500 - 1300 + MARGIN, y: 0 });
		expect(scrollFor({ x: 100, y: 100, width: 300, height: 60 }, view)).toEqual({ x: 100 - 300 - MARGIN, y: 0 });
	});

	test('shows the start of a target which is wider than the view', () => {
		expect(scrollFor({ x: 500, y: 100, width: 1200, height: 60 }, view).x).toBe(500 - 300 - MARGIN);
	});
});

describe('the box beside its target', () => {
	test('sits on the wanted side, a gap away, when it fits there', () => {
		expect(placed({ side: 'bottom' })).toEqual({ x: MIDDLE.x, y: MIDDLE.y + MIDDLE.height + GAP, where: 'bottom', maxHeight: null });
		expect(placed({ side: 'top' })).toEqual({ x: MIDDLE.x, y: MIDDLE.y - GAP - BOX.height, where: 'top', maxHeight: null });
		expect(placed({ side: 'end' })).toEqual({ x: MIDDLE.x + MIDDLE.width + GAP, y: MIDDLE.y, where: 'right', maxHeight: null });
		expect(placed({ side: 'start' })).toEqual({ x: MIDDLE.x - GAP - BOX.width, y: MIDDLE.y, where: 'left', maxHeight: null });
	});

	test('never covers its target while a side has room', () => {
		for (const side of ['auto', 'top', 'bottom', 'start', 'end'] as const) {
			for (const align of ['start', 'center', 'end'] as const) {
				for (const direction of ['ltr', 'rtl'] as const) {
					const at = placed({ side, align, direction });
					expect(overlaps(boxAt(at), MIDDLE)).toBe(false);
					expect(inside(boxAt(at), WINDOW)).toBe(true);
				}
			}
		}
	});

	test('follows the text direction: start is the right and end the left, right to left', () => {
		expect(placed({ side: 'start', direction: 'rtl' }).where).toBe('right');
		expect(placed({ side: 'end', direction: 'rtl' }).where).toBe('left');
		expect(placed({ side: 'top', direction: 'rtl' }).where).toBe('top');
		expect(placed({ side: 'bottom', direction: 'rtl' }).where).toBe('bottom');
	});

	test('lines up along a horizontal side with the start, the middle or the end of the target', () => {
		expect(placed({ side: 'bottom', align: 'start' }).x).toBe(MIDDLE.x);
		expect(placed({ side: 'bottom', align: 'center' }).x).toBe(MIDDLE.x + (MIDDLE.width - BOX.width) / 2);
		expect(placed({ side: 'bottom', align: 'end' }).x).toBe(MIDDLE.x + MIDDLE.width - BOX.width);
	});

	test('lines up with the right edge of the target for `start`, right to left', () => {
		expect(placed({ side: 'bottom', align: 'start', direction: 'rtl' }).x).toBe(MIDDLE.x + MIDDLE.width - BOX.width);
		expect(placed({ side: 'top', align: 'start', direction: 'rtl' }).x).toBe(MIDDLE.x + MIDDLE.width - BOX.width);
		expect(placed({ side: 'bottom', align: 'end', direction: 'rtl' }).x).toBe(MIDDLE.x);
		expect(placed({ side: 'bottom', align: 'center', direction: 'rtl' }).x).toBe(placed({ side: 'bottom', align: 'center' }).x);
	});

	test('lines up along a vertical side with the top, the middle or the bottom of the target, in either direction', () => {
		for (const direction of ['ltr', 'rtl'] as const) {
			expect(placed({ side: 'end', align: 'start', direction }).y).toBe(MIDDLE.y);
			expect(placed({ side: 'end', align: 'center', direction }).y).toBe(MIDDLE.y + (MIDDLE.height - BOX.height) / 2);
			expect(placed({ side: 'end', align: 'end', direction }).y).toBe(MIDDLE.y + MIDDLE.height - BOX.height);
		}
	});

	test('takes the opposite side when the wanted one has no room', () => {
		const low = { ...MIDDLE, y: 800 };
		const high = { ...MIDDLE, y: 40 };
		const left = { ...MIDDLE, x: 40 };
		const right = { ...MIDDLE, x: 1160 };

		expect(placed({ target: low, side: 'bottom' }).where).toBe('top');
		expect(placed({ target: high, side: 'top' }).where).toBe('bottom');
		expect(placed({ target: left, side: 'start' }).where).toBe('right');
		expect(placed({ target: right, side: 'end' }).where).toBe('left');
		expect(placed({ target: right, side: 'start', direction: 'rtl' }).where).toBe('left');
	});

	test('takes one of the other two when neither the wanted side nor its opposite has room', () => {
		// As tall as the window: nothing above or below.
		const tall = { x: 600, y: 20, width: 240, height: 860 };
		expect(placed({ target: tall, side: 'bottom' }).where).toBe('right');
		expect(placed({ target: tall, side: 'top' }).where).toBe('right');
		expect(placed({ target: tall, side: 'top', direction: 'rtl' }).where).toBe('left');

		// As wide as the window: nothing left or right.
		const wide = { x: 20, y: 400, width: 1400, height: 60 };
		expect(placed({ target: wide, side: 'start' }).where).toBe('bottom');
		expect(placed({ target: wide, side: 'end' }).where).toBe('bottom');

		// And when below has no room either, above.
		expect(placed({ target: { ...wide, y: 780 }, side: 'end' }).where).toBe('top');
	});

	test('`auto` goes below, and takes the side with the most room when below has none', () => {
		expect(placed({ side: 'auto' }).where).toBe('bottom');
		expect(placed({ target: { ...MIDDLE, y: 800 }, side: 'auto' }).where).toBe('top');

		// Nothing above or below, and more room to the left than to the right.
		expect(placed({ target: { x: 900, y: 20, width: 240, height: 860 }, side: 'auto' }).where).toBe('left');
		expect(placed({ target: { x: 300, y: 20, width: 240, height: 860 }, side: 'auto' }).where).toBe('right');
	});

	test('stays in the window, a margin from every edge, when lining up would push it out', () => {
		const corner = { x: 1300, y: 400, width: 120, height: 40 };
		const at = placed({ target: corner, side: 'bottom', align: 'start' });

		expect(at.x).toBe(WINDOW.width - BOX.width - MARGIN);
		expect(at.where).toBe('bottom');

		const top = placed({ target: { x: 1000, y: 10, width: 100, height: 40 }, side: 'start', align: 'end' });
		expect(top.y).toBe(MARGIN);
		expect(top.where).toBe('left');
	});

	test('with no room on any side takes the side which lacks the least, and stays in the window', () => {
		// The target fills the window but for a strip at the top.
		const huge = { x: 10, y: 120, width: 1420, height: 770 };
		const at = placed({ target: huge, side: 'bottom' });

		expect(at.where).toBe('top');
		expect(inside(boxAt(at), WINDOW)).toBe(true);
	});

	test('keeps to whole pixels', () => {
		const at = placed({ target: { x: 600.4, y: 400.7, width: 240.3, height: 60.2 }, side: 'bottom', align: 'center' });
		expect(Number.isInteger(at.x)).toBe(true);
		expect(Number.isInteger(at.y)).toBe(true);
	});

	test('keeps to the margin at the top and the start when it is larger than the window', () => {
		const at = placed({ viewport: { width: 700, height: 100 }, box: { width: 800, height: 300 }, target: { x: 10, y: 10, width: 50, height: 20 } });
		expect(at.x).toBe(MARGIN);
		expect(at.y).toBe(MARGIN);
	});
});

describe('the box without a target', () => {
	test('is in the middle of the window', () => {
		expect(placed({ target: null })).toEqual({ x: (WINDOW.width - BOX.width) / 2, y: (WINDOW.height - BOX.height) / 2, where: 'center', maxHeight: null });
	});

	test('is in the middle whatever side and alignment the step names', () => {
		for (const side of ['top', 'bottom', 'start', 'end'] as const) {
			expect(placed({ target: null, side, align: 'end', direction: 'rtl' })).toEqual(placed({ target: null }));
		}
	});

	test('is in the middle of a narrow window too', () => {
		const phone = { width: 375, height: 667 };
		const box = { width: 343, height: 160 };
		expect(placed({ target: null, viewport: phone, box })).toEqual({ x: 16, y: 254, where: 'center', maxHeight: null });
	});
});

describe('the box in a narrow window', () => {
	const phone = { width: 375, height: 667 };
	const box = { width: phone.width - 2 * MARGIN, height: 180 };

	test('is docked across the bottom when the target is in the upper half', () => {
		const target = { x: 16, y: 120, width: 343, height: 80 };
		const at = placed({ viewport: phone, box, target, side: 'top' });

		expect(at).toMatchObject({ x: MARGIN, y: phone.height - box.height - MARGIN, where: 'dock-bottom' });
		expect(overlaps(boxAt(at, box), target)).toBe(false);
	});

	test('is docked across the top when the target is in the lower half', () => {
		const target = { x: 16, y: 500, width: 343, height: 80 };
		const at = placed({ viewport: phone, box, target, side: 'bottom' });

		expect(at).toMatchObject({ x: MARGIN, y: MARGIN, where: 'dock-top' });
		expect(overlaps(boxAt(at, box), target)).toBe(false);
	});

	test('is docked whatever side, alignment and direction the step names', () => {
		const target = { x: 16, y: 120, width: 343, height: 80 };

		for (const side of ['auto', 'top', 'bottom', 'start', 'end'] as const) {
			for (const direction of ['ltr', 'rtl'] as const) {
				expect(placed({ viewport: phone, box, target, side, align: 'end', direction }).where).toBe('dock-bottom');
			}
		}
	});

	test('may be as tall as the room beside the target, a gap and a margin taken off', () => {
		const upper = { x: 16, y: 120, width: 343, height: 80 };
		const lower = { x: 16, y: 463, width: 343, height: 92 };

		expect(placed({ viewport: phone, box, target: upper }).maxHeight).toBe(phone.height - (upper.y + upper.height) - GAP - MARGIN);
		expect(placed({ viewport: phone, box, target: lower }).maxHeight).toBe(lower.y - GAP - MARGIN);
	});

	test('with more text than room is cut to the room, and stays clear of the target', () => {
		// The box as the stylesheet limits it before it is placed: as tall as the window, less its margins.
		const tall = { width: box.width, height: phone.height - 2 * MARGIN };

		const lower = { x: 16, y: 463, width: 343, height: 92 };
		const above = placed({ viewport: phone, box: tall, target: lower });
		expect(above).toEqual({ x: MARGIN, y: MARGIN, where: 'dock-top', maxHeight: 435 });
		expect(overlaps({ x: above.x, y: above.y, width: tall.width, height: above.maxHeight! }, lower)).toBe(false);

		const upper = { x: 16, y: 120, width: 343, height: 80 };
		const below = placed({ viewport: phone, box: tall, target: upper });
		expect(below).toEqual({ x: MARGIN, y: phone.height - MARGIN - 439, where: 'dock-bottom', maxHeight: 439 });
		expect(overlaps({ x: below.x, y: below.y, width: tall.width, height: below.maxHeight! }, upper)).toBe(false);
	});

	test('takes the side of the target with more room', () => {
		// A tall target a little above the middle: more room below it than above.
		const target = { x: 16, y: 150, width: 343, height: 300 };
		expect(placed({ viewport: phone, box, target }).where).toBe('dock-bottom');
		expect(placed({ viewport: phone, box, target: { ...target, y: 250 } }).where).toBe('dock-top');
	});

	test('is never given less than its heading, a few lines and its buttons need, nor more than the window has', () => {
		// The target fills the window but for a strip: no room worth the name on either side.
		const huge = { x: 16, y: 60, width: 343, height: 560 };
		expect(placed({ viewport: phone, box, target: huge }).maxHeight).toBe(DOCKED_MIN);

		// In a window which is very low the window is the limit.
		const low = { width: 375, height: 150 };
		const at = placed({ viewport: low, box, target: { x: 16, y: 20, width: 343, height: 40 } });
		expect(at.maxHeight).toBe(low.height - 2 * MARGIN);
		expect(at.y).toBe(MARGIN);
	});

	test('starts just under the width at which a window counts as narrow', () => {
		const target = { x: 100, y: 100, width: 200, height: 40 };
		const small = { width: 300, height: 120 };

		expect(placed({ viewport: { width: NARROW - 1, height: 800 }, box: small, target }).where).toBe('dock-bottom');
		expect(placed({ viewport: { width: NARROW, height: 800 }, box: small, target }).where).toBe('bottom');
	});
});
