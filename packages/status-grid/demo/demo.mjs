// The demo of the Status Grid interface: one form (a singleton) with every option at least once, every field of a
// state's row among them, and a small collection of disks which the links to items open. The sandbox builds it from
// this file; how a definition works is in sandbox/README.md, "Demos".
import { collection, field, group } from '../../../sandbox/demo/define.mjs';

const DISKS = 'demo_status_grid_disks';

/** A JSON field on the Status Grid. */
const grid = (key, name, spec) => field(key, name, { type: 'json', interface: 'status-grid', ...spec });

/** The shape of a field as its options have it: squares are what a field has which names none. */
const shaped = (shape) => (shape === 'square' ? {} : { shape });

/** A link to one of the disks. The format writes every id as text. */
const disk = (id) => ({ collection: DISKS, id: String(id) });

// The disks the links open: those of a small array.
const ARRAY = [
	[1, 'Disk 1', 'Rack A, bay 1', 'Healthy. Checked this morning.'],
	[2, 'Disk 2', 'Rack A, bay 2', 'Healthy. Checked this morning.'],
	[3, 'Disk 3', 'Rack A, bay 3', 'Degraded: the count of moved sectors is rising. A replacement is ordered.'],
	[4, 'Disk 4', 'Rack B, bay 1', 'Down since Tuesday. The array is being rebuilt onto the spare.'],
	[5, 'Spare', 'Rack B, bay 2', 'The spare of the array, which takes over from a disk that fails.'],
];

/** A value of the format: the cells, and whatever else stands beside them. */
const value = (cells, rest = {}) => ({ ...rest, cells });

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
	{ name: 'checker', label: 'Checkerboard', color: '#2ECDA7', pattern: 'checker', accent: '#172940' },
	{ name: 'hollow', label: 'Hollow', color: '#6644FF', pattern: 'hollow' },
	{ name: 'filled', label: 'Hollow, with a second color inside', color: '#6644FF', pattern: 'hollow', accent: '#FFA439' },
];

/** A split and stripes which their rows turn: the Angle of a state. */
const TURNED = [
	{ name: 'rise', label: 'Stripes at 45°', color: '#FFA439', pattern: 'stripes', accent: '#172940', angle: 45 },
	{ name: 'fall', label: 'Stripes at 135°', color: '#2ECDA7', pattern: 'stripes', accent: '#172940', angle: 135 },
	{ name: 'upright', label: 'Split at 90°', color: '#3399FF', pattern: 'split', accent: '#172940', angle: 90 },
	{ name: 'level', label: 'Split at 0°', color: '#E35169', pattern: 'split', accent: '#172940', angle: 0 },
];

/** The patterns with one colour each: a tint of it stands where the second colour would. */
const ONE_COLOR = [
	{ name: 'split', label: 'Split in two', color: '#6644FF', pattern: 'split' },
	{ name: 'dot', label: 'Dot', color: '#3399FF', pattern: 'dot' },
	{ name: 'stripes', label: 'Stripes', color: '#E35169', pattern: 'stripes' },
	{ name: 'checker', label: 'Checkerboard', color: '#2ECDA7', pattern: 'checker' },
	{ name: 'hollow', label: 'Hollow', color: '#FFA439', pattern: 'hollow' },
];

/**
 * A value whose rows are each in one pattern, so that the pattern can be seen to go on from cell to cell: stripes
 * at the two angles given, a checkerboard, and stripes of one colour.
 */
const flowing = (columns, first, second) => {
	const shared = {
		one: { color: { type: 'stripes', colors: ['#FFA439', '#172940'], angle: first }, tip: `Stripes at ${first}°` },
		two: { color: { type: 'stripes', colors: ['#2ECDA7', '#172940'], angle: second }, tip: `Stripes at ${second}°` },
		board: { color: { type: 'checker', colors: ['#3399FF', '#FFFFFF'] }, tip: 'Checkerboard' },
		tint: { color: { type: 'stripes', colors: '#E35169', angle: first }, tip: 'Stripes of one color' },
	};

	return value(
		Object.keys(shared).flatMap((name) => Array.from({ length: columns * 2 }, () => name)),
		{ columns, shared },
	);
};

/** Twelve states, more than one ring of the wheel holds. */
const TWELVE = ['#E35169', '#F0703C', '#FFA439', '#E8C53A', '#A8D04B', '#2ECDA7', '#27B5B0', '#3399FF', '#3B5FD9', '#6644FF', '#A259D9', '#D94FA5'].map(
	(color, index) => ({ name: `c${index + 1}`, label: `Color ${index + 1}`, color }),
);

const brief = { states: (states) => states.map((state) => `\`${state.name}\``).join(', ') };

const health = (count, seed) =>
	scatter(
		count,
		[
			['ok', 10],
			['warn', 2],
			['down', 1],
		],
		seed,
	);
const patterns = (count) => Array.from({ length: count }, (_, index) => PATTERNS[index % PATTERNS.length].name);

/**
 * A value with a split and stripes at each of the angles the options form offers: a row of splits over a row of
 * stripes, each a state of the value's own.
 */
const ANGLES = [0, 30, 45, 60, 90, 120, 135, 150];
const turned = () => {
	const shared = {};
	for (const angle of ANGLES) shared[`split_${angle}`] = { color: { type: 'split', colors: ['#2ECDA7', '#172940'], angle }, tip: `Split at ${angle}°` };
	for (const angle of ANGLES) shared[`stripes_${angle}`] = { color: { type: 'stripes', colors: ['#FFA439', '#172940'], angle }, tip: `Stripes at ${angle}°` };

	return value(Object.keys(shared), { columns: ANGLES.length, shared });
};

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
		if (index % 17 === 3) return { use: 'taken', lockState: true, tip: 'Sold at the box office' };
		return index % 5 === 0 ? 'taken' : 'free';
	});

/**
 * A map: a blob of cells on a field of `columns` by `rows`, with empty places around it. The cells get smaller
 * towards its edge, and each is written with its scale.
 */
function island(columns, rows, seed) {
	const next = numbers(seed);

	return Array.from({ length: columns * rows }, (_, index) => {
		const x = ((index % columns) + (Math.floor(index / columns) % 2) / 2) / (columns - 1) - 0.5;
		const y = Math.floor(index / columns) / (rows - 1) - 0.5;
		const far = Math.hypot(x * 1.1, y) * 2 + (next() - 0.5) * 0.18 + Math.sin(Math.atan2(y, x) * 3) * 0.08;

		if (far > 0.98) return null;
		// In steps of five, from 45 to 100: the field has no range of its own, so the scale is a percentage.
		const scale = Math.round(Math.max(0.45, Math.min(1, 1.5 - far * 1.05)) * 20) * 5;
		return scale === 100 ? 'land' : { use: 'land', scale };
	});
}

/** A bubble chart of a kind: every cell at the scale of its number, in the state of its band. */
const bubbles = (count, seed) => {
	const next = numbers(seed);

	return Array.from({ length: count }, () => {
		const load = Math.round(next() ** 1.6 * 100) / 100;
		return { use: load > 0.75 ? 'down' : load > 0.45 ? 'warn' : 'ok', scale: Math.round(Math.max(0.15, load) * 100) };
	});
};

const demo = collection('demo_status_grid', {
	name: 'Status Grid',
	icon: 'grid_view',
	note: 'The Status Grid interface with every option',
	singleton: true,
	about:
		'**Status Grid** draws the cells of a JSON value as a grid of small shapes, each in the colors of its state and at a size of its own. ' +
		'A long press or a right click opens the selection wheel, where a state is picked as the brush: then a click gives a cell that state, and a drag paints with it. Where a field allows it, a drag without a brush resizes a cell.',

	fields: [
		group(
			'recipes',
			'Recipes',
			{
				open: true,
				icon: 'menu_book',
				text: 'Click a state in the legend, or click the cells with the right button, to pick a brush. Then click or drag over the cells to paint. The states are set once, in the options of the field.',
			},
			[
				grid('rack', 'States set in the field', {
					note: 'Four states, and a value which only names them.',
					options: { shape: 'rounded', states: [...HEALTH, OFF] },
					brief,
					value: value([...health(88, 7), ...Array.from({ length: 8 }, () => 'off')]),
				}),
				grid('start', 'An empty field', {
					note: 'The field holds `null`. It draws 36 cells in the first state, and the first cell which is painted stores them.',
					width: 'half',
					options: { shape: 'circle', cellSize: 24, gap: 4, cellCount: 36, states: HEALTH },
					brief,
					value: null,
				}),
				grid('seats', 'Empty places and locked cells', {
					note: 'A `null` in the list leaves a place empty. A cell with `lockState` takes no paint.',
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
				grid('honeycomb', 'A dense honeycomb, as a reading', {
					note: '1,400 hexagons of 9 pixels. The value brings its own states, and the field is read-only.',
					readonly: true,
					options: { shape: 'hexagon', cellSize: 9, gap: 1 },
					value: value(
						scatter(
							1400,
							[
								['used', 60],
								['spare', 6],
								['hot', 1],
								['new', 1],
							],
							3,
						),
						{
							shared: {
								used: { color: '#A259D9', tip: 'In use' },
								spare: { color: 'var(--theme--background-accent)', tip: 'Spare' },
								hot: { color: '#FFC23B', tip: 'Busy' },
								new: { color: '#2ED3E6', tip: 'Added today' },
							},
						},
					),
				}),
				grid('heatmap', 'A heatmap of a fixed width', {
					note: 'The value sets 48 cells to a row, and eight shades as its own states.',
					readonly: true,
					options: { cellSize: 12, gap: 1, legend: false },
					value: value(heat(48, 10), {
						columns: 48,
						shared: Object.fromEntries(SHADES.map((color, index) => [`h${index}`, { color }])),
					}),
				}),
			],
		),

		group(
			'editing',
			'Editing',
			{
				icon: 'touch_app',
				text: 'Hold the pointer down on the cells, or click them with the right button, for the selection wheel: the state picked there is the brush, which the legend shows and picks too. A click then paints a cell, and a drag every cell it passes. A right click puts the brush away, and so does the middle of the wheel. Without a brush a click changes nothing.',
			},
			[
				grid('wheel', 'The selection wheel', {
					note: 'Three states stand in a triangle around the middle. Click one, and every cell clicked after that takes it.',
					width: 'half',
					options: { shape: 'hexagon', cellSize: 32, gap: 3, states: HEALTH },
					brief,
					value: value(health(18, 21)),
				}),
				grid('rings', 'A wheel of two rings', {
					note: 'Twelve states are more than one ring holds, so they stand on two, six on each.',
					width: 'half',
					options: { shape: 'circle', cellSize: 28, gap: 4, states: TWELVE },
					brief,
					value: value(Array.from({ length: 24 }, (_, index) => TWELVE[index % TWELVE.length].name)),
				}),
				grid('paint', 'Painting', {
					note: 'Pick a brush, then press and drag: the cells the pointer crosses take it, the first one included.',
					options: { cellSize: 16, states: [...HEALTH, OFF] },
					brief,
					value: value([
						...Array.from({ length: 3 }, () => 'down'),
						...Array.from({ length: 3 }, () => 'warn'),
						...Array.from({ length: 234 }, () => 'ok'),
					]),
				}),
				grid('resize', 'Resizing', {
					note: 'Without a brush, drag from a cell up or to the right to make it larger, and down or to the left to make it smaller. Shift is ten times finer, and the plus and the minus key do it for the cell with the focus. With a brush the drag paints.',
					width: 'half',
					options: { shape: 'circle', cellSize: 36, gap: 4, resize: true, states: HEALTH },
					brief,
					value: value(bubbles(24, 14)),
				}),
				grid('gentle', 'Resizing, a quarter as sensitive', {
					note: 'A sensitivity of 0.25: the pointer travels 400 pixels from nothing to the full size. Painting is off here, so the sizes are all that can be changed.',
					width: 'half',
					options: { shape: 'hexagon', cellSize: 36, gap: 4, resize: true, sensitivity: 0.25, paint: false, states: HEALTH },
					brief,
					value: value(bubbles(24, 5)),
				}),
				grid('locks', 'Two locks', {
					note: 'The value locks the state of the first row (`lockState`), the size of the second (`lockScale`) and both of the third. The fourth row is free. The tooltip of each cell says its size, here with a prefix.',
					width: 'half',
					options: { shape: 'rounded', cellSize: 32, gap: 4, resize: true, prefix: 'Size: ', states: HEALTH },
					brief,
					value: value(
						[
							...Array.from({ length: 6 }, () => ({ use: 'ok', lockState: true, tip: 'State locked' })),
							...Array.from({ length: 6 }, () => ({ use: 'warn', scale: 70, lockScale: true, tip: 'Size locked' })),
							...Array.from({ length: 6 }, () => ({ use: 'down', scale: 70, lockState: true, lockScale: true, tip: 'Both locked' })),
							...Array.from({ length: 6 }, () => ({ use: 'ok', scale: 70 })),
						],
						{ columns: 6 },
					),
				}),
				grid('quiet', 'No tooltip', {
					note: 'With Tooltip off no cell shows one, and a drag which resizes shows no size.',
					width: 'half',
					options: { shape: 'circle', cellSize: 32, gap: 4, resize: true, tooltip: false, states: HEALTH },
					brief,
					value: value(bubbles(18, 9)),
				}),
				grid('plain', 'Not painted', {
					note: 'With Paint States off there is no brush and no wheel: the legend is only a legend. The tooltips are still there.',
					width: 'half',
					options: { shape: 'rounded', cellSize: 24, paint: false, states: HEALTH },
					brief,
					value: value(health(24, 30)),
				}),
				grid('reserved', 'A reserved state', {
					note: '`off` is ticked as Reserved in the States option: the wheel does not offer it and its entry of the legend is no button, so only a flow or a script gives it. A cell which is in it can be painted over.',
					width: 'half',
					options: { shape: 'rounded', cellSize: 24, states: [...HEALTH, { ...OFF, reserved: true }] },
					brief,
					value: value([...health(18, 12), ...Array.from({ length: 6 }, () => 'off')]),
				}),
				grid('reading', 'Read-only', {
					note: 'In a read-only field nothing can be changed, whatever its options say: there is no brush and no wheel, and no drag resizes a cell. The last cell has a link, which a click still follows.',
					width: 'half',
					readonly: true,
					options: { shape: 'circle', cellSize: 24, gap: 4, resize: true, states: HEALTH },
					brief,
					value: value([...health(15, 6), { use: 'ok', link: disk(1), tip: 'Disk 1, which a click opens' }]),
				}),
			],
		),

		group(
			'sizes',
			'Sizes',
			{
				icon: 'photo_size_select_small',
				text: 'A cell can be drawn smaller than its place. Its `scale` is a number in the range of the field, from 0 to 100 unless the field names another: at the minimum the cell is nothing, at the maximum it fills its place. The place keeps its room, its tooltip and its pointer.',
			},
			[
				grid('island', 'A map', {
					note: 'Hexagons which get smaller towards the coast, with empty places for the sea.',
					width: 'half',
					readonly: true,
					options: { shape: 'hexagon', cellSize: 18, legend: false },
					value: value(island(17, 17, 4), { columns: 17, shared: { land: { color: 'var(--theme--primary)' } } }),
				}),
				grid('island_flat', 'The same map in flat hexagons', {
					width: 'half',
					readonly: true,
					options: { shape: 'flat-hexagon', legend: false },
					value: value(island(17, 15, 4), { columns: 17, shared: { land: { color: 'var(--theme--primary)' } } }),
				}),
				grid('load', 'A second number', {
					note: 'The state is the band a number falls in, and the scale is the number itself. The tooltip says both, the size with the suffix "% load".',
					readonly: true,
					options: { shape: 'rounded', cellSize: 28, gap: 3, suffix: '% load', states: HEALTH },
					brief,
					value: value(bubbles(96, 2)),
				}),
				grid('places', 'A background for every place', {
					note: 'Cell Background is set in the field: a cell which is smaller than its place shows the place behind it, and one at its full size covers it. Drag a cell to see it. A cell at 0 is its place alone.',
					width: 'half',
					options: { shape: 'hexagon', cellSize: 32, gap: 3, resize: true, background: 'var(--theme--background-normal)', states: HEALTH },
					brief,
					value: value([...bubbles(22, 21), { use: 'ok', scale: 0 }, 'ok']),
				}),
				grid('places_own', 'Backgrounds of a state and of a cell', {
					note: 'The field has no background. The state "Down" brings one in its row of States, the value gives "Degraded" one in its `shared`, and the last two cells name their own or take theirs away.',
					width: 'half',
					options: {
						shape: 'rounded',
						cellSize: 32,
						gap: 4,
						resize: true,
						states: [HEALTH[0], HEALTH[1], { ...HEALTH[2], background: '#E3516933' }],
					},
					brief,
					value: value(
						[
							...Array.from({ length: 6 }, (_, index) => ({ use: 'ok', scale: 40 + index * 10 })),
							...Array.from({ length: 6 }, (_, index) => ({ use: 'warn', scale: 40 + index * 10 })),
							...Array.from({ length: 4 }, (_, index) => ({ use: 'down', scale: 40 + index * 10 })),
							{ use: 'down', scale: 50, background: 'var(--theme--primary)', tip: 'A background of its own' },
							{ use: 'down', scale: 50, background: null, tip: 'Its background taken away' },
						],
						{ columns: 6, shared: { warn: { color: '#FFA439', tip: 'Degraded', background: '#FFA43933' } } },
					),
				}),
				grid('ranged', 'A range and a step for the scale', {
					note: 'The scale of a cell is a number from 50 to 500 here, which the tooltip shows with " GB" after it. A drag sets it in steps of 25, and Page Up and Page Down move ten of them. The state "Degraded" has limits in its row of States: a cell of it is never below 200 or above 350.',
					width: 'half',
					options: {
						shape: 'rounded',
						cellSize: 36,
						gap: 4,
						resize: true,
						min: 50,
						max: 500,
						step: 25,
						suffix: ' GB',
						background: 'var(--theme--background-normal)',
						states: [HEALTH[0], { ...HEALTH[1], minScale: 200, maxScale: 350 }, HEALTH[2]],
					},
					brief,
					value: value(
						[
							...[50, 140, 230, 320, 410, 500].map((scale) => ({ use: 'ok', scale })),
							...[50, 140, 230, 320, 410, 500].map((scale) => ({ use: 'warn', scale })),
						],
						{ columns: 6 },
					),
				}),
				grid('unit', 'A scale from 0 to 1', {
					note: 'With a maximum of 1 the scale is a part of the whole, and the step which suits that range is a hundredth.',
					width: 'half',
					options: { shape: 'circle', cellSize: 36, gap: 4, resize: true, max: 1, states: HEALTH },
					brief,
					value: value([0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1].map((scale) => ({ use: 'ok', scale }))),
				}),
				grid('state_scale', 'A scale set by the state', {
					note: 'The value gives the state "Spare" a scale of 40, so every cell of it is small without saying so.',
					options: { shape: 'circle', gap: 3 },
					value: value(
						scatter(
							120,
							[
								['used', 5],
								['spare', 3],
							],
							17,
						),
						{
							shared: {
								used: { color: '#6644FF', tip: 'In use' },
								spare: { color: '#6644FF', tip: 'Spare', scale: 40 },
							},
						},
					),
				}),
			],
		),

		group(
			'shapes',
			'Shapes',
			{
				icon: 'category',
				text: 'The same 60 cells in each shape. A hexagon has a corner at its top; a flat hexagon has a flat side there, and stands in columns.',
			},
			[
				...[
					['square', 'Squares'],
					['rounded', 'Rounded squares'],
					['circle', 'Circles'],
					['hexagon', 'Hexagons'],
					['flat-hexagon', 'Flat hexagons'],
					['triangle', 'Triangles'],
					['diamond', 'Diamonds'],
				].map(([shape, name]) =>
					grid(`shape_${shape.replace('-', '_')}`, name, {
						width: 'half',
						options: { ...shaped(shape), states: HEALTH },
						brief,
						value: value(health(60, 11)),
					}),
				),
			],
		),

		group(
			'arrangement',
			'Arrangement, size and gap',
			{ icon: 'view_comfy', text: 'Squares and circles stand in columns or staggered. The other shapes have one arrangement.' },
			[
				grid('bricks', 'Squares, staggered', {
					width: 'half',
					options: { staggered: true, states: HEALTH },
					brief,
					value: value(health(60, 5)),
				}),
				grid('packed', 'Circles, staggered', {
					width: 'half',
					options: { shape: 'circle', staggered: true, states: HEALTH },
					brief,
					value: value(health(60, 5)),
				}),
				grid('tight', 'Small, no gap', {
					width: 'half',
					options: { shape: 'hexagon', cellSize: 8, gap: 0, states: HEALTH },
					brief,
					value: value(health(400, 9)),
				}),
				grid('roomy', 'Large, wide gap', {
					width: 'half',
					options: { shape: 'hexagon', cellSize: 44, gap: 6, states: HEALTH },
					brief,
					value: value(health(14, 9)),
				}),
				grid('four', 'Four cells to a row', {
					note: 'Set in the field. Without it the width decides.',
					width: 'half',
					options: { shape: 'diamond', cellSize: 32, columns: 4, states: HEALTH },
					brief,
					value: value(health(16, 2)),
				}),
				grid('triangles', 'Triangles, no gap', {
					width: 'half',
					options: { shape: 'triangle', cellSize: 28, gap: 0, states: HEALTH },
					brief,
					value: value(health(66, 4)),
				}),
			],
		),

		group(
			'patterns',
			'Patterns',
			{
				icon: 'texture',
				text: 'A state is one color, or a pattern of two. A split runs from corner to corner, and stripes run along a side of the shape, unless the state names an angle. A checkerboard follows the sides of the shape. Each of the first fields has the seven patterns as its states.',
			},
			[
				...[
					['square', 'Squares'],
					['hexagon', 'Hexagons'],
					['flat-hexagon', 'Flat hexagons'],
					['circle', 'Circles'],
					['triangle', 'Triangles'],
					['diamond', 'Diamonds'],
					['rounded', 'Rounded squares'],
				].map(([shape, name]) =>
					grid(`pattern_${shape.replace('-', '_')}`, name, {
						width: 'half',
						options: { ...shaped(shape), cellSize: 36, gap: 4, states: PATTERNS },
						brief,
						value: value(patterns(21)),
					}),
				),
				...[
					['square', 'Patterns which go on: squares', 45, 90, 0],
					['hexagon', 'Patterns which go on: hexagons', 30, 90, 0],
					['triangle', 'Patterns which go on: triangles', 60, 0, 0],
					['flat-hexagon', 'The same across a gap', 60, 0, 3],
				].map(([shape, name, first, second, gap]) =>
					grid(`flow_${shape.replace('-', '_')}`, name, {
						note:
							gap === 0
								? 'The gap is 0. Stripes and a checkerboard are one pattern over the whole grid, so neighbours in the same pattern join without a seam. Paint a cell with another of the states to see where it ends.'
								: 'With a gap the cells do not touch, so nothing joins. Each cell has the same whole bands as without one, and across a small gap the stripes of two neighbours still nearly meet.',
						width: 'half',
						options: { ...shaped(shape), cellSize: 36, gap, legend: false },
						value: flowing(shape === 'triangle' ? 10 : 6, first, second),
					}),
				),
				grid('pattern_one', 'One color', {
					note: 'Every pattern with a single color: a faint tint of it stands where the second color would be. The states are set in the field without a Secondary Color.',
					width: 'half',
					options: { shape: 'rounded', cellSize: 36, gap: 4, states: ONE_COLOR },
					brief,
					value: value(Array.from({ length: 15 }, (_, index) => ONE_COLOR[index % ONE_COLOR.length].name)),
				}),
				grid('pattern_one_hexagon', 'One color, in hexagons', {
					width: 'half',
					options: { shape: 'hexagon', cellSize: 36, gap: 4, states: ONE_COLOR },
					brief,
					value: value(Array.from({ length: 15 }, (_, index) => ONE_COLOR[index % ONE_COLOR.length].name)),
				}),
				grid('pattern_angle', 'An angle set by the state', {
					note: 'Each state has an Angle in its row of States, which turns its stripes or its split. Without one a pattern has the angle of the shape.',
					width: 'half',
					options: { shape: 'rounded', cellSize: 36, gap: 4, states: TURNED },
					brief,
					value: value(Array.from({ length: 16 }, (_, index) => TURNED[index % TURNED.length].name)),
				}),
				grid('pattern_small', 'The patterns at 12 pixels', {
					note: 'A split, a dot and a hollow cell still read. Stripes and a checkerboard run together below about 10 pixels.',
					options: { shape: 'rounded', cellSize: 12, states: PATTERNS },
					brief,
					value: value(patterns(126)),
				}),
				...[
					[
						'square',
						'Angles in squares',
						'Flat and upright follow the sides, 45 and 135 the corners. A square has no other angle: 30 and 60 are drawn at 45, 120 and 150 at 135.',
					],
					[
						'hexagon',
						'Angles in hexagons',
						'The sides stand upright and lean at 30 and 150: there a stripe lies on each side. Flat goes straight across them. A hexagon has no other angle: 45 and 60 are drawn at 30, 120 and 135 at 150.',
					],
					[
						'flat-hexagon',
						'Angles in flat hexagons',
						'The sides lie flat and lean at 60 and 120. Upright goes straight across them. A flat hexagon has no other angle: 30 and 45 are drawn at 60, 135 and 150 at 120.',
					],
					[
						'diamond',
						'Angles in diamonds',
						'The sides lean at 45 and 135; flat and upright go from corner to corner. 30 and 60 are drawn at 45, 120 and 150 at 135.',
					],
					[
						'triangle',
						'Angles in triangles',
						'The sides lie flat and lean at 60 and 120. At 30, 90 and 150 a split halves the triangle. 45 is drawn at 60 and 135 at 120.',
					],
					['circle', 'Angles in circles', 'A circle has no sides, and takes the angles of a square: 30 and 60 are drawn at 45, 120 and 150 at 135.'],
				].map(([shape, name, note]) =>
					grid(`angle_${shape.replace('-', '_')}`, name, {
						note: `A split and stripes at 0, 30, 45, 60, 90, 120, 135 and 150 degrees, each a state of the value. ${note}`,
						options: { ...shaped(shape), cellSize: 40, gap: 6, legend: false },
						value: turned(),
					}),
				),
			],
		),

		group('values', 'What a value can say', { icon: 'data_object', text: 'The format is in `docs/format.md` of the package.' }, [
			grid('own', 'States of its own', {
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
			grid('choices', 'Choices of its own', {
				note: 'The value offers only "Healthy" and "Degraded" to the brush. "Down" is set by whoever writes the value.',
				width: 'half',
				options: { shape: 'rounded', cellSize: 24, states: HEALTH },
				brief,
				value: value(health(24, 12), { choices: ['ok', 'warn'] }),
			}),
			grid('inline', 'Cells written out', {
				note: 'A cell with a color of its own has no state: it is drawn, and the brush leaves it alone.',
				width: 'half',
				options: { shape: 'circle', cellSize: 24, gap: 4, states: HEALTH },
				brief,
				value: value([
					'ok',
					'ok',
					{ color: '#6644FF', tip: 'Written out, in purple' },
					{ color: { type: 'split', colors: ['#3399FF', '#FFA439'] }, tip: 'Written out, split' },
					{ use: 'warn', tip: 'Degraded since Tuesday' },
					{ use: 'ok', scale: 50, tip: 'Healthy, at half its size' },
					'down',
					'ok',
				]),
			}),
			grid('state_rows', 'A state set up in full by its row', {
				note: 'The row of "On hold" gives its cells half their size, a link, and both locks: the brush leaves them alone, and so does a drag. "Escalated" is based on it, with a color of its own. The value changes the label of "On hold" for this item and keeps the rest.',
				width: 'half',
				options: {
					shape: 'rounded',
					cellSize: 32,
					gap: 4,
					resize: true,
					states: [
						...HEALTH,
						{ name: 'hold', label: 'On hold', color: '#6644FF', scale: 50, lockState: true, lockScale: true, link: 'https://directus.io/' },
						{ name: 'escalated', label: 'Escalated', use: 'hold', color: '#E35169' },
					],
				},
				brief,
				value: value(['ok', 'hold', 'hold', 'escalated', 'warn', 'ok'], { shared: { hold: { tip: 'On hold until Friday' } } }),
			}),
			grid('linked', 'Cells with links', {
				note: 'Without a brush, a click on a cell follows its link: a page in a new tab, an address which an app takes (here the mail program), a page of the Data Studio itself, and an item, which opens in a drawer. The tooltip says where an address leads. The last cell has no link.',
				width: 'half',
				options: { shape: 'rounded', cellSize: 32, gap: 4, states: HEALTH },
				brief,
				value: value([
					{ use: 'ok', link: 'https://directus.io/', tip: 'A page' },
					{ use: 'warn', link: 'mailto:oncall@example.com?subject=Degraded', tip: 'A mail' },
					{ use: 'down', link: '/admin/users', tip: 'A page of the Data Studio' },
					{ use: 'down', link: disk(4), tip: 'An item: disk 4' },
					'ok',
				]),
			}),
			grid('linked_state', 'A link to an item, set by the state', {
				note: 'The row of "Spare" names an item, by Link Collection and Link Item: every cell of that state opens it. The value gives one cell of it a link of its own.',
				width: 'half',
				options: {
					shape: 'rounded',
					cellSize: 32,
					gap: 4,
					states: [...HEALTH, { name: 'spare', label: 'Spare', color: '#3399FF', linkCollection: DISKS, linkId: '5' }],
				},
				brief,
				value: value(['ok', 'spare', 'ok', 'spare', { use: 'spare', link: disk(3), tip: 'Spare, which stands in for disk 3' }, 'warn']),
			}),
			grid('broken', 'A value which is not a status grid', {
				note: 'A value which does not follow the format is not drawn, and the notice names the place.',
				options: { states: HEALTH },
				brief,
				value: value(['ok', 'missing']),
			}),
		]),
	],
});

// The disks the links open, under the demo in the navigation.
const disks = collection(DISKS, {
	name: 'Disks',
	icon: 'storage',
	note: 'The items which the cells of the Status Grid demo link to',
	supports: demo.collection,
	about: 'The disks which the cells of **Status Grid** link to. A link opens one in a drawer, view-only.',
	template: '{{name}}',
	fields: [
		field('name', 'Name', { interface: 'input', width: 'half', describe: false }),
		field('place', 'Place', { interface: 'input', width: 'half', describe: false }),
		field('condition', 'Condition', { type: 'text', interface: 'input-multiline', describe: false }),
	],
	items: ARRAY.map(([id, name, place, condition]) => ({ id, name, place, condition })),
});

export default [demo, disks];
