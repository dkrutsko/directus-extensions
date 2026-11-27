import { describe, expect, it } from 'vitest';
import { SHAPES, columnsThatFit, frame, marks, neighbour, outline } from '../src/layout';
import type { Grid } from '../src/layout';

const grid = (over: Partial<Grid> = {}): Grid => ({ shape: 'square', staggered: false, size: 20, gap: 2, ...over });

describe('frame', () => {
	it('lays squares in rows, from left to right and from the top down', () => {
		const drawn = frame(grid(), 3, 5);

		expect(drawn.places.map(({ x, y }) => [x, y])).toEqual([
			[10, 10],
			[32, 10],
			[54, 10],
			[10, 32],
			[32, 32],
		]);
		expect(drawn).toMatchObject({ width: 64, height: 42, columns: 3, rows: 2 });
	});

	it('shifts every second row of staggered squares by half a step', () => {
		const drawn = frame(grid({ staggered: true }), 2, 4);

		expect(drawn.places.map(({ x }) => x)).toEqual([10, 32, 21, 43]);
		expect(drawn.width).toBe(53);
	});

	it('packs staggered circles and hexagons with rows closer than their columns', () => {
		const step = (22 * Math.sqrt(3)) / 2;

		for (const shape of ['circle', 'hexagon'] as const) {
			const drawn = frame(grid({ shape, staggered: true }), 2, 4);
			const [first, , third] = drawn.places;

			expect(third!.y - first!.y).toBeCloseTo(step, 1);
			expect(third!.x - first!.x).toBe(11);
		}
	});

	it('staggers hexagons and diamonds whether they are asked to or not', () => {
		for (const shape of ['hexagon', 'diamond'] as const) {
			const drawn = frame(grid({ shape }), 2, 4);
			expect(drawn.places[2]!.x).toBeGreaterThan(drawn.places[0]!.x);
		}
	});

	it('keeps circles in columns unless they are staggered', () => {
		const drawn = frame(grid({ shape: 'circle' }), 2, 4);
		expect(drawn.places[2]!.x).toBe(drawn.places[0]!.x);
		expect(drawn.places[2]!.y - drawn.places[0]!.y).toBe(22);
	});

	it('turns every second triangle over, and starts each row with the other kind', () => {
		const drawn = frame(grid({ shape: 'triangle' }), 3, 6);
		expect(drawn.places.map(({ flipped }) => flipped)).toEqual([false, true, false, true, false, true]);
	});

	it('keeps the gap between a triangle and the one beside it', () => {
		const size = 30;
		const gap = 3;
		const [up, down] = frame(grid({ shape: 'triangle', size, gap }), 2, 2).places;

		// The right edge of the first runs parallel to the left edge of the second; the distance between the two
		// lines is the gap. Both lean by 60 degrees, so it is the horizontal distance times sin 60.
		const side = size + gap * Math.sqrt(3);
		const across = down!.x - up!.x;
		expect(across).toBeCloseTo(side / 2, 1);

		const height = (size * Math.sqrt(3)) / 2;
		const upEdgeAtCentre = up!.x + size / 2 - (size / 2) * (((2 * height) / 3 - height / 3) / height);
		expect(upEdgeAtCentre).toBeLessThan(down!.x);
	});

	it('draws nothing for no cells, and one row for a column count below one', () => {
		expect(frame(grid(), 4, 0)).toMatchObject({ width: 0, height: 0, rows: 0, places: [] });
		expect(frame(grid(), 0, 3)).toMatchObject({ columns: 1, rows: 3 });
	});

	it('starts every shape at the top left corner of the drawing', () => {
		for (const shape of SHAPES) {
			const drawn = frame(grid({ shape }), 4, 12);
			expect(Math.min(...drawn.places.map(({ x }) => x)), shape).toBe(10);
			expect(drawn.width, shape).toBeGreaterThan(0);
			expect(drawn.height, shape).toBeGreaterThan(0);
		}
	});
});

describe('columnsThatFit', () => {
	it('counts the cells of a row which fit the width', () => {
		expect(columnsThatFit(grid(), 64)).toBe(3);
		expect(columnsThatFit(grid(), 63)).toBe(2);
	});

	it('leaves room for the shifted row', () => {
		expect(columnsThatFit(grid({ staggered: true }), 64)).toBe(2);
		expect(columnsThatFit(grid({ staggered: true }), 75)).toBe(3);
	});

	it('is at least one, whatever the width', () => {
		expect(columnsThatFit(grid(), 0)).toBe(1);
		expect(columnsThatFit(grid(), -5)).toBe(1);
		expect(columnsThatFit(grid(), Number.NaN)).toBe(1);
	});

	it('gives a row which is as wide as the drawing says', () => {
		for (const shape of SHAPES) {
			for (const available of [100, 333, 720]) {
				const columns = columnsThatFit(grid({ shape, staggered: true }), available);
				expect(frame(grid({ shape, staggered: true }), columns, columns * 3).width, `${shape} in ${available}`).toBeLessThanOrEqual(available);
				expect(frame(grid({ shape, staggered: true }), columns + 1, (columns + 1) * 3).width, `${shape} in ${available}`).toBeGreaterThan(available);
			}
		}
	});
});

describe('outline', () => {
	it('is a closed path for every shape', () => {
		for (const shape of SHAPES) {
			const d = outline(shape, 20);
			expect(d.startsWith('M'), shape).toBe(true);
			expect(d.endsWith('Z'), shape).toBe(true);
			expect(d, shape).not.toContain('NaN');
		}
	});

	it('is a square of the size around the centre', () => {
		expect(outline('square', 20)).toBe('M-10 -10L10 -10L10 10L-10 10Z');
	});

	it('points a triangle up, and down when it is flipped', () => {
		expect(outline('triangle', 30).startsWith('M0 -17.32')).toBe(true);
		expect(outline('triangle', 30, true).startsWith('M0 17.32')).toBe(true);
	});

	it('gives a hexagon a corner at the top and the size between its flat sides', () => {
		const d = outline('hexagon', 20);
		expect(d.startsWith('M0 -11.55')).toBe(true);
		expect(d).toContain('L10 -5.77');
	});
});

describe('marks', () => {
	it('scales with the cell', () => {
		const small = marks('square', 10);
		const large = marks('square', 40);

		expect(large.dot).toBe(small.dot * 4);
		expect(large.stripeWidth).toBeCloseTo(small.stripeWidth * 4, 1);
	});

	it('keeps the dot inside a triangle and a diamond', () => {
		expect(marks('triangle', 30).dot).toBeLessThan(30 / (2 * Math.sqrt(3)));
		expect(marks('diamond', 30).dot).toBeLessThan(30 / (2 * Math.SQRT2));
	});

	it('splits a triangle down its middle and the others from corner to corner', () => {
		expect(marks('triangle', 20).split).toBe('M0 -20H20V20H0Z');
		expect(marks('square', 20).split).toBe('M20 -20V20H-20Z');
	});

	it('never draws the line of a hollow cell thinner than a pixel', () => {
		expect(marks('square', 6).rim).toBe(1);
	});
});

describe('neighbour', () => {
	it('moves along the order of the cells and by a row', () => {
		expect(neighbour(4, 'ArrowLeft', 4, 12)).toBe(3);
		expect(neighbour(3, 'ArrowRight', 4, 12)).toBe(4);
		expect(neighbour(5, 'ArrowUp', 4, 12)).toBe(1);
		expect(neighbour(5, 'ArrowDown', 4, 12)).toBe(9);
		expect(neighbour(5, 'Home', 4, 12)).toBe(0);
		expect(neighbour(5, 'End', 4, 12)).toBe(11);
	});

	it('stays where there is no cell that way', () => {
		expect(neighbour(0, 'ArrowLeft', 4, 10)).toBe(0);
		expect(neighbour(9, 'ArrowRight', 4, 10)).toBe(9);
		expect(neighbour(2, 'ArrowUp', 4, 10)).toBe(2);
		expect(neighbour(7, 'ArrowDown', 4, 10)).toBe(7);
		expect(neighbour(5, 'Enter', 4, 10)).toBe(5);
	});
});
