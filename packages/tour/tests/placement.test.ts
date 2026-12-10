import { describe, expect, test } from 'vitest';
import { DOCKED_MIN, GAP, MARGIN, NARROW, PADDING, cutOut, holePath, intersect, mix, place, visiblePart } from '../src/placement';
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

describe('the cut-out', () => {
	test('is a little larger than its target on every side', () => {
		expect(cutOut(MIDDLE, [], WINDOW)).toEqual({
			x: MIDDLE.x - PADDING,
			y: MIDDLE.y - PADDING,
			width: MIDDLE.width + 2 * PADDING,
			height: MIDDLE.height + 2 * PADDING,
		});
	});

	test('ends where the window ends', () => {
		const atEdge = { x: 0, y: 880, width: 300, height: 60 };
		expect(cutOut(atEdge, [], WINDOW)).toEqual({ x: 0, y: 880 - PADDING, width: 300 + PADDING, height: 20 + PADDING });
	});

	test('ends where a scrolling part of the page cuts the target off', () => {
		const scroller = { x: 280, y: 60, width: 800, height: 840 };
		const half = { x: 300, y: 20, width: 400, height: 100 };

		expect(cutOut(half, [scroller], WINDOW)).toEqual({ x: 300 - PADDING, y: 60, width: 400 + 2 * PADDING, height: 60 + PADDING });
	});

	test('is cut by every part which clips the target', () => {
		const outer = { x: 0, y: 100, width: 1440, height: 800 };
		const inner = { x: 400, y: 0, width: 300, height: 900 };

		expect(cutOut({ x: 350, y: 50, width: 400, height: 100 }, [inner, outer], WINDOW)).toEqual({ x: 400, y: 100, width: 300, height: 50 + PADDING });
	});

	test('is none when the target is scrolled out of sight', () => {
		const scroller = { x: 280, y: 60, width: 800, height: 840 };

		expect(cutOut({ x: 300, y: -200, width: 400, height: 100 }, [scroller], WINDOW)).toBeNull();
		// Not even where only the room around the target would still show.
		expect(cutOut({ x: 300, y: -43, width: 400, height: 100 }, [scroller], WINDOW)).toBeNull();
		expect(cutOut({ x: 300, y: 2000, width: 400, height: 100 }, [], WINDOW)).toBeNull();
	});

	test('what can be seen of a target is the target cut by the same parts', () => {
		expect(visiblePart(MIDDLE, [], WINDOW)).toEqual(MIDDLE);
		expect(visiblePart({ x: -10, y: -10, width: 50, height: 50 }, [], WINDOW)).toEqual({ x: 0, y: 0, width: 40, height: 40 });
		expect(visiblePart(MIDDLE, [{ x: 0, y: 0, width: 100, height: 100 }], WINDOW)).toBeNull();
	});
});

describe('the outline of the dimming', () => {
	test('is the whole window when there is no cut-out', () => {
		expect(holePath(WINDOW, null, 6)).toBe('M0 0H1440V900H0Z');
		expect(holePath(WINDOW, { x: 10, y: 10, width: 0, height: 50 }, 6)).toBe('M0 0H1440V900H0Z');
	});

	test('is the window and the cut-out with rounded corners', () => {
		expect(holePath(WINDOW, { x: 100, y: 200, width: 300, height: 80 }, 6)).toBe(
			'M0 0H1440V900H0Z' + 'M106 200H394A6 6 0 0 1 400 206V274A6 6 0 0 1 394 280H106A6 6 0 0 1 100 274V206A6 6 0 0 1 106 200Z',
		);
	});

	test('has square corners without a radius', () => {
		expect(holePath(WINDOW, { x: 100, y: 200, width: 300, height: 80 }, 0)).toBe('M0 0H1440V900H0Z' + 'M100 200H400V280H100V200Z');
	});

	test('never rounds more than half of the shorter side', () => {
		expect(holePath(WINDOW, { x: 0, y: 0, width: 100, height: 10 }, 50)).toContain('A5 5 0 0 1');
	});

	test('holds nothing a style could trip over, whatever the numbers are', () => {
		const path = holePath({ width: 1280.5, height: 719.999 }, { x: 10.123456, y: 20.5, width: 99.99999, height: 33.333333 }, 6.6666);
		expect(path).toMatch(/^[MHVAZ0-9. -]+$/);
		expect(path).not.toMatch(/\d\.\d{3}/);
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
