import { describe, expect, it } from 'vitest';
import { readOptions, readStates } from '../src/options';

describe('readOptions', () => {
	it('has a default for everything', () => {
		expect(readOptions({})).toEqual({
			tiling: { shape: 'square', staggered: false, size: 20, gap: 2 },
			columns: null,
			presets: [],
			count: 0,
			paint: true,
			resize: false,
			sensitivity: 1,
			sizePrefix: '',
			sizeSuffix: '%',
			min: 0,
			max: 100,
			step: 1,
			legend: true,
			background: null,
			tooltip: true,
		});
	});

	it('reads the range of the scale, and says percent only for a range from 0 to 100', () => {
		expect(readOptions({ min: 50, max: 500 })).toMatchObject({ min: 50, max: 500, sizeSuffix: '' });
		expect(readOptions({ min: 50, max: 500, sizeSuffix: ' GB' }).sizeSuffix).toBe(' GB');
		expect(readOptions({ min: '0', max: '100' }).sizeSuffix).toBe('%');
		expect(readOptions({ max: 1 }).sizeSuffix).toBe('');
		expect(readOptions({ min: -40, max: 40 })).toMatchObject({ min: -40, max: 40 });

		// A limit which is none is not set, each on its own, and a minimum above the maximum is the two swapped.
		expect(readOptions({ min: 'low', max: null })).toMatchObject({ min: 0, max: 100 });
		expect(readOptions({ min: '0x10', max: 'Infinity' })).toMatchObject({ min: 0, max: 100 });
		expect(readOptions({ min: 20 })).toMatchObject({ min: 20, max: 100 });
		expect(readOptions({ min: 10, max: 0 })).toMatchObject({ min: 0, max: 10 });
	});

	it('reads the step, or works out the one which suits the range', () => {
		expect(readOptions({ step: 5 }).step).toBe(5);
		expect(readOptions({ step: '0.5' }).step).toBe(0.5);
		expect(readOptions({}).step).toBe(1);
		expect(readOptions({ max: 1 }).step).toBe(0.01);
		expect(readOptions({ max: 10, step: null }).step).toBe(0.1);
		expect(readOptions({ min: 50, max: 500, step: '' }).step).toBe(1);

		// A step which is set and is none is 1.
		expect(readOptions({ max: 1, step: 0 }).step).toBe(1);
		expect(readOptions({ max: 1, step: -3 }).step).toBe(1);
	});

	it('reads the background of the cells, which is a colour or none', () => {
		expect(readOptions({ background: '#EEEEEE' }).background).toBe('#EEEEEE');
		expect(readOptions({ background: 'var(--theme--background-normal)' }).background).toBe('var(--theme--background-normal)');
		expect(readOptions({ background: 'grey' }).background).toBeNull();
		expect(readOptions({ background: '' }).background).toBeNull();
	});

	it('shows the tooltip unless it is turned off', () => {
		expect(readOptions({ tooltip: false }).tooltip).toBe(false);
		expect(readOptions({ tooltip: null }).tooltip).toBe(true);
		expect(readOptions({ tooltip: 'no' }).tooltip).toBe(true);
	});

	it('reads what the form stores', () => {
		const options = readOptions({ shape: 'circle', staggered: true, cellSize: 12, gap: 0, columns: 24, cellCount: 48, paint: false, resize: true, sensitivity: 2.5, legend: false });

		expect(options).toMatchObject({ tiling: { shape: 'circle', staggered: true, size: 12, gap: 0 }, columns: 24, count: 48, paint: false, resize: true, sensitivity: 2.5, legend: false });
	});

	it('keeps the texts around a size as they were typed, and takes a blank one as not set', () => {
		expect(readOptions({ sizePrefix: 'Load: ', sizeSuffix: ' GB' })).toMatchObject({ sizePrefix: 'Load: ', sizeSuffix: ' GB' });
		expect(readOptions({ sizePrefix: '  ', sizeSuffix: '' })).toMatchObject({ sizePrefix: '', sizeSuffix: '%' });
		expect(readOptions({ sizePrefix: null, sizeSuffix: 4 })).toMatchObject({ sizePrefix: '', sizeSuffix: '%' });
	});

	it('keeps numbers within their limits', () => {
		expect(readOptions({ cellSize: 2, gap: -4 }).tiling).toMatchObject({ size: 6, gap: 0 });
		expect(readOptions({ cellSize: 500, gap: 99 }).tiling).toMatchObject({ size: 96, gap: 24 });
		expect(readOptions({ cellSize: '32', gap: 1.6 }).tiling).toMatchObject({ size: 32, gap: 2 });
		expect(readOptions({ cellCount: 1e9 }).count).toBe(10_000);
	});

	it('lets the width decide the columns for 0 and for nothing', () => {
		expect(readOptions({ columns: 0 }).columns).toBeNull();
		expect(readOptions({ columns: null }).columns).toBeNull();
		expect(readOptions({ columns: '' }).columns).toBeNull();
	});

	it('falls back for what it does not know', () => {
		expect(readOptions({ shape: 'star', cellSize: 'big', legend: null, paint: null, resize: 'yes', sensitivity: 'fast' })).toMatchObject({
			tiling: { shape: 'square', size: 20 },
			paint: true,
			resize: false,
			sensitivity: 1,
			legend: true,
		});
	});

	it('takes a sensitivity above 0 only', () => {
		expect(readOptions({ sensitivity: 0.25 }).sensitivity).toBe(0.25);
		expect(readOptions({ sensitivity: '3' }).sensitivity).toBe(3);
		expect(readOptions({ sensitivity: 0 }).sensitivity).toBe(1);
		expect(readOptions({ sensitivity: -2 }).sensitivity).toBe(1);
	});

	it('staggers only the shapes which can stand both ways', () => {
		expect(readOptions({ shape: 'rounded', staggered: true }).tiling.staggered).toBe(true);
		expect(readOptions({ shape: 'hexagon', staggered: true }).tiling.staggered).toBe(false);
		expect(readOptions({ shape: 'flat-hexagon', staggered: true }).tiling).toEqual({ shape: 'flat-hexagon', staggered: false, size: 20, gap: 2 });
		expect(readOptions({ shape: 'square', staggered: 'yes' }).tiling.staggered).toBe(false);
	});
});

describe('readStates', () => {
	it('turns the rows of the option into shared cells', () => {
		expect(
			readStates([
				{ name: 'ok', label: 'Healthy', color: '#2ECDA7' },
				{ name: 'mix', color: '#111', pattern: 'split', accent: '#222' },
				{ name: 'off', color: 'var(--theme--foreground-subdued)', pattern: 'hollow' },
			]),
		).toEqual([
			{ name: 'ok', cell: { color: '#2ECDA7', tip: 'Healthy' } },
			{ name: 'mix', cell: { color: { type: 'split', colors: ['#111', '#222'] }, tip: 'mix' } },
			{ name: 'off', cell: { color: { type: 'hollow', colors: ['var(--theme--foreground-subdued)'] }, tip: 'off' } },
		]);
	});

	it('draws a pattern with one colour where the second one is missing', () => {
		for (const pattern of ['split', 'dot', 'stripes', 'checker', 'hollow']) {
			expect(readStates([{ name: 'a', color: '#111', pattern }])[0]?.cell, pattern).toEqual({ color: { type: pattern, colors: ['#111'] }, tip: 'a' });
			expect(readStates([{ name: 'a', color: '#111', accent: 'red', pattern }])[0]?.cell, pattern).toEqual({ color: { type: pattern, colors: ['#111'] }, tip: 'a' });
		}

		expect(readStates([{ name: 'a', color: '#111', accent: '#222', pattern: 'solid' }])[0]?.cell).toEqual({ color: '#111', tip: 'a' });
		expect(readStates([{ name: 'a', color: '#111', pattern: 'stripes', angle: 90 }])[0]?.cell['color']).toEqual({ type: 'stripes', colors: ['#111'], angle: 90 });
	});

	it('gives a state the background of its row', () => {
		expect(readStates([{ name: 'a', color: '#111', background: '#EEEEEE' }])[0]?.cell).toEqual({ color: '#111', background: '#EEEEEE', tip: 'a' });
		expect(readStates([{ name: 'a', background: 'var(--theme--background-normal)' }])[0]?.cell).toEqual({ background: 'var(--theme--background-normal)', tip: 'a' });
		expect(readStates([{ name: 'a', color: '#111', background: 'grey' }])[0]?.cell).toEqual({ color: '#111', tip: 'a' });
	});

	it('leaves out a colour which is none, a row without a name and a second row of a name', () => {
		expect(readStates([{ name: 'a', color: 'red' }, { label: 'No name' }, { name: ' ' }, { name: 'a', color: '#111' }, null, 'x'])).toEqual([{ name: 'a', cell: { tip: 'a' } }]);
	});

	it('gives a split and stripes the angle of their row, and no other pattern', () => {
		const row = (pattern: string, angle: unknown) => readStates([{ name: 'a', color: '#111', accent: '#222', pattern, angle }])[0]?.cell['color'];

		expect(row('split', 90)).toEqual({ type: 'split', colors: ['#111', '#222'], angle: 90 });
		expect(row('stripes', 0)).toEqual({ type: 'stripes', colors: ['#111', '#222'], angle: 0 });
		expect(row('stripes', '135')).toEqual({ type: 'stripes', colors: ['#111', '#222'], angle: 135 });
		expect(row('split', null)).toEqual({ type: 'split', colors: ['#111', '#222'] });
		expect(row('split', 'steep')).toEqual({ type: 'split', colors: ['#111', '#222'] });
		expect(row('dot', 90)).toEqual({ type: 'dot', colors: ['#111', '#222'] });
		expect(row('checker', 90)).toEqual({ type: 'checker', colors: ['#111', '#222'] });
	});

	it('fills a hollow cell with the second colour where the row has one', () => {
		expect(readStates([{ name: 'a', color: '#111', accent: '#222', pattern: 'hollow' }])[0]?.cell['color']).toEqual({ type: 'hollow', colors: ['#111', '#222'] });
		expect(readStates([{ name: 'a', color: '#111', accent: 'red', pattern: 'hollow' }])[0]?.cell['color']).toEqual({ type: 'hollow', colors: ['#111'] });
	});

	it('gives a state the limits of its row', () => {
		expect(readStates([{ name: 'a', color: '#111', minScale: 50, maxScale: 75 }])[0]?.cell).toEqual({ color: '#111', minScale: 50, maxScale: 75, tip: 'a' });
		expect(readStates([{ name: 'a', minScale: '0.2' }])[0]?.cell).toEqual({ minScale: 0.2, tip: 'a' });
		expect(readStates([{ name: 'a', minScale: 'low', maxScale: null }])[0]?.cell).toEqual({ tip: 'a' });
		expect(readStates([{ name: 'a', minScale: 0, maxScale: 100 }])[0]?.cell).toEqual({ minScale: 0, maxScale: 100, tip: 'a' });
	});

	it('reserves a state whose row is ticked', () => {
		expect(readStates([{ name: 'a', reserved: true }, { name: 'b', reserved: 'yes' }, { name: 'c', reserved: false }])).toEqual([
			{ name: 'a', cell: { tip: 'a', reserved: true } },
			{ name: 'b', cell: { tip: 'b' } },
			{ name: 'c', cell: { tip: 'c' } },
		]);
	});

	it('is empty for anything which is not a list', () => {
		expect(readStates(null)).toEqual([]);
		expect(readStates({ name: 'a' })).toEqual([]);
	});
});
