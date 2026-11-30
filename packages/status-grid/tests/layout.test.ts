import { describe, expect, test } from 'vitest';
import {
	ANGLES,
	CHECKS,
	DEFAULT_ANGLE,
	MAX_CHOICES,
	SHAPES,
	aligned,
	checker,
	columnsThatFit,
	frame,
	marks,
	neighbour,
	outline,
	stripesOf,
	wheel,
} from '../src/layout';
import type { Shape, Tiling } from '../src/layout';

const tiling = (over: Partial<Tiling> = {}): Tiling => ({ shape: 'square', staggered: false, size: 20, gap: 2, ...over });

describe('frame, mirrored', () => {
	test('the rows run from the right: the same drawing in a mirror, cell for cell', () => {
		const shapes: Shape[] = ['square', 'rounded', 'circle', 'hexagon', 'flat-hexagon', 'triangle', 'diamond'];

		for (const shape of shapes) {
			for (const staggered of [false, true]) {
				const plain = frame(tiling({ shape, staggered }), 4, 11);
				const mirrored = frame(tiling({ shape, staggered }), 4, 11, true);
				const where = `${shape}${staggered ? ', staggered' : ''}`;

				expect(mirrored.width, where).toBe(plain.width);
				expect(mirrored.height, where).toBe(plain.height);

				mirrored.places.forEach((place, index) => {
					const other = plain.places[index]!;

					expect(place.x, `${where}, cell ${index}`).toBeCloseTo(plain.width - other.x, 1);
					expect(place.y, `${where}, cell ${index}`).toBe(other.y);
					// A cell is not turned: a triangle which points down still does.
					expect(place.flipped, `${where}, cell ${index}`).toBe(other.flipped);
				});
			}
		}
	});

	test('the first cell touches the right edge, and the second stands to its left', () => {
		const { width, places } = frame(tiling(), 3, 5, true);

		// Three cells of 20 with gaps of 2: the first is in the last ten pixels of 64.
		expect(width).toBe(64);
		expect(places.map((place) => place.x)).toEqual([54, 32, 10, 54, 32]);
	});
});

describe('frame', () => {
	test('lays squares in rows, from left to right and from the top down', () => {
		const drawn = frame(tiling(), 3, 5);

		expect(drawn.places.map(({ x, y }) => [x, y])).toEqual([
			[10, 10],
			[32, 10],
			[54, 10],
			[10, 32],
			[32, 32],
		]);
		expect(drawn).toMatchObject({ width: 64, height: 42, columns: 3, rows: 2 });
	});

	test('shifts every second row of staggered squares by half a step', () => {
		const drawn = frame(tiling({ staggered: true }), 2, 4);

		expect(drawn.places.map(({ x }) => x)).toEqual([10, 32, 21, 43]);
		expect(drawn.width).toBe(53);
	});

	test('packs staggered circles and hexagons with rows closer than their columns', () => {
		const step = (22 * Math.sqrt(3)) / 2;

		for (const shape of ['circle', 'hexagon'] as const) {
			const drawn = frame(tiling({ shape, staggered: true }), 2, 4);
			const [first, , third] = drawn.places;

			expect(third!.y - first!.y).toBeCloseTo(step, 1);
			expect(third!.x - first!.x).toBe(11);
		}
	});

	test('staggers hexagons and diamonds whether they are asked to or not', () => {
		for (const shape of ['hexagon', 'diamond'] as const) {
			const drawn = frame(tiling({ shape }), 2, 4);
			expect(drawn.places[2]!.x).toBeGreaterThan(drawn.places[0]!.x);
		}
	});

	test('keeps circles in columns unless they are staggered', () => {
		const drawn = frame(tiling({ shape: 'circle' }), 2, 4);
		expect(drawn.places[2]!.x).toBe(drawn.places[0]!.x);
		expect(drawn.places[2]!.y - drawn.places[0]!.y).toBe(22);
	});

	test('turns every second triangle over, and starts each row with the other kind', () => {
		const drawn = frame(tiling({ shape: 'triangle' }), 3, 6);
		expect(drawn.places.map(({ flipped }) => flipped)).toEqual([false, true, false, true, false, true]);
	});

	test('keeps the gap between a triangle and the one beside it', () => {
		const size = 30;
		const gap = 3;
		const [up, down] = frame(tiling({ shape: 'triangle', size, gap }), 2, 2).places;

		// The right edge of the first runs parallel to the left edge of the second; the distance between the two
		// lines is the gap. Both lean by 60 degrees, so it is the horizontal distance times sin 60.
		const side = size + gap * Math.sqrt(3);
		const across = down!.x - up!.x;
		expect(across).toBeCloseTo(side / 2, 1);

		const height = (size * Math.sqrt(3)) / 2;
		const upEdgeAtCentre = up!.x + size / 2 - (size / 2) * (((2 * height) / 3 - height / 3) / height);
		expect(upEdgeAtCentre).toBeLessThan(down!.x);
	});

	test('draws nothing for no cells, and one row for a column count below one', () => {
		expect(frame(tiling(), 4, 0)).toMatchObject({ width: 0, height: 0, rows: 0, places: [] });
		expect(frame(tiling(), 0, 3)).toMatchObject({ columns: 1, rows: 3 });
	});

	test('packs flat hexagons with columns closer than their rows, every second column half a row lower', () => {
		// From one flat side to the one across a hexagon of 20 is 17.32; with the gap of 2 the rows are 19.32 apart.
		const across = (20 * Math.sqrt(3)) / 2 + 2;
		const drawn = frame(tiling({ shape: 'flat-hexagon' }), 3, 6);
		const [first, second, third, fourth] = drawn.places;

		expect(second!.x - first!.x).toBeCloseTo((across * Math.sqrt(3)) / 2, 1);
		expect(second!.y - first!.y).toBeCloseTo(across / 2, 1);
		expect(third!.y).toBe(first!.y);
		expect(fourth!.x).toBe(first!.x);
		expect(fourth!.y - first!.y).toBeCloseTo(across, 1);

		// Any two neighbours are as far apart as the two flat sides and the gap.
		expect(Math.hypot(second!.x - first!.x, second!.y - first!.y)).toBeCloseTo(across, 1);
		expect(Math.hypot(third!.x - second!.x, third!.y - second!.y)).toBeCloseTo(across, 1);

		// The drawing holds the lower column: two rows and half a row.
		expect(drawn.width).toBeCloseTo(20 + across * Math.sqrt(3), 1);
		expect(drawn.height).toBeCloseTo(across * 2.5 - 2, 1);
		expect(first!.y).toBeCloseTo((20 * Math.sqrt(3)) / 4, 1);
	});

	test('starts every shape at the top left corner of the drawing', () => {
		for (const shape of SHAPES) {
			const drawn = frame(tiling({ shape }), 4, 12);
			expect(Math.min(...drawn.places.map(({ x }) => x)), shape).toBe(10);
			expect(drawn.width, shape).toBeGreaterThan(0);
			expect(drawn.height, shape).toBeGreaterThan(0);
		}
	});
});

describe('columnsThatFit', () => {
	test('counts the cells of a row which fit the width', () => {
		expect(columnsThatFit(tiling(), 64)).toBe(3);
		expect(columnsThatFit(tiling(), 63)).toBe(2);
	});

	test('leaves room for the shifted row', () => {
		expect(columnsThatFit(tiling({ staggered: true }), 64)).toBe(2);
		expect(columnsThatFit(tiling({ staggered: true }), 75)).toBe(3);
	});

	test('is at least one, whatever the width', () => {
		expect(columnsThatFit(tiling(), 0)).toBe(1);
		expect(columnsThatFit(tiling(), -5)).toBe(1);
		expect(columnsThatFit(tiling(), Number.NaN)).toBe(1);
	});

	test('gives a row which is as wide as the drawing says', () => {
		for (const shape of SHAPES) {
			for (const available of [100, 333, 720]) {
				const columns = columnsThatFit(tiling({ shape, staggered: true }), available);
				expect(frame(tiling({ shape, staggered: true }), columns, columns * 3).width, `${shape} in ${available}`).toBeLessThanOrEqual(available);
				expect(frame(tiling({ shape, staggered: true }), columns + 1, (columns + 1) * 3).width, `${shape} in ${available}`).toBeGreaterThan(available);
			}
		}
	});
});

describe('outline', () => {
	test('is a closed path for every shape', () => {
		for (const shape of SHAPES) {
			const d = outline(shape, 20);
			expect(d.startsWith('M'), shape).toBe(true);
			expect(d.endsWith('Z'), shape).toBe(true);
			expect(d, shape).not.toContain('NaN');
		}
	});

	test('is a square of the size around the centre', () => {
		expect(outline('square', 20)).toBe('M-10 -10L10 -10L10 10L-10 10Z');
	});

	test('points a triangle up, and down when it is flipped', () => {
		expect(outline('triangle', 30).startsWith('M0 -17.32')).toBe(true);
		expect(outline('triangle', 30, true).startsWith('M0 17.32')).toBe(true);
	});

	test('gives a hexagon a corner at the top and the size between its flat sides', () => {
		const d = outline('hexagon', 20);
		expect(d.startsWith('M0 -11.55')).toBe(true);
		expect(d).toContain('L10 -5.77');
	});

	test('gives a flat hexagon a flat side at the top and the size between two corners', () => {
		const d = outline('flat-hexagon', 20);
		expect(d.startsWith('M10 0')).toBe(true);
		expect(d).toContain('L5 8.66');
		expect(d).toContain('L-10 0');
	});
});

describe('marks', () => {
	test('scales with the cell', () => {
		const small = marks('square', 10);
		const large = marks('square', 40);

		expect(large.dot).toBe(small.dot * 4);
		expect(large.stripeWidth).toBeCloseTo(small.stripeWidth * 4, 1);
	});

	test('keeps the dot inside a triangle and a diamond', () => {
		expect(marks('triangle', 30).dot).toBeLessThan(30 / (2 * Math.sqrt(3)));
		expect(marks('diamond', 30).dot).toBeLessThan(30 / (2 * Math.SQRT2));
	});

	// The slope of the first line of a path, as "rise over run" on the screen, where down is positive.
	const slope = (d: string) => {
		const [x1, y1, x2, y2] = d
			.match(/-?\d+(\.\d+)?/g)!
			.slice(0, 4)
			.map(Number) as [number, number, number, number];
		return (y2 - y1) / (x2 - x1);
	};

	test('splits a square and a circle from corner to corner', () => {
		for (const shape of ['square', 'rounded', 'circle'] as const) expect(slope(marks(shape, 20).split), shape).toBeCloseTo(-1, 2);
	});

	test('splits a hexagon through two of its corners, parallel to two of its sides', () => {
		const split = marks('hexagon', 20).split;

		// The corner to the upper right is 10 across and 5.77 up: the line through it and the centre.
		expect(slope(split)).toBeCloseTo(-5.77 / 10, 2);
		expect(split.startsWith('M-34.64 20L34.64 -20L')).toBe(true);
	});

	test('splits a triangle and a diamond down the middle, with the second colour to the right', () => {
		for (const shape of ['triangle', 'diamond'] as const) {
			expect(marks(shape, 20).split, shape).toBe('M0 40L0 -40L40 -40L40 40Z');
		}
	});

	test('gives the second colour of a split the half below the line', () => {
		expect(marks('square', 20).split).toBe('M-28.28 28.28L28.28 -28.28L56.57 0L0 56.57Z');
	});

	test('runs the stripes parallel to a side of the shape', () => {
		expect(slope(marks('hexagon', 20).stripes)).toBeCloseTo(-Math.tan(Math.PI / 6), 2);
		expect(slope(marks('flat-hexagon', 20).stripes)).toBeCloseTo(-Math.tan(Math.PI / 3), 2);
		expect(slope(marks('triangle', 20).stripes)).toBeCloseTo(-Math.tan(Math.PI / 3), 2);
		expect(slope(marks('triangle', 20, true).stripes)).toBeCloseTo(-Math.tan(Math.PI / 3), 2);
		expect(slope(marks('diamond', 20).stripes)).toBeCloseTo(-1, 2);
		expect(slope(marks('square', 20).stripes)).toBeCloseTo(-1, 2);
	});

	test('draws the same for a shape which has one way to point, whichever way it is asked for', () => {
		expect(marks('hexagon', 30, true)).toEqual(marks('hexagon', 30));
		expect(marks('square', 30, true, 45)).toEqual(marks('square', 30, false, 45));
	});

	test('never draws the line of a hollow cell thinner than a pixel', () => {
		expect(marks('square', 6).rim).toBe(1);
	});

	test('draws a fill without an angle at the angle of its shape', () => {
		for (const shape of SHAPES) {
			expect(marks(shape, 30, false, DEFAULT_ANGLE[shape].split).split, shape).toBe(marks(shape, 30).split);
			expect(marks(shape, 30, false, DEFAULT_ANGLE[shape].stripes).stripes, shape).toBe(marks(shape, 30).stripes);
		}
	});

	// The corners of the part a split fills, as numbers.
	const corners = (d: string) => {
		const numbers = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
		return [0, 2, 4, 6].map((at) => [numbers[at]!, numbers[at + 1]!] as const);
	};

	test('cuts a split at the angle it is given, as a protractor reads it', () => {
		// Flat, rising to the right, upright, rising to the left: on a screen a line which rises has a falling y.
		expect(slope(marks('square', 20, false, 0).split)).toBeCloseTo(0, 5);
		expect(slope(marks('square', 20, false, 45).split)).toBeCloseTo(-1, 2);
		expect(Math.abs(slope(marks('square', 20, false, 90).split))).toBeGreaterThan(1e6);
		expect(slope(marks('square', 20, false, 135).split)).toBeCloseTo(1, 2);
		expect(slope(marks('hexagon', 20, false, 150).split)).toBeCloseTo(Math.tan(Math.PI / 6), 2);
		expect(slope(marks('circle', 20, false, 135).split)).toBeCloseTo(1, 2);
		expect(slope(marks('flat-hexagon', 20, false, 120).split)).toBeCloseTo(Math.tan(Math.PI / 3), 2);
	});

	test('gives the second colour of a split the lower half, or the right one of a line which stands upright', () => {
		for (const shape of SHAPES) {
			// Every angle the shape has but the upright one.
			for (const angle of [...ANGLES[shape].along, ...ANGLES[shape].across].filter((one) => one !== 90)) {
				// The far corners of the part are well on its side of the line: the middle between them is below the centre.
				const [, , third, fourth] = corners(marks(shape, 20, false, angle).split);
				expect((third![1] + fourth![1]) / 2, `${shape} at ${angle}`).toBeGreaterThan(0);
			}

			const [, , third, fourth] = corners(marks(shape, 20, false, 90).split);
			expect((third![0] + fourth![0]) / 2, shape).toBeGreaterThan(0);
			expect((third![1] + fourth![1]) / 2, shape).toBeCloseTo(0, 5);
		}
	});

	test('draws an angle the shape has not at the nearest one it has', () => {
		// A square has flat, upright and the two from corner to corner.
		expect([0, 30, 45, 60, 90, 120, 135, 150].map((angle) => aligned('square', angle))).toEqual([0, 45, 45, 45, 90, 135, 135, 135]);
		expect([10, 80, 100, 170, 179].map((angle) => aligned('rounded', angle))).toEqual([0, 90, 90, 0, 0]);
		expect([0, 30, 45, 60, 90, 120, 135, 150].map((angle) => aligned('diamond', angle))).toEqual([0, 45, 45, 45, 90, 135, 135, 135]);

		// A circle has no sides, and takes the angles of a square.
		expect([0, 30, 45, 60, 77, 90, 120, 135, 150, 200].map((angle) => aligned('circle', angle))).toEqual([0, 45, 45, 45, 90, 90, 135, 135, 135, 0]);

		// A hexagon has flat, upright and the two of its sides which lean. A flat one has those of its own sides.
		expect([0, 30, 45, 60, 90, 120, 135, 150].map((angle) => aligned('hexagon', angle))).toEqual([0, 30, 30, 30, 90, 150, 150, 150]);
		expect([0, 30, 45, 60, 90, 120, 135, 150].map((angle) => aligned('flat-hexagon', angle))).toEqual([0, 60, 60, 60, 90, 120, 120, 120]);
		expect([10, 20, 70, 110, 160, 170].map((angle) => aligned('hexagon', angle))).toEqual([0, 30, 90, 90, 150, 0]);
		expect([20, 40, 80, 100, 140, 160].map((angle) => aligned('flat-hexagon', angle))).toEqual([0, 60, 90, 90, 120, 0]);

		// A triangle has every 30 degrees. Halfway between two, the one along a side wins, and of two along a side
		// the one which leans, so two angles which mirror each other left and right still do.
		expect([0, 30, 60, 90, 120, 150].map((angle) => aligned('triangle', angle))).toEqual([0, 30, 60, 90, 120, 150]);
		expect([45, 135, 15, 165].map((angle) => aligned('triangle', angle))).toEqual([60, 120, 0, 0]);
		expect([22.5, 67.5, 112.5, 157.5].map((angle) => aligned('square', angle))).toEqual([0, 90, 90, 0]);
		expect([22.5, 67.5, 112.5, 157.5].map((angle) => aligned('diamond', angle))).toEqual([45, 45, 135, 135]);

		// Every shape has the angle it draws without one, and no angle stays none.
		for (const shape of SHAPES) {
			expect(aligned(shape, DEFAULT_ANGLE[shape].split), shape).toBe(DEFAULT_ANGLE[shape].split);
			expect(aligned(shape, DEFAULT_ANGLE[shape].stripes), shape).toBe(DEFAULT_ANGLE[shape].stripes);
			expect(aligned(shape, null), shape).toBeNull();
		}

		// What is drawn is what the nearest angle draws.
		expect(marks('square', 30, false, 30)).toEqual(marks('square', 30, false, 45));
		expect(marks('hexagon', 30, false, 60)).toEqual(marks('hexagon', 30, false, 30));
		expect(marks('flat-hexagon', 30, false, 150)).toEqual(marks('flat-hexagon', 30, false, 120));
		expect(marks('circle', 30, false, 30)).toEqual(marks('circle', 30, false, 45));
		expect(marks('triangle', 30, true, 45)).toEqual(marks('triangle', 30, true, 60));
	});

	test('runs the stripes at the angle it is given', () => {
		expect(slope(marks('square', 20, false, 0).stripes)).toBeCloseTo(0, 5);
		expect(Math.abs(slope(marks('square', 20, false, 90).stripes))).toBeGreaterThan(1e6);
		expect(slope(marks('square', 20, false, 135).stripes)).toBeCloseTo(1, 2);
		expect(slope(marks('flat-hexagon', 20, false, 60).stripes)).toBeCloseTo(-Math.tan(Math.PI / 3), 2);
		expect(slope(marks('hexagon', 20, false, 150).stripes)).toBeCloseTo(Math.tan(Math.PI / 6), 2);
	});
});

describe('stripesOf', () => {
	// Every way the cells of a shape can stand.
	const KINDS: { shape: Shape; staggered: boolean }[] = [
		...SHAPES.map((shape) => ({ shape, staggered: false })),
		{ shape: 'square', staggered: true },
		{ shape: 'rounded', staggered: true },
		{ shape: 'circle', staggered: true },
	];
	const anglesOf = (shape: Shape) => [...ANGLES[shape].along, ...ANGLES[shape].across];

	// How far a number is from the nearest whole one.
	const off = (value: number) => Math.abs(value - Math.round(value));

	test('lays one pattern over cells which touch: the stripes of a cell go on in every other cell', () => {
		const alone: string[] = [];

		for (const { shape, staggered } of KINDS) {
			for (const angle of anglesOf(shape)) {
				const where = `${shape}${staggered ? ', staggered' : ''} at ${angle}`;
				const up = stripesOf(shape, 30, false, angle, staggered);
				const down = stripesOf(shape, 30, true, angle, staggered);

				if (!up.joined) {
					alone.push(where);
					continue;
				}

				expect(down.period, where).toBeCloseTo(up.period, 9);

				// Where the middle of a stripe of each cell lies in the drawing, across the stripes: all of them a whole
				// number of periods from that of the first cell. The places are rounded to a hundredth of a pixel. The
				// same holds where the rows run from the right, as in a page which is read from right to left.
				for (const mirrored of [false, true]) {
					const places = frame({ shape, size: 30, gap: 0, staggered }, 5, 20, mirrored).places;
					const at = places.map((place) => {
						const own = place.flipped ? down : up;
						return -place.x * own.dy + place.y * own.dx + own.first;
					});

					for (const one of at) expect(off((one - at[0]!) / up.period) * up.period, `${where}${mirrored ? ', mirrored' : ''}`).toBeLessThan(0.03);
				}
			}
		}

		// Only circles in a honeycomb have angles no period fits: their two diagonals.
		expect(alone.sort()).toEqual(['circle, staggered at 135', 'circle, staggered at 45']);
	});

	test('has the middle of a gap on every side the stripes run along, so every stripe of a cell is whole', () => {
		// How far the two sides are from the centre, across the stripes which run along them.
		const sides: [Shape, number[], number][] = [
			['square', [0, 90], 20],
			['rounded', [0, 90], 20],
			['hexagon', [30, 90, 150], 20],
			['flat-hexagon', [0, 60, 120], (40 * Math.sqrt(3)) / 4],
			['diamond', [45, 135], 40 / Math.SQRT2 / 2],
		];

		for (const [shape, angles, side] of sides) {
			for (const angle of angles) {
				const { first, period } = stripesOf(shape, 40, false, angle);
				const where = `${shape} at ${angle}`;

				// The middle of a gap is half a period from the middle of a stripe. So a cell begins and ends with half a
				// gap, and no stripe is nearer to a side than a quarter of a period, which is half of its own thickness.
				expect(off((-side - first) / period - 0.5), where).toBeLessThan(1e-6);
				expect(off((side - first) / period - 0.5), where).toBeLessThan(1e-6);
			}
		}

		// A triangle has one such side, a third of its height below its centre where it points up and above it where
		// it points down.
		const height = (42 * Math.sqrt(3)) / 2;
		for (const flipped of [false, true]) {
			const { first, period } = stripesOf('triangle', 42, flipped, 0);
			const side = flipped ? -height / 3 : height / 3;
			expect(off((side - first) / period - 0.5), String(flipped)).toBeLessThan(1e-6);
		}
	});

	test('lays the stripes of a cell out as their own mirror image', () => {
		// The middle of a stripe or the middle of a gap is at the centre: the stripes on one side of it are those on
		// the other. Every shape but the triangle, which has no such centre across the stripes along its sides.
		for (const { shape, staggered } of KINDS) {
			for (const angle of anglesOf(shape)) {
				const { first, period } = stripesOf(shape, 40, false, angle, staggered);
				const mirrors = shape !== 'triangle' || ANGLES.triangle.across.includes(angle);

				if (mirrors) expect(off((2 * first) / period), `${shape}${staggered ? ', staggered' : ''} at ${angle}`).toBeLessThan(1e-6);
			}
		}

		// Three stripes in a square which lies flat or stands upright, the middle one through the centre.
		expect(stripesOf('square', 60, false, 90).first).toBeCloseTo(0, 9);
		expect(stripesOf('square', 60, false, 90).period).toBeCloseTo(20, 9);

		// Four in a hexagon along its sides, two to each side of the centre.
		expect(Math.abs(stripesOf('hexagon', 40, false, 90).first)).toBeCloseTo(5, 9);
	});

	test('takes the period nearest to the one which suits the cell, of those which go into the steps of the grid', () => {
		// Squares of 40 step by 40: three periods where the stripes lie flat or stand upright, and two from corner
		// to corner, where the step across the stripes is 40 over the root of 2.
		expect(stripesOf('square', 40, false, 0).period).toBeCloseTo(40 / 3, 9);
		expect(stripesOf('square', 40, false, 90).period).toBeCloseTo(40 / 3, 9);
		expect(stripesOf('square', 40, false, 45).period).toBeCloseTo(40 / Math.SQRT2 / 2, 9);

		// Hexagons of 40: the step across stripes along a side is 20, which is two periods of 10. Flat stripes step
		// by the height of a row, which is three periods.
		expect(stripesOf('hexagon', 40, false, 30).period).toBeCloseTo(10, 9);
		expect(stripesOf('hexagon', 40, false, 90).period).toBeCloseTo(10, 9);
		expect(stripesOf('hexagon', 40, false, 0).period).toBeCloseTo((40 * Math.sqrt(3)) / 2 / 3, 9);

		// Bricks step by half a square from one row to the next, which stripes that stand upright have to fit.
		expect(stripesOf('square', 40, false, 90, true).period).toBeCloseTo(10, 9);
		expect(stripesOf('square', 40, false, 45, true).period).toBeCloseTo(40 / Math.SQRT2 / 2, 9);
	});

	test('gives a shape stripes of about one thickness at all its angles', () => {
		for (const shape of SHAPES) {
			const periods = anglesOf(shape).map((angle) => stripesOf(shape, 40, false, angle).period);
			expect(Math.max(...periods) / Math.min(...periods), shape).toBeLessThan(1.2);
		}

		// A square, where it shows most: a sixth of the side where they lie flat, and within a tenth of that from
		// corner to corner.
		expect(stripesOf('square', 36, false, 0).period / 2).toBeCloseTo(6, 9);
		expect(stripesOf('square', 36, false, 45).period / 2).toBeCloseTo(6.36, 2);
	});

	test('passes a stripe through the centre where the stripes run along no side', () => {
		const through: [Shape, number][] = [
			['square', 45],
			['square', 135],
			['hexagon', 0],
			['flat-hexagon', 90],
			['diamond', 0],
			['diamond', 90],
			['circle', 0],
			['circle', 45],
			['triangle', 90],
		];

		for (const [shape, angle] of through) expect(Math.abs(stripesOf(shape, 40, false, angle).first), `${shape} at ${angle}`).toBeLessThan(1e-6);
	});

	test('lays the stripes out for the cell alone where no period fits the grid', () => {
		const alone = stripesOf('circle', 30, false, 45, true);

		expect(alone.joined).toBe(false);
		expect(alone.period).toBeCloseTo(30 * 0.29, 9);
		expect(alone.first).toBeCloseTo(0, 9);
		expect(stripesOf('circle', 30, false, 45, false).joined).toBe(true);
	});

	test('is what the patterns draw: a stripe half a period thick, at the places it names', () => {
		for (const { shape, staggered } of KINDS) {
			for (const flipped of [false, true]) {
				const { first, period, dx, dy } = stripesOf(shape, 36, flipped, null, staggered);
				const drawn = marks(shape, 36, flipped, null, staggered);
				const middles = drawn.stripes
					.split('M')
					.filter(Boolean)
					.map((line) => line.match(/-?\d+(\.\d+)?/g)!.map(Number) as [number, number, number, number])
					.map(([x1, y1, x2, y2]) => (-(x1 + x2) / 2) * dy + ((y1 + y2) / 2) * dx);

				expect(drawn.stripeWidth, shape).toBeCloseTo(period / 2, 1);
				expect(
					middles.some((middle) => Math.abs(middle - first) < 0.02),
					shape,
				).toBe(true);
				expect(
					middles.some((middle) => Math.abs(middle - first - period) < 0.02),
					shape,
				).toBe(true);
			}
		}
	});
});

describe('marks of one colour', () => {
	const numbers = (d: string) => d.match(/-?\d+(\.\d+)?/g)!.map(Number);

	test('gives the first colour of a split the half the second one leaves', () => {
		// The same line, and the far corners on the other side of it: mirrored in the centre.
		for (const shape of SHAPES) {
			const both = marks(shape, 20);
			const second = numbers(both.split);
			const first = numbers(both.first.split);

			expect(first.slice(0, 4), shape).toEqual(second.slice(0, 4));
			expect(first[4]! + second[6]!, shape).toBeCloseTo(0, 1);
			expect(first[5]! + second[7]!, shape).toBeCloseTo(0, 1);
		}

		expect(marks('square', 20, false, 0).first.split).toBe('M-40 0L40 0L40 -40L-40 -40Z');
		expect(marks('square', 20, false, 90).first.split).toBe('M0 40L0 -40L-40 -40L-40 40Z');
	});

	test('has no other part for stripes: those of one colour are the stripes themselves', () => {
		// A square of 60 which lies flat has three stripes of 10, the middle one through the centre, and half a gap
		// at the top and at the bottom.
		const flat = marks('square', 60, false, 0);
		const heights = (d: string) =>
			d
				.split('M')
				.filter(Boolean)
				.map((line) => numbers(line)[1]!)
				.sort((one, other) => one - other);

		expect(flat.stripeWidth).toBe(10);
		expect(heights(flat.stripes).filter((y) => Math.abs(y) <= 30)).toEqual([-20, 0, 20]);
		expect(Object.keys(flat.first).sort()).toEqual(['checker', 'dot', 'split']);
	});

	test('gives the first colour of a checkerboard the fields the second one leaves', () => {
		const count = (d: string) => d.split('M').filter(Boolean).length;

		expect(count(marks('square', 30).first.checker) + count(marks('square', 30).checker)).toBe(16);
		expect(count(marks('square', 30).first.checker)).toBe(8);
		expect(count(marks('hexagon', 30).first.checker)).toBe(12);

		// Of the nine fields of a triangle, six point as the cell does. Those which point up are in the first colour.
		expect(count(marks('triangle', 30).first.checker)).toBe(6);
		expect(count(marks('triangle', 30, true).first.checker)).toBe(3);
		expect(checker('square', 30, false, 2, 'first')).toBe('M-15 -15L0 -15L0 0L-15 0ZM0 0L15 0L15 15L0 15Z');

		// No field is in both.
		for (const shape of SHAPES) {
			const second = new Set(marks(shape, 30).checker.split('M').filter(Boolean));
			for (const field of marks(shape, 30).first.checker.split('M').filter(Boolean)) expect(second.has(field), shape).toBe(false);
		}
	});

	test('leaves the dot out of the cell: the outline, and the circle of the dot within it', () => {
		const { first, dot } = marks('square', 40);

		expect(first.dot.startsWith(outline('square', 40))).toBe(true);
		expect(first.dot.endsWith(`M${-dot} 0A${dot} ${dot} 0 1 0 ${dot} 0A${dot} ${dot} 0 1 0 ${-dot} 0Z`)).toBe(true);
		expect(marks('triangle', 40, true).first.dot.startsWith(outline('triangle', 40, true))).toBe(true);
	});
});

describe('checker', () => {
	// How many fields a path draws, and how many corners each has.
	const fields = (d: string) =>
		d
			.split('M')
			.filter(Boolean)
			.map((field) => field.split('L').length);

	test('gives a square every second field of its rows and columns, and leaves the first one out', () => {
		expect(checker('square', 30, false, 2)).toBe('M0 -15L15 -15L15 0L0 0ZM-15 0L0 0L0 15L-15 15Z');
		expect(fields(checker('square', 30, false, 3))).toEqual([4, 4, 4, 4]);
		expect(fields(checker('circle', 30, false, 4))).toHaveLength(8);
	});

	test('turns the board of a diamond on its corner, the first field at the top', () => {
		// The fields to the right and to the left of the middle, each from the centre to a corner.
		expect(checker('diamond', 20, false, 2)).toBe('M5 -5L10 0L5 5L0 0ZM-5 -5L0 0L-5 5L-10 0Z');
	});

	test('cuts a hexagon into triangles along its sides, every second one in the second colour', () => {
		for (const shape of ['hexagon', 'flat-hexagon'] as const) {
			expect(fields(checker(shape, 30, false, 1)), shape).toEqual([3, 3, 3]);
			expect(fields(checker(shape, 30, false, 2)), shape).toHaveLength(12);
			expect(fields(checker(shape, 30, false, 3)), shape).toHaveLength(27);
		}
	});

	test('cuts a triangle into smaller ones, those which point down in the second colour', () => {
		// In a cell which points up, those are the ones which point the other way: one of four, three of nine.
		expect(fields(checker('triangle', 30, false, 2))).toEqual([3]);
		expect(fields(checker('triangle', 30, false, 3))).toEqual([3, 3, 3]);

		// In a cell which points down, they are the ones which point as the cell does: three of four, six of nine.
		expect(fields(checker('triangle', 30, true, 2))).toHaveLength(3);
		expect(fields(checker('triangle', 30, true, 3))).toHaveLength(6);
		expect(fields(checker('triangle', 30, true, 3, 'first'))).toHaveLength(3);
	});

	test('gives a square an even number of rows and columns, so the board of one cell goes on in the next', () => {
		for (const shape of ['square', 'rounded', 'circle', 'diamond'] as const) expect(CHECKS[shape] % 2, shape).toBe(0);

		// The first field of a row is in the first colour, and the last one in the second: across the side to the
		// next cell, the colours take turns.
		const second = checker('square', 40).split('M').filter(Boolean);
		expect(second.some((field) => field.startsWith('-20 -20L'))).toBe(false);
		expect(second.some((field) => field.startsWith('10 -20L20 -20L'))).toBe(true);
	});

	test('is what the patterns of a shape draw, with the fields the shape has along a side', () => {
		for (const shape of SHAPES) expect(marks(shape, 30).checker, shape).toBe(checker(shape, 30, false, CHECKS[shape]));
	});
});

describe('wheel', () => {
	const rings = (count: number) => {
		const counts: number[] = [];
		for (const spot of wheel(count, 20).spots) counts[spot.ring] = (counts[spot.ring] ?? 0) + 1;
		return counts;
	};

	test('puts two choices to the left and the right of the cell', () => {
		const [left, right] = wheel(2, 20).spots;

		expect(left!.x).toBeLessThan(0);
		expect(right!.x).toBe(-left!.x);
		expect(Math.abs(left!.y)).toBe(0);
		expect(Math.abs(right!.y)).toBe(0);
	});

	test('puts three in a triangle with its point up', () => {
		const [top, right, left] = wheel(3, 20).spots;

		expect(Math.abs(top!.x)).toBe(0);
		expect(top!.y).toBeLessThan(0);
		expect(right!.x).toBeGreaterThan(0);
		expect(left!.x).toBe(-right!.x);
		expect(left!.y).toBe(right!.y);
		expect(right!.y).toBeGreaterThan(0);
	});

	test('puts four in a square', () => {
		const spots = wheel(4, 20).spots;
		const far = Math.abs(spots[0]!.x);

		expect(spots.map(({ x, y }) => [Math.sign(x), Math.sign(y)])).toEqual([
			[-1, -1],
			[1, -1],
			[1, 1],
			[-1, 1],
		]);
		for (const { x, y } of spots) {
			expect(Math.abs(x)).toBeCloseTo(far, 1);
			expect(Math.abs(y)).toBeCloseTo(far, 1);
		}
	});

	test('keeps up to eight choices on one ring', () => {
		for (let count = 1; count <= 8; count++) expect(rings(count), String(count)).toEqual([count]);
	});

	test('spreads more over rings of the same number, the outer ones first where it does not divide', () => {
		expect(rings(9)).toEqual([4, 5]);
		expect(rings(13)).toEqual([6, 7]);
		expect(rings(16)).toEqual([8, 8]);
		expect(rings(17)).toEqual([5, 6, 6]);
		expect(rings(24)).toEqual([8, 8, 8]);
		expect(rings(25)).toEqual([6, 6, 6, 7]);
	});

	test('sets the choices of a ring between those of the ring inside it', () => {
		const spots = wheel(12, 20).spots;
		const angle = ({ x, y }: { x: number; y: number }) => Math.round((Math.atan2(y, x) * 180) / Math.PI);

		// Six and six: the inner ring has the top between two choices, the outer one has a choice at the top.
		expect(spots.slice(0, 6).map(angle)).toEqual([-120, -60, 0, 60, 120, 180]);
		expect(spots.slice(6).map(angle)).toEqual([-90, -30, 30, 90, 150, -150]);
	});

	test('leaves no ring with a lonely choice', () => {
		for (let count = 9; count <= MAX_CHOICES; count++) {
			const counts = rings(count);
			expect(Math.max(...counts) - Math.min(...counts), String(count)).toBeLessThanOrEqual(1);
			expect(
				counts.reduce((sum, here) => sum + here, 0),
				String(count),
			).toBe(count);
		}
	});

	test('keeps the choices apart from each other and from the button in the middle', () => {
		for (const size of [6, 20, 44, 96]) {
			for (const count of [2, 5, 8, 9, 20, MAX_CHOICES]) {
				const { item, spots, reach } = wheel(count, size);

				for (const [at, spot] of spots.entries()) {
					const fromCentre = Math.hypot(spot.x, spot.y);
					// Less the hundredth of a pixel which the places are rounded to.
					expect(fromCentre, `${count} of ${size}`).toBeGreaterThanOrEqual(item + 8 - 0.01);
					expect(fromCentre + item / 2, `${count} of ${size}`).toBeLessThan(reach);

					for (const other of spots.slice(at + 1)) {
						expect(Math.hypot(spot.x - other.x, spot.y - other.y), `${count} of ${size}`).toBeGreaterThanOrEqual(item);
					}
				}
			}
		}
	});

	// How far a cell of a shape reaches from its centre: to the farthest point of its outline. For the shapes with
	// corners that is read from the outline itself; a circle reaches its radius, and a rounded square the corner of
	// its curve, a quarter of the size in from each side.
	const farthest = (shape: (typeof SHAPES)[number], size: number) => {
		if (shape === 'circle') return size / 2;
		if (shape === 'rounded') return (size / 4) * Math.SQRT2 + size / 4;

		const numbers = outline(shape, size)
			.match(/-?\d+(\.\d+)?/g)!
			.map(Number);
		let far = 0;
		for (let at = 0; at < numbers.length; at += 2) far = Math.max(far, Math.hypot(numbers[at]!, numbers[at + 1]!));
		return far;
	};

	test('keeps the choices of every shape from overlapping, each other and the button in the middle', () => {
		// Every shape, at the smallest, a middle and the largest size of a choice, with every number of choices.
		for (const shape of SHAPES) {
			for (const size of [6, 36, 96]) {
				for (let count = 1; count <= MAX_CHOICES; count++) {
					const { item, girth, spots, reach } = wheel(count, size, shape);
					const where = `${count} ${shape} of ${size}`;

					// The circle which holds a choice, corners included, as the outline says it. A hundredth of a pixel is
					// what the places and the outline are rounded to.
					const far = farthest(shape, item);
					expect(girth / 2, where).toBeGreaterThanOrEqual(far - 0.02);

					// The least room between the circles of two choices, between one and the button, which is a circle as
					// wide as a choice, and between one and the edge of the wheel.
					let apart = Infinity;
					let fromButton = Infinity;
					let fromEdge = Infinity;

					for (const [at, spot] of spots.entries()) {
						const fromCentre = Math.hypot(spot.x, spot.y);

						fromButton = Math.min(fromButton, fromCentre - far - item / 2);
						fromEdge = Math.min(fromEdge, reach - fromCentre - far);
						for (const other of spots.slice(at + 1)) apart = Math.min(apart, Math.hypot(spot.x - other.x, spot.y - other.y) - 2 * far);
					}

					expect(apart, where).toBeGreaterThanOrEqual(4);
					expect(fromButton, where).toBeGreaterThanOrEqual(4);
					expect(fromEdge, where).toBeGreaterThan(0);
				}
			}
		}
	});

	test('draws a square smaller than a circle, since it reaches into its corners', () => {
		expect(wheel(7, 64, 'circle').item).toBe(44);
		expect(wheel(7, 64, 'hexagon').item).toBe(44);
		expect(wheel(7, 64, 'square').item).toBeCloseTo(52 / Math.SQRT2, 1);
		expect(wheel(7, 64, 'square').girth).toBeCloseTo(52, 1);
		expect(wheel(7, 20, 'square').item).toBe(26);
	});

	test('draws a choice no smaller than a finger can pick and no larger than a wheel needs', () => {
		expect(wheel(3, 6).item).toBe(26);
		expect(wheel(3, 30).item).toBe(30);
		expect(wheel(3, 96).item).toBe(44);
	});

	test('shows no more choices than its limit, and nothing for none', () => {
		expect(wheel(500, 20).spots).toHaveLength(MAX_CHOICES);
		expect(wheel(0, 20)).toEqual({ item: 26, girth: 26, reach: 0, spots: [] });
	});
});

describe('neighbour', () => {
	test('moves along the order of the cells and by a row', () => {
		expect(neighbour(4, 'ArrowLeft', 4, 12)).toBe(3);
		expect(neighbour(3, 'ArrowRight', 4, 12)).toBe(4);
		expect(neighbour(5, 'ArrowUp', 4, 12)).toBe(1);
		expect(neighbour(5, 'ArrowDown', 4, 12)).toBe(9);
	});

	test('stays where there is no cell that way', () => {
		expect(neighbour(0, 'ArrowLeft', 4, 10)).toBe(0);
		expect(neighbour(9, 'ArrowRight', 4, 10)).toBe(9);
		expect(neighbour(2, 'ArrowUp', 4, 10)).toBe(2);
		expect(neighbour(7, 'ArrowDown', 4, 10)).toBe(7);
		expect(neighbour(5, 'Enter', 4, 10)).toBe(5);

		// Home and End lead to the first and the last cell which is drawn, which only the component knows.
		expect(neighbour(5, 'Home', 4, 10)).toBe(5);
		expect(neighbour(5, 'End', 4, 10)).toBe(5);
	});
});
