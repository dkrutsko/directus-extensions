import { describe, expect, test } from 'vitest';
import { drawer, shapesOf } from '../src/drawing';
import type { Look } from '../src/drawing';
import { read } from '../src/grid';
import { canEdit, readOptions, readStates } from '../src/options';

const LOOK: Look = {
	tiling: { shape: 'square', staggered: false, size: 20, gap: 2 },
	columns: null,
	resize: false,
	prefix: '',
	suffix: '%',
	rtl: false,
	readable: () => true,
};

describe('readOptions', () => {
	test('has a default for everything', () => {
		expect(readOptions({})).toEqual({
			tiling: { shape: 'square', staggered: false, size: 20, gap: 2 },
			columns: null,
			presets: [],
			count: 0,
			paint: true,
			resize: false,
			sensitivity: 1,
			prefix: '',
			suffix: '%',
			min: 0,
			max: 100,
			step: 1,
			legend: true,
			background: null,
			tooltip: true,
		});
	});

	test('reads the range of the scale, and says percent only for a range from 0 to 100', () => {
		expect(readOptions({ min: 50, max: 500 })).toMatchObject({ min: 50, max: 500, suffix: '' });
		expect(readOptions({ min: 50, max: 500, suffix: ' GB' }).suffix).toBe(' GB');
		expect(readOptions({ min: '0', max: '100' }).suffix).toBe('%');
		expect(readOptions({ max: 1 }).suffix).toBe('');
		expect(readOptions({ min: -40, max: 40 })).toMatchObject({ min: -40, max: 40 });

		// A limit which is none is not set, each on its own, and a minimum above the maximum is the two swapped.
		expect(readOptions({ min: 'low', max: null })).toMatchObject({ min: 0, max: 100 });
		expect(readOptions({ min: '0x10', max: 'Infinity' })).toMatchObject({ min: 0, max: 100 });
		expect(readOptions({ min: 20 })).toMatchObject({ min: 20, max: 100 });
		expect(readOptions({ min: 10, max: 0 })).toMatchObject({ min: 0, max: 10 });
	});

	test('reads the step, or works out the one which suits the range', () => {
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

	test('reads the background of the cells, which is a colour or none', () => {
		expect(readOptions({ background: '#EEEEEE' }).background).toBe('#EEEEEE');
		expect(readOptions({ background: 'var(--theme--background-normal)' }).background).toBe('var(--theme--background-normal)');
		expect(readOptions({ background: 'grey' }).background).toBeNull();
		expect(readOptions({ background: '' }).background).toBeNull();
	});

	test('shows the tooltip unless it is turned off', () => {
		expect(readOptions({ tooltip: false }).tooltip).toBe(false);
		expect(readOptions({ tooltip: null }).tooltip).toBe(true);
		expect(readOptions({ tooltip: 'no' }).tooltip).toBe(true);
	});

	test('reads what the form stores', () => {
		const options = readOptions({
			shape: 'circle',
			staggered: true,
			cellSize: 12,
			gap: 0,
			columns: 24,
			cellCount: 48,
			paint: false,
			resize: true,
			sensitivity: 2.5,
			legend: false,
		});

		expect(options).toMatchObject({
			tiling: { shape: 'circle', staggered: true, size: 12, gap: 0 },
			columns: 24,
			count: 48,
			paint: false,
			resize: true,
			sensitivity: 2.5,
			legend: false,
		});
	});

	test('keeps the texts around a size as they were typed, and takes a blank one as not set', () => {
		expect(readOptions({ prefix: 'Load: ', suffix: ' GB' })).toMatchObject({ prefix: 'Load: ', suffix: ' GB' });
		expect(readOptions({ prefix: '  ', suffix: '' })).toMatchObject({ prefix: '', suffix: '%' });
		expect(readOptions({ prefix: null, suffix: 4 })).toMatchObject({ prefix: '', suffix: '%' });
	});

	test('keeps numbers within their limits', () => {
		expect(readOptions({ cellSize: 2, gap: -4 }).tiling).toMatchObject({ size: 6, gap: 0 });
		expect(readOptions({ cellSize: 500, gap: 99 }).tiling).toMatchObject({ size: 96, gap: 24 });
		expect(readOptions({ cellSize: '32', gap: 1.6 }).tiling).toMatchObject({ size: 32, gap: 2 });
		expect(readOptions({ cellCount: 1e9 }).count).toBe(10_000);
	});

	test('lets the width decide the columns for 0 and for nothing', () => {
		expect(readOptions({ columns: 0 }).columns).toBeNull();
		expect(readOptions({ columns: null }).columns).toBeNull();
		expect(readOptions({ columns: '' }).columns).toBeNull();
	});

	test('falls back for what it does not know', () => {
		expect(readOptions({ shape: 'star', cellSize: 'big', legend: null, paint: null, resize: 'yes', sensitivity: 'fast' })).toMatchObject({
			tiling: { shape: 'square', size: 20 },
			paint: true,
			resize: false,
			sensitivity: 1,
			legend: true,
		});
	});

	test('takes a sensitivity above 0 only', () => {
		expect(readOptions({ sensitivity: 0.25 }).sensitivity).toBe(0.25);
		expect(readOptions({ sensitivity: '3' }).sensitivity).toBe(3);
		expect(readOptions({ sensitivity: 0 }).sensitivity).toBe(1);
		expect(readOptions({ sensitivity: -2 }).sensitivity).toBe(1);
	});

	test('staggers only the shapes which can stand both ways', () => {
		expect(readOptions({ shape: 'rounded', staggered: true }).tiling.staggered).toBe(true);
		expect(readOptions({ shape: 'hexagon', staggered: true }).tiling.staggered).toBe(false);
		expect(readOptions({ shape: 'flat-hexagon', staggered: true }).tiling).toEqual({ shape: 'flat-hexagon', staggered: false, size: 20, gap: 2 });
		expect(readOptions({ shape: 'square', staggered: 'yes' }).tiling.staggered).toBe(false);
	});
});

describe('the numbers of the options', () => {
	test('are read by one rule: a number, or the text of a plain decimal one', () => {
		expect(readOptions({ cellSize: '32', gap: '4', columns: '6', cellCount: '12', sensitivity: '0.5', step: '5', min: '10', max: '90' })).toMatchObject({
			tiling: { size: 32, gap: 4 },
			columns: 6,
			count: 12,
			sensitivity: 0.5,
			step: 5,
			min: 10,
			max: 90,
		});
	});

	test('take no text which only looks like a number', () => {
		const read = readOptions({ cellSize: '0x20', gap: '0x4', columns: '0x6', cellCount: 'Infinity', sensitivity: '0x2', min: '0x10', max: '0x50' });

		expect(read).toMatchObject({ tiling: { size: 20, gap: 2 }, columns: null, count: 0, sensitivity: 1, min: 0, max: 100 });
		// A step which is set and is no number is 1, as the Meter of this repository has it.
		expect(readOptions({ step: '0x10' }).step).toBe(1);
		expect(readOptions({ max: 1, step: '  ' }).step).toBe(0.01);
		expect(readStates([{ name: 'a', color: '#111111', pattern: 'split', angle: '0x5a' }])[0]?.cell).toEqual({
			color: { type: 'split', colors: ['#111111'] },
		});
		expect(readStates([{ name: 'a', color: '#111111', pattern: 'split', angle: '90' }])[0]?.cell).toEqual({
			color: { type: 'split', colors: ['#111111'], angle: 90 },
		});
	});
});

describe('canEdit', () => {
	test('a field can be changed by hand unless the form says otherwise', () => {
		expect(canEdit({})).toBe(true);
		expect(canEdit({ disabled: false, nonEditable: false, loading: false })).toBe(true);
	});

	test('not while it is disabled, shown and not edited, or loading: each alone is enough', () => {
		expect(canEdit({ disabled: true })).toBe(false);
		expect(canEdit({ nonEditable: true })).toBe(false);
		expect(canEdit({ loading: true })).toBe(false);
		expect(canEdit({ disabled: true, nonEditable: true, loading: true })).toBe(false);
	});
});

describe('readStates', () => {
	test('turns the rows of the option into shared cells', () => {
		expect(
			readStates([
				{ name: 'ok', label: 'Healthy', color: '#2ECDA7' },
				{ name: 'mix', color: '#111', pattern: 'split', accent: '#222' },
				{ name: 'off', color: 'var(--theme--foreground-subdued)', pattern: 'hollow' },
			]),
		).toEqual([
			{ name: 'ok', cell: { color: '#2ECDA7', tip: 'Healthy' } },
			{ name: 'mix', cell: { color: { type: 'split', colors: ['#111', '#222'] } } },
			{ name: 'off', cell: { color: { type: 'hollow', colors: ['var(--theme--foreground-subdued)'] } } },
		]);
	});

	test('draws a pattern with one colour where the second one is missing', () => {
		for (const pattern of ['split', 'dot', 'stripes', 'checker', 'hollow']) {
			expect(readStates([{ name: 'a', color: '#111', pattern }])[0]?.cell, pattern).toEqual({ color: { type: pattern, colors: ['#111'] } });
			expect(readStates([{ name: 'a', color: '#111', accent: 'red', pattern }])[0]?.cell, pattern).toEqual({
				color: { type: pattern, colors: ['#111'] },
			});
		}

		expect(readStates([{ name: 'a', color: '#111', accent: '#222', pattern: 'solid' }])[0]?.cell).toEqual({ color: '#111' });
		expect(readStates([{ name: 'a', color: '#111', pattern: 'stripes', angle: 90 }])[0]?.cell['color']).toEqual({
			type: 'stripes',
			colors: ['#111'],
			angle: 90,
		});
	});

	test('gives a state the background of its row', () => {
		expect(readStates([{ name: 'a', color: '#111', background: '#EEEEEE' }])[0]?.cell).toEqual({ color: '#111', background: '#EEEEEE' });
		expect(readStates([{ name: 'a', background: 'var(--theme--background-normal)' }])[0]?.cell).toEqual({
			background: 'var(--theme--background-normal)',
		});
		expect(readStates([{ name: 'a', color: '#111', background: 'grey' }])[0]?.cell).toEqual({ color: '#111' });
	});

	test('leaves out a colour which is none, a row without a name and a second row of a name', () => {
		expect(readStates([{ name: 'a', color: 'red' }, { label: 'No name' }, { name: ' ' }, { name: 'a', color: '#111' }, null, 'x'])).toEqual([
			{ name: 'a', cell: {} },
		]);
	});

	test('gives a split and stripes the angle of their row, and no other pattern', () => {
		const row = (pattern: string, angle: unknown) => readStates([{ name: 'a', color: '#111', accent: '#222', pattern, angle }])[0]?.cell['color'];

		expect(row('split', 90)).toEqual({ type: 'split', colors: ['#111', '#222'], angle: 90 });
		expect(row('stripes', 0)).toEqual({ type: 'stripes', colors: ['#111', '#222'], angle: 0 });
		expect(row('stripes', '135')).toEqual({ type: 'stripes', colors: ['#111', '#222'], angle: 135 });
		expect(row('split', null)).toEqual({ type: 'split', colors: ['#111', '#222'] });
		expect(row('split', 'steep')).toEqual({ type: 'split', colors: ['#111', '#222'] });
		expect(row('dot', 90)).toEqual({ type: 'dot', colors: ['#111', '#222'] });
		expect(row('checker', 90)).toEqual({ type: 'checker', colors: ['#111', '#222'] });
	});

	test('fills a hollow cell with the second colour where the row has one', () => {
		expect(readStates([{ name: 'a', color: '#111', accent: '#222', pattern: 'hollow' }])[0]?.cell['color']).toEqual({
			type: 'hollow',
			colors: ['#111', '#222'],
		});
		expect(readStates([{ name: 'a', color: '#111', accent: 'red', pattern: 'hollow' }])[0]?.cell['color']).toEqual({ type: 'hollow', colors: ['#111'] });
	});

	test('gives a state the limits of its row', () => {
		expect(readStates([{ name: 'a', color: '#111', minScale: 50, maxScale: 75 }])[0]?.cell).toEqual({
			color: '#111',
			minScale: 50,
			maxScale: 75,
		});
		expect(readStates([{ name: 'a', minScale: '0.2' }])[0]?.cell).toEqual({ minScale: 0.2 });
		expect(readStates([{ name: 'a', minScale: 'low', maxScale: null }])[0]?.cell).toEqual({});
		expect(readStates([{ name: 'a', minScale: 0, maxScale: 100 }])[0]?.cell).toEqual({ minScale: 0, maxScale: 100 });
	});

	test('reserves a state whose row is ticked', () => {
		expect(
			readStates([
				{ name: 'a', reserved: true },
				{ name: 'b', reserved: 'yes' },
				{ name: 'c', reserved: false },
			]),
		).toEqual([
			{ name: 'a', cell: { reserved: true } },
			{ name: 'b', cell: {} },
			{ name: 'c', cell: {} },
		]);
	});

	test('gives a state the scale, the locks and the link of its row: everything a shared cell of a value can say', () => {
		const [state] = readStates([{ name: 'held', color: '#2ECDA7', scale: '60', lockState: true, lockScale: true, link: ' https://status.example.com/ ' }]);

		expect(state?.cell).toEqual({ color: '#2ECDA7', scale: 60, lockState: true, lockScale: true, link: 'https://status.example.com/' });

		// What is not set says nothing: a lock which is off does not take away one a value sets.
		expect(readStates([{ name: 'free', color: '#2ECDA7', scale: '', lockState: false, lockScale: null, link: '' }])[0]?.cell).toEqual({
			color: '#2ECDA7',
		});
	});

	test('links a state to an item by the collection and the key of its row, which count before an address', () => {
		const link = (row: object) => readStates([{ name: 'a', ...row }])[0]?.cell['link'];

		expect(link({ linkCollection: 'disks', linkId: '4' })).toEqual({ collection: 'disks', id: '4' });
		// The form may store a key as the number it looks like.
		expect(link({ linkCollection: 'disks', linkId: 4 })).toEqual({ collection: 'disks', id: '4' });
		expect(link({ linkCollection: 'disks', linkId: '4', link: 'https://status.example.com/' })).toEqual({ collection: 'disks', id: '4' });
		// Half an item is none, and the address counts.
		expect(link({ linkCollection: 'disks', link: 'slack://channel?id=C1' })).toBe('slack://channel?id=C1');
		expect(link({ linkId: '4' })).toBeUndefined();
	});

	test('leaves out a link which is none, so that a row which is half typed refuses no value', () => {
		for (const link of ['javascript:alert(1)', 'https://', 7, {}]) {
			expect(readStates([{ name: 'a', link }])[0]?.cell, JSON.stringify(link)).toEqual({});
		}
	});

	test('lets a state start from another row, by its name, wherever that row stands', () => {
		const states = readStates([
			{ name: 'urgent', use: 'down', label: 'Urgent' },
			{ name: 'down', color: '#E35169', label: 'Down' },
			{ name: 'gone', use: 'down' },
		]);

		expect(states.map((state) => state.cell)).toEqual([{ use: 'down', tip: 'Urgent' }, { color: '#E35169', tip: 'Down' }, { use: 'down' }]);

		// A row which names itself, or no row at all, starts from nothing: it would refuse every value otherwise.
		expect(readStates([{ name: 'a', use: 'a' }])[0]?.cell).toEqual({});
		expect(readStates([{ name: 'a', use: 'nope' }])[0]?.cell).toEqual({});
		expect(readStates([{ name: 'a', use: 7 }])[0]?.cell).toEqual({});
	});

	test('a row without a label is called by its own name, also where it starts from another, and by the label of that one where it has one', () => {
		const labels = (rows: unknown[]) => {
			const reading = read({ cells: [] }, readStates(rows));
			const drawn = reading.ok && reading.grid ? drawer('f')(reading.grid, LOOK, shapesOf(LOOK.tiling), 400, true) : null;

			return Object.fromEntries((drawn?.legend ?? []).map((entry) => [entry.name, entry.label]));
		};

		expect(
			labels([
				{ name: 'ok', color: '#2ECDA7' },
				{ name: 'spare', use: 'ok' },
			]),
		).toEqual({ ok: 'ok', spare: 'spare' });
		expect(
			labels([
				{ name: 'ok', color: '#2ECDA7', label: 'Healthy' },
				{ name: 'spare', use: 'ok' },
			]),
		).toEqual({ ok: 'Healthy', spare: 'Healthy' });
		expect(
			labels([
				{ name: 'ok', color: '#2ECDA7', label: 'Healthy' },
				{ name: 'spare', use: 'ok', label: 'Spare' },
			]),
		).toEqual({ ok: 'Healthy', spare: 'Spare' });
		expect(
			labels([
				{ name: 'ok', color: '#2ECDA7' },
				{ name: 'spare', use: 'ok', label: '  ' },
			]),
		).toEqual({ ok: 'ok', spare: 'spare' });

		// The rows say what a value says which writes the same states itself.
		const written = read({ shared: { ok: { color: '#2ECDA7' }, spare: { use: 'ok' } }, cells: ['spare'] });
		const viaRows = read(
			{ cells: ['spare'] },
			readStates([
				{ name: 'ok', color: '#2ECDA7' },
				{ name: 'spare', use: 'ok' },
			]),
		);

		expect(viaRows).toEqual(written);
	});

	test('reads one row more than a field can have shared cells and no further: every value is refused, with the notice of that limit', () => {
		const rows = Array.from({ length: 5000 }, (_, index) => ({ name: `n${index}`, use: `n${index + 1}` }));
		const states = readStates(rows);

		expect(states).toHaveLength(501);
		expect(read(null, states, 4)).toEqual({ ok: false, message: 'There can be 500 shared cells at most.' });
		expect(read({ cells: [] }, readStates(rows.slice(0, 500))).ok).toBe(true);
	});

	test('takes a name without the spaces around it, so that a space typed by mistake does not make another state', () => {
		const states = readStates([
			{ name: ' ok ', color: '#2ECDA7' },
			{ name: 'ok', color: '#111111' },
			{ name: 'urgent\t', use: ' ok', label: 'Urgent' },
			{ name: 'two words', color: '#222222' },
		]);

		// The second row has the name of the first, and is left out as any second row of a name is. A space within
		// a name is part of it.
		expect(states).toEqual([
			{ name: 'ok', cell: { color: '#2ECDA7' } },
			{ name: 'urgent', cell: { use: 'ok', tip: 'Urgent' } },
			{ name: 'two words', cell: { color: '#222222' } },
		]);
		expect(read({ cells: ['ok', 'urgent', 'two words'] }, states).ok).toBe(true);
	});

	test('rows which start from each other in a circle start from nothing, so that they refuse no value', () => {
		const pair = readStates([
			{ name: 'a', use: 'b', color: '#111111' },
			{ name: 'b', use: 'a', label: 'Bee' },
			{ name: 'c', use: 'a' },
		]);

		// Both rows of the circle stand alone, and the row which led into it still starts from one.
		expect(pair.map((state) => state.cell)).toEqual([{ color: '#111111' }, { tip: 'Bee' }, { use: 'a' }]);

		const ring = readStates([
			{ name: 'a', use: 'b' },
			{ name: 'b', use: 'c' },
			{ name: 'c', use: 'a' },
			{ name: 'd', color: '#222222' },
			{ name: 'e', use: 'd' },
		]);

		expect(ring.map((state) => state.cell)).toEqual([{}, {}, {}, { color: '#222222' }, { use: 'd' }]);

		// With the rows as they are read, an empty field and a value are both drawn.
		for (const presets of [pair, ring]) {
			expect(read(null, presets, 4).ok).toBe(true);
			expect(read({ cells: ['a', 'b', 'c'] }, presets).ok).toBe(true);
		}
	});

	test('a chain of rows is no longer than a value may make one', () => {
		// Forty rows which each start from the next. A value may have 32 links in a chain: the row which would be the
		// thirty-third starts from nothing, and the rows which lead to it count from there.
		const rows = Array.from({ length: 40 }, (_, index) => ({ name: `s${index}`, ...(index < 39 ? { use: `s${index + 1}` } : { color: '#111111' }) }));
		const presets = readStates(rows);

		expect(presets.filter((state) => state.cell['use'] === undefined).map((state) => state.name)).toEqual(['s6', 's39']);
		expect(read(null, presets, 4).ok).toBe(true);
		expect(read({ cells: rows.map((row) => row.name) }, presets).ok).toBe(true);

		// A chain which is as long as it may be is kept whole.
		const whole = readStates(rows.slice(7));
		expect(whole.filter((state) => state.cell['use'] === undefined).map((state) => state.name)).toEqual(['s39']);
	});

	test('a toggle of a row says something only where it is on', () => {
		const states = readStates([
			{ name: 'held', lockState: true, lockScale: true, reserved: true },
			{ name: 'free', use: 'held', lockState: false, lockScale: false, reserved: false },
		]);

		// A row which starts from another cannot take a lock or a reservation of that one away.
		expect(states[1]?.cell).toEqual({ use: 'held' });

		const grid = read({ cells: ['free'] }, states);
		expect(grid.ok && grid.grid?.cells[0]).toMatchObject({ lockState: true, lockScale: true });
		expect(grid.ok && grid.grid?.states[1]?.reserved).toBe(true);

		// A value can.
		const freed = read({ shared: { free: { lockState: false, lockScale: false, reserved: false } }, cells: ['free'] }, states);
		expect(freed.ok && freed.grid?.cells[0]).toMatchObject({ lockState: false, lockScale: false });
		expect(freed.ok && freed.grid?.states[1]?.reserved).toBe(false);
	});

	test('is empty for anything which is not a list', () => {
		expect(readStates(null)).toEqual([]);
		expect(readStates({ name: 'a' })).toEqual([]);
	});
});
