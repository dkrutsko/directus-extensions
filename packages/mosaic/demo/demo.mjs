// The demo of the Mosaic interface: one form (a singleton) with every option at least once. The sandbox builds it
// from this file; how a definition works is in sandbox/README.md, "Demos".
import { collection, field, group } from '../../../sandbox/demo/define.mjs';

/** A JSON field on the Mosaic. */
const mosaic = (key, name, spec) => field(key, name, { type: 'json', interface: 'mosaic', ...spec });

/** A value of the format: the cells, and whatever else `data` takes. */
const value = (cells, rest = {}) => ({ version: 1, data: { ...rest, cells } });

/** The same numbers on every build: a demo must not change from one run to the next. */
function numbers(seed) {
	let state = seed;
	return () => {
		state = (state * 1103515245 + 12345) % 2147483648;
		return state / 2147483648;
	};
}

/** `count` names, each picked by its share: `[['ok', 8], ['warn', 1]]` is mostly "ok". */
function scatter(count, shares, seed) {
	const next = numbers(seed);
	const total = shares.reduce((sum, [, share]) => sum + share, 0);

	return Array.from({ length: count }, () => {
		let at = next() * total;
		for (const [name, share] of shares) {
			if (at < share) return name;
			at -= share;
		}
		return shares[0][0];
	});
}

const HEALTH = [
	{ name: 'ok', label: 'Healthy', color: '#2ECDA7' },
	{ name: 'warn', label: 'Degraded', color: '#FFA439' },
	{ name: 'down', label: 'Down', color: '#E35169' },
];

const OFF = { name: 'off', label: 'Not in use', color: 'var(--theme--foreground-subdued)', pattern: 'hollow' };

const PATTERNS = [
	{ name: 'solid', label: 'Solid', color: '#6644FF' },
	{ name: 'split', label: 'Split in two', color: '#2ECDA7', pattern: 'split', accent: '#E35169' },
	{ name: 'dot', label: 'Dot', color: '#3399FF', pattern: 'dot', accent: '#FFFFFF' },
	{ name: 'stripes', label: 'Stripes', color: '#FFA439', pattern: 'stripes', accent: '#172940' },
	{ name: 'hollow', label: 'Hollow', color: '#6644FF', pattern: 'hollow' },
];

/** Twelve states, more than one ring of the wheel holds. */
const TWELVE = ['#E35169', '#F0703C', '#FFA439', '#E8C53A', '#A8D04B', '#2ECDA7', '#27B5B0', '#3399FF', '#3B5FD9', '#6644FF', '#A259D9', '#D94FA5'].map(
	(color, index) => ({ name: `c${index + 1}`, label: `Colour ${index + 1}`, color }),
);

const brief = { states: (states) => states.map((state) => `\`${state.name}\``).join(', ') };

const health = (count, seed) => scatter(count, [['ok', 10], ['warn', 2], ['down', 1]], seed);
const patterns = (count) => Array.from({ length: count }, (_, index) => PATTERNS[index % PATTERNS.length].name);

/** A heatmap: a wave of eight shades over `columns` by `rows`, each cell written by the name of its shade. */
const SHADES = ['#2B1B5E', '#3B3FA8', '#2E7FD0', '#27B5B0', '#5ED06B', '#C9DC3F', '#FFA439', '#E35169'];
const heat = (columns, rows) =>
	Array.from({ length: columns * rows }, (_, index) => {
		const column = index % columns;
		const row = Math.floor(index / columns);
		const level = (Math.sin(column / 4) + 1) * 2.2 + ((rows - row) / rows) * 3.4;
		return `h${Math.max(0, Math.min(SHADES.length - 1, Math.round(level)))}`;
	});

/** A seating plan: two blocks of seats with an aisle of empty places between them. */
const seats = (rows) =>
	Array.from({ length: rows * 13 }, (_, index) => {
		const column = index % 13;
		if (column === 6) return null;
		if (index % 17 === 3) return { use: 'taken', locked: true, tip: 'Sold at the box office' };
		return index % 5 === 0 ? 'taken' : 'free';
	});

export default collection('demo_mosaic', {
	name: 'Mosaic',
	icon: 'grid_view',
	note: 'The Mosaic interface with every option',
	singleton: true,
	about:
		'**Mosaic** draws the cells of a JSON value as a cluster of small shapes, each in the colours of its state. ' +
		'A click moves a cell to the next state. A long press or a right click opens the selection wheel, where a state is picked as the brush: then a click gives a cell that state, and a drag can paint with it.',

	fields: [
		group('recipes', 'Recipes', { open: true, icon: 'menu_book', text: 'Click a cell to change its state. The states are set once, in the options of the field.' }, [
			mosaic('rack', 'States set in the field', {
				note: 'Four states, and a value which only names them.',
				options: { shape: 'rounded', states: [...HEALTH, OFF] },
				brief,
				value: value([...health(88, 7), ...Array.from({ length: 8 }, () => 'off')]),
			}),
			mosaic('start', 'An empty field', {
				note: 'The field holds `null`. It draws 36 cells in the first state, and the first click stores them.',
				width: 'half',
				options: { shape: 'circle', cellSize: 24, gap: 4, cellCount: 36, states: HEALTH },
				brief,
				value: null,
			}),
			mosaic('seats', 'Empty places and locked cells', {
				note: 'A `null` in the list leaves a place empty. A locked cell does not answer to a click.',
				width: 'half',
				options: {
					shape: 'rounded',
					cellSize: 18,
					gap: 4,
					states: [
						{ name: 'free', label: 'Free', color: 'var(--theme--primary)', pattern: 'hollow' },
						{ name: 'taken', label: 'Taken', color: 'var(--theme--primary)' },
					],
				},
				brief,
				value: value(seats(6), { columns: 13 }),
			}),
			mosaic('honeycomb', 'A dense honeycomb, as a reading', {
				note: '1,400 hexagons of 9 pixels. The value brings its own states, and the field is read-only.',
				readonly: true,
				options: { shape: 'hexagon', cellSize: 9, gap: 1 },
				value: value(scatter(1400, [['used', 60], ['spare', 6], ['hot', 1], ['new', 1]], 3), {
					shared: {
						used: { color: '#A259D9', tip: 'In use' },
						spare: { color: 'var(--theme--background-accent)', tip: 'Spare' },
						hot: { color: '#FFC23B', tip: 'Busy' },
						new: { color: '#2ED3E6', tip: 'Added today' },
					},
				}),
			}),
			mosaic('heatmap', 'A heatmap of a fixed width', {
				note: 'The value sets 48 cells to a row, and eight shades as its own states.',
				readonly: true,
				options: { cellSize: 12, gap: 1, legend: false },
				value: value(heat(48, 10), {
					columns: 48,
					shared: Object.fromEntries(SHADES.map((color, index) => [`h${index}`, { color }])),
				}),
			}),
		]),

		group('editing', 'Editing', { icon: 'touch_app', text: 'Without a brush a click steps to the next state. Hold the pointer down on the cells, or click them with the right button, for the selection wheel: the state picked there is the brush, which the legend shows. A right click puts the brush away, and so does the middle of the wheel.' }, [
			mosaic('wheel', 'The selection wheel', {
				note: 'Three states stand in a triangle around the middle. Click one, and every cell clicked after that takes it. A right click, or a click on the brush in the legend, goes back to stepping.',
				width: 'half',
				options: { shape: 'hexagon', cellSize: 32, gap: 3, states: HEALTH },
				brief,
				value: value(health(18, 21)),
			}),
			mosaic('rings', 'A wheel of two rings', {
				note: 'Twelve states are more than one ring holds, so they stand on two, six on each.',
				width: 'half',
				options: { shape: 'circle', cellSize: 28, gap: 4, states: TWELVE },
				brief,
				value: value(Array.from({ length: 24 }, (_, index) => TWELVE[index % TWELVE.length].name)),
			}),
			mosaic('paint', 'Painting', {
				note: 'Press and drag. With a brush the cells the pointer crosses take it; without one they take the state of the cell the drag began on.',
				options: { cellSize: 16, paint: true, states: [...HEALTH, OFF] },
				brief,
				value: value([...Array.from({ length: 3 }, () => 'down'), ...Array.from({ length: 3 }, () => 'warn'), ...Array.from({ length: 234 }, () => 'ok')]),
			}),
			mosaic('plain', 'Clicks only', {
				note: 'Without the wheel there is no brush: a cell only steps through its states, and the legend is only a legend.',
				width: 'half',
				options: { shape: 'rounded', cellSize: 24, wheel: false, states: HEALTH },
				brief,
				value: value(health(24, 30)),
			}),
			mosaic('reading', 'Read-only', {
				note: 'A read-only field takes no click, no press and no key.',
				width: 'half',
				readonly: true,
				options: { shape: 'circle', cellSize: 24, gap: 4, states: HEALTH },
				brief,
				value: value(health(16, 6)),
			}),
		]),

		group('shapes', 'Shapes', { icon: 'category', text: 'The same 60 cells in each shape.' }, [
			...[
				['square', 'Squares'],
				['rounded', 'Rounded squares'],
				['circle', 'Circles'],
				['hexagon', 'Hexagons'],
				['triangle', 'Triangles'],
				['diamond', 'Diamonds'],
			].map(([shape, name]) =>
				mosaic(`shape_${shape}`, name, {
					width: 'half',
					options: shape === 'square' ? { states: HEALTH } : { shape, states: HEALTH },
					brief,
					value: value(health(60, 11)),
				}),
			),
		]),

		group('arrangement', 'Arrangement, size and gap', { icon: 'view_comfy', text: 'Squares and circles stand in columns or staggered. The other shapes have one arrangement.' }, [
			mosaic('bricks', 'Squares, staggered', {
				width: 'half',
				options: { staggered: true, states: HEALTH },
				brief,
				value: value(health(60, 5)),
			}),
			mosaic('packed', 'Circles, staggered', {
				width: 'half',
				options: { shape: 'circle', staggered: true, states: HEALTH },
				brief,
				value: value(health(60, 5)),
			}),
			mosaic('tight', 'Small, no gap', {
				width: 'half',
				options: { shape: 'hexagon', cellSize: 8, gap: 0, states: HEALTH },
				brief,
				value: value(health(400, 9)),
			}),
			mosaic('roomy', 'Large, wide gap', {
				width: 'half',
				options: { shape: 'hexagon', cellSize: 44, gap: 6, states: HEALTH },
				brief,
				value: value(health(14, 9)),
			}),
			mosaic('four', 'Four cells to a row', {
				note: 'Set in the field. Without it the width decides.',
				width: 'half',
				options: { shape: 'diamond', cellSize: 32, columns: 4, states: HEALTH },
				brief,
				value: value(health(16, 2)),
			}),
			mosaic('triangles', 'Triangles, no gap', {
				width: 'half',
				options: { shape: 'triangle', cellSize: 28, gap: 0, states: HEALTH },
				brief,
				value: value(health(66, 4)),
			}),
		]),

		group('patterns', 'Patterns', { icon: 'texture', text: 'A state is one colour, or a pattern of two. A split runs from corner to corner, and stripes run along a side of the shape. Each of these fields has the five patterns as its states.' }, [
			...[
				['square', 'Squares'],
				['hexagon', 'Hexagons'],
				['circle', 'Circles'],
				['triangle', 'Triangles'],
				['diamond', 'Diamonds'],
				['rounded', 'Rounded squares'],
			].map(([shape, name]) =>
				mosaic(`pattern_${shape}`, name, {
					width: 'half',
					options: { shape, cellSize: 36, gap: 4, states: PATTERNS },
					brief,
					value: value(patterns(15)),
				}),
			),
			mosaic('pattern_small', 'The patterns at 12 pixels', {
				note: 'A split, a dot and a hollow cell still read. Stripes run together below about 10 pixels.',
				options: { shape: 'rounded', cellSize: 12, states: PATTERNS },
				brief,
				value: value(patterns(120)),
			}),
		]),

		group('values', 'What a value can say', { icon: 'data_object', text: 'The format is in `docs/format.md` of the package.' }, [
			mosaic('own', 'States of its own', {
				note: 'The value changes "Down" of the field to stripes, and adds a state "Maintenance". Other items keep the field\'s states.',
				width: 'half',
				options: { shape: 'rounded', cellSize: 24, states: HEALTH },
				brief,
				value: value([...health(20, 8), 'fix', 'fix', 'down', 'down'], {
					shared: {
						down: { color: { type: 'stripes', colors: ['#E35169', '#7A1F30'] }, tip: 'Down' },
						fix: { color: { type: 'dot', colors: ['#3399FF', '#FFFFFF'] }, tip: 'Maintenance' },
					},
				}),
			}),
			mosaic('cycle', 'A cycle of its own', {
				note: 'The value lets a click step through "Healthy" and "Degraded" only. "Down" is set by whoever writes the value.',
				width: 'half',
				options: { shape: 'rounded', cellSize: 24, states: HEALTH },
				brief,
				value: value(health(24, 12), { cycle: ['ok', 'warn'] }),
			}),
			mosaic('inline', 'Cells written out', {
				note: 'A cell with a colour of its own has no state: it is drawn, and a click leaves it alone.',
				width: 'half',
				options: { shape: 'circle', cellSize: 24, gap: 4, states: HEALTH },
				brief,
				value: value([
					'ok',
					'ok',
					{ color: '#6644FF', tip: 'Written out, in purple' },
					{ color: { type: 'split', colors: ['#3399FF', '#FFA439'] }, tip: 'Written out, split' },
					{ use: 'warn', tip: 'Degraded since Tuesday' },
					'ok',
					'down',
					'ok',
				]),
			}),
			mosaic('broken', 'A value which is not a mosaic', {
				note: 'A value which does not follow the format is not drawn, and the notice names the place.',
				options: { states: HEALTH },
				brief,
				value: value(['ok', 'missing']),
			}),
		]),
	],
});
