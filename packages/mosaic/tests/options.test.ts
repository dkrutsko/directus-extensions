import { describe, expect, it } from 'vitest';
import { readOptions, readStates } from '../src/options';

describe('readOptions', () => {
	it('has a default for everything', () => {
		expect(readOptions({})).toEqual({
			grid: { shape: 'square', staggered: false, size: 20, gap: 2 },
			columns: null,
			presets: [],
			count: 0,
			wheel: true,
			paint: false,
			legend: true,
		});
	});

	it('reads what the form stores', () => {
		const options = readOptions({ shape: 'circle', staggered: true, cellSize: 12, gap: 0, columns: 24, cellCount: 48, wheel: false, paint: true, legend: false });

		expect(options).toMatchObject({ grid: { shape: 'circle', staggered: true, size: 12, gap: 0 }, columns: 24, count: 48, wheel: false, paint: true, legend: false });
	});

	it('keeps numbers within their limits', () => {
		expect(readOptions({ cellSize: 2, gap: -4 }).grid).toMatchObject({ size: 6, gap: 0 });
		expect(readOptions({ cellSize: 500, gap: 99 }).grid).toMatchObject({ size: 96, gap: 24 });
		expect(readOptions({ cellSize: '32', gap: 1.6 }).grid).toMatchObject({ size: 32, gap: 2 });
		expect(readOptions({ cellCount: 1e9 }).count).toBe(10_000);
	});

	it('lets the width decide the columns for 0 and for nothing', () => {
		expect(readOptions({ columns: 0 }).columns).toBeNull();
		expect(readOptions({ columns: null }).columns).toBeNull();
		expect(readOptions({ columns: '' }).columns).toBeNull();
	});

	it('falls back for what it does not know', () => {
		expect(readOptions({ shape: 'star', cellSize: 'big', legend: null, wheel: null, paint: 'yes' })).toMatchObject({
			grid: { shape: 'square', size: 20 },
			wheel: true,
			paint: false,
			legend: true,
		});
	});

	it('staggers only the shapes which can stand both ways', () => {
		expect(readOptions({ shape: 'rounded', staggered: true }).grid.staggered).toBe(true);
		expect(readOptions({ shape: 'hexagon', staggered: true }).grid.staggered).toBe(false);
		expect(readOptions({ shape: 'square', staggered: 'yes' }).grid.staggered).toBe(false);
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

	it('draws a pattern of two colours solid while the second one is missing', () => {
		expect(readStates([{ name: 'a', color: '#111', pattern: 'dot' }])[0]?.cell).toEqual({ color: '#111', tip: 'a' });
	});

	it('leaves out a colour which is none, a row without a name and a second row of a name', () => {
		expect(readStates([{ name: 'a', color: 'red' }, { label: 'No name' }, { name: ' ' }, { name: 'a', color: '#111' }, null, 'x'])).toEqual([{ name: 'a', cell: { tip: 'a' } }]);
	});

	it('is empty for anything which is not a list', () => {
		expect(readStates(null)).toEqual([]);
		expect(readStates({ name: 'a' })).toEqual([]);
	});
});
