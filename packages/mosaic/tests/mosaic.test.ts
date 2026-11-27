import { describe, expect, it } from 'vitest';
import { MAX_CELLS, NEUTRAL, assigned, cleanText, cycled, isColor, read, tally } from '../src/mosaic';
import type { Mosaic, Preset } from '../src/mosaic';

const PRESETS: Preset[] = [
	{ name: 'ok', cell: { color: '#2ECDA7', tip: 'Healthy' } },
	{ name: 'warn', cell: { color: '#FFA439', tip: 'Degraded' } },
	{ name: 'down', cell: { color: '#E35169', tip: 'Down' } },
];

const value = (cells: unknown[], rest: Record<string, unknown> = {}) => ({ version: 1, data: { ...rest, cells } });

function drawn(input: unknown, presets = PRESETS, count = 0): Mosaic {
	const reading = read(input, presets, count);
	if (!reading.ok) throw new Error(reading.message);
	if (!reading.mosaic) throw new Error('nothing to draw');
	return reading.mosaic;
}

function refusal(input: unknown, presets = PRESETS): string {
	const reading = read(input, presets);
	if (reading.ok) throw new Error('the value was read');
	return reading.message;
}

describe('isColor', () => {
	it('takes hex colours and theme variables', () => {
		for (const color of ['#abc', '#ABCD', '#a1b2c3', '#a1b2c3d4', 'var(--theme--primary)', 'var(--theme--form--field--input--background)']) {
			expect(isColor(color), color).toBe(true);
		}
	});

	it('takes nothing else', () => {
		for (const color of ['red', '#12', '#12345', 'rgb(0,0,0)', 'var(--theme--primary, red)', 'var(--other)', 'url(x)', '#abc; x', '', 4, null]) {
			expect(isColor(color), String(color)).toBe(false);
		}
	});
});

describe('read', () => {
	it('draws nothing for a field without a value', () => {
		expect(read(null)).toEqual({ ok: true, mosaic: null });
		expect(read(undefined, PRESETS)).toEqual({ ok: true, mosaic: null });
		expect(read('', PRESETS, 4)).toMatchObject({ ok: true });
	});

	it('draws the cells of an empty field in the first state, where the options give a number of them', () => {
		const mosaic = drawn(null, PRESETS, 3);

		expect(mosaic.cells).toHaveLength(3);
		expect(mosaic.cells.every((cell) => cell?.state === 'ok')).toBe(true);
		expect(read(null, [], 3)).toEqual({ ok: true, mosaic: null });
	});

	it('reads a name as the shared cell of that name', () => {
		const [first, second] = drawn(value(['ok', 'down'])).cells;

		expect(first).toEqual({ fill: { pattern: 'solid', color: '#2ECDA7', accent: null }, tip: 'Healthy', state: 'ok', locked: false });
		expect(second?.state).toBe('down');
	});

	it('lets a cell change fields of the shared cell it uses', () => {
		const [cell] = drawn(value([{ use: 'warn', tip: 'Since Tuesday', locked: true }])).cells;

		expect(cell).toMatchObject({ state: 'warn', tip: 'Since Tuesday', locked: true, fill: { color: '#FFA439' } });
	});

	it('takes away an inherited field which is set to null', () => {
		const [cell] = drawn(value([{ use: 'warn', tip: null, color: null }])).cells;

		expect(cell).toMatchObject({ state: 'warn', tip: null, fill: { pattern: 'solid', color: NEUTRAL } });
	});

	it('reads a cell which is written out, without a state', () => {
		const [cell] = drawn(value([{ color: { type: 'split', colors: ['#111', '#222'] }, tip: 'Own' }])).cells;

		expect(cell).toEqual({ fill: { pattern: 'split', color: '#111', accent: '#222' }, tip: 'Own', state: null, locked: false });
	});

	it('keeps an empty place', () => {
		expect(drawn(value(['ok', null, 'ok'])).cells[1]).toBeNull();
	});

	it("lays the value's shared cells over those of the field, by name", () => {
		const mosaic = drawn(value(['down', 'fix'], { shared: { down: { color: '#000' }, fix: { use: 'warn', tip: 'Maintenance' } } }));

		expect(mosaic.states.map((state) => state.name)).toEqual(['ok', 'warn', 'down', 'fix']);
		expect(mosaic.cells[0]).toMatchObject({ fill: { color: '#000' }, tip: null });
		expect(mosaic.cells[1]).toMatchObject({ fill: { color: '#FFA439' }, tip: 'Maintenance', state: 'fix' });
	});

	it('steps through every state, or through the cycle the value names', () => {
		expect(drawn(value([])).cycle).toEqual(['ok', 'warn', 'down']);
		expect(drawn(value([], { cycle: ['warn', 'ok'] })).cycle).toEqual(['warn', 'ok']);
	});

	it('reads the columns of a value', () => {
		expect(drawn(value([])).columns).toBeNull();
		expect(drawn(value([], { columns: 12 })).columns).toBe(12);
	});

	it('reads a value which arrives as JSON text', () => {
		expect(drawn(JSON.stringify(value(['ok']))).cells).toHaveLength(1);
		expect(refusal('{')).toBe('The value is not valid JSON.');
	});

	it('reads the patterns, each with the colours it needs', () => {
		const cells = drawn(
			value([
				{ color: { type: 'solid', colors: ['#111'] } },
				{ color: { type: 'hollow', colors: ['#111'] } },
				{ color: { type: 'dot', colors: ['#111', 'var(--theme--background)'] } },
				{ color: { type: 'stripes', colors: ['#111', '#222'] } },
			]),
		).cells;

		expect(cells.map((cell) => cell?.fill)).toEqual([
			{ pattern: 'solid', color: '#111', accent: null },
			{ pattern: 'hollow', color: '#111', accent: null },
			{ pattern: 'dot', color: '#111', accent: 'var(--theme--background)' },
			{ pattern: 'stripes', color: '#111', accent: '#222' },
		]);
	});

	it('ignores what the format does not know', () => {
		const mosaic = drawn({ version: 1, stamp: 'x', data: { cells: [{ use: 'ok', weight: 3 }], extra: true } });
		expect(mosaic.cells[0]?.state).toBe('ok');
	});

	it('refuses a value which is not the format, and names the place', () => {
		expect(refusal([])).toBe('The value is not a mosaic of version 1.');
		expect(refusal({ version: 2, data: { cells: [] } })).toBe('The value is not a mosaic of version 1.');
		expect(refusal({ version: 1 })).toBe('"data" must be an object.');
		expect(refusal({ version: 1, data: {} })).toBe('"cells" must be a list.');
		expect(refusal(value(['ok', 'missing']))).toBe('Cell 2: there is no shared cell "missing".');
		expect(refusal(value([7]))).toBe('Cell 1 must be the name of a shared cell, an object or null.');
		expect(refusal(value([{ color: 'red' }]))).toBe('Cell 1: "red" is not a hex color or a theme variable.');
		expect(refusal(value([{ color: { type: 'zebra', colors: ['#111'] } }]))).toContain('must be one of solid, split, dot, stripes, hollow');
		expect(refusal(value([{ color: { type: 'split', colors: ['#111'] } }]))).toBe('Cell 1: "split" needs two colors in "colors".');
		expect(refusal(value([{ tip: 4 }]))).toBe('Cell 1: "tip" must be text.');
		expect(refusal(value([{ locked: 'yes' }]))).toBe('Cell 1: "locked" must be true or false.');
		expect(refusal(value([{ use: 4 }]))).toBe('Cell 1: "use" must be the name of a shared cell.');
		expect(refusal(value([], { columns: 0 }))).toBe('"columns" must be a whole number from 1 to 1000.');
		expect(refusal(value([], { cycle: ['ok', 'nope'] }))).toBe('"cycle": there is no shared cell "nope".');
		expect(refusal(value([], { shared: [] }))).toBe('"shared" must be an object of cells by name.');
		expect(refusal(value([], { shared: { a: 'ok' } }))).toBe('The shared cell "a" must be an object.');
	});

	it('refuses shared cells which use each other in a circle', () => {
		expect(refusal(value([], { shared: { a: { use: 'b' }, b: { use: 'a' } } }))).toContain('in a circle');
		expect(refusal(value([], { shared: { a: { use: 'a' } } }))).toContain('in a circle');
	});

	it('checks every shared cell, whether a cell uses it or not', () => {
		expect(refusal(value([], { shared: { odd: { color: 'blue' } } }))).toBe('The shared cell "odd": "blue" is not a hex color or a theme variable.');
	});

	it('refuses more cells than it draws', () => {
		expect(refusal(value(Array.from({ length: MAX_CELLS + 1 }, () => 'ok')))).toBe('There can be 10,000 cells at most.');
		expect(drawn(value(Array.from({ length: MAX_CELLS }, () => 'ok'))).cells).toHaveLength(MAX_CELLS);
	});

	it('does not take a name from the prototype of an object for a shared cell', () => {
		expect(refusal(value(['constructor']), [])).toBe('Cell 1: there is no shared cell "constructor".');
		expect(refusal(value(['__proto__']), [])).toBe('Cell 1: there is no shared cell "__proto__".');
	});
});

describe('cleanText', () => {
	it('turns control characters into spaces and cuts a long text', () => {
		expect(cleanText(' a\nb\tc d ')).toBe('a b c d');
		expect(cleanText('x'.repeat(300))).toHaveLength(200);
		expect(cleanText('x'.repeat(300)).endsWith('...')).toBe(true);
	});
});

describe('cycled', () => {
	const step = (input: unknown, index: number, by: 1 | -1 = 1, presets = PRESETS, count = 0) => cycled(input, drawn(input, presets, count), index, by);

	it('moves a cell to the next state, and from the last to the first', () => {
		expect(step(value(['ok', 'down']), 0)).toEqual(value(['warn', 'down']));
		expect(step(value(['ok', 'down']), 1)).toEqual(value(['ok', 'ok']));
	});

	it('moves back with a step of -1', () => {
		expect(step(value(['ok']), 0, -1)).toEqual(value(['down']));
		expect(step(value(['down']), 0, -1)).toEqual(value(['warn']));
	});

	it('keeps the other fields of a cell which is an object', () => {
		expect(step(value([{ use: 'ok', tip: 'Rack 4' }]), 0)).toEqual(value([{ use: 'warn', tip: 'Rack 4' }]));
	});

	it('keeps everything else of the value as it was written', () => {
		const input = { version: 1, stamp: 'kept', data: { columns: 2, shared: { fix: { color: '#000' } }, cells: ['ok', null, { color: '#111' }] } };
		const output = step(input, 0);

		expect(output).toEqual({ version: 1, stamp: 'kept', data: { columns: 2, shared: { fix: { color: '#000' } }, cells: ['warn', null, { color: '#111' }] } });
		expect(input.data.cells[0]).toBe('ok');
	});

	it('follows the cycle of the value, and brings a cell from outside it to its start', () => {
		const input = value(['ok', 'warn', 'down'], { cycle: ['ok', 'warn'] });

		expect((step(input, 1) as typeof input).data.cells).toEqual(['ok', 'ok', 'down']);
		expect((step(input, 2) as typeof input).data.cells).toEqual(['ok', 'warn', 'ok']);
		expect((step(input, 2, -1) as typeof input).data.cells).toEqual(['ok', 'warn', 'warn']);
	});

	it('leaves alone a cell which is written out, a locked one and an empty place', () => {
		const input = value([{ color: '#111' }, { use: 'ok', locked: true }, null]);

		expect(step(input, 0)).toBeNull();
		expect(step(input, 1)).toBeNull();
		expect(step(input, 2)).toBeNull();
		expect(step(input, 9)).toBeNull();
	});

	it('changes nothing where there is one state only', () => {
		expect(step(value(['ok']), 0, 1, [PRESETS[0]!])).toBeNull();
	});

	it('stores the cells of an empty field with the first click', () => {
		expect(step(null, 1, 1, PRESETS, 3)).toEqual(value(['ok', 'warn', 'ok']));
	});

	it('stores an object for a value which arrived as text', () => {
		expect(step(JSON.stringify(value(['ok'])), 0)).toEqual(value(['warn']));
	});
});

describe('assigned', () => {
	const give = (input: unknown, index: number, name: string, presets = PRESETS, count = 0) => assigned(input, drawn(input, presets, count), index, name);

	it('puts a cell into the state which is named', () => {
		expect(give(value(['ok', 'ok']), 1, 'down')).toEqual(value(['ok', 'down']));
		expect(give(value([{ use: 'ok', tip: 'Rack 4' }]), 0, 'down')).toEqual(value([{ use: 'down', tip: 'Rack 4' }]));
	});

	it('changes nothing for the state a cell is in already', () => {
		expect(give(value(['ok']), 0, 'ok')).toBeNull();
		expect(give(value([{ use: 'warn' }]), 0, 'warn')).toBeNull();
		expect(give(null, 0, 'ok', PRESETS, 2)).toBeNull();
	});

	it('gives only a state of the cycle', () => {
		expect(give(value(['ok'], { cycle: ['ok', 'warn'] }), 0, 'down')).toBeNull();
		expect(give(value(['ok']), 0, 'nope')).toBeNull();
	});

	it('leaves alone a cell which is written out, a locked one and an empty place', () => {
		const input = value([{ color: '#111' }, { use: 'ok', locked: true }, null]);

		expect(give(input, 0, 'warn')).toBeNull();
		expect(give(input, 1, 'warn')).toBeNull();
		expect(give(input, 2, 'warn')).toBeNull();
	});

	it('stores every cell of an empty field with the first one which is given a state', () => {
		expect(give(null, 2, 'down', PRESETS, 3)).toEqual(value(['ok', 'ok', 'down']));
	});

	it('paints onto the value the cell before left, with the mosaic the drag began with', () => {
		const start = value(['ok', 'ok', 'ok']);
		const mosaic = drawn(start);

		const first = assigned(start, mosaic, 0, 'down');
		const second = assigned(first, mosaic, 2, 'down');

		expect(second).toEqual(value(['down', 'ok', 'down']));
		expect(assigned(second, mosaic, 2, 'down')).toBeNull();
	});

	it('paints an empty field from its first cell on', () => {
		const mosaic = drawn(null, PRESETS, 3);

		const first = assigned(null, mosaic, 0, 'warn');
		expect(assigned(first, mosaic, 1, 'warn')).toEqual(value(['warn', 'warn', 'ok']));
	});
});

describe('tally', () => {
	it('counts the cells of each state, and leaves out those without one', () => {
		const counts = tally(drawn(value(['ok', 'ok', 'down', null, { color: '#111' }, { use: 'ok' }])));
		expect([...counts]).toEqual([
			['ok', 3],
			['down', 1],
		]);
	});
});
