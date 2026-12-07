import { describe, expect, test } from 'vitest';
import {
	MAX_CELLS,
	MAX_LINK_LENGTH,
	destination,
	opens,
	NEUTRAL,
	assigned,
	cleanText,
	dragged,
	isColor,
	isEmpty,
	numberOf,
	paintable,
	read,
	resizable,
	restored,
	scaled,
	seeThrough,
	sizeText,
	stepOf,
	stepped,
	tally,
} from '../src/grid';
import type { StatusGrid, Preset } from '../src/grid';

const PRESETS: Preset[] = [
	{ name: 'ok', cell: { color: '#2ECDA7', tip: 'Healthy' } },
	{ name: 'warn', cell: { color: '#FFA439', tip: 'Degraded' } },
	{ name: 'down', cell: { color: '#E35169', tip: 'Down' } },
];

const value = (cells: unknown[], rest: Record<string, unknown> = {}) => ({ ...rest, cells });

function drawn(input: unknown, presets = PRESETS, count = 0, defaults = {}): StatusGrid {
	const reading = read(input, presets, count, defaults);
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
	test('takes hex colours and theme variables', () => {
		for (const color of ['#abc', '#ABCD', '#a1b2c3', '#a1b2c3d4', 'var(--theme--primary)', 'var(--theme--form--field--input--background)']) {
			expect(isColor(color), color).toBe(true);
		}
	});

	test('takes nothing else', () => {
		for (const color of ['red', '#12', '#12345', 'rgb(0,0,0)', 'var(--theme--primary, red)', 'var(--other)', 'url(x)', '#abc; x', '', 4, null]) {
			expect(isColor(color), String(color)).toBe(false);
		}
	});

	test('takes no variable which is none of the theme, and no text of any length', () => {
		for (const color of [
			'var(--theme---)',
			'var(--theme--)',
			'var(--theme--primary--)',
			'var(--theme--Primary)',
			'VAR(--theme--primary)',
			' var(--theme--primary)',
		]) {
			expect(isColor(color), color).toBe(false);
		}

		expect(isColor(`var(--theme--${'a'.repeat(60)})`)).toBe(true);
		expect(isColor(`var(--theme--${'a'.repeat(80)})`)).toBe(false);
	});
});

describe('numberOf', () => {
	test('is a number, or the text of a plain decimal one', () => {
		const numbers: [unknown, number][] = [
			[5, 5],
			[-2.5, -2.5],
			['5', 5],
			[' 2.5 ', 2.5],
			['-.5', -0.5],
			['1e3', 1000],
			['+7', 7],
		];

		for (const [given, number] of numbers) expect(numberOf(given), String(given)).toBe(number);
		expect(Object.is(numberOf(-0), 0)).toBe(true);
	});

	test('is nothing for anything else', () => {
		for (const given of ['0x10', 'Infinity', '', '  ', '1,5', '5px', Number.NaN, Number.POSITIVE_INFINITY, null, undefined, true, [5], {}]) {
			expect(numberOf(given), String(given)).toBeNull();
		}
	});
});

describe('isEmpty', () => {
	test('is what holds nothing: null, nothing at all, and text without a character', () => {
		for (const given of [null, undefined, '', '   ']) expect(isEmpty(given), String(given)).toBe(true);
		for (const given of [0, false, '0', 'x', [], {}]) expect(isEmpty(given), String(given)).toBe(false);
	});
});

describe('read', () => {
	test('draws nothing for a field without a value', () => {
		expect(read(null)).toEqual({ ok: true, grid: null });
		expect(read(undefined, PRESETS)).toEqual({ ok: true, grid: null });
		expect(read('', PRESETS, 4)).toMatchObject({ ok: true });
	});

	test('draws the cells of an empty field in the first state, where the options give a number of them', () => {
		const grid = drawn(null, PRESETS, 3);

		expect(grid.cells).toHaveLength(3);
		expect(grid.cells.every((cell) => cell?.state === 'ok')).toBe(true);
		expect(read(null, [], 3)).toEqual({ ok: true, grid: null });
	});

	test('reads a name as the shared cell of that name', () => {
		const [first, second] = drawn(value(['ok', 'down'])).cells;

		expect(first).toEqual({
			fill: { pattern: 'solid', color: '#2ECDA7', accent: null, angle: null },
			background: null,
			tip: 'Healthy',
			link: null,
			state: 'ok',
			lockState: false,
			lockScale: false,
			scale: 100,
			share: 1,
			minScale: 0,
			maxScale: 100,
		});
		expect(second?.state).toBe('down');
	});

	test('lets a cell change fields of the shared cell it uses', () => {
		const [cell] = drawn(value([{ use: 'warn', tip: 'Since Tuesday', lockState: true }])).cells;

		expect(cell).toMatchObject({ state: 'warn', tip: 'Since Tuesday', lockState: true, lockScale: false, fill: { color: '#FFA439' } });
	});

	test('reads the two locks of a cell each on its own, and hands those of a state on to its cells', () => {
		const grid = drawn(
			value([{ use: 'ok', lockScale: true }, 'held', { use: 'held', lockState: null }, { use: 'ok', locked: true }], {
				shared: { held: { lockState: true, lockScale: true } },
			}),
		);

		expect(grid.cells.map((cell) => [cell?.lockState, cell?.lockScale])).toEqual([
			[false, true],
			[true, true],
			[false, true],
			[false, false],
		]);
	});

	test('takes away an inherited field which is set to null', () => {
		const [cell] = drawn(value([{ use: 'warn', tip: null, color: null }])).cells;

		expect(cell).toMatchObject({ state: 'warn', tip: null, fill: { pattern: 'solid', color: NEUTRAL } });
	});

	test('reads a cell which is written out, without a state', () => {
		const [cell] = drawn(value([{ color: { type: 'split', colors: ['#111', '#222'] }, tip: 'Own' }])).cells;

		expect(cell).toEqual({
			fill: { pattern: 'split', color: '#111', accent: '#222', angle: null },
			background: null,
			tip: 'Own',
			link: null,
			state: null,
			lockState: false,
			lockScale: false,
			scale: 100,
			share: 1,
			minScale: 0,
			maxScale: 100,
		});
	});

	test('keeps an empty place', () => {
		expect(drawn(value(['ok', null, 'ok'])).cells[1]).toBeNull();
	});

	test("lays the value's shared cells over those of the field, by name and field by field", () => {
		const grid = drawn(value(['down', 'fix'], { shared: { down: { color: '#000' }, fix: { use: 'warn', tip: 'Maintenance' } } }));

		expect(grid.states.map((state) => state.name)).toEqual(['ok', 'warn', 'down', 'fix']);
		// The value changes the colour of the field's "down" and keeps its label.
		expect(grid.cells[0]).toMatchObject({ fill: { color: '#000' }, tip: 'Down' });
		expect(grid.cells[1]).toMatchObject({ fill: { color: '#FFA439' }, tip: 'Maintenance', state: 'fix' });
	});

	test("a value keeps everything of the field's state which it does not name, and takes a field away with null", () => {
		const presets: Preset[] = [
			{
				name: 'held',
				cell: {
					color: '#2ECDA7',
					tip: 'Held',
					background: '#111111',
					link: 'https://status.example.com/',
					lockState: true,
					lockScale: true,
					scale: 60,
					minScale: 20,
					maxScale: 80,
					reserved: true,
				},
			},
		];
		const kept = drawn(value(['held'], { shared: { held: { tip: 'Held back' } } }), presets);

		expect(kept.cells[0]).toMatchObject({
			fill: { color: '#2ECDA7' },
			tip: 'Held back',
			background: '#111111',
			link: 'https://status.example.com/',
			lockState: true,
			lockScale: true,
			scale: 60,
			minScale: 20,
			maxScale: 80,
		});
		expect(kept.states[0]).toMatchObject({ name: 'held', reserved: true });
		expect(kept.choices).toEqual([]);

		const cleared = {
			tip: null,
			background: null,
			link: null,
			lockState: null,
			lockScale: null,
			scale: null,
			minScale: null,
			maxScale: null,
			reserved: null,
		};
		const bare = drawn(value(['held'], { shared: { held: cleared } }), presets);

		expect(bare.cells[0]).toMatchObject({
			fill: { color: '#2ECDA7' },
			tip: null,
			background: null,
			link: null,
			lockState: false,
			lockScale: false,
			scale: 100,
			minScale: 0,
			maxScale: 100,
		});
		expect(bare.states[0]).toMatchObject({ reserved: false });
		expect(bare.choices).toEqual(['held']);
	});

	test("a value's shared cell which uses another starts from that one, not from the field's state of its name", () => {
		const presets: Preset[] = [
			{ name: 'ok', cell: { color: '#2ECDA7', tip: 'Healthy', background: '#111111' } },
			{ name: 'warn', cell: { color: '#FFA439', tip: 'Degraded', reserved: true } },
		];
		const grid = drawn(value(['ok'], { shared: { ok: { use: 'warn', scale: 50 } } }), presets);

		// Everything of "warn", its reservation too, and nothing of the field's "ok".
		expect(grid.cells[0]).toMatchObject({ fill: { color: '#FFA439' }, tip: 'Degraded', background: null, scale: 50, state: 'ok' });
		expect(grid.states.map((state) => [state.name, state.reserved])).toEqual([
			['ok', true],
			['warn', true],
		]);
	});

	test('a state of the field can use another, and sees what the value has made of it', () => {
		const presets: Preset[] = [
			{ name: 'base', cell: { color: '#2ECDA7', tip: 'Base', scale: 80 } },
			{ name: 'child', cell: { use: 'base', tip: 'Child' } },
		];

		expect(drawn(value(['child']), presets).cells[0]).toMatchObject({ fill: { color: '#2ECDA7' }, tip: 'Child', scale: 80 });
		expect(drawn(value(['child'], { shared: { base: { color: '#000000', scale: 40 } } }), presets).cells[0]).toMatchObject({
			fill: { color: '#000000' },
			tip: 'Child',
			scale: 40,
		});
		expect(refusal(value([], { shared: { base: { use: 'child' } } }), presets)).toContain('in a circle');
	});

	test('reads the scale of a cell, which is the maximum of the field unless the cell or its state says otherwise', () => {
		const shared = { small: { use: 'ok', scale: 50 } };
		const cells = drawn(value(['ok', { use: 'ok', scale: 25 }, 'small', { use: 'small', scale: null }, { color: '#111', scale: 0 }], { shared })).cells;

		// From 0 to 100 where the field names no range: the scale is a percentage, and the share is that of 1.
		expect(cells.map((cell) => cell?.scale)).toEqual([100, 25, 50, 100, 0]);
		expect(cells.map((cell) => cell?.share)).toEqual([1, 0.25, 0.5, 1, 0]);
		expect(drawn(value([], { shared })).states.map((state) => state.scale)).toEqual([100, 100, 100, 50]);
	});

	test('offers every state as a choice, or the choices the value names', () => {
		expect(drawn(value([])).choices).toEqual(['ok', 'warn', 'down']);
		expect(drawn(value([], { choices: ['warn', 'ok'] })).choices).toEqual(['warn', 'ok']);
	});

	test('never offers a reserved state, whoever names it, and still lists it', () => {
		const presets: Preset[] = [...PRESETS, { name: 'lost', cell: { color: '#111111', tip: 'Lost', reserved: true } }];
		const grid = drawn(value(['lost']), presets);

		expect(grid.choices).toEqual(['ok', 'warn', 'down']);
		expect(grid.states.map((state) => [state.name, state.reserved])).toEqual([
			['ok', false],
			['warn', false],
			['down', false],
			['lost', true],
		]);
		expect(grid.cells[0]).toEqual({
			fill: { pattern: 'solid', color: '#111111', accent: null, angle: null },
			background: null,
			tip: 'Lost',
			link: null,
			state: 'lost',
			lockState: false,
			lockScale: false,
			scale: 100,
			share: 1,
			minScale: 0,
			maxScale: 100,
		});
		expect(drawn(value([], { choices: ['lost', 'ok'] }), presets).choices).toEqual(['ok']);
	});

	test('lets a value reserve a state, hands that on to a shared cell which uses it, and takes it away for null', () => {
		const shared = {
			down: { color: '#E35169', reserved: true },
			worse: { use: 'down' },
			fine: { use: 'down', reserved: null },
			open: { use: 'down', reserved: false },
		};

		expect(drawn(value([], { shared })).choices).toEqual(['ok', 'warn', 'fine', 'open']);
		expect(refusal(value([], { shared: { a: { reserved: 'yes' } } }))).toBe('The shared cell "a": "reserved" must be true or false.');
	});

	test('draws an empty field in the first state, reserved or not', () => {
		const grid = drawn(null, [{ name: 'new', cell: { reserved: true } }, ...PRESETS], 2);

		expect(grid.cells.map((cell) => cell?.state)).toEqual(['new', 'new']);
		expect(grid.choices).toEqual(['ok', 'warn', 'down']);
	});

	test('reads the columns of a value', () => {
		expect(drawn(value([])).columns).toBeNull();
		expect(drawn(value([], { columns: 12 })).columns).toBe(12);
	});

	test('reads a value which arrives as JSON text', () => {
		expect(drawn(JSON.stringify(value(['ok']))).cells).toHaveLength(1);
		expect(refusal('{')).toBe('The value is not valid JSON.');
	});

	test('reads the patterns, each with the colours it needs', () => {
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

	test('reads the angle of a split and of stripes, as the angle of a line', () => {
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
		expect(refusal(value([{ color: { type: 'stripes', colors: ['#111', '#222'], angle: Infinity } }]))).toBe(
			'Cell 1: "angle" must be a number of degrees.',
		);
	});

	test('reads a checkerboard of two colours, and a hollow cell with a colour of its own inside', () => {
		const fill = (color: unknown) => drawn(value([{ color }])).cells[0]?.fill;

		expect(fill({ type: 'checker', colors: ['#111', '#222'] })).toEqual({ pattern: 'checker', color: '#111', accent: '#222', angle: null });
		expect(fill({ type: 'hollow', colors: ['#111', '#222'] })).toEqual({ pattern: 'hollow', color: '#111', accent: '#222', angle: null });
		expect(fill({ type: 'hollow', colors: ['#111'] })).toEqual({ pattern: 'hollow', color: '#111', accent: null, angle: null });
		expect(refusal(value([{ color: { type: 'hollow', colors: [] } }]))).toBe('Cell 1: "hollow" needs one color or two in "colors".');
	});

	test('reads every pattern with one colour or two, and one colour which is not in a list', () => {
		const fill = (color: unknown) => drawn(value([{ color }])).cells[0]?.fill;

		for (const type of ['split', 'dot', 'stripes', 'checker', 'hollow']) {
			// One colour: the second is none, which is drawn as a tint of the first.
			expect(fill({ type, colors: ['#111'] }), type).toEqual({ pattern: type, color: '#111', accent: null, angle: null });
			expect(fill({ type, colors: '#111' }), type).toEqual({ pattern: type, color: '#111', accent: null, angle: null });
			expect(fill({ type, colors: ['#111', '#222'] }), type).toEqual({ pattern: type, color: '#111', accent: '#222', angle: null });
		}

		// A solid cell takes a second colour and does nothing with it.
		expect(fill({ type: 'solid', colors: ['#111', '#222'] })).toEqual({ pattern: 'solid', color: '#111', accent: null, angle: null });
		expect(fill({ type: 'solid', colors: 'var(--theme--primary)' })).toEqual({
			pattern: 'solid',
			color: 'var(--theme--primary)',
			accent: null,
			angle: null,
		});

		// One colour keeps its angle.
		expect(fill({ type: 'stripes', colors: '#111', angle: 90 })).toEqual({ pattern: 'stripes', color: '#111', accent: null, angle: 90 });

		for (const colors of [[], ['#111', '#222', '#333'], undefined, null, 4, {}]) {
			expect(refusal(value([{ color: { type: 'checker', colors } }])), JSON.stringify(colors)).toBe(
				'Cell 1: "checker" needs one color or two in "colors".',
			);
		}
		expect(refusal(value([{ color: { type: 'split', colors: 'red' } }]))).toBe('Cell 1: "red" is not a hex color or a theme variable.');
		expect(refusal(value([{ color: { type: 'split', colors: ['#111', 'red'] } }]))).toBe('Cell 1: "red" is not a hex color or a theme variable.');
	});

	test('reads the background of a cell, which the field, a shared cell and the cell each set over the one before', () => {
		const shared = { plain: { color: '#111' }, lit: { color: '#111', background: '#EEEEEE' }, bare: { use: 'lit', background: null }, dim: { use: 'lit' } };
		const cells = [
			'plain',
			'lit',
			'bare',
			'dim',
			{ use: 'lit', background: 'var(--theme--background-normal)' },
			{ use: 'lit', background: null },
			{ color: '#222' },
			{ color: '#222', background: '#00000022' },
		];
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
		const presets: Preset[] = [
			{ name: 'ok', cell: { color: '#2ECDA7', background: '#CCCCCC' } },
			{ name: 'off', cell: { color: '#111' } },
		];
		expect(drawn(value(['ok', 'off', { use: 'ok', background: '#111' }]), presets).cells.map((cell) => cell?.background)).toEqual([
			'#CCCCCC',
			null,
			'#111',
		]);
		expect(drawn(null, presets, 2).cells.map((cell) => cell?.background)).toEqual(['#CCCCCC', '#CCCCCC']);

		expect(refusal(value([{ background: 'grey' }]))).toBe('Cell 1: "background" must be a hex color or a theme variable.');
		expect(refusal(value([{ background: { type: 'solid', colors: ['#111'] } }]))).toBe('Cell 1: "background" must be a hex color or a theme variable.');
	});

	test('keeps the background of a cell which is painted or resized', () => {
		const input = value([{ use: 'ok', background: '#EEE' }]);

		expect(assigned(input, drawn(input), 0, 'down')).toEqual(value([{ use: 'down', background: '#EEE' }]));
		expect(scaled(input, drawn(input), 0, 50)).toEqual(value([{ use: 'ok', background: '#EEE', scale: 50 }]));
	});

	test('ignores what the format does not know', () => {
		const grid = drawn({ stamp: 'x', cells: [{ use: 'ok', weight: 3 }], extra: true });
		expect(grid.cells[0]?.state).toBe('ok');
	});

	test('refuses a value which is not the format, and names the place', () => {
		expect(refusal([])).toBe('The value must be an object which holds "cells".');
		expect(refusal(['ok'])).toBe('The value must be an object which holds "cells".');
		expect(refusal(7)).toBe('The value must be an object which holds "cells".');
		expect(refusal({})).toBe('"cells" must be a list.');
		expect(refusal({ data: {} })).toBe('"cells" must be a list.');
		expect(refusal(value(['ok', 'missing']))).toBe('Cell 2: there is no shared cell "missing".');
		expect(refusal(value([7]))).toBe('Cell 1 must be the name of a shared cell, an object or null.');
		expect(refusal(value([{ color: 'red' }]))).toBe('Cell 1: "red" is not a hex color or a theme variable.');
		expect(refusal(value([{ color: { type: 'zebra', colors: ['#111'] } }]))).toContain('must be one of solid, split, dot, stripes, checker, hollow');
		expect(refusal(value([{ color: { type: 'split', colors: [] } }]))).toBe('Cell 1: "split" needs one color or two in "colors".');
		expect(refusal(value([{ tip: 4 }]))).toBe('Cell 1: "tip" must be text.');
		expect(refusal(value([{ lockState: 'yes' }]))).toBe('Cell 1: "lockState" must be true or false.');
		expect(refusal(value([{ lockScale: 1 }]))).toBe('Cell 1: "lockScale" must be true or false.');
		expect(refusal(value([{ use: 4 }]))).toBe('Cell 1: "use" must be the name of a shared cell.');
		expect(refusal(value([], { columns: 0 }))).toBe('"columns" must be a whole number from 1 to 1,000.');
		expect(refusal(value([], { choices: ['ok', 'nope'] }))).toBe('"choices": there is no shared cell "nope".');
		expect(refusal(value([{ use: 'ok', scale: '1' }]))).toBe('Cell 1: "scale" must be a number.');
		expect(refusal(value([{ use: 'ok', scale: Number.NaN }]))).toBe('Cell 1: "scale" must be a number.');
		expect(refusal(value([{ use: 'ok', scale: true }]))).toBe('Cell 1: "scale" must be a number.');
		expect(refusal(value([], { shared: [] }))).toBe('"shared" must be an object of cells by name.');
		expect(refusal(value([], { shared: { a: 'ok' } }))).toBe('The shared cell "a" must be an object.');
	});

	test('holds a chain of shared cells to its length, whichever end of it is written first', () => {
		const chain = (length: number, order: (index: number) => number) =>
			Object.fromEntries(
				Array.from({ length }, (_, at) => order(at)).map((index) => [`s${index}`, index === 0 ? { color: '#111111' } : { use: `s${index - 1}` }]),
			);

		// 33 cells are a chain of 32 links, 34 of 33.
		for (const order of [(index: number) => index, (index: number) => 33 - index]) {
			expect(refusal({ shared: chain(34, order), cells: ['s33'] }), 'a chain of 33').toContain('in a chain of more than 32');
		}

		for (const order of [(index: number) => index, (index: number) => 32 - index]) {
			expect(drawn({ shared: chain(33, order), cells: ['s32'] }, []).cells[0]?.fill.color, 'a chain of 32').toBe('#111111');
		}
	});

	test('holds a chain to its length where rows of the field and shared cells of the value make it up together', () => {
		// Twenty rows which each start from the next, and the last of them goes on in the value: twelve more.
		const rows: Preset[] = Array.from({ length: 21 }, (_, index) => ({ name: `r${index}`, cell: index === 20 ? {} : { use: `r${index + 1}` } }));
		const tail = (length: number, backwards: boolean) => {
			const entries: [string, unknown][] = [['r20', { use: 'v0' }]];
			for (let index = 0; index < length; index++) entries.push([`v${index}`, index === length - 1 ? { color: '#111111' } : { use: `v${index + 1}` }]);

			return Object.fromEntries(backwards ? entries.reverse() : entries);
		};

		for (const backwards of [false, true]) {
			// r0 to r20 are 20 links, one more to v0, and eleven from there to v11: 32.
			expect(drawn({ shared: tail(12, backwards), cells: ['r0'] }, rows).cells[0]?.fill.color, 'a chain of 32').toBe('#111111');
			expect(refusal({ shared: tail(13, backwards), cells: ['r0'] }, rows), 'a chain of 33').toContain('in a chain of more than 32');
		}
	});

	test('does not read the row of the field where the value starts the state from another one', () => {
		// Two rows which start from each other, as a reader of the options which let them through would hand them on.
		const circle: Preset[] = [
			{ name: 'a', cell: { use: 'b', tip: 'A', lockState: true } },
			{ name: 'b', cell: { use: 'a', tip: 'B' } },
		];

		expect(refusal(value(['a']), circle)).toContain('in a circle');

		// The value starts one of them from a state of its own: the circle is no more, and nothing of that row is kept.
		const mended = drawn({ shared: { a: { use: 'c' }, c: { color: '#123456' } }, cells: ['a', 'b'] }, circle);

		expect(mended.cells.map((cell) => [cell?.fill.color, cell?.tip, cell?.lockState])).toEqual([
			['#123456', null, false],
			['#123456', 'B', false],
		]);
	});

	test('counts a chain by what it is made of, in whatever order the rows of the field stand', () => {
		// Ten rows lead to "x", whose own row starts a chain of thirty more: 41 links, too many. The value starts "x"
		// from a state of its own instead, so the chain from the first row is 10 links and one more.
		const lead: Preset[] = Array.from({ length: 10 }, (_, index) => ({ name: `z${index}`, cell: { use: index === 9 ? 'x' : `z${index + 1}` } }));
		const rest: Preset[] = [
			{ name: 'x', cell: { use: 'f0' } },
			...Array.from({ length: 30 }, (_, index) => ({ name: `f${index}`, cell: index === 29 ? {} : { use: `f${index + 1}` } })),
		];
		const input = { shared: { x: { use: 'v' }, v: { color: '#123456' } }, cells: ['z0'] };

		expect(drawn(input, [...lead, ...rest]).cells[0]?.fill.color).toBe('#123456');
		expect(drawn(input, [...rest, ...lead]).cells[0]?.fill.color).toBe('#123456');
	});

	test('reads an angle of any size as the line it is', () => {
		const angleOf = (angle: number) => drawn(value([{ color: { type: 'split', colors: ['#111111'], angle } }])).cells[0]?.fill.angle;

		expect(angleOf(200)).toBe(20);
		expect(angleOf(-45)).toBe(135);
		expect(angleOf(179.999)).toBe(0);
		expect(angleOf(1e308)).toBe(1e308 % 180);
		expect(angleOf(-1e308)).toBeGreaterThanOrEqual(0);
		expect(angleOf(-1e308)).toBeLessThan(180);
	});

	test('lists a choice once, however often the value names it', () => {
		expect(drawn(value([], { choices: ['warn', 'ok', 'warn', 'ok', 'ok'] })).choices).toEqual(['warn', 'ok']);

		// The list has no limit of its own: a very long one is the names it holds, once each, in their order.
		const shared = Object.fromEntries(Array.from({ length: 400 }, (_, index) => [`n${index}`, { color: '#2ECDA7' }]));
		const long = Array.from({ length: 100000 }, (_, index) => `n${399 - (index % 400)}`);

		expect(drawn(value([], { shared, choices: long }), []).choices).toEqual(long.slice(0, 400));
		expect(refusal(value([], { shared, choices: [...long, 'nope'] }), [])).toBe('"choices": there is no shared cell "nope".');
	});

	test('refuses a value of any depth with a message, and throws nothing', () => {
		// A list in a list, three thousand deep: its text would overflow the stack.
		let deep: unknown = '#111111';
		for (let level = 0; level < 3000; level++) deep = [deep];

		expect(refusal(value([{ color: { type: 'solid', colors: [deep] } }]))).toBe('Cell 1: "colors" must hold hex colors or theme variables.');
		expect(refusal(value([{ color: { type: 'split', colors: ['#111111', 7] } }]))).toBe('Cell 1: "colors" must hold hex colors or theme variables.');
		expect(refusal(value([], { choices: [deep] }))).toBe('"choices" must be a list of names of shared cells.');
		expect(refusal(value([], { choices: [7] }))).toBe('"choices" must be a list of names of shared cells.');
		expect(refusal(value([deep]))).toBe('Cell 1 must be the name of a shared cell, an object or null.');
		expect(refusal(value([{ use: deep }]))).toBe('Cell 1: "use" must be the name of a shared cell.');
		expect(refusal(value([{ tip: deep }]))).toBe('Cell 1: "tip" must be text.');
		expect(refusal(value([], { shared: { a: deep } }))).toBe('The shared cell "a" must be an object.');
	});

	test('refuses shared cells which use each other in a circle', () => {
		expect(refusal(value([], { shared: { a: { use: 'b' }, b: { use: 'a' } } }))).toContain('in a circle');
		expect(refusal(value([], { shared: { a: { use: 'a' } } }))).toContain('in a circle');
	});

	test('checks every shared cell, whether a cell uses it or not', () => {
		expect(refusal(value([], { shared: { odd: { color: 'blue' } } }))).toBe('The shared cell "odd": "blue" is not a hex color or a theme variable.');
	});

	test('refuses more cells than it draws', () => {
		expect(refusal(value(Array.from({ length: MAX_CELLS + 1 }, () => 'ok')))).toBe('There can be 10,000 cells at most.');
		expect(drawn(value(Array.from({ length: MAX_CELLS }, () => 'ok'))).cells).toHaveLength(MAX_CELLS);
	});

	test('does not take a name from the prototype of an object for a shared cell', () => {
		expect(refusal(value(['constructor']), [])).toBe('Cell 1: there is no shared cell "constructor".');
		expect(refusal(value(['__proto__']), [])).toBe('Cell 1: there is no shared cell "__proto__".');
	});
});

describe('the link of a cell', () => {
	const linkOf = (link: unknown) => drawn(value([{ use: 'ok', link }])).cells[0]?.link;
	const refused = (link: unknown) => refusal(value([{ use: 'ok', link }]));

	test('is an item, by its collection and its id, both as text', () => {
		expect(linkOf({ collection: 'disks', id: '4' })).toEqual({ collection: 'disks', id: '4' });
		// What else the object holds is not kept.
		expect(linkOf({ collection: 'disks', id: '4', extra: true })).toEqual({ collection: 'disks', id: '4' });

		const message = 'Cell 1: the "collection" and the "id" of a link must each be text which is not empty.';
		for (const link of [
			{ collection: 'disks', id: 4 },
			{ collection: 'disks' },
			{ id: '4' },
			{ collection: '', id: '4' },
			{ collection: 'disks', id: '' },
			{},
		]) {
			expect(refused(link), JSON.stringify(link)).toBe(message);
		}
	});

	test('or an address of any scheme, so that an app can be reached as well as a page', () => {
		const addresses = [
			'https://status.example.com/disks/4?tab=health#top',
			'http://localhost:8055/admin',
			'slack://channel?team=T1&id=C1',
			'mailto:oncall@example.com?subject=Disk%204',
			'tel:+15550100',
			'vscode://file/etc/hosts',
			'zoommtg://example.zoom.us/join?confno=1',
			// Without a scheme it is an address of the Data Studio itself, which the browser reads against the page.
			'/admin/content/disks/4',
			'disks/4',
		];

		for (const address of addresses) expect(linkOf(address), address).toBe(address);
		expect(linkOf('  https://status.example.com/  ')).toBe('https://status.example.com/');
	});

	test('but not one which runs a script as whoever clicks it, however it is written', () => {
		const scripts = [
			'javascript:alert(1)',
			'JavaScript:alert(1)',
			'  javascript:alert(1)',
			'java\tscript:alert(1)',
			'java\nscript:alert(1)',
			'javascript://example.com/%0Aalert(1)',
		];

		for (const address of scripts) expect(refused(address), JSON.stringify(address)).toBe('Cell 1: a link cannot be a "javascript:" address.');
		expect(refused('data:text/html,<script>alert(1)</script>')).toBe('Cell 1: a link cannot be a "data:" address.');
		expect(refused('vbscript:msgbox(1)')).toBe('Cell 1: a link cannot be a "vbscript:" address.');
	});

	test('and nothing else', () => {
		const message = 'Cell 1: "link" must be an address, or an object with "collection" and "id".';

		for (const link of [7, true, ['https://example.com/'], '', '   ']) expect(refused(link), JSON.stringify(link)).toBe(message);
		expect(refused('https://')).toBe('Cell 1: "https://" is not an address a link can open.');

		// The scheme of a page and nothing after it is the page itself on a site of that scheme, and nothing a browser
		// can open on a site of the other one. A value is good on both or on neither.
		for (const address of ['https:', 'https:/', 'http:', 'http:/', 'HTTPS:', 'https:?tab=2', 'http:#top']) {
			expect(refused(address), address).toBe(`Cell 1: "${address}" is not an address a link can open.`);
		}

		for (const address of ['https:reports/4', 'http:reports/4', 'https:/reports/4']) expect(linkOf(address), address).toBe(address);
		expect(refused(`https://example.com/${'a'.repeat(MAX_LINK_LENGTH)}`)).toBe('Cell 1: a link can be 2,000 characters at most.');
	});

	test('is handed down by a shared cell, and taken away with null', () => {
		const shared = { disk: { use: 'ok', link: 'https://status.example.com/disks' } };
		const grid = drawn(value(['disk', { use: 'disk', link: { collection: 'disks', id: '4' } }, { use: 'disk', link: null }, 'ok'], { shared }));

		expect(grid.cells.map((cell) => cell?.link)).toEqual(['https://status.example.com/disks', { collection: 'disks', id: '4' }, null, null]);
		expect(refusal(value([], { shared: { disk: { link: 7 } } }))).toBe(
			'The shared cell "disk": "link" must be an address, or an object with "collection" and "id".',
		);
	});

	test('is kept by the brush and by a resize', () => {
		const input = value([
			{ use: 'ok', link: { collection: 'disks', id: '4' } },
			{ use: 'ok', link: 'slack://channel?id=C1' },
		]);
		const grid = drawn(input);

		expect(assigned(input, grid, 0, 'down')).toEqual(
			value([
				{ use: 'down', link: { collection: 'disks', id: '4' } },
				{ use: 'ok', link: 'slack://channel?id=C1' },
			]),
		);
		expect(scaled(input, grid, 1, 40)).toEqual(
			value([
				{ use: 'ok', link: { collection: 'disks', id: '4' } },
				{ use: 'ok', link: 'slack://channel?id=C1', scale: 40 },
			]),
		);
	});
});

describe('opens', () => {
	const readable = (collection: string) => collection === 'disks';

	test('an address always, and an item of a collection the user can read', () => {
		expect(opens('slack://channel', readable)).toBe(true);
		expect(opens({ collection: 'disks', id: '4' }, readable)).toBe(true);
		expect(opens({ collection: 'secrets', id: '4' }, readable)).toBe(false);
	});

	test('no item whose id names none: the drawer would take a plus for a new item', () => {
		for (const id of ['+', '.', '..']) expect(opens({ collection: 'disks', id }, readable), id).toBe(false);
	});

	test('no item of a system collection whose id is more than a key: it would be a request to another place', () => {
		const all = () => true;
		const elsewhere = ['../flows/trigger/6f1b0a3e?x=1', 'a/b', 'a\\b', '4?fields=*', '4#x', '%2e%2e', '..%2fflows', '.\t.', '4 ', '4\n', '\u00854'];

		for (const id of elsewhere) expect(opens({ collection: 'directus_users', id }, all), JSON.stringify(id)).toBe(false);

		// A key of a system collection: a number, a UUID, the name of a collection.
		for (const id of ['4', '6f1b0a3e-5b0c-4a53-9d1c-0d2f3a4b5c6d', 'disks', 'my-table.v2']) {
			expect(opens({ collection: 'directus_users', id }, all), id).toBe(true);
		}

		// The key of an item of the project is one part of a path whatever it holds, so it may hold anything.
		for (const id of elsewhere) expect(opens({ collection: 'disks', id }, all), JSON.stringify(id)).toBe(true);
	});
});

describe('destination', () => {
	test('is the host of a page, the path of a page of the Data Studio, and the scheme of anything else', () => {
		const leads: [string, string][] = [
			['https://status.example.com/disks/4?tab=health', 'status.example.com'],
			['http://localhost:8055/admin', 'localhost:8055'],
			['slack://channel?team=T1&id=C1', 'slack://channel'],
			['mailto:oncall@example.com', 'mailto:oncall@example.com'],
			['mailto:oncall@example.com?subject=Down', 'mailto:oncall@example.com'],
			['tel:+15550100', 'tel:+15550100'],
			['MAILTO:j\u00fcrgen@example.com', 'mailto:j\u00fcrgen@example.com'],
			['notes:///inbox/4#top', 'notes:///inbox/4'],
			['slack:', 'slack:'],
			['/admin/content/disks/4', '/admin/content/disks/4'],
			['disks/4', 'disks/4'],
		];

		for (const [address, text] of leads) expect(destination(address), address).toBe(text);
	});

	test('a long path is cut at its end, with three dots, and what is no address leads nowhere', () => {
		expect(destination(`/admin/${'a'.repeat(100)}`)).toBe(`/admin/${'a'.repeat(50)}...`);
		expect(destination(`/admin/${'a'.repeat(53)}`)).toBe(`/admin/${'a'.repeat(53)}`);
		expect(destination('https://')).toBe('');

		// Cut between two characters: a path of flags does not end in half of one.
		const cut = destination(`/${'\u{1F6A9}'.repeat(100)}`);
		expect(cut.length).toBeLessThanOrEqual(60);
		expect(cut.endsWith('...')).toBe(true);
		expect([...cut.slice(1, -3)].every((character) => character === '\u{1F6A9}')).toBe(true);
	});

	test('a long host is cut at its start: its end, which is the domain a click goes to, is always shown', () => {
		// The start of this host reads like another site. Cut at its end, the tooltip would name that one.
		const said = destination('https://accounts.example.com.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.evil.test/login');

		expect(said).toHaveLength(60);
		expect(said.startsWith('...')).toBe(true);
		expect(said.endsWith('.evil.test')).toBe(true);

		expect(destination(`https://${'a'.repeat(1900)}.example.com/`)).toBe(`...${'a'.repeat(45)}.example.com`);
		expect(destination(`https://${'a'.repeat(48)}.example.com/`)).toBe(`${'a'.repeat(48)}.example.com`);
		expect(destination(`https://${'a'.repeat(1900)}.example.com:8055/`).endsWith('.example.com:8055')).toBe(true);
	});

	test('what follows a scheme with no host is cut at its end, and cannot turn the text around', () => {
		const long = destination(`mailto:${'a'.repeat(1900)}@example.com`);
		expect(long).toBe(`mailto:${'a'.repeat(50)}...`);
		expect(long).toHaveLength(60);

		// A mark which turns the direction of the text around is taken out, written as it is or in percent signs.
		expect(destination('mailto:a\u202eb@example.com')).toBe('mailto:ab@example.com');
		expect(destination('mailto:a%E2%80%AEb@example.com')).toBe('mailto:ab@example.com');
		expect(destination('mailto:a%ZZb@example.com')).toBe('mailto:a%ZZb@example.com');
	});

	test('a long scheme is cut at its end, and the host after it at its start', () => {
		expect(destination(`${'s'.repeat(1900)}:channel`)).toBe(`${'s'.repeat(27)}...`);
		expect(destination(`${'s'.repeat(1900)}://channel`)).toBe(`${'s'.repeat(27)}...//channel`);

		const app = destination(`slack://${'a'.repeat(1900)}.example.com`);
		expect(app).toHaveLength(60);
		expect(app.startsWith('slack://...')).toBe(true);
		expect(app.endsWith('.example.com')).toBe(true);
	});

	test('an address which names a scheme and no host is read as the browser reads it on the page', () => {
		// With the scheme of the page it is a path of the page, and with the other one it is a host.
		expect(destination('https:reports/4', 'https:')).toBe('https:reports/4');
		expect(destination('https:reports/4', 'http:')).toBe('reports');
		expect(destination('http:reports/4', 'http:')).toBe('http:reports/4');
		expect(destination('http:reports/4', 'https:')).toBe('reports');

		// Everything else says the same on both.
		for (const protocol of ['http:', 'https:']) {
			expect(destination('https://status.example.com/disks/4', protocol)).toBe('status.example.com');
			expect(destination('/admin/content/disks/4', protocol)).toBe('/admin/content/disks/4');
			expect(destination('slack://channel?id=C1', protocol)).toBe('slack://channel');
		}
	});
});

describe('cleanText', () => {
	test('turns control characters into spaces and cuts a long text', () => {
		expect(cleanText(' a\nb\tc\u2028d ')).toBe('a b c d');
		expect(cleanText('x'.repeat(300))).toHaveLength(200);
		expect(cleanText('x'.repeat(300)).endsWith('...')).toBe(true);
		expect(cleanText('x'.repeat(200))).toBe('x'.repeat(200));
	});

	test('takes out the marks which turn the direction of the text around', () => {
		// One which is left open would turn around whatever follows the text on the page.
		expect(cleanText('Rack\u202e 4\u2066\u200f')).toBe('Rack 4');
		expect(cleanText('\u061cRack 4\u061c')).toBe('Rack 4');
	});

	test('cuts between two characters, never in the middle of one', () => {
		// A flag is two code units. Cut after the first, the text would end in half a character.
		const cut = cleanText('\u{1F6A9}'.repeat(150));

		expect(cut.endsWith('...')).toBe(true);
		expect(cut.length).toBeLessThanOrEqual(200);
		expect([...cut.slice(0, -3)].every((character) => character === '\u{1F6A9}')).toBe(true);
	});
});

describe('what can be done to a cell', () => {
	test('the brush changes the state of a cell which has one that is not locked', () => {
		const cells = drawn(value(['ok', { use: 'ok', lockState: true }, { color: '#111111' }, { use: 'ok', lockScale: true }])).cells;

		expect(cells.map((cell) => cell !== null && paintable(cell))).toEqual([true, false, false, true]);
	});

	test('a drag changes the size of a cell which is not locked and whose limits leave it room', () => {
		const cells = drawn(
			value(['ok', { use: 'ok', lockScale: true }, { color: '#111111' }, { use: 'ok', minScale: 30, maxScale: 30 }, { use: 'ok', lockState: true }]),
		).cells;

		expect(cells.map((cell) => cell !== null && resizable(cell))).toEqual([true, false, true, false, true]);
	});
});

describe('assigned', () => {
	const give = (input: unknown, index: number, name: string, presets = PRESETS, count = 0) => assigned(input, drawn(input, presets, count), index, name);

	test('puts a cell into the state which is named', () => {
		expect(give(value(['ok', 'ok']), 1, 'down')).toEqual(value(['ok', 'down']));
		expect(give(value([{ use: 'ok', tip: 'Rack 4' }]), 0, 'down')).toEqual(value([{ use: 'down', tip: 'Rack 4' }]));
	});

	test('changes nothing for the state a cell is in already', () => {
		expect(give(value(['ok']), 0, 'ok')).toBeNull();
		expect(give(value([{ use: 'warn' }]), 0, 'warn')).toBeNull();
		expect(give(null, 0, 'ok', PRESETS, 2)).toBeNull();
	});

	test('writes no cell which the value does not list', () => {
		// What is drawn may be newer than what is written to: a list is never made longer.
		const grid = drawn(value(['ok', 'ok', 'ok']));

		expect(assigned(value(['ok']), grid, 2, 'down')).toBeNull();
		expect(scaled(value(['ok']), grid, 2, 50)).toBeNull();
		expect(assigned(value(['ok']), grid, 0, 'down')).toEqual(value(['down']));
	});

	test('gives only one of the choices', () => {
		expect(give(value(['ok'], { choices: ['ok', 'warn'] }), 0, 'down')).toBeNull();
		expect(give(value(['ok']), 0, 'nope')).toBeNull();
	});

	test('never gives a reserved state, but paints over a cell which is in one', () => {
		const presets: Preset[] = [...PRESETS, { name: 'lost', cell: { reserved: true } }];

		expect(give(value(['ok']), 0, 'lost', presets)).toBeNull();
		expect(give(value(['lost']), 0, 'ok', presets)).toEqual(value(['ok']));
	});

	test('leaves alone a cell which is written out, one whose state is locked and an empty place', () => {
		const input = value([{ color: '#111' }, { use: 'ok', lockState: true }, null]);

		expect(give(input, 0, 'warn')).toBeNull();
		expect(give(input, 1, 'warn')).toBeNull();
		expect(give(input, 2, 'warn')).toBeNull();
	});

	test('paints a cell whose size alone is locked', () => {
		expect(give(value([{ use: 'ok', lockScale: true }]), 0, 'warn')).toEqual(value([{ use: 'warn', lockScale: true }]));
	});

	test('stores every cell of an empty field with the first one which is given a state', () => {
		expect(give(null, 2, 'down', PRESETS, 3)).toEqual(value(['ok', 'ok', 'down']));
	});

	test('paints onto the value the cell before left, with the status grid the drag began with', () => {
		const start = value(['ok', 'ok', 'ok']);
		const grid = drawn(start);

		const first = assigned(start, grid, 0, 'down');
		const second = assigned(first, grid, 2, 'down');

		expect(second).toEqual(value(['down', 'ok', 'down']));
		expect(assigned(second, grid, 2, 'down')).toBeNull();
	});

	test('paints an empty field from its first cell on', () => {
		const grid = drawn(null, PRESETS, 3);

		const first = assigned(null, grid, 0, 'warn');
		expect(assigned(first, grid, 1, 'warn')).toEqual(value(['warn', 'warn', 'ok']));
	});
});

describe('assigned and what it keeps', () => {
	const give = (input: unknown, index: number, name: string) => assigned(input, drawn(input), index, name);

	test('keeps the other fields of a cell which is an object, its scale among them', () => {
		expect(give(value([{ use: 'ok', tip: 'Rack 4', scale: 40 }]), 0, 'warn')).toEqual(value([{ use: 'warn', tip: 'Rack 4', scale: 40 }]));
	});

	test('keeps everything else of the value as it was written', () => {
		const input = { stamp: 'kept', columns: 2, shared: { fix: { color: '#000' } }, cells: ['ok', null, { color: '#111' }] };
		const output = give(input, 0, 'warn');

		expect(output).toEqual({ stamp: 'kept', columns: 2, shared: { fix: { color: '#000' } }, cells: ['warn', null, { color: '#111' }] });
		expect(input.cells[0]).toBe('ok');
	});

	test('stores an object for a value which arrived as text', () => {
		expect(give(JSON.stringify(value(['ok'])), 0, 'warn')).toEqual(value(['warn']));
	});
});

describe('the range of a scale', () => {
	const cellsOf = (input: unknown, defaults = {}, presets = PRESETS) => {
		const reading = read(input, presets, 0, defaults);
		if (!reading.ok || !reading.grid) throw new Error(reading.ok ? 'nothing to draw' : reading.message);
		return reading.grid;
	};

	test('draws a cell by the share of the range its scale stands for', () => {
		const cells = ['ok', { use: 'ok', scale: 50 }, { use: 'ok', scale: 275 }, { use: 'ok', scale: 500 }];
		const grid = cellsOf(value(cells), { min: 50, max: 500 });

		// A cell without a scale has the maximum, which is the full size.
		expect(grid.cells.map((cell) => cell?.scale)).toEqual([500, 50, 275, 500]);
		expect(grid.cells.map((cell) => cell?.share)).toEqual([1, 0, 0.5, 1]);
		expect([grid.min, grid.max]).toEqual([50, 500]);
	});

	test('is from 0 to 100 where the field names none, and takes a minimum above the maximum as the two swapped', () => {
		expect([cellsOf(value([])).min, cellsOf(value([])).max]).toEqual([0, 100]);
		expect([cellsOf(value([]), { min: 'low', max: null }).min, cellsOf(value([]), { min: 'low', max: null }).max]).toEqual([0, 100]);

		const swapped = cellsOf(value([{ use: 'ok', scale: 2 }]), { min: 10, max: 0 });
		expect([swapped.min, swapped.max]).toEqual([0, 10]);
		expect(swapped.cells[0]?.share).toBeCloseTo(0.2, 9);
	});

	test('holds a scale which is outside the range at the end of it', () => {
		const grid = cellsOf(
			value([
				{ use: 'ok', scale: 620 },
				{ use: 'ok', scale: -3 },
			]),
			{ min: 50, max: 500 },
		);

		expect(grid.cells.map((cell) => [cell?.scale, cell?.share])).toEqual([
			[500, 1],
			[50, 0],
		]);
	});

	test('draws nothing below a range of one number, and all of the place from it on', () => {
		const grid = cellsOf(value([{ use: 'ok', scale: 4 }, { use: 'ok', scale: 5 }, 'ok']), { min: 5, max: 5 });

		expect(grid.cells.map((cell) => cell?.share)).toEqual([1, 1, 1]);
		expect(cellsOf(value(['ok']), { min: 5, max: 5 }).cells[0]?.scale).toBe(5);
	});
});

describe('the limits of a scale', () => {
	const scales = (input: unknown, defaults = {}, presets = PRESETS) => {
		const reading = read(input, presets, 0, defaults);
		if (!reading.ok || !reading.grid) throw new Error(reading.ok ? 'nothing to draw' : reading.message);
		return reading.grid.cells.map((cell) => (cell ? [cell.scale, cell.minScale, cell.maxScale] : null));
	};

	test('are the ends of the range of the field unless a shared cell or the cell narrows them', () => {
		expect(scales(value(['ok', { use: 'ok', scale: 60 }]))).toEqual([
			[100, 0, 100],
			[60, 0, 100],
		]);
		expect(scales(value(['ok', { use: 'ok', scale: 60 }]), { min: 50, max: 500 })).toEqual([
			[500, 50, 500],
			[60, 50, 500],
		]);
	});

	test('hold the scale of a cell, whatever the value gives it', () => {
		const shared = { held: { color: '#111', minScale: 50, maxScale: 75 } };
		const cells = ['held', { use: 'held', scale: 60 }, { use: 'held', scale: 10 }, { use: 'held', scale: 0 }];

		// A cell without a scale would be at the maximum of the field: it is at its own.
		expect(scales(value(cells, { shared }))).toEqual([
			[75, 50, 75],
			[60, 50, 75],
			[50, 50, 75],
			[50, 50, 75],
		]);
	});

	test('are handed down from a shared cell to the cell, each over the one before', () => {
		const shared = {
			wide: { color: '#111', minScale: 20, maxScale: 90 },
			low: { use: 'wide', maxScale: 40 },
			free: { use: 'wide', minScale: null, maxScale: null },
		};
		const cells = [
			'wide',
			'low',
			'free',
			{ use: 'wide', scale: 10 },
			{ use: 'wide', scale: 10, minScale: 0 },
			{ use: 'low', maxScale: 100 },
			{ use: 'wide', minScale: null },
		];

		expect(scales(value(cells, { shared }))).toEqual([
			[90, 20, 90],
			[40, 20, 40],
			// `null` takes a limit away: it is the end of the range again.
			[100, 0, 100],
			[20, 20, 90],
			[10, 0, 90],
			[100, 20, 100],
			[90, 0, 90],
		]);

		// A state of the field's options hands its own on, and an empty field is drawn within them.
		const presets: Preset[] = [{ name: 'ok', cell: { color: '#2ECDA7', maxScale: 50 } }];
		expect(scales(value(['ok', { use: 'ok', maxScale: 80 }]), {}, presets)).toEqual([
			[50, 0, 50],
			[80, 0, 80],
		]);
		expect(drawn(null, presets, 2).cells.map((cell) => cell?.scale)).toEqual([50, 50]);
	});

	test('stay within the range of the field, and the least is no more than the most', () => {
		// A limit beyond the range is the end of the range.
		expect(scales(value([{ use: 'ok', minScale: -50, maxScale: 900 }]), { min: 50, max: 500 })).toEqual([[500, 50, 500]]);

		// A least above the most: the most counts for both, and the cell is held there.
		expect(scales(value([{ use: 'ok', scale: 90, minScale: 50, maxScale: 30 }]))).toEqual([[30, 30, 30]]);
	});

	test('are numbers, as the scale is', () => {
		expect(refusal(value([{ minScale: '2' }]))).toBe('Cell 1: "minScale" must be a number.');
		expect(refusal(value([{ maxScale: Number.POSITIVE_INFINITY }]))).toBe('Cell 1: "maxScale" must be a number.');
		expect(refusal(value([], { shared: { a: { maxScale: false } } }))).toBe('The shared cell "a": "maxScale" must be a number.');
	});

	test('leave the scale of a state as it was written, for a cell with limits of its own', () => {
		const grid = drawn(value(['small', { use: 'small', minScale: 0 }], { shared: { small: { color: '#111', scale: 10, minScale: 50 } } }));

		expect(grid.states.find((state) => state.name === 'small')?.scale).toBe(10);
		expect(grid.cells.map((cell) => cell?.scale)).toEqual([50, 10]);
	});
});

describe('stepOf', () => {
	test('is the step which is set', () => {
		expect(stepOf(0, 100, 5)).toBe(5);
		expect(stepOf(0, 100, 0.25)).toBe(0.25);
		expect(stepOf(0, 100, '2.5')).toBe(2.5);
	});

	test('is 1 for a step which is set and is none', () => {
		for (const given of [0, -2, 'fast', '0x10', 'Infinity', Number.NaN, {}]) expect(stepOf(0, 1, given), String(given)).toBe(1);
	});

	test('suits the range where none is set: at least a hundred steps, and no finer than needed', () => {
		const ranges: [number, number, number][] = [
			[0, 1, 0.01],
			[0, 5, 0.01],
			[0, 10, 0.1],
			[0, 50, 0.1],
			[0, 100, 1],
			[50, 500, 1],
			[0, 10000, 1],
			[-1, 1, 0.01],
			[0, 0.5, 0.001],
		];

		for (const [min, max, step] of ranges) {
			expect(stepOf(min, max), `${min} to ${max}`).toBe(step);
			expect(stepOf(min, max, null), `${min} to ${max}`).toBe(step);
			expect(stepOf(min, max, ''), `${min} to ${max}`).toBe(step);
			// Text without a character in it is not set either, as an emptied input leaves it.
			expect(stepOf(min, max, '  '), `${min} to ${max}`).toBe(step);
		}
	});

	test('is 1 for a range of one number', () => {
		expect(stepOf(5, 5)).toBe(1);
	});
});

describe('dragged', () => {
	test('covers the whole range in a hundred pixels at a sensitivity of 1', () => {
		expect(dragged(0, 100, 1)).toBe(100);
		expect(dragged(100, -100, 1)).toBe(0);
		expect(dragged(50, 25, 1)).toBeCloseTo(75, 9);
		expect(dragged(50, 25, 2)).toBeCloseTo(100, 9);
		expect(dragged(50, 25, 0.5)).toBeCloseTo(62.5, 9);

		// Whatever the range is: from 50 to 500, a hundred pixels are 450.
		expect(dragged(50, 100, 1, false, 50, 500)).toBe(500);
		expect(dragged(50, 50, 1, false, 50, 500)).toBeCloseTo(275, 9);
		expect(dragged(0, 50, 1, false, 0, 1)).toBeCloseTo(0.5, 9);
	});

	test('is ten times finer with Shift', () => {
		expect(dragged(50, 100, 1, true)).toBeCloseTo(60, 9);
	});

	test('stays within the limits of the cell, and adds up movements of less than a step', () => {
		expect(dragged(90, 500, 1)).toBe(100);
		expect(dragged(10, -500, 1)).toBe(0);

		let scale = 50;
		for (let moved = 0; moved < 10; moved++) scale = dragged(scale, 0.4, 1);
		expect(scale).toBeCloseTo(54, 9);
	});

	test('moves by the range of the field also where the limits of the cell are narrower', () => {
		// A cell held between 50 and 75 of a field from 0 to 100: ten pixels are ten, and it stops at its limits.
		expect(dragged(60, 10, 1, false, 50, 75, 100)).toBeCloseTo(70, 9);
		expect(dragged(60, 100, 1, false, 50, 75, 100)).toBe(75);
		expect(dragged(60, -100, 1, false, 50, 75, 100)).toBe(50);

		// A cell which is outside them begins at the nearer one.
		expect(dragged(10, 5, 1, false, 50, 75, 100)).toBeCloseTo(55, 9);
	});

	test('does not move for what is no number', () => {
		expect(dragged(40, Number.NaN, 1)).toBe(40);
		expect(dragged(Number.NaN, 0, 1)).toBe(100);
	});
});

describe('stepped', () => {
	test('counts steps from the step the scale is on', () => {
		expect(stepped(50, 1, 0, 1)).toBe(51);
		expect(stepped(50, -1, 0, 1)).toBe(49);
		expect(stepped(50, 10, 0, 1)).toBe(60);
		expect(stepped(50, -10, 0, 5)).toBe(0);
		expect(stepped(0.3, 1, 0, 0.1)).toBeCloseTo(0.4, 9);
	});

	test('takes a scale between two steps to the next one, not past it', () => {
		expect(stepped(52, 1, 0, 5)).toBe(55);
		expect(stepped(52, -1, 0, 5)).toBe(50);
		expect(stepped(52, 2, 0, 5)).toBe(60);
	});

	test('counts from the minimum of the field', () => {
		expect(stepped(50, 1, 50, 25)).toBe(75);
		expect(stepped(60, 1, 50, 25)).toBe(75);
		expect(stepped(60, -1, 50, 25)).toBe(50);
	});

	test('a scale which a sum has left dust in is on its step all the same', () => {
		expect(stepped(0.1 + 0.2, 1, 0, 0.1)).toBeCloseTo(0.4, 9);
		expect(stepped(0.1 + 0.2, -1, 0, 0.1)).toBeCloseTo(0.2, 9);
	});

	test('far from 0 a scale is on the step it is written for, and between two steps where it is not', () => {
		expect(stepped(1000000.03, 1, 1000000, 0.01)).toBeCloseTo(1000000.04, 6);
		expect(stepped(1000000.03, -1, 1000000, 0.01)).toBeCloseTo(1000000.02, 6);
		expect(stepped(1000000.035, 1, 1000000, 0.01)).toBeCloseTo(1000000.04, 6);
		expect(stepped(1000000.035, -1, 1000000, 0.01)).toBeCloseTo(1000000.03, 6);
	});

	test('a limit which holds the dust of a sum is on its step: the key leaves it for the next step', () => {
		// What a writer gets who adds a tenth to the minimum: a number beside the one which is written for that step.
		const min = 123456.789;
		const limit = min + 0.1;
		expect(limit).not.toBe(123456.889);

		const input = value([{ color: '#2ECDA7', maxScale: limit }]);
		const grid = drawn(input, [], 0, { min, max: min + 1 });
		expect(grid.cells[0]?.scale).toBe(limit);

		const down = scaled(input, grid, 0, stepped(limit, -1, min, 0.001), 0.001);
		expect(down).toEqual(value([{ color: '#2ECDA7', maxScale: limit, scale: 123456.888 }]));

		// The same number between two limits, where it is no limit itself, goes to its step first: that is one press
		// which only takes the dust away.
		expect(stepped(limit, -1, min, 0.001)).toBeCloseTo(123456.888, 6);
		expect(stepped(limit, 1, min, 0.001)).toBeCloseTo(123456.89, 6);
	});

	test('every step of a range is reached by one key from the step before it, up and down again, however large the minimum', () => {
		const ranges: [number, number, number][] = [
			[0, 1, 0.01],
			[1000000, 1000005, 0.01],
			[-1000000, -999995, 0.01],
			[1000000000, 1000000005, 0.01],
			[123456.789, 123457.789, 0.001],
			[1 / 3, 10 + 1 / 3, 0.25],
		];

		for (const [min, max, step] of ranges) {
			const sizeOf = (input: unknown) => drawn(input, [], 0, { min, max }).cells[0]?.scale;
			const key = (input: unknown, count: number) => {
				const grid = drawn(input, [], 0, { min, max });
				return scaled(input, grid, 0, stepped(grid.cells[0]?.scale ?? min, count, min, step), step);
			};

			let input: unknown = value([{ color: '#2ECDA7', scale: min }]);
			const seen = [min];

			for (let next = key(input, 1); next !== null; next = key(input, 1)) {
				input = next;
				seen.push(sizeOf(input) ?? NaN);
			}

			// The plus key stops at the maximum and nowhere before it, and has taken every step on its way.
			expect(seen[seen.length - 1], `${min} to ${max}`).toBe(max);
			expect(seen.length - 1, `${min} to ${max}`).toBe(Math.ceil((max - min) / step - 1e-6));

			// The minus key goes back over the same numbers.
			for (let at = seen.length - 2; at >= 0; at--) {
				const next = key(input, -1);
				expect(next, `${min} to ${max}, down from ${seen[at + 1]}`).not.toBeNull();

				input = next;
				expect(sizeOf(input), `${min} to ${max}`).toBe(seen[at]);
			}

			expect(key(input, -1)).toBeNull();
		}
	});
});

describe('scaled', () => {
	const size = (input: unknown, index: number, scale: number, step?: number, defaults = {}, presets = PRESETS, count = 0) => {
		const reading = read(input, presets, count, defaults);
		if (!reading.ok || !reading.grid) throw new Error(reading.ok ? 'nothing to draw' : reading.message);
		return scaled(input, reading.grid, index, scale, step);
	};

	test('turns a name into an object with the scale, on the steps of the field', () => {
		expect(size(value(['ok', 'ok']), 1, 50)).toEqual(value(['ok', { use: 'ok', scale: 50 }]));
		expect(size(value(['ok']), 0, 33.3333)).toEqual(value([{ use: 'ok', scale: 33 }]));
		expect(size(value(['ok']), 0, 33.5)).toEqual(value([{ use: 'ok', scale: 34 }]));
	});

	test('writes on the step which is set, counted from the minimum', () => {
		expect(size(value(['ok']), 0, 30, 25)).toEqual(value([{ use: 'ok', scale: 25 }]));
		expect(size(value(['ok']), 0, 40, 25)).toEqual(value([{ use: 'ok', scale: 50 }]));
		expect(size(value(['ok']), 0, 37.5, 25)).toEqual(value([{ use: 'ok', scale: 50 }]));

		// From 50 to 500 in steps of 100: 50, 150, 250, and the maximum, which the steps miss.
		const range = { min: 50, max: 500 };
		expect(size(value([{ use: 'ok', scale: 50 }]), 0, 180, 100, range)).toEqual(value([{ use: 'ok', scale: 150 }]));
		expect(size(value([{ use: 'ok', scale: 50 }]), 0, 440, 100, range)).toEqual(value([{ use: 'ok', scale: 450 }]));
		expect(size(value([{ use: 'ok', scale: 50 }]), 0, 480, 100, range)).toEqual(value(['ok']));
	});

	test('writes a step which suits the range where none is set, without dust', () => {
		const unit = { min: 0, max: 1 };

		expect(size(value(['ok']), 0, 0.1 + 0.2, undefined, unit)).toEqual(value([{ use: 'ok', scale: 0.3 }]));
		expect(size(value(['ok']), 0, 0.123456, undefined, unit)).toEqual(value([{ use: 'ok', scale: 0.12 }]));
		expect(size(value(['ok']), 0, 0.3, 0.1, unit)).toEqual(value([{ use: 'ok', scale: 0.3 }]));
		expect(size(value(['ok']), 0, 7.36, undefined, { min: 0, max: 10 })).toEqual(value([{ use: 'ok', scale: 7.4 }]));
	});

	test('keeps the other fields of a cell which is an object', () => {
		expect(size(value([{ use: 'ok', tip: 'Rack 4', scale: 80 }]), 0, 30)).toEqual(value([{ use: 'ok', tip: 'Rack 4', scale: 30 }]));
	});

	test('stays within the range', () => {
		expect(size(value(['ok']), 0, -40)).toEqual(value([{ use: 'ok', scale: 0 }]));
		expect(size(value([{ use: 'ok', scale: 50 }]), 0, 400)).toEqual(value(['ok']));
	});

	test('drops a scale which is the one the cell would have anyway, and the object with it where nothing else is left', () => {
		expect(size(value([{ use: 'ok', scale: 50 }]), 0, 100)).toEqual(value(['ok']));
		expect(size(value([{ use: 'ok', scale: 50, tip: 'Rack 4' }]), 0, 100)).toEqual(value([{ use: 'ok', tip: 'Rack 4' }]));
		expect(size(value([{ color: '#111', scale: 50 }]), 0, 100)).toEqual(value([{ color: '#111' }]));
	});

	test('measures against the scale of the state where that has one', () => {
		const shared = { small: { use: 'ok', scale: 50 } };

		expect(size(value(['small'], { shared }), 0, 50)).toBeNull();
		expect(size(value(['small'], { shared }), 0, 100)).toEqual(value([{ use: 'small', scale: 100 }], { shared }));
		expect(size(value([{ use: 'small', scale: 100 }], { shared }), 0, 50)).toEqual(value(['small'], { shared }));
	});

	test('changes nothing for the scale a cell has already', () => {
		expect(size(value(['ok']), 0, 100)).toBeNull();
		expect(size(value([{ use: 'ok', scale: 50 }]), 0, 50.2)).toBeNull();
		expect(size(value(['ok']), 0, Number.NaN)).toBeNull();
	});

	test('leaves alone a cell whose size is locked and an empty place, but resizes a cell which is written out', () => {
		const input = value([{ use: 'ok', lockScale: true }, null, { color: '#111' }]);

		expect(size(input, 0, 50)).toBeNull();
		expect(size(input, 1, 50)).toBeNull();
		expect(size(input, 9, 50)).toBeNull();
		expect(size(input, 2, 50)).toEqual(value([{ use: 'ok', lockScale: true }, null, { color: '#111', scale: 50 }]));
	});

	test('resizes a cell whose state alone is locked', () => {
		expect(size(value([{ use: 'ok', lockState: true }]), 0, 50)).toEqual(value([{ use: 'ok', lockState: true, scale: 50 }]));
	});

	test('stores every cell of an empty field with the first one which is resized', () => {
		expect(size(null, 1, 50, undefined, {}, PRESETS, 3)).toEqual({ cells: ['ok', { use: 'ok', scale: 50 }, 'ok'] });
	});

	test('resizes onto the value the movement before left, and keeps the rest of the value', () => {
		const input = { stamp: 'kept', columns: 2, cells: ['ok', 'ok'] };
		const grid = drawn(input);
		const once = scaled(input, grid, 0, 80);

		expect(scaled(once, grid, 0, 60)).toEqual({ stamp: 'kept', columns: 2, cells: [{ use: 'ok', scale: 60 }, 'ok'] });
	});
});

describe('scaled and a scale which is taken away', () => {
	const presets: Preset[] = [{ name: 'low', cell: { color: '#2ECDA7', scale: 90 } }];

	test('counts a cell with "scale": null as at the maximum, not at the scale of its state', () => {
		const input = value([{ use: 'low', scale: null }]);
		const grid = drawn(input, presets);

		expect(grid.cells[0]?.scale).toBe(100);
		// The scale of the state is a change for such a cell: the cell then has no scale of its own, and is a name.
		expect(scaled(input, grid, 0, 90)).toEqual(value(['low']));
		expect(scaled(input, grid, 0, 80)).toEqual(value([{ use: 'low', scale: 80 }]));
		// Where it is already, nothing is written.
		expect(scaled(input, grid, 0, 100)).toBeNull();
	});
});

describe('scaled within limits', () => {
	const shared = { held: { color: '#111', minScale: 50, maxScale: 75 } };
	const held = (cells: unknown[]) => {
		const input = value(cells, { shared });
		return { input, grid: drawn(input) };
	};

	test('writes no scale below the least or above the most of the cell', () => {
		const { input, grid } = held([{ use: 'held', scale: 60 }]);

		expect(scaled(input, grid, 0, 10)).toEqual(value([{ use: 'held', scale: 50 }], { shared }));
		expect(scaled(input, grid, 0, 70)).toEqual(value([{ use: 'held', scale: 70 }], { shared }));
		expect(scaled(input, grid, 0, 60)).toBeNull();
	});

	test('takes the scale out of a cell which is back where it would be without one: at its most', () => {
		const { input, grid } = held([{ use: 'held', scale: 60 }, 'held']);

		expect(scaled(input, grid, 0, 100)).toEqual(value(['held', 'held'], { shared }));
		expect(scaled(input, grid, 1, 100)).toBeNull();
		expect(scaled(input, grid, 1, 75)).toBeNull();
		expect(scaled(input, grid, 1, 60)).toEqual(
			value(
				[
					{ use: 'held', scale: 60 },
					{ use: 'held', scale: 60 },
				],
				{ shared },
			),
		);
	});

	test('brings a cell which was written outside its limits into them with the first change', () => {
		const { input, grid } = held([{ use: 'held', scale: 10 }]);

		// It is drawn at the least, so a scale of the least is no change, and any other is written.
		expect(scaled(input, grid, 0, 50)).toBeNull();
		expect(scaled(input, grid, 0, 55)).toEqual(value([{ use: 'held', scale: 55 }], { shared }));
	});

	test('can always be given its limits, also where the steps miss them', () => {
		// Steps of 10 from 0: 40, 50 and 60 lie within 33.3 and 66.6, and so do the two limits themselves.
		const input = value([{ use: 'ok', scale: 50, minScale: 33.3, maxScale: 66.6 }]);
		const grid = drawn(input);

		expect(scaled(input, grid, 0, 0, 10)).toEqual(value([{ use: 'ok', scale: 33.3, minScale: 33.3, maxScale: 66.6 }]));
		expect(scaled(input, grid, 0, 100, 10)).toEqual(value([{ use: 'ok', minScale: 33.3, maxScale: 66.6 }]));
		expect(scaled(input, grid, 0, 38, 10)).toEqual(value([{ use: 'ok', scale: 40, minScale: 33.3, maxScale: 66.6 }]));
		expect(scaled(input, grid, 0, 35, 10)).toEqual(value([{ use: 'ok', scale: 33.3, minScale: 33.3, maxScale: 66.6 }]));
	});
});

describe('scaled and a limit with more decimals than can be counted', () => {
	test('writes the limit as it is, and then has nothing more to write', () => {
		const third = 1 / 3;
		const input = value([{ use: 'ok', scale: 50, minScale: third, maxScale: 200 / 3 }]);
		const least = scaled(input, drawn(input), 0, 0);

		expect(least).toEqual(value([{ use: 'ok', scale: third, minScale: third, maxScale: 200 / 3 }]));

		// The cell is at its least: asking for less again changes nothing. Written a little below the limit, it
		// would be written again with every key.
		expect(drawn(least).cells[0]?.scale).toBe(third);
		expect(scaled(least, drawn(least), 0, 0)).toBeNull();
		expect(scaled(least, drawn(least), 0, stepped(third, -1, 0, 1))).toBeNull();

		// The most of the cell is what it has without a scale of its own, so there the scale is taken out.
		expect(scaled(input, drawn(input), 0, 100)).toEqual(value([{ use: 'ok', minScale: third, maxScale: 200 / 3 }]));
	});
});

describe('scaled and a limit which a sum has left dust in', () => {
	test('writes a step as plainly as without the limit', () => {
		// A third of the range, as a script works it out and writes it: fifteen decimals and more.
		const input = value([{ use: 'ok', scale: 50, minScale: 100 / 3 }]);
		const grid = drawn(input);
		const scaleOf = (asked: number) => (scaled(input, grid, 0, asked, 0.1) as { cells: { scale: number }[] }).cells[0]!.scale;

		expect(scaleOf(45.3)).toBe(45.3);
		expect(scaleOf(70.1)).toBe(70.1);

		// The plus key, step by step: no step has dust.
		let scale = 45;
		for (const expected of [45.1, 45.2, 45.3, 45.4, 45.5]) {
			scale = scaleOf(stepped(scale, 1, 0, 0.1));
			expect(scale).toBe(expected);
		}

		// The limit itself is still written as it is.
		expect(scaleOf(0)).toBe(100 / 3);
	});
});

describe('restored', () => {
	const before = value(['ok', { use: 'warn', scale: 33.3 }, { use: 'ok', scale: null }, { color: '#111111', scale: 20 }, null]);

	test('gives a cell the scale it had, exactly as it was written, and keeps the rest of the value', () => {
		const now = value(
			[{ use: 'ok', scale: 80 }, { use: 'down', scale: 60, tip: 'Rack 4' }, { use: 'ok', scale: 10 }, { color: '#111111', scale: 90 }, null],
			{
				stamp: 'theirs',
			},
		);

		// A cell which had no scale of its own has none again, and is a name again where nothing else is left.
		expect(restored(now, before, 0)).toEqual({ ...now, cells: ['ok', ...now.cells.slice(1)] });

		// A scale which is on no step of the field comes back as it was, and the state someone else gave stays.
		expect((restored(now, before, 1) as { cells: unknown[] }).cells[1]).toEqual({ use: 'down', scale: 33.3, tip: 'Rack 4' });
		expect((restored(now, before, 2) as { cells: unknown[] }).cells[2]).toEqual({ use: 'ok', scale: null });
		expect((restored(now, before, 3) as { cells: unknown[] }).cells[3]).toEqual({ color: '#111111', scale: 20 });
		expect((restored(now, before, 1) as { stamp: string }).stamp).toBe('theirs');
	});

	test('a cell which has become a name again gets its scale back as an object', () => {
		expect(restored(value(['ok', 'down']), before, 1)).toEqual(value(['ok', { use: 'down', scale: 33.3 }]));
	});

	test('a field which held nothing before gives every cell back as it stands without a scale', () => {
		expect(restored(value(['ok', { use: 'ok', scale: 40 }]), null, 1)).toEqual(value(['ok', 'ok']));
		expect(restored(value(['ok', { use: 'ok', scale: 40, tip: 'Rack 4' }]), null, 1)).toEqual(value(['ok', { use: 'ok', tip: 'Rack 4' }]));
	});

	test('changes nothing where there is nothing to give back', () => {
		expect(restored(before, before, 0)).toBeNull();
		expect(restored(before, before, 1)).toBeNull();
		expect(restored(before, before, 4)).toBeNull();
		expect(restored(before, before, 9)).toBeNull();
		expect(restored(before, before, -1)).toBeNull();
		expect(restored('not json', before, 0)).toBeNull();
		expect(restored(null, before, 0)).toBeNull();
		expect(restored(value([null, 7]), before, 1)).toBeNull();
	});

	test('reads a value which arrives as text', () => {
		expect(restored(JSON.stringify(value(['ok', { use: 'warn', scale: 70 }])), JSON.stringify(before), 1)).toEqual(
			value(['ok', { use: 'warn', scale: 33.3 }]),
		);
	});
});

describe('seeThrough', () => {
	const fill = (color: unknown) => {
		const reading = read({ cells: [{ color }] });
		if (!reading.ok || !reading.grid) throw new Error('not read');
		return reading.grid.cells[0]!.fill;
	};

	test('is a pattern of one colour, whose second is a tint', () => {
		for (const type of ['split', 'dot', 'stripes', 'checker', 'hollow']) {
			expect(seeThrough(fill({ type, colors: '#111111' })), type).toBe(true);
			expect(seeThrough(fill({ type, colors: ['#111111', '#222222'] })), type).toBe(false);
		}
	});

	test('is a hex colour with an alpha, the first or the second', () => {
		expect(seeThrough(fill('#11111180'))).toBe(true);
		expect(seeThrough(fill('#1118'))).toBe(true);
		expect(seeThrough(fill({ type: 'split', colors: ['#111111', '#22222280'] }))).toBe(true);
	});

	test('is not a solid colour, a colour of the theme or a solid cell with a second colour', () => {
		expect(seeThrough(fill('#111111'))).toBe(false);
		expect(seeThrough(fill('#111'))).toBe(false);
		expect(seeThrough(fill('var(--theme--primary)'))).toBe(false);
		expect(seeThrough(fill({ type: 'solid', colors: ['#111111', '#22222280'] }))).toBe(false);
		expect(seeThrough(fill(null))).toBe(false);
	});
});

describe('sizeText', () => {
	test('is the scale as the number it is, with a percent sign where no suffix is given', () => {
		expect(sizeText(52)).toBe('52%');
		expect(sizeText(100)).toBe('100%');
		expect(sizeText(0)).toBe('0%');
		expect(sizeText(320.5)).toBe('320.5%');
	});

	test('joins the prefix and the suffix on as they were typed', () => {
		expect(sizeText(52, 'Load: ', ' units')).toBe('Load: 52 units');
		expect(sizeText(250, 'P ', 'GB')).toBe('P 250GB');
		expect(sizeText(52, '~')).toBe('~52%');
		expect(sizeText(275, '', '')).toBe('275');
	});

	test('writes the number plainly, without the dust of a sum', () => {
		expect(sizeText(0.1 + 0.2, '', '')).toBe('0.3');
		expect(sizeText(1 / 3, '', '')).toBe('0.333333333333');
		expect(sizeText(-0, '', '')).toBe('0');
		expect(sizeText(-40, '', '\u00b0')).toBe('-40\u00b0');
		expect(sizeText(12000, '', '')).toBe('12000');
	});

	test('is nothing for what is no number', () => {
		expect(sizeText(Number.NaN, '', '')).toBe('0');
	});
});

describe('tally', () => {
	test('counts the cells of each state, and leaves out those without one', () => {
		const counts = tally(drawn(value(['ok', 'ok', 'down', null, { color: '#111' }, { use: 'ok' }])));
		expect([...counts]).toEqual([
			['ok', 3],
			['down', 1],
		]);
	});
});
