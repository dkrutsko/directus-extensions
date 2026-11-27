import { defineInterface } from '@directus/extensions-sdk';
import InterfaceComponent from './interface.vue';
import { SHAPES, STAGGERABLE } from './layout';
import type { Shape } from './layout';
import { MAX_CELLS, MAX_COLUMNS, PATTERNS } from './mosaic';
import type { Pattern } from './mosaic';
import { DEFAULT_GAP, DEFAULT_SHAPE, DEFAULT_SIZE, MAX_GAP, MAX_SIZE, MIN_SIZE } from './options';

// What the form calls each choice. A record has to name every one of them, so a new one cannot be left without a
// name here.
const SHAPE_NAMES: Record<Shape, string> = {
	square: 'Squares',
	rounded: 'Rounded squares',
	circle: 'Circles',
	hexagon: 'Hexagons',
	triangle: 'Triangles',
	diamond: 'Diamonds',
};

const PATTERN_NAMES: Record<Pattern, string> = {
	solid: 'Solid',
	split: 'Split in two',
	dot: 'Dot',
	stripes: 'Stripes',
	hollow: 'Hollow',
};

/**
 * Mosaic
 *
 * An interface for `json` fields. It draws the cells which the value lists as a cluster of small shapes, each in
 * the colours of its state, and a click moves a cell to the next state. The format of the value is declared in
 * mosaic.ts and described in docs/format.md; options.ts reads the options below for the component.
 *
 * There is no option which turns the editing off: a field which is only a reading is a read-only field, which the
 * field's own settings make it.
 *
 * The id and the option keys are stored in the schema of every project which uses the interface: never rename
 * them. Two keys are longer than they might be, `cellSize` and `cellCount`, because the form passes its own `width`,
 * `type` and `length` to every interface under those names.
 */
export default defineInterface({
	id: 'mosaic',
	name: 'Mosaic',
	description: 'A cluster of small shapes, each in one of a set of states, which a click moves to the next state',
	icon: 'grid_view',
	component: InterfaceComponent,
	types: ['json'],
	group: 'other',
	options: [
		{
			field: 'shape',
			name: 'Shape',
			type: 'string',
			meta: {
				width: 'half',
				interface: 'select-dropdown',
				options: { choices: SHAPES.map((value) => ({ text: SHAPE_NAMES[value], value })) },
			},
			schema: { default_value: DEFAULT_SHAPE },
		},
		{
			field: 'staggered',
			name: 'Staggered',
			type: 'boolean',
			meta: {
				width: 'half',
				interface: 'boolean',
				options: { label: 'Shift every second row' },
				note: 'Squares are laid like bricks, circles are packed like a honeycomb.',
				// Hexagons, triangles and diamonds have one arrangement. The rule looks at the form's own
				// `shape`, which is the default above while the key was never stored.
				hidden: true,
				conditions: [{ name: 'A shape which can stand both ways', rule: { shape: { _in: [...STAGGERABLE] } }, hidden: false }],
			},
			schema: { default_value: false },
		},
		{
			field: 'cellSize',
			name: 'Cell Size',
			type: 'integer',
			meta: {
				width: 'half',
				interface: 'input',
				options: { min: MIN_SIZE, max: MAX_SIZE, placeholder: String(DEFAULT_SIZE) },
				note: `The width of one cell in pixels, from ${MIN_SIZE} to ${MAX_SIZE}.`,
			},
			schema: { default_value: DEFAULT_SIZE },
		},
		{
			field: 'gap',
			name: 'Gap',
			type: 'integer',
			meta: {
				width: 'half',
				interface: 'input',
				options: { min: 0, max: MAX_GAP, placeholder: String(DEFAULT_GAP) },
				note: `The space between two cells in pixels, from 0 to ${MAX_GAP}.`,
			},
			schema: { default_value: DEFAULT_GAP },
		},
		{
			field: 'columns',
			name: 'Cells per Row',
			type: 'integer',
			meta: {
				width: 'half',
				interface: 'input',
				options: { min: 0, max: MAX_COLUMNS, placeholder: 'As many as fit' },
				note: 'Empty or 0: as many as fit the width. A value which sets its own wins.',
			},
		},
		{
			field: 'cellCount',
			name: 'Cells of an Empty Field',
			type: 'integer',
			meta: {
				width: 'half',
				interface: 'input',
				options: { min: 0, max: MAX_CELLS, placeholder: '0' },
				note: 'A field without a value draws this many cells in the first state, and the first click stores them.',
			},
		},
		{
			field: 'states',
			name: 'States',
			type: 'json',
			meta: {
				width: 'full',
				interface: 'list',
				note: 'The states every item starts with, in the order a click steps through them. A value can change them or add its own.',
				options: {
					template: '{{ name }}',
					addLabel: 'Add a state',
					fields: [
						{
							field: 'name',
							name: 'Name',
							type: 'string',
							meta: {
								width: 'half',
								interface: 'input',
								required: true,
								options: { placeholder: 'ok', font: 'monospace' },
								note: 'What the cells of the value say.',
							},
						},
						{
							field: 'label',
							name: '$t:label',
							type: 'string',
							meta: {
								width: 'half',
								interface: 'input',
								options: { placeholder: 'Healthy' },
								note: 'For the legend and the tooltip.',
							},
						},
						{
							field: 'color',
							name: '$t:color',
							type: 'string',
							meta: { width: 'half', interface: 'select-color' },
						},
						{
							field: 'pattern',
							name: 'Pattern',
							type: 'string',
							meta: {
								width: 'half',
								interface: 'select-dropdown',
								options: { choices: PATTERNS.map((value) => ({ text: PATTERN_NAMES[value], value })) },
							},
							schema: { default_value: 'solid' },
						},
						{
							field: 'accent',
							name: 'Second Color',
							type: 'string',
							meta: {
								width: 'half',
								interface: 'select-color',
								note: 'For a split, a dot and stripes.',
							},
						},
					],
				},
			},
		},
		{
			field: 'wheel',
			name: 'Selection Wheel',
			type: 'boolean',
			meta: {
				width: 'half',
				interface: 'boolean',
				options: { label: 'A long press opens the brushes' },
				note: 'Holding the pointer down on the cells, or a right click, shows every state to pick as the brush. A click then gives a cell that state. A right click, or the middle of the wheel, puts the brush away.',
			},
			schema: { default_value: true },
		},
		{
			field: 'paint',
			name: 'Paint',
			type: 'boolean',
			meta: {
				width: 'half',
				interface: 'boolean',
				options: { label: 'A drag paints the cells it passes' },
				note: 'With a brush, a drag paints with it. Without one, a drag gives the state of the cell it began on to every cell it crosses.',
			},
			schema: { default_value: false },
		},
		{
			field: 'legend',
			name: 'Legend',
			type: 'boolean',
			meta: {
				width: 'half',
				interface: 'boolean',
				options: { label: 'List the states under the cells' },
			},
			schema: { default_value: true },
		},
	],
});
