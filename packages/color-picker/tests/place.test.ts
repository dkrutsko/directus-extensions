import { describe, expect, test } from 'vitest';
import { DEFAULT_PLACEMENT, GAP, holePath, isPlacement, MARGIN, place, PLACEMENTS, type Placement, type Rect } from '../src/place';

const viewport = { width: 1600, height: 900 };
const box = { width: 400, height: 300 };

/** A field in the middle of the window, with room for the box on every side. */
const field: Rect = { x: 600, y: 420, width: 300, height: 60 };

const at = (anchor: Rect | null, placement: Placement, direction: 'ltr' | 'rtl' = 'ltr', size = box, view = viewport) =>
	place({ anchor, box: size, viewport: view, placement, direction });

describe('the placements', () => {
	test('are six, and automatic is the default', () => {
		expect(PLACEMENTS).toEqual(['auto', 'top', 'bottom', 'start', 'end', 'center']);
		expect(DEFAULT_PLACEMENT).toBe('auto');

		for (const value of PLACEMENTS) expect(isPlacement(value)).toBe(true);
		for (const value of ['', 'Auto', 'left', 'right', 'middle', null, undefined, 1, {}, ['top']]) expect(isPlacement(value)).toBe(false);
	});
});

describe('place', () => {
	test('puts the dialog on the wanted side of the field, a gap away', () => {
		expect(at(field, 'bottom')).toEqual({ x: 600, y: 480 + GAP, side: 'bottom' });
		expect(at(field, 'top')).toEqual({ x: 600, y: 420 - GAP - 300, side: 'top' });
		expect(at(field, 'end')).toEqual({ x: 900 + GAP, y: 420, side: 'right' });
		expect(at(field, 'start')).toEqual({ x: 600 - GAP - 400, y: 420, side: 'left' });
	});

	test('wants below for automatic', () => {
		expect(at(field, 'auto')).toEqual({ x: 600, y: 480 + GAP, side: 'bottom' });
	});

	test('leaves the middle of the window to the app', () => {
		expect(at(field, 'center')).toBeNull();
		expect(at(null, 'auto')).toBeNull();
	});

	test('follows the text direction: start and end change sides, and the dialog ends where the field ends', () => {
		expect(at(field, 'end', 'rtl')).toEqual({ x: 600 - GAP - 400, y: 420, side: 'left' });
		expect(at(field, 'start', 'rtl')).toEqual({ x: 900 + GAP, y: 420, side: 'right' });
		expect(at(field, 'bottom', 'rtl')).toEqual({ x: 900 - 400, y: 480 + GAP, side: 'bottom' });
		expect(at(field, 'top', 'rtl')).toEqual({ x: 900 - 400, y: 420 - GAP - 300, side: 'top' });
	});

	test('takes the opposite side when the wanted one has no room', () => {
		const high: Rect = { ...field, y: 100 };
		const low: Rect = { ...field, y: 800 };
		const near: Rect = { ...field, x: 100 };
		const far: Rect = { ...field, x: 1250 };

		expect(at(high, 'top')?.side).toBe('bottom');
		expect(at(low, 'bottom')?.side).toBe('top');
		expect(at(near, 'start')?.side).toBe('right');
		expect(at(far, 'end')?.side).toBe('left');
	});

	test('takes one of the other two sides when neither the wanted side nor the opposite has room', () => {
		// As high as the window: no room above or below, but beside.
		const tall: Rect = { x: 600, y: 20, width: 300, height: 860 };
		expect(at(tall, 'top')).toEqual({ x: 900 + GAP, y: 20, side: 'right' });
		expect(at(tall, 'top', 'rtl')?.side).toBe('left');

		// As wide as the window: no room beside, but below, which comes before above.
		const wide: Rect = { x: 20, y: 420, width: 1560, height: 60 };
		expect(at(wide, 'start')?.side).toBe('bottom');
		expect(at(wide, 'end')?.side).toBe('bottom');
	});

	test('takes above for automatic when below has no room, however much room there is beside', () => {
		const low: Rect = { ...field, y: 700 };
		expect(at(low, 'auto')).toEqual({ x: 600, y: 700 - GAP - 300, side: 'top' });
		expect(at(low, 'auto', 'ltr', box, { width: 4000, height: 900 })?.side).toBe('top');
	});

	test('takes the side beside the field with more room for automatic when neither below nor above has any', () => {
		const tall: Rect = { x: 500, y: 20, width: 300, height: 860 };
		expect(at(tall, 'auto')?.side).toBe('right');
		expect(at({ ...tall, x: 800 }, 'auto')?.side).toBe('left');
		expect(at({ ...tall, x: 800 }, 'auto', 'rtl')?.side).toBe('left');

		// Only one of the two has room at all.
		expect(at({ ...tall, x: 1200 }, 'auto')?.side).toBe('left');
		expect(at({ ...tall, x: 100 }, 'auto')?.side).toBe('right');
	});

	test('is in the middle when no side has room', () => {
		const small = { width: 700, height: 500 };

		for (const placement of ['auto', 'top', 'bottom', 'start', 'end'] as const)
			expect(at(field, placement, 'ltr', { width: 1200, height: 700 })).toBeNull();
		for (const placement of ['auto', 'top', 'bottom', 'start', 'end'] as const)
			expect(at({ x: 20, y: 200, width: 300, height: 60 }, placement, 'ltr', box, small)).toBeNull();
	});

	test('needs exactly the dialog, the gap and the margin', () => {
		const need = 300 + GAP + MARGIN;
		const below = (room: number): Rect => ({ ...field, y: 900 - room - 60 });

		expect(at(below(need), 'bottom')?.side).toBe('bottom');
		expect(at(below(need - 1), 'bottom')?.side).toBe('top');
	});

	test('moves the dialog into the window along the side, a margin from the edge', () => {
		expect(at({ ...field, x: 1400, width: 150 }, 'bottom')).toEqual({ x: 1600 - 400 - MARGIN, y: 480 + GAP, side: 'bottom' });
		expect(at({ ...field, x: -100, width: 300 }, 'bottom')).toEqual({ x: MARGIN, y: 480 + GAP, side: 'bottom' });
		expect(at({ ...field, x: 1000, y: 800 }, 'start')).toEqual({ x: 1000 - GAP - 400, y: 900 - 300 - MARGIN, side: 'left' });
		expect(at({ ...field, x: 1000, y: -20 }, 'start')).toEqual({ x: 1000 - GAP - 400, y: MARGIN, side: 'left' });
	});

	test('does not take a side along which the dialog is larger than the window', () => {
		// Room below by height, but the dialog is wider than the window with its margins.
		expect(at({ x: 20, y: 20, width: 200, height: 40 }, 'bottom', 'ltr', { width: 380, height: 300 }, { width: 400, height: 900 })).toBeNull();
	});

	test('is in the middle for a field which is out of sight', () => {
		expect(at({ ...field, y: -200 }, 'auto')).toBeNull();
		expect(at({ ...field, y: 900 }, 'auto')).toBeNull();
		expect(at({ ...field, x: -300 }, 'auto')).toBeNull();
		expect(at({ ...field, x: 1600 }, 'auto')).toBeNull();
	});

	test('is in the middle for what was not measured', () => {
		expect(at({ ...field, width: 0 }, 'auto')).toBeNull();
		expect(at({ ...field, height: 0 }, 'auto')).toBeNull();
		expect(at(field, 'auto', 'ltr', { width: 0, height: 0 })).toBeNull();
		expect(at({ ...field, x: Number.NaN }, 'auto')).toBeNull();
		expect(at(field, 'auto', 'ltr', box, { width: Number.NaN, height: 900 })).toBeNull();
	});

	test('gives whole pixels', () => {
		expect(at({ x: 600.4, y: 420.6, width: 300.2, height: 60.3 }, 'bottom')).toEqual({ x: 600, y: Math.round(420.6 + 60.3 + GAP), side: 'bottom' });
	});
});

describe('holePath', () => {
	const view = { width: 800, height: 600 };

	test('is the window, and inside it the field with round corners', () => {
		expect(holePath(view, { x: 100, y: 50, width: 200, height: 40 }, 6)).toBe(
			'M0 0H800V600H0Z' + 'M106 50H294A6 6 0 0 1 300 56V84A6 6 0 0 1 294 90H106A6 6 0 0 1 100 84V56A6 6 0 0 1 106 50Z',
		);
	});

	test('has square corners without a radius', () => {
		expect(holePath(view, { x: 100, y: 50, width: 200, height: 40 }, 0)).toBe('M0 0H800V600H0Z' + 'M100 50H300V90H100V50Z');
		expect(holePath(view, { x: 100, y: 50, width: 200, height: 40 }, Number.NaN)).toBe('M0 0H800V600H0Z' + 'M100 50H300V90H100V50Z');
	});

	test('rounds no corner by more than half of the shorter side', () => {
		expect(holePath(view, { x: 0, y: 0, width: 100, height: 20 }, 50)).toContain('A10 10 0 0 1');
	});

	test('is the whole window for a field without a size, or one which was not measured', () => {
		expect(holePath(view, { x: 10, y: 10, width: 0, height: 40 }, 6)).toBe('M0 0H800V600H0Z');
		expect(holePath(view, { x: Number.NaN, y: 10, width: 10, height: 40 }, 6)).toBe('M0 0H800V600H0Z');
	});

	test('writes no more than two decimals', () => {
		expect(holePath({ width: 800.4, height: 600 }, { x: 10.123456, y: 20, width: 100, height: 40 }, 0)).toBe(
			'M0 0H800.4V600H0Z' + 'M10.12 20H110.12V60H10.12V20Z',
		);
	});
});
