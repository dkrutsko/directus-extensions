import { describe, expect, test } from 'vitest';
import { drawer, once, shapesOf, summaryOf, tipOf } from '../src/drawing';
import type { Drawing, Look } from '../src/drawing';
import { assigned, read, scaled } from '../src/grid';
import type { Preset, StatusGrid } from '../src/grid';
import type { Tiling } from '../src/layout';

const PRESETS: Preset[] = [
	{ name: 'ok', cell: { color: '#2ECDA7', tip: 'Healthy' } },
	{ name: 'warn', cell: { color: { type: 'stripes', colors: ['#FFA439', '#172940'] }, tip: 'Degraded' } },
	{ name: 'down', cell: { color: '#E35169', tip: 'Down' } },
	{ name: 'lost', cell: { color: '#888888', tip: 'Lost', reserved: true } },
];

const TILING: Tiling = { shape: 'square', staggered: false, size: 20, gap: 2 };
// The user of these tests can read every collection but the one called "hidden".
const LOOK: Look = { tiling: TILING, columns: null, resize: false, prefix: '', suffix: '%', rtl: false, readable: (collection) => collection !== 'hidden' };

function gridOf(input: unknown, presets = PRESETS): StatusGrid {
	const reading = read(input, presets);
	if (!reading.ok || !reading.grid) throw new Error(reading.ok ? 'nothing to draw' : reading.message);
	return reading.grid;
}

/** One field: what it draws for a value, with the same drawer every time, as the component has one. */
function field(look: Look = LOOK, editable = true) {
	const draw = drawer('f');
	const shapes = shapesOf(look.tiling);

	return (input: unknown, presets = PRESETS): Drawing => draw(gridOf(input, presets), look, shapes, 400, editable);
}

describe('the cells of a drawing', () => {
	test('one cell for every entry which is not empty, at its place and with its index', () => {
		const drawn = field()({ columns: 2, cells: ['ok', null, 'down', 'ok'] });

		expect(drawn.total).toBe(4);
		expect(drawn.columns).toBe(2);
		expect(drawn.cells.map((cell) => cell.index)).toEqual([0, 2, 3]);
		expect([...drawn.byIndex.keys()]).toEqual([0, 2, 3]);

		// Two columns of 20 pixels with a gap of 2: the centres are 22 apart, and the second row is 22 lower.
		expect(drawn.cells.map((cell) => [cell.x, cell.y])).toEqual([
			[10, 10],
			[10, 32],
			[32, 32],
		]);
		expect(drawn.width).toBe(42);
		expect(drawn.height).toBe(42);
	});

	test('in a page which is read from right to left the rows run from the right', () => {
		const cells = ['ok', 'warn', 'down'];
		const left = field()({ columns: 2, cells });
		const right = field({ ...LOOK, rtl: true })({ columns: 2, cells });

		expect(left.cells.map((cell) => [cell.x, cell.y])).toEqual([
			[10, 10],
			[32, 10],
			[10, 32],
		]);
		expect(right.cells.map((cell) => [cell.x, cell.y])).toEqual([
			[32, 10],
			[10, 10],
			[32, 32],
		]);
		// The cells are the same cells, in the same order of the value.
		expect(right.cells.map((cell) => cell.index)).toEqual([0, 1, 2]);
		expect(right.width).toBe(left.width);
	});

	test('the rows follow the value, then the options, then the width', () => {
		const cells = Array.from({ length: 30 }, () => 'ok');
		const shapes = shapesOf(TILING);
		const draw = drawer('f');

		expect(draw(gridOf({ columns: 3, cells }), { ...LOOK, columns: 5 }, shapes, 400, true).columns).toBe(3);
		expect(draw(gridOf({ cells }), { ...LOOK, columns: 5 }, shapes, 400, true).columns).toBe(5);
		// 400 pixels hold 18 cells of 20 with gaps of 2, and 110 pixels hold 5.
		expect(draw(gridOf({ cells }), LOOK, shapes, 400, true).columns).toBe(18);
		expect(draw(gridOf({ cells }), LOOK, shapes, 110, true).columns).toBe(5);
	});

	test('a cell at its full size with nothing behind it is its look; any other is the outline of its place with the look in it', () => {
		const drawn = field()({
			cells: [
				'ok',
				{ use: 'ok', scale: 50 },
				{ use: 'ok', scale: 0 },
				{ use: 'ok', background: '#111111' },
				{ use: 'ok', scale: 50, background: '#111111' },
			],
		});
		const [whole, half, none, backed, both] = drawn.cells;

		expect(whole).toMatchObject({ href: '#f-t0', look: null, share: 1, background: null });
		expect(half).toMatchObject({ href: '#f-h0', look: '#f-t0', share: 0.5, background: null });
		// A cell at the minimum is its place alone: nothing is drawn in it.
		expect(none).toMatchObject({ href: '#f-h0', look: null, share: 0 });
		// A background which a solid cell at its full size covers is not drawn at all.
		expect(backed).toMatchObject({ href: '#f-t0', look: null, background: null });
		expect(both).toMatchObject({ href: '#f-h0', look: '#f-t0', background: '#111111' });
	});

	test('a background shows through a cell which is see-through, at its full size too', () => {
		const tinted: Preset[] = [{ name: 'tint', cell: { color: { type: 'stripes', colors: '#2ECDA7' }, background: '#111111' } }];
		const [cell] = field()({ cells: ['tint'] }, tinted).cells;

		expect(cell).toMatchObject({ href: '#f-h0', look: '#f-t0', share: 1, background: '#111111' });
	});

	test('a triangle which points down uses the outline and the look of one which does', () => {
		const look: Look = { ...LOOK, tiling: { ...TILING, shape: 'triangle' } };
		const drawn = field(look)({ columns: 2, cells: [{ use: 'ok', scale: 50 }, { use: 'ok', scale: 50 }, 'ok', 'ok'] });

		expect(drawn.cells.map((cell) => cell.flipped)).toEqual([false, true, true, false]);
		expect(drawn.cells.map((cell) => cell.href)).toEqual(['#f-h0', '#f-h1', '#f-t1', '#f-t0']);
		// The first two looks are those of the cells, one for each way they point; the legend's follow.
		expect(drawn.tiles.slice(0, 2).map((tile) => tile.clip)).toEqual(['url(#f-c0)', 'url(#f-c1)']);
	});

	test('what can be done to a cell is what the value lets the brush and a drag do', () => {
		const drawn = field()({
			cells: ['ok', { use: 'ok', lockState: true }, { use: 'ok', lockScale: true }, { color: '#111111' }, { use: 'ok', minScale: 40, maxScale: 40 }],
		});

		expect(drawn.cells.map((cell) => [cell.paintable, cell.resizable])).toEqual([
			[true, true],
			[false, true],
			[true, false],
			// A cell which is written out has no state to paint, but it has a size.
			[false, true],
			// Limits which leave no room hold the size where it is.
			[true, false],
		]);
	});
});

describe('what a cell says', () => {
	test('its size where sizes say something: they can be changed, or one cell is not at its full size', () => {
		const sizes = (drawn: Drawing) => drawn.cells.map((cell) => cell.size);

		expect(sizes(field()({ cells: ['ok', 'down'] }))).toEqual([null, null]);
		expect(sizes(field()({ cells: ['ok', { use: 'down', scale: 25 }] }))).toEqual(['100%', '25%']);
		expect(sizes(field({ ...LOOK, resize: true })({ cells: ['ok', 'down'] }))).toEqual(['100%', '100%']);
		expect(sizes(field({ ...LOOK, resize: true, prefix: 'Load: ', suffix: ' GB' })({ cells: [{ use: 'ok', scale: 52 }] }))).toEqual(['Load: 52 GB']);
	});

	test('its name for a screen reader where it is a button, and nothing where nobody is told', () => {
		const input = { cells: ['ok', { use: 'down', tip: 'Rack 4', scale: 50 }, { color: '#111111' }] };

		expect(field(LOOK, true)(input).cells.map((cell) => cell.label)).toEqual([
			'Cell 1 of 3: Healthy, 100%',
			'Cell 2 of 3: Rack 4, 50%',
			'Cell 3 of 3, 100%',
		]);
		expect(field(LOOK, false)(input).cells.map((cell) => cell.label)).toEqual(['', '', '']);
		expect(field(LOOK, true)({ cells: ['ok'] }).cells[0]?.label).toBe('Cell 1 of 1: Healthy');

		// An empty place is no cell: it is not counted, so the last cell is the last of as many as there are.
		expect(field(LOOK, true)({ cells: [null, 'ok', null, 'down', null] }).cells.map((cell) => cell.label)).toEqual([
			'Cell 1 of 2: Healthy',
			'Cell 2 of 2: Down',
		]);
	});

	test('its tooltip is its text, or else the name of its state, as the legend and a screen reader have it', () => {
		const drawn = field()({
			shared: { spare: { color: '#3399FF' } },
			cells: ['spare', { use: 'spare', tip: 'Bay 4' }, { use: 'ok', tip: null }, 'ok', { color: '#111111' }, { color: '#111111', tip: 'Written out' }],
		});

		// A state which the value brings without a text says its name. A cell which takes the text of its state away
		// says the name too, and a cell without a state has nothing to say.
		expect(drawn.cells.map((cell) => cell.tip)).toEqual(['spare', 'Bay 4', 'ok', 'Healthy', null, 'Written out']);
		expect(drawn.cells.map((cell) => cell.label)).toEqual([
			'Cell 1 of 6: spare',
			'Cell 2 of 6: Bay 4',
			'Cell 3 of 6: ok',
			'Cell 4 of 6: Healthy',
			'Cell 5 of 6',
			'Cell 6 of 6: Written out',
		]);
		expect(drawn.legend.find((entry) => entry.name === 'spare')?.label).toBe('spare');

		// Where the cells are no buttons nobody is told, and the tooltip still has its text.
		expect(field(LOOK, false)({ shared: { spare: { color: '#3399FF' } }, cells: ['spare'] }).cells[0]).toMatchObject({ tip: 'spare', label: '' });
	});

	test('the name of its state where the state has no text, cleaned and cut as a tooltip is', () => {
		const long = 'x'.repeat(100_000);
		const turned = '\u202eDown\nsince\u2066 Tuesday';
		const drawn = field()({
			shared: { [long]: { color: '#111111' }, [turned]: { color: '#222222' } },
			cells: [long, turned, { use: turned, tip: 'Rack 4' }],
		});

		expect(drawn.cells[0]?.label).toBe(`Cell 1 of 3: ${'x'.repeat(197)}...`);
		expect(drawn.cells[1]?.label).toBe('Cell 2 of 3: Down since Tuesday');
		expect(drawn.cells[2]?.label).toBe('Cell 3 of 3: Rack 4');

		// The legend and the wheel say the same, and still know the state by the name it has.
		expect(drawn.legend.slice(-2).map((entry) => entry.label)).toEqual([`${'x'.repeat(197)}...`, 'Down since Tuesday']);
		expect(drawn.legend.slice(-2).map((entry) => entry.name)).toEqual([long, turned]);
		expect(drawn.choices.find((entry) => entry.name === turned)?.label).toBe('Down since Tuesday');
	});
});

describe('the link of a cell', () => {
	test('is offered for an address, and for an item of a collection the user can read', () => {
		const drawn = field()({
			cells: [
				'ok',
				{ use: 'ok', link: 'https://status.example.com/disks/4' },
				{ use: 'ok', link: { collection: 'disks', id: '4' } },
				{ use: 'ok', link: { collection: 'hidden', id: '4' } },
				{ use: 'ok', link: { collection: 'disks', id: '+' } },
				{ use: 'ok', link: 'slack://channel?team=T1&id=C1' },
			],
		});

		expect(drawn.cells.map((cell) => cell.link)).toEqual([
			null,
			'https://status.example.com/disks/4',
			{ collection: 'disks', id: '4' },
			// A collection the user cannot read, and an id which names no item: the cell is a cell like any other.
			null,
			null,
			'slack://channel?team=T1&id=C1',
		]);
	});

	test('an address says where it leads, and an item does not', () => {
		const drawn = field()({
			cells: [
				{ use: 'ok', link: 'https://status.example.com/disks/4?tab=health' },
				{ use: 'ok', link: 'slack://channel?team=T1&id=C1' },
				{ use: 'ok', link: 'mailto:oncall@example.com' },
				{ use: 'ok', link: '/admin/content/disks/4' },
				{ use: 'ok', link: { collection: 'disks', id: '4' } },
				'ok',
			],
		});

		expect(drawn.cells.map((cell) => cell.goes)).toEqual([
			'status.example.com',
			'slack://channel',
			'mailto:oncall@example.com',
			'/admin/content/disks/4',
			null,
			null,
		]);
	});

	test('an address is read as the browser reads it on a page of that scheme', () => {
		const cells = [
			{ use: 'ok', link: 'http:reports/4' },
			{ use: 'ok', link: `https://${'a'.repeat(300)}.example.com/` },
		];

		// A long host keeps its end, which is the domain the link leads to.
		const host = `...${'a'.repeat(45)}.example.com`;

		expect(field()({ cells }).cells.map((cell) => cell.goes)).toEqual(['reports', host]);
		expect(field({ ...LOOK, protocol: 'http:' })({ cells }).cells.map((cell) => cell.goes)).toEqual(['http:reports/4', host]);
	});

	test('an item of a system collection is offered only by an id which is a key', () => {
		const all: Look = { ...LOOK, readable: () => true };
		const drawn = field(all)({
			cells: [
				{ use: 'ok', link: { collection: 'directus_users', id: '6f1b0a3e-5b0c-4a53-9d1c-0d2f3a4b5c6d' } },
				{ use: 'ok', link: { collection: 'directus_users', id: '../flows/trigger/6f1b0a3e?x=1' } },
				{ use: 'ok', link: { collection: 'disks', id: 'rack/4' } },
			],
		});

		expect(drawn.cells.map((cell) => cell.link !== null)).toEqual([true, false, true]);
	});

	test('a screen reader is told of it, with where an address leads', () => {
		const drawn = field()({
			cells: [{ use: 'ok', link: 'https://status.example.com/' }, { use: 'ok', link: { collection: 'disks', id: '4' }, scale: 50 }, 'ok'],
		});

		expect(drawn.cells.map((cell) => cell.label)).toEqual([
			'Cell 1 of 3: Healthy, 100%, link to status.example.com',
			'Cell 2 of 3: Healthy, 50%, link',
			'Cell 3 of 3: Healthy, 100%',
		]);
	});

	test('a cell with the link it had is the same object, although the link was read anew', () => {
		const draw = field();
		const cells = [{ use: 'ok', link: { collection: 'disks', id: '4' } }, { use: 'ok', link: 'https://status.example.com/' }, 'ok'];
		const before = draw({ cells });
		// The value is parsed again: its links are new objects which say the same.
		const after = draw(JSON.parse(JSON.stringify({ cells })));

		expect(after.cells[0]).toBe(before.cells[0]);
		expect(after.cells[1]).toBe(before.cells[1]);

		const moved = draw({ cells: [{ use: 'ok', link: { collection: 'disks', id: '5' } }, { use: 'ok', link: 'https://status.example.com/' }, 'ok'] });

		expect(moved.cells[0]).not.toBe(before.cells[0]);
		expect(moved.cells[0]?.link).toEqual({ collection: 'disks', id: '5' });
		expect(moved.cells[1]).toBe(before.cells[1]);
	});
});

describe('a state whose name holds nothing to read', () => {
	test('is called "Unnamed" where it has no text of its own: in the legend, in the wheel, on its cells and in the summary', () => {
		const drawn = field()(
			{ shared: { ' ': { color: '#6644FF' }, '\n': { color: '#3399FF', tip: 'Spare' } }, cells: [' ', '\n', { color: '#111111' }] },
			[],
		);

		expect(drawn.legend.map((entry) => entry.label)).toEqual(['Unnamed', 'Spare']);
		expect(drawn.choices.map((entry) => entry.label)).toEqual(['Unnamed', 'Spare']);
		expect(drawn.cells.map((cell) => cell.tip)).toEqual(['Unnamed', 'Spare', null]);
		expect(drawn.cells[0]?.label).toBe('Cell 1 of 3: Unnamed');
		expect(summaryOf('Disks', drawn)).toBe('Disks: 3 cells. 1 Unnamed, 1 Spare');
	});
});

describe('once', () => {
	test('a collection is asked about once in a draw, however many cells link to it, and again in the next draw', () => {
		const asked: string[] = [];
		const look: Look = {
			...LOOK,
			readable: (collection) => {
				asked.push(collection);
				return collection !== 'hidden';
			},
		};

		const cells = Array.from({ length: 300 }, (_, index) => ({
			use: 'ok',
			link: { collection: ['disks', 'racks', 'hidden'][index % 3], id: String(index) },
		}));
		const draw = field(look);
		const drawn = draw({ cells });

		expect(asked.sort()).toEqual(['disks', 'hidden', 'racks']);
		expect(drawn.cells.filter((cell) => cell.link !== null)).toHaveLength(200);

		// The answer is not kept from one draw to the next: what a user may read can change.
		draw({ cells: cells.slice(0, 3) });
		expect(asked).toHaveLength(6);
	});

	test('keeps an answer of no as well as one of yes', () => {
		let count = 0;
		const ask = once((collection) => {
			count++;
			return collection === 'disks';
		});

		expect([ask('disks'), ask('racks'), ask('disks'), ask('racks')]).toEqual([true, false, true, false]);
		expect(count).toBe(2);
	});
});

describe('summaryOf', () => {
	test('says the name of the field, how many cells there are and how many are in each state which has any', () => {
		expect(summaryOf('Disks', field()({ cells: ['ok', 'ok', null, 'down'] }))).toBe('Disks: 3 cells. 2 Healthy, 1 Down');
		expect(summaryOf('Disks', field()({ cells: ['warn'] }))).toBe('Disks: 1 cell. 1 Degraded');
	});

	test('a cell without a state is counted among the cells and in no state', () => {
		expect(summaryOf('Disks', field()({ cells: [{ color: '#6644FF' }, { color: '#6644FF' }] }))).toBe('Disks: 2 cells');
	});
});

describe('tipOf', () => {
	const cellOf = (input: unknown, look = LOOK) => {
		const [cell] = field(look)({ cells: [input] }).cells;
		if (!cell) throw new Error('no cell was drawn');
		return cell;
	};

	test('joins the text of a cell, its size and where its address leads, as far as it has them', () => {
		const sized: Look = { ...LOOK, resize: true };

		expect(tipOf(cellOf('ok'), false)).toBe('Healthy');
		expect(tipOf(cellOf({ use: 'ok', scale: 52 }, sized), false)).toBe('Healthy \u00b7 52%');
		expect(tipOf(cellOf({ use: 'down', link: 'https://status.example.com/disks/4' }), false)).toBe('Down \u00b7 \u2197 status.example.com');
		expect(tipOf(cellOf({ color: '#6644FF', scale: 52 }, sized), false)).toBe('52%');
		expect(tipOf(cellOf({ color: '#6644FF' }), false)).toBeNull();
	});

	test('says the size alone while a cell is resized, and nothing where sizes say nothing', () => {
		expect(tipOf(cellOf({ use: 'ok', scale: 52 }, { ...LOOK, resize: true }), true)).toBe('52%');
		expect(tipOf(cellOf('ok'), true)).toBeNull();
	});
});

describe('the looks of a drawing', () => {
	test('one look for all cells which are drawn alike, whatever their state is called', () => {
		const twins: Preset[] = [
			{ name: 'a', cell: { color: '#2ECDA7' } },
			{ name: 'b', cell: { color: '#2ECDA7' } },
			{ name: 'c', cell: { color: { type: 'split', colors: ['#2ECDA7', '#111111'], angle: 0 } } },
			// 10 degrees is drawn at the nearest angle a square has, which is 0: the same look.
			{ name: 'd', cell: { color: { type: 'split', colors: ['#2ECDA7', '#111111'], angle: 10 } } },
		];
		const drawn = field()({ cells: ['a', 'b', 'c', 'd'] }, twins);

		expect(drawn.tiles).toHaveLength(2);
		expect(drawn.cells.map((cell) => cell.href)).toEqual(['#f-t0', '#f-t0', '#f-t1', '#f-t1']);
	});

	test('a look keeps its id when a cell before it is painted with a look which came later', () => {
		const draw = field();
		const cells = ['ok', 'ok', 'warn', 'down', 'ok'];
		const before = draw({ cells });
		const ids = Object.fromEntries(before.legend.map((entry) => [entry.name, entry.href]));

		expect(ids).toEqual({ ok: '#f-t0', warn: '#f-t1', down: '#f-t2', lost: '#f-t3' });

		// The first cell is now the first to show the look of "down", which used to be the third.
		const after = draw(assigned({ cells }, gridOf({ cells }), 0, 'down'));

		expect(Object.fromEntries(after.legend.map((entry) => [entry.name, entry.href]))).toEqual(ids);
		expect(after.cells.map((cell) => cell.href)).toEqual(['#f-t2', '#f-t0', '#f-t1', '#f-t2', '#f-t0']);
	});

	test('a look which comes back has the id it had, and one which is new gets a new one', () => {
		const draw = field();

		expect(draw({ cells: ['ok', 'down'] }).cells.map((cell) => cell.href)).toEqual(['#f-t0', '#f-t1']);
		expect(draw({ cells: ['ok', 'ok'] }).cells.map((cell) => cell.href)).toEqual(['#f-t0', '#f-t0']);
		// The four states have the first four ids, whether a cell shows them or the legend alone.
		expect(draw({ cells: ['down', { color: '#123456' }] }).cells.map((cell) => cell.href)).toEqual(['#f-t1', '#f-t4']);
	});

	test('the looks are listed in the order of their ids, whichever a cell shows first', () => {
		const draw = field();

		expect(draw({ cells: ['ok', 'warn', 'down'] }).tiles.map((tile) => tile.id)).toEqual(['f-t0', 'f-t1', 'f-t2', 'f-t3']);
		// Listed as the cells show them, the look of "down" would now come first, and would be moved in the page.
		expect(draw({ cells: ['down', 'warn', 'ok'] }).tiles.map((tile) => tile.id)).toEqual(['f-t0', 'f-t1', 'f-t2', 'f-t3']);
		expect(draw({ cells: [{ color: '#123456' }, 'down'] }).tiles.map((tile) => tile.id)).toEqual(['f-t0', 'f-t1', 'f-t2', 'f-t3', 'f-t4']);
	});

	test('the ids of two fields never meet', () => {
		const shapes = shapesOf(TILING);
		const one = drawer('a')(gridOf({ cells: ['ok'] }), LOOK, shapes, 400, true);
		const other = drawer('b')(gridOf({ cells: ['ok'] }), LOOK, shapes, 400, true);

		expect(one.cells[0]?.href).toBe('#a-t0');
		expect(other.cells[0]?.href).toBe('#b-t0');
	});

	test('the ids of looks which are long gone are forgotten, and those in use are kept', () => {
		const draw = field();
		const colors = (from: number) => Array.from({ length: 400 }, (_, index) => ({ color: `#${(from + index).toString(16).padStart(6, '0')}` }));

		draw({ cells: colors(0) }, []);
		draw({ cells: colors(1000) }, []);
		// Eight hundred looks have come and gone. Those of the second value are drawn again under the ids they had.
		const again = draw({ cells: colors(1000) }, []);

		expect(again.cells[0]?.href).toBe('#f-t400');
		expect(again.cells[399]?.href).toBe('#f-t799');
	});
});

describe('what a drawing keeps from the one before', () => {
	test('a cell which is drawn as before is the very same object, and a painted one is new', () => {
		const draw = field();
		const cells = Array.from({ length: 50 }, (_, index) => ['ok', 'warn', 'down'][index % 3]);
		const before = draw({ cells });
		const after = draw(assigned({ cells }, gridOf({ cells }), 7, 'down'));

		expect(after.cells).not.toBe(before.cells);

		for (const cell of after.cells) {
			if (cell.index === 7) expect(cell).not.toBe(before.byIndex.get(7));
			else expect(cell, `cell ${cell.index}`).toBe(before.byIndex.get(cell.index));
		}

		expect(after.byIndex.get(7)?.href).toBe('#f-t2');
	});

	test('so is a resized one, alone', () => {
		const draw = field({ ...LOOK, resize: true });
		const cells = ['ok', 'ok', 'ok'];
		const before = draw({ cells });
		const after = draw(scaled({ cells }, gridOf({ cells }), 1, 40));

		expect(after.cells[0]).toBe(before.cells[0]);
		expect(after.cells[2]).toBe(before.cells[2]);
		expect(after.cells[1]).toMatchObject({ share: 0.4, size: '40%', look: '#f-t0' });
	});

	test('the looks are the same objects too, until the shape of the field changes', () => {
		const shapes = shapesOf(TILING);
		const draw = drawer('f');
		const before = draw(gridOf({ cells: ['ok', 'warn'] }), LOOK, shapes, 400, true);
		const after = draw(gridOf({ cells: ['warn', 'ok', 'down'] }), LOOK, shapes, 400, true);

		expect(after.tiles.find((tile) => tile.id === 'f-t0')).toBe(before.tiles.find((tile) => tile.id === 'f-t0'));
		expect(after.tiles.find((tile) => tile.id === 'f-t1')).toBe(before.tiles.find((tile) => tile.id === 'f-t1'));

		const round: Look = { ...LOOK, tiling: { ...TILING, shape: 'circle' } };
		const turned = draw(gridOf({ cells: ['ok'] }), round, shapesOf(round.tiling), 400, true);

		expect(turned.tiles[0]?.id).toBe('f-t0');
		expect(turned.tiles[0]).not.toBe(before.tiles[0]);
		expect(turned.tiles[0]?.outline).not.toBe(before.tiles[0]?.outline);
	});

	test('a cell which moves is a new object: the rows changed, not the value', () => {
		const shapes = shapesOf(TILING);
		const draw = drawer('f');
		const grid = gridOf({ cells: Array.from({ length: 12 }, () => 'ok') });
		const wide = draw(grid, LOOK, shapes, 400, true);
		const narrow = draw(grid, LOOK, shapes, 90, true);

		// Four cells fit 90 pixels: the first row stays where it was, the fifth cell starts the second.
		expect(narrow.cells[3]).toBe(wide.cells[3]);
		expect(narrow.cells[4]).not.toBe(wide.cells[4]);
		expect(narrow.cells[4]).toMatchObject({ x: 10, y: 32 });
	});
});

describe('the legend of a drawing', () => {
	test('lists what can be painted, what a cell is in and what is reserved, each with its count', () => {
		const drawn = field()({ shared: { odd: { color: '#123456' } }, choices: ['warn', 'ok'], cells: ['ok', 'ok', 'down', 'odd'] });

		expect(drawn.legend.map((entry) => [entry.name, entry.label, entry.count, entry.choice])).toEqual([
			['ok', 'Healthy', 2, true],
			['warn', 'Degraded', 0, true],
			// No choice, but a cell is in it.
			['down', 'Down', 1, false],
			// Reserved: listed although no cell is in it, and never a choice.
			['lost', 'Lost', 0, false],
			['odd', 'odd', 1, false],
		]);
	});

	test('leaves out a state which is no choice and which no cell is in', () => {
		const drawn = field()({ choices: ['ok'], cells: ['ok'] });

		expect(drawn.legend.map((entry) => entry.name)).toEqual(['ok', 'lost']);
	});

	test('the choices of the wheel are those of the value, in its order', () => {
		const drawn = field()({ choices: ['down', 'ok'], cells: ['warn'] });

		expect(drawn.choices.map((entry) => entry.name)).toEqual(['down', 'ok']);
		expect(drawn.choices.every((entry) => entry.choice)).toBe(true);
		// An entry of the wheel is the entry of the legend.
		expect(drawn.choices[1]).toBe(drawn.legend.find((entry) => entry.name === 'ok'));
	});

	test('a state has its look although no cell shows it', () => {
		const drawn = field()({ cells: ['ok'] });

		expect(drawn.legend.map((entry) => entry.href)).toEqual(['#f-t0', '#f-t1', '#f-t2', '#f-t3']);
		expect(drawn.tiles.map((tile) => tile.id)).toEqual(['f-t0', 'f-t1', 'f-t2', 'f-t3']);
	});
});

describe('shapesOf', () => {
	test('works out the marks of a pattern once for each way a cell points and each angle', () => {
		const shapes = shapesOf({ ...TILING, shape: 'triangle' });

		expect(shapes.marks(false, 60)).toBe(shapes.marks(false, 60));
		expect(shapes.marks(true, 60)).not.toBe(shapes.marks(false, 60));
		expect(shapes.marks(false, null)).not.toBe(shapes.marks(false, 60));
		expect(shapes.upright).not.toBe(shapes.flipped);
	});

	test('a swatch has room for the whole outline around its centre', () => {
		expect(shapesOf(TILING).box).toBe('-12 -12 24 24');
	});
});
