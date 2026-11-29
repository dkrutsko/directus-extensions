import { describe, expect, it } from 'vitest';
import { MAX_CELLS, NEUTRAL, assigned, cleanText, dragged, isColor, read, scaled, seeThrough, sizeText, tally } from '../src/grid';
import type { StatusGrid, Preset } from '../src/grid';

const PRESETS: Preset[] = [
	{ name: 'ok', cell: { color: '#2ECDA7', tip: 'Healthy' } },
	{ name: 'warn', cell: { color: '#FFA439', tip: 'Degraded' } },
	{ name: 'down', cell: { color: '#E35169', tip: 'Down' } },
];

const value = (cells: unknown[], rest: Record<string, unknown> = {}) => ({ version: 1, data: { ...rest, cells } });

function drawn(input: unknown, presets = PRESETS, count = 0): StatusGrid {
	const reading = read(input, presets, count);
	if (!reading.ok) throw new Error(reading.message);
	if (!reading.grid) throw new Error('nothing to draw');
	return reading.grid;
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
		expect(read(null)).toEqual({ ok: true, grid: null });
		expect(read(undefined, PRESETS)).toEqual({ ok: true, grid: null });
		expect(read('', PRESETS, 4)).toMatchObject({ ok: true });
	});

	it('draws the cells of an empty field in the first state, where the options give a number of them', () => {
		const grid = drawn(null, PRESETS, 3);

		expect(grid.cells).toHaveLength(3);
		expect(grid.cells.every((cell) => cell?.state === 'ok')).toBe(true);
		expect(read(null, [], 3)).toEqual({ ok: true, grid: null });
	});

	it('reads a name as the shared cell of that name', () => {
		const [first, second] = drawn(value(['ok', 'down'])).cells;

		expect(first).toEqual({ fill: { pattern: 'solid', color: '#2ECDA7', accent: null, angle: null }, background: null, tip: 'Healthy', state: 'ok', lockState: false, lockScale: false, scale: 1, minScale: 0, maxScale: 1 });
		expect(second?.state).toBe('down');
	});

	it('lets a cell change fields of the shared cell it uses', () => {
		const [cell] = drawn(value([{ use: 'warn', tip: 'Since Tuesday', lockState: true }])).cells;

		expect(cell).toMatchObject({ state: 'warn', tip: 'Since Tuesday', lockState: true, lockScale: false, fill: { color: '#FFA439' } });
	});

	it('reads the two locks of a cell each on its own, and hands those of a state on to its cells', () => {
		const grid = drawn(value([{ use: 'ok', lockScale: true }, 'held', { use: 'held', lockState: null }, { use: 'ok', locked: true }], { shared: { held: { lockState: true, lockScale: true } } }));

		expect(grid.cells.map((cell) => [cell?.lockState, cell?.lockScale])).toEqual([[false, true], [true, true], [false, true], [false, false]]);
	});

	it('takes away an inherited field which is set to null', () => {
		const [cell] = drawn(value([{ use: 'warn', tip: null, color: null }])).cells;

		expect(cell).toMatchObject({ state: 'warn', tip: null, fill: { pattern: 'solid', color: NEUTRAL } });
	});

	it('reads a cell which is written out, without a state', () => {
		const [cell] = drawn(value([{ color: { type: 'split', colors: ['#111', '#222'] }, tip: 'Own' }])).cells;

		expect(cell).toEqual({ fill: { pattern: 'split', color: '#111', accent: '#222', angle: null }, background: null, tip: 'Own', state: null, lockState: false, lockScale: false, scale: 1, minScale: 0, maxScale: 1 });
	});

	it('keeps an empty place', () => {
		expect(drawn(value(['ok', null, 'ok'])).cells[1]).toBeNull();
	});

	it("lays the value's shared cells over those of the field, by name", () => {
		const grid = drawn(value(['down', 'fix'], { shared: { down: { color: '#000' }, fix: { use: 'warn', tip: 'Maintenance' } } }));

		expect(grid.states.map((state) => state.name)).toEqual(['ok', 'warn', 'down', 'fix']);
		expect(grid.cells[0]).toMatchObject({ fill: { color: '#000' }, tip: null });
		expect(grid.cells[1]).toMatchObject({ fill: { color: '#FFA439' }, tip: 'Maintenance', state: 'fix' });
	});

	it('reads the scale of a cell, which is 1 unless the cell or its state says otherwise', () => {
		const shared = { small: { use: 'ok', scale: 0.5 } };
		const cells = drawn(value(['ok', { use: 'ok', scale: 0.25 }, 'small', { use: 'small', scale: null }, { color: '#111', scale: 0 }], { shared })).cells;

		expect(cells.map((cell) => cell?.scale)).toEqual([1, 0.25, 0.5, 1, 0]);
		expect(drawn(value([], { shared })).states.map((state) => state.scale)).toEqual([1, 1, 1, 0.5]);
	});

	it('offers every state as a choice, or the choices the value names', () => {
		expect(drawn(value([])).choices).toEqual(['ok', 'warn', 'down']);
		expect(drawn(value([], { choices: ['warn', 'ok'] })).choices).toEqual(['warn', 'ok']);
	});

	it('never offers a reserved state, whoever names it, and still lists it', () => {
		const presets: Preset[] = [...PRESETS, { name: 'lost', cell: { color: '#111111', tip: 'Lost', reserved: true } }];
		const grid = drawn(value(['lost']), presets);

		expect(grid.choices).toEqual(['ok', 'warn', 'down']);
		expect(grid.states.map((state) => [state.name, state.reserved])).toEqual([['ok', false], ['warn', false], ['down', false], ['lost', true]]);
		expect(grid.cells[0]).toEqual({ fill: { pattern: 'solid', color: '#111111', accent: null, angle: null }, background: null, tip: 'Lost', state: 'lost', lockState: false, lockScale: false, scale: 1, minScale: 0, maxScale: 1 });
		expect(drawn(value([], { choices: ['lost', 'ok'] }), presets).choices).toEqual(['ok']);
	});

	it('lets a value reserve a state, hands that on to a shared cell which uses it, and takes it away for null', () => {
		const shared = { down: { color: '#E35169', reserved: true }, worse: { use: 'down' }, fine: { use: 'down', reserved: null }, open: { use: 'down', reserved: false } };

		expect(drawn(value([], { shared })).choices).toEqual(['ok', 'warn', 'fine', 'open']);
		expect(refusal(value([], { shared: { a: { reserved: 'yes' } } }))).toBe('The shared cell "a": "reserved" must be true or false.');
	});

	it('draws an empty field in the first state, reserved or not', () => {
		const grid = drawn(null, [{ name: 'new', cell: { reserved: true } }, ...PRESETS], 2);

		expect(grid.cells.map((cell) => cell?.state)).toEqual(['new', 'new']);
		expect(grid.choices).toEqual(['ok', 'warn', 'down']);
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
			{ pattern: 'solid', color: '#111', accent: null, angle: null },
			{ pattern: 'hollow', color: '#111', accent: null, angle: null },
			{ pattern: 'dot', color: '#111', accent: 'var(--theme--background)', angle: null },
			{ pattern: 'stripes', color: '#111', accent: '#222', angle: null },
		]);
	});

	it('reads the angle of a split and of stripes, as the angle of a line', () => {
		const angle = (color: unknown) => drawn(value([{ color }])).cells[0]?.fill.angle;

		expect(angle({ type: 'split', colors: ['#111', '#222'], angle: 90 })).toBe(90);
		expect(angle({ type: 'stripes', colors: ['#111', '#222'], angle: 0 })).toBe(0);
		expect(angle({ type: 'stripes', colors: ['#111', '#222'], angle: 22.5 })).toBe(22.5);
		expect(angle({ type: 'split', colors: ['#111', '#222'] })).toBeNull();
		expect(angle({ type: 'split', colors: ['#111', '#222'], angle: null })).toBeNull();

		// A line at 200 degrees is the line at 20, one at 180 lies flat, and one at -45 rises to the left.
		expect(angle({ type: 'split', colors: ['#111', '#222'], angle: 200 })).toBe(20);
		expect(angle({ type: 'split', colors: ['#111', '#222'], angle: 180 })).toBe(0);
		expect(angle({ type: 'split', colors: ['#111', '#222'], angle: -45 })).toBe(135);
		expect(angle({ type: 'split', colors: ['#111', '#222'], angle: 179.999 })).toBe(0);

		// The patterns without a direction have none, whatever they are given.
		expect(angle({ type: 'dot', colors: ['#111', '#222'], angle: 90 })).toBeNull();
		expect(angle({ type: 'checker', colors: ['#111', '#222'], angle: 'up' })).toBeNull();
		expect(refusal(value([{ color: { type: 'split', colors: ['#111', '#222'], angle: '90' } }]))).toBe('Cell 1: "angle" must be a number of degrees.');
		expect(refusal(value([{ color: { type: 'stripes', colors: ['#111', '#222'], angle: Infinity } }]))).toBe('Cell 1: "angle" must be a number of degrees.');
	});

	it('reads a checkerboard of two colours, and a hollow cell with a colour of its own inside', () => {
		const fill = (color: unknown) => drawn(value([{ color }])).cells[0]?.fill;

		expect(fill({ type: 'checker', colors: ['#111', '#222'] })).toEqual({ pattern: 'checker', color: '#111', accent: '#222', angle: null });
		expect(fill({ type: 'hollow', colors: ['#111', '#222'] })).toEqual({ pattern: 'hollow', color: '#111', accent: '#222', angle: null });
		expect(fill({ type: 'hollow', colors: ['#111'] })).toEqual({ pattern: 'hollow', color: '#111', accent: null, angle: null });
		expect(refusal(value([{ color: { type: 'hollow', colors: [] } }]))).toBe('Cell 1: "hollow" needs one color or two in "colors".');
	});

	it('reads every pattern with one colour or two, and one colour which is not in a list', () => {
		const fill = (color: unknown) => drawn(value([{ color }])).cells[0]?.fill;

		for (const type of ['split', 'dot', 'stripes', 'checker', 'hollow']) {
			// One colour: the second is none, which is drawn as a tint of the first.
			expect(fill({ type, colors: ['#111'] }), type).toEqual({ pattern: type, color: '#111', accent: null, angle: null });
			expect(fill({ type, colors: '#111' }), type).toEqual({ pattern: type, color: '#111', accent: null, angle: null });
			expect(fill({ type, colors: ['#111', '#222'] }), type).toEqual({ pattern: type, color: '#111', accent: '#222', angle: null });
		}

		// A solid cell takes a second colour and does nothing with it.
		expect(fill({ type: 'solid', colors: ['#111', '#222'] })).toEqual({ pattern: 'solid', color: '#111', accent: null, angle: null });
		expect(fill({ type: 'solid', colors: 'var(--theme--primary)' })).toEqual({ pattern: 'solid', color: 'var(--theme--primary)', accent: null, angle: null });

		// One colour keeps its angle.
		expect(fill({ type: 'stripes', colors: '#111', angle: 90 })).toEqual({ pattern: 'stripes', color: '#111', accent: null, angle: 90 });

		for (const colors of [[], ['#111', '#222', '#333'], undefined, null, 4, {}]) {
			expect(refusal(value([{ color: { type: 'checker', colors } }])), JSON.stringify(colors)).toBe('Cell 1: "checker" needs one color or two in "colors".');
		}
		expect(refusal(value([{ color: { type: 'split', colors: 'red' } }]))).toBe('Cell 1: "red" is not a hex color or a theme variable.');
		expect(refusal(value([{ color: { type: 'split', colors: ['#111', 'red'] } }]))).toBe('Cell 1: "red" is not a hex color or a theme variable.');
	});

	it('reads the background of a cell, which the field, a shared cell and the cell each set over the one before', () => {
		const shared = { plain: { color: '#111' }, lit: { color: '#111', background: '#EEEEEE' }, bare: { use: 'lit', background: null }, dim: { use: 'lit' } };
		const cells = ['plain', 'lit', 'bare', 'dim', { use: 'lit', background: 'var(--theme--background-normal)' }, { use: 'lit', background: null }, { color: '#222' }, { color: '#222', background: '#00000022' }];
		const backgrounds = (field: string | null) => {
			const reading = read(value(cells, { shared }), [], 0, { background: field });
			if (!reading.ok || !reading.grid) throw new Error('not read');
			return reading.grid.cells.map((cell) => cell?.background);
		};

		// Without one of the field: only what the value says.
		expect(backgrounds(null)).toEqual([null, '#EEEEEE', null, '#EEEEEE', 'var(--theme--background-normal)', null, null, '#00000022']);

		// With one of the field: every cell has it, the ones which are written out too, until something sets another
		// or takes it away.
		expect(backgrounds('#DDDDDD')).toEqual(['#DDDDDD', '#EEEEEE', null, '#EEEEEE', 'var(--theme--background-normal)', null, '#DDDDDD', '#00000022']);

		// One of the field which is no colour counts as none.
		expect(backgrounds('grey')).toEqual(backgrounds(null));

		// A shared cell of the field's options hands its own on, and an empty field draws with it.
		const presets: Preset[] = [{ name: 'ok', cell: { color: '#2ECDA7', background: '#CCCCCC' } }, { name: 'off', cell: { color: '#111' } }];
		expect(drawn(value(['ok', 'off', { use: 'ok', background: '#111' }]), presets).cells.map((cell) => cell?.background)).toEqual(['#CCCCCC', null, '#111']);
		expect(drawn(null, presets, 2).cells.map((cell) => cell?.background)).toEqual(['#CCCCCC', '#CCCCCC']);

		expect(refusal(value([{ background: 'grey' }]))).toBe('Cell 1: "background" must be a hex color or a theme variable.');
		expect(refusal(value([{ background: { type: 'solid', colors: ['#111'] } }]))).toBe('Cell 1: "background" must be a hex color or a theme variable.');
	});

	it('keeps the background of a cell which is painted or resized', () => {
		const input = value([{ use: 'ok', background: '#EEE' }]);

		expect(assigned(input, drawn(input), 0, 'down')).toEqual(value([{ use: 'down', background: '#EEE' }]));
		expect(scaled(input, drawn(input), 0, 0.5)).toEqual(value([{ use: 'ok', background: '#EEE', scale: 0.5 }]));
	});

	it('ignores what the format does not know', () => {
		const grid = drawn({ version: 1, stamp: 'x', data: { cells: [{ use: 'ok', weight: 3 }], extra: true } });
		expect(grid.cells[0]?.state).toBe('ok');
	});

	it('refuses a value which is not the format, and names the place', () => {
		expect(refusal([])).toBe('The value is not a status grid of version 1.');
		expect(refusal({ version: 2, data: { cells: [] } })).toBe('The value is not a status grid of version 1.');
		expect(refusal({ version: 1 })).toBe('"data" must be an object.');
		expect(refusal({ version: 1, data: {} })).toBe('"cells" must be a list.');
		expect(refusal(value(['ok', 'missing']))).toBe('Cell 2: there is no shared cell "missing".');
		expect(refusal(value([7]))).toBe('Cell 1 must be the name of a shared cell, an object or null.');
		expect(refusal(value([{ color: 'red' }]))).toBe('Cell 1: "red" is not a hex color or a theme variable.');
		expect(refusal(value([{ color: { type: 'zebra', colors: ['#111'] } }]))).toContain('must be one of solid, split, dot, stripes, checker, hollow');
		expect(refusal(value([{ color: { type: 'split', colors: [] } }]))).toBe('Cell 1: "split" needs one color or two in "colors".');
		expect(refusal(value([{ tip: 4 }]))).toBe('Cell 1: "tip" must be text.');
		expect(refusal(value([{ lockState: 'yes' }]))).toBe('Cell 1: "lockState" must be true or false.');
		expect(refusal(value([{ lockScale: 1 }]))).toBe('Cell 1: "lockScale" must be true or false.');
		expect(refusal(value([{ use: 4 }]))).toBe('Cell 1: "use" must be the name of a shared cell.');
		expect(refusal(value([], { columns: 0 }))).toBe('"columns" must be a whole number from 1 to 1000.');
		expect(refusal(value([], { choices: ['ok', 'nope'] }))).toBe('"choices": there is no shared cell "nope".');
		expect(refusal(value([{ use: 'ok', scale: 1.5 }]))).toBe('Cell 1: "scale" must be a number from 0 to 1.');
		expect(refusal(value([{ use: 'ok', scale: '1' }]))).toBe('Cell 1: "scale" must be a number from 0 to 1.');
		expect(refusal(value([{ use: 'ok', scale: Number.NaN }]))).toBe('Cell 1: "scale" must be a number from 0 to 1.');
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

	it('gives only one of the choices', () => {
		expect(give(value(['ok'], { choices: ['ok', 'warn'] }), 0, 'down')).toBeNull();
		expect(give(value(['ok']), 0, 'nope')).toBeNull();
	});

	it('never gives a reserved state, but paints over a cell which is in one', () => {
		const presets: Preset[] = [...PRESETS, { name: 'lost', cell: { reserved: true } }];

		expect(give(value(['ok']), 0, 'lost', presets)).toBeNull();
		expect(give(value(['lost']), 0, 'ok', presets)).toEqual(value(['ok']));
	});

	it('leaves alone a cell which is written out, one whose state is locked and an empty place', () => {
		const input = value([{ color: '#111' }, { use: 'ok', lockState: true }, null]);

		expect(give(input, 0, 'warn')).toBeNull();
		expect(give(input, 1, 'warn')).toBeNull();
		expect(give(input, 2, 'warn')).toBeNull();
	});

	it('paints a cell whose size alone is locked', () => {
		expect(give(value([{ use: 'ok', lockScale: true }]), 0, 'warn')).toEqual(value([{ use: 'warn', lockScale: true }]));
	});

	it('stores every cell of an empty field with the first one which is given a state', () => {
		expect(give(null, 2, 'down', PRESETS, 3)).toEqual(value(['ok', 'ok', 'down']));
	});

	it('paints onto the value the cell before left, with the status grid the drag began with', () => {
		const start = value(['ok', 'ok', 'ok']);
		const grid = drawn(start);

		const first = assigned(start, grid, 0, 'down');
		const second = assigned(first, grid, 2, 'down');

		expect(second).toEqual(value(['down', 'ok', 'down']));
		expect(assigned(second, grid, 2, 'down')).toBeNull();
	});

	it('paints an empty field from its first cell on', () => {
		const grid = drawn(null, PRESETS, 3);

		const first = assigned(null, grid, 0, 'warn');
		expect(assigned(first, grid, 1, 'warn')).toEqual(value(['warn', 'warn', 'ok']));
	});
});

describe('assigned and what it keeps', () => {
	const give = (input: unknown, index: number, name: string) => assigned(input, drawn(input), index, name);

	it('keeps the other fields of a cell which is an object, its scale among them', () => {
		expect(give(value([{ use: 'ok', tip: 'Rack 4', scale: 0.4 }]), 0, 'warn')).toEqual(value([{ use: 'warn', tip: 'Rack 4', scale: 0.4 }]));
	});

	it('keeps everything else of the value as it was written', () => {
		const input = { version: 1, stamp: 'kept', data: { columns: 2, shared: { fix: { color: '#000' } }, cells: ['ok', null, { color: '#111' }] } };
		const output = give(input, 0, 'warn');

		expect(output).toEqual({ version: 1, stamp: 'kept', data: { columns: 2, shared: { fix: { color: '#000' } }, cells: ['warn', null, { color: '#111' }] } });
		expect(input.data.cells[0]).toBe('ok');
	});

	it('stores an object for a value which arrived as text', () => {
		expect(give(JSON.stringify(value(['ok'])), 0, 'warn')).toEqual(value(['warn']));
	});
});

describe('the limits of a scale', () => {
	const scales = (input: unknown, defaults = {}, presets = PRESETS) => {
		const reading = read(input, presets, 0, defaults);
		if (!reading.ok || !reading.grid) throw new Error(reading.ok ? 'nothing to draw' : reading.message);
		return reading.grid.cells.map((cell) => (cell ? [cell.scale, cell.minScale, cell.maxScale] : null));
	};

	it('draws a cell within its limits, whatever scale the value gives it', () => {
		const cells = ['ok', { use: 'ok', scale: 0.6 }, { use: 'ok', scale: 0.1 }, { use: 'ok', scale: 0 }, { color: '#111', scale: 0.9 }];

		// Without limits: as written, and 1 where nothing is written.
		expect(scales(value(cells))).toEqual([[1, 0, 1], [0.6, 0, 1], [0.1, 0, 1], [0, 0, 1], [0.9, 0, 1]]);

		// With those of the field, which every cell has, the ones which are written out too.
		expect(scales(value(cells), { minScale: 0.5, maxScale: 0.75 })).toEqual([[0.75, 0.5, 0.75], [0.6, 0.5, 0.75], [0.5, 0.5, 0.75], [0.5, 0.5, 0.75], [0.75, 0.5, 0.75]]);
	});

	it('hands the limits down from the field to a shared cell to the cell, each over the one before', () => {
		const shared = { wide: { color: '#111', minScale: 0.2, maxScale: 0.9 }, low: { use: 'wide', maxScale: 0.4 }, free: { use: 'wide', minScale: null, maxScale: null } };
		const cells = ['wide', 'low', 'free', { use: 'wide', scale: 0.1 }, { use: 'wide', scale: 0.1, minScale: 0 }, { use: 'low', maxScale: 1 }, { use: 'wide', minScale: null }];

		expect(scales(value(cells, { shared }), { minScale: 0.5, maxScale: 0.75 })).toEqual([
			[0.9, 0.2, 0.9],
			[0.4, 0.2, 0.4],
			// `null` takes a limit away altogether: not back to that of the field.
			[1, 0, 1],
			[0.2, 0.2, 0.9],
			[0.1, 0, 0.9],
			[1, 0.2, 1],
			[0.9, 0, 0.9],
		]);

		// A state of the field's options hands its own on, and an empty field is drawn within them.
		const presets: Preset[] = [{ name: 'ok', cell: { color: '#2ECDA7', maxScale: 0.5 } }];
		expect(scales(value(['ok', { use: 'ok', maxScale: 0.8 }]), {}, presets)).toEqual([[0.5, 0, 0.5], [0.8, 0, 0.8]]);
		expect(drawn(null, presets, 2).cells.map((cell) => cell?.scale)).toEqual([0.5, 0.5]);
	});

	it('holds a cell at the most where its least comes out above it', () => {
		expect(scales(value([{ use: 'ok', scale: 0.9, maxScale: 0.3 }]), { minScale: 0.5 })).toEqual([[0.3, 0.3, 0.3]]);
	});

	it('takes limits from 0 to 1 only, and those of the field which are none as not set', () => {
		expect(refusal(value([{ minScale: 2 }]))).toBe('Cell 1: "minScale" must be a number from 0 to 1.');
		expect(refusal(value([{ maxScale: '0.5' }]))).toBe('Cell 1: "maxScale" must be a number from 0 to 1.');
		expect(refusal(value([], { shared: { a: { maxScale: -1 } } }))).toBe('The shared cell "a": "maxScale" must be a number from 0 to 1.');
		expect(scales(value(['ok']), { minScale: 5, maxScale: null, background: 4 })).toEqual([[1, 0, 1]]);
	});

	it('keeps the scale of a state as it was written, for a cell with limits of its own', () => {
		const grid = drawn(value(['small', { use: 'small', minScale: 0 }], { shared: { small: { color: '#111', scale: 0.1, minScale: 0.5 } } }));

		expect(grid.states.find((state) => state.name === 'small')?.scale).toBe(0.1);
		expect(grid.cells.map((cell) => cell?.scale)).toEqual([0.5, 0.1]);
	});
});

describe('dragged', () => {
	it('covers the whole way in a hundred pixels at a sensitivity of 1', () => {
		expect(dragged(0, 100, 1)).toBe(1);
		expect(dragged(1, -50, 1)).toBe(0.5);
		expect(dragged(0.5, 25, 2)).toBe(1);
		expect(dragged(0.5, 10, 0.5)).toBeCloseTo(0.55, 10);
	});

	it('is ten times finer with Shift', () => {
		expect(dragged(0.5, 100, 1, true)).toBeCloseTo(0.6, 10);
	});

	it('stays from 0 to 1, and adds up movements of less than a hundredth', () => {
		expect(dragged(0.9, 500, 1)).toBe(1);
		expect(dragged(0.1, -500, 1)).toBe(0);

		let scale = 0.5;
		for (let move = 0; move < 10; move++) scale = dragged(scale, 0.4, 1);
		expect(scale).toBeCloseTo(0.54, 10);
	});

	it('does not move for what is no number', () => {
		expect(dragged(0.5, Number.NaN, 1)).toBe(0.5);
		expect(dragged(Number.NaN, 10, 1)).toBeCloseTo(1, 10);
	});
});

describe('dragged within limits', () => {
	it('stops at the least and at the most of the cell', () => {
		expect(dragged(0.6, -100, 1, false, 0.5, 0.75)).toBe(0.5);
		expect(dragged(0.6, 100, 1, false, 0.5, 0.75)).toBe(0.75);
		expect(dragged(0.6, 5, 1, false, 0.5, 0.75)).toBeCloseTo(0.65, 9);

		// A cell which is outside them begins at the nearer one.
		expect(dragged(0.1, 5, 1, false, 0.5, 0.75)).toBeCloseTo(0.55, 9);
		expect(dragged(Number.NaN, -5, 1, false, 0.5, 0.75)).toBeCloseTo(0.7, 9);
	});
});

describe('scaled within limits', () => {
	const limited = (cells: unknown[], rest: Record<string, unknown> = {}) => {
		const input = value(cells, rest);
		const reading = read(input, PRESETS, 0, { minScale: 0.5, maxScale: 0.75 });
		if (!reading.ok || !reading.grid) throw new Error('not read');
		return { input, grid: reading.grid };
	};

	it('writes no scale below the least or above the most of the cell', () => {
		const { input, grid } = limited([{ use: 'ok', scale: 0.6 }]);

		expect(scaled(input, grid, 0, 0.1)).toEqual(value([{ use: 'ok', scale: 0.5 }]));
		expect(scaled(input, grid, 0, 0.7)).toEqual(value([{ use: 'ok', scale: 0.7 }]));
		expect(scaled(input, grid, 0, 0.6)).toBeNull();
	});

	it('takes the scale out of a cell which is back where it would be without one: at the most', () => {
		// Without a scale of its own the cell has 1, which its limits hold at 0.75.
		const { input, grid } = limited([{ use: 'ok', scale: 0.6 }, 'ok']);

		expect(scaled(input, grid, 0, 1)).toEqual(value(['ok', 'ok']));
		expect(scaled(input, grid, 1, 1)).toBeNull();
		expect(scaled(input, grid, 1, 0.75)).toBeNull();
		expect(scaled(input, grid, 1, 0.6)).toEqual(value([{ use: 'ok', scale: 0.6 }, { use: 'ok', scale: 0.6 }]));
	});

	it('brings a cell which was written outside its limits into them with the first change', () => {
		const { input, grid } = limited([{ use: 'ok', scale: 0.1 }]);

		// It is drawn at the least, so a scale of the least is no change, and any other is written.
		expect(scaled(input, grid, 0, 0.5)).toBeNull();
		expect(scaled(input, grid, 0, 0.55)).toEqual(value([{ use: 'ok', scale: 0.55 }]));
	});

	it('holds a scale to a limit which is finer than a hundredth', () => {
		const input = value([{ use: 'ok', scale: 0.5, minScale: 0.333 }]);

		expect(scaled(input, drawn(input), 0, 0)).toEqual(value([{ use: 'ok', scale: 0.333, minScale: 0.333 }]));
	});
});

describe('scaled', () => {
	const size = (input: unknown, index: number, scale: number, presets = PRESETS, count = 0) => scaled(input, drawn(input, presets, count), index, scale);

	it('turns a name into an object with the scale, in hundredths', () => {
		expect(size(value(['ok', 'warn']), 1, 0.5)).toEqual(value(['ok', { use: 'warn', scale: 0.5 }]));
		expect(size(value(['ok']), 0, 0.3333)).toEqual(value([{ use: 'ok', scale: 0.33 }]));
		expect(size(value(['ok']), 0, 0.1 + 0.2)).toEqual(value([{ use: 'ok', scale: 0.3 }]));
	});

	it('keeps the other fields of a cell which is an object', () => {
		expect(size(value([{ use: 'ok', tip: 'Rack 4', scale: 0.4 }]), 0, 0.6)).toEqual(value([{ use: 'ok', tip: 'Rack 4', scale: 0.6 }]));
		expect(size(value([{ color: '#111' }]), 0, 0)).toEqual(value([{ color: '#111', scale: 0 }]));
	});

	it('stays from 0 to 1', () => {
		expect(size(value(['ok']), 0, -3)).toEqual(value([{ use: 'ok', scale: 0 }]));
		expect(size(value([{ use: 'ok', scale: 0.5 }]), 0, 7)).toEqual(value(['ok']));
	});

	it('drops a scale which is the one the cell would have anyway, and the object with it where nothing else is left', () => {
		expect(size(value([{ use: 'ok', scale: 0.5 }]), 0, 1)).toEqual(value(['ok']));
		expect(size(value([{ use: 'ok', tip: 'Rack 4', scale: 0.5 }]), 0, 1)).toEqual(value([{ use: 'ok', tip: 'Rack 4' }]));
		expect(size(value([{ color: '#111', scale: 0.5 }]), 0, 1)).toEqual(value([{ color: '#111' }]));
	});

	it('measures against the scale of the state where that has one', () => {
		const shared = { small: { use: 'ok', scale: 0.5 } };

		expect(size(value(['small'], { shared }), 0, 0.5)).toBeNull();
		expect(size(value(['small'], { shared }), 0, 1)).toEqual(value([{ use: 'small', scale: 1 }], { shared }));
		expect(size(value([{ use: 'small', scale: 1 }], { shared }), 0, 0.5)).toEqual(value(['small'], { shared }));
	});

	it('changes nothing for the scale a cell has already', () => {
		expect(size(value(['ok']), 0, 1)).toBeNull();
		expect(size(value([{ use: 'ok', scale: 0.5 }]), 0, 0.501)).toBeNull();
	});

	it('leaves alone a cell whose size is locked and an empty place, but resizes a cell which is written out', () => {
		const input = value([{ use: 'ok', lockScale: true }, null, { color: '#111' }]);

		expect(size(input, 0, 0.5)).toBeNull();
		expect(size(input, 1, 0.5)).toBeNull();
		expect(size(input, 9, 0.5)).toBeNull();
		expect(size(input, 2, 0.5)).toEqual(value([{ use: 'ok', lockScale: true }, null, { color: '#111', scale: 0.5 }]));
	});

	it('resizes a cell whose state alone is locked', () => {
		expect(size(value([{ use: 'ok', lockState: true }]), 0, 0.5)).toEqual(value([{ use: 'ok', lockState: true, scale: 0.5 }]));
	});

	it('stores every cell of an empty field with the first one which is resized', () => {
		expect(size(null, 1, 0.5, PRESETS, 3)).toEqual(value(['ok', { use: 'ok', scale: 0.5 }, 'ok']));
	});

	it('resizes onto the value the movement before left, and keeps the rest of the value', () => {
		const start = { version: 1, stamp: 'kept', data: { columns: 2, cells: ['ok', 'ok'] } };
		const grid = drawn(start);
		const first = scaled(start, grid, 0, 0.8);

		expect(scaled(first, grid, 0, 0.6)).toEqual({ version: 1, stamp: 'kept', data: { columns: 2, cells: [{ use: 'ok', scale: 0.6 }, 'ok'] } });
		expect(start.data.cells[0]).toBe('ok');
	});
});

describe('seeThrough', () => {
	const fill = (color: unknown) => {
		const reading = read({ version: 1, data: { cells: [{ color }] } });
		if (!reading.ok || !reading.grid) throw new Error('not read');
		return reading.grid.cells[0]!.fill;
	};

	it('is a pattern of one colour, whose second is a tint', () => {
		for (const type of ['split', 'dot', 'stripes', 'checker', 'hollow']) {
			expect(seeThrough(fill({ type, colors: '#111111' })), type).toBe(true);
			expect(seeThrough(fill({ type, colors: ['#111111', '#222222'] })), type).toBe(false);
		}
	});

	it('is a hex colour with an alpha, the first or the second', () => {
		expect(seeThrough(fill('#11111180'))).toBe(true);
		expect(seeThrough(fill('#1118'))).toBe(true);
		expect(seeThrough(fill({ type: 'split', colors: ['#111111', '#22222280'] }))).toBe(true);
	});

	it('is not a solid colour, a colour of the theme or a solid cell with a second colour', () => {
		expect(seeThrough(fill('#111111'))).toBe(false);
		expect(seeThrough(fill('#111'))).toBe(false);
		expect(seeThrough(fill('var(--theme--primary)'))).toBe(false);
		expect(seeThrough(fill({ type: 'solid', colors: ['#111111', '#22222280'] }))).toBe(false);
		expect(seeThrough(fill(null))).toBe(false);
	});
});

describe('sizeText', () => {
	it('is the scale as a whole percentage, with a percent sign where no suffix is given', () => {
		expect(sizeText(0.52)).toBe('52%');
		expect(sizeText(1)).toBe('100%');
		expect(sizeText(0)).toBe('0%');
		expect(sizeText(0.005)).toBe('1%');
	});

	it('joins the prefix and the suffix on as they were typed', () => {
		expect(sizeText(0.52, 'Load: ', ' units')).toBe('Load: 52 units');
		expect(sizeText(0.52, '~')).toBe('~52%');
	});

	it('is a number between the two of the options, with as many decimals as asked for', () => {
		// From 50 to 500: a cell at nothing shows 50, one at its full size 500, one at half its size 275.
		expect(sizeText(0, '', ' GB', 50, 500)).toBe('50 GB');
		expect(sizeText(1, '', ' GB', 50, 500)).toBe('500 GB');
		expect(sizeText(0.5, 'P ', 'GB', 0, 500)).toBe('P 250GB');
		expect(sizeText(0.5, '', '', 50, 500)).toBe('275');

		expect(sizeText(0.75, '', ' GB', 50, 500, 1)).toBe('387.5 GB');
		expect(sizeText(1 / 3, '', '', 0, 1, 3)).toBe('0.333');
		expect(sizeText(0.52, '', '%', 0, 100, 2)).toBe('52.00%');

		// The numbers may run the other way, and below nothing.
		expect(sizeText(0.25, '', '', 100, 0)).toBe('75');
		expect(sizeText(0.5, '', '\u00b0', -40, 40)).toBe('0\u00b0');
		expect(sizeText(0.499, '', '', -40, 40)).toBe('0');

		// No more decimals than six, and none for what is no number.
		expect(sizeText(0.5, '', '', 0, 1, 20)).toBe('0.500000');
		expect(sizeText(0.5, '', '', 0, 100, Number.NaN)).toBe('50');
		expect(sizeText(0.5, '', '', 0, 100, -3)).toBe('50');
	});

	it('stays from 0 to 100, and is the full size for what is no number', () => {
		expect(sizeText(4)).toBe('100%');
		expect(sizeText(-1)).toBe('0%');
		expect(sizeText(Number.NaN)).toBe('100%');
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
