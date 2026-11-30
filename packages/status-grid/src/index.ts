import { defineInterface } from '@directus/extensions-sdk';
import InterfaceComponent from './interface.vue';
import preview from './preview';
import { SHAPES, STAGGERABLE } from './layout';
import type { Shape } from './layout';
import { DEFAULT_MAX, DEFAULT_MIN, DEFAULT_SENSITIVITY, DEFAULT_SUFFIX, DRAG_LENGTH, MAX_CELLS, MAX_COLUMNS, PATTERNS } from './grid';
import type { Pattern } from './grid';
import { DEFAULT_GAP, DEFAULT_SHAPE, DEFAULT_SIZE, MAX_GAP, MAX_SIZE, MIN_SIZE } from './options';

// What the form calls each choice. A record has to name every one of them, so a new one cannot be left without a
// name here.
const SHAPE_NAMES: Record<Shape, string> = {
	square: 'Squares',
	rounded: 'Rounded Squares',
	circle: 'Circles',
	hexagon: 'Hexagons',
	'flat-hexagon': 'Flat Hexagons',
	triangle: 'Triangles',
	diamond: 'Diamonds',
};

const PATTERN_NAMES: Record<Pattern, string> = {
	solid: 'Solid',
	split: 'Split in two',
	dot: 'Dot',
	stripes: 'Stripes',
	checker: 'Checkerboard',
	hollow: 'Hollow',
};

// The angles the form offers for a split and for stripes: those which follow a side or a corner of one of the
// shapes. A row of States does not know the shape of its field, so the list is the same for all of them, and a
// shape draws an angle it does not have at the nearest one it has: 30 degrees in a square is drawn at 45.
const ANGLES: { text: string; value: number }[] = [
	{ text: '0\u00b0 (flat)', value: 0 },
	{ text: '30\u00b0', value: 30 },
	{ text: '45\u00b0 (rising to the right)', value: 45 },
	{ text: '60\u00b0', value: 60 },
	{ text: '90\u00b0 (upright)', value: 90 },
	{ text: '120\u00b0', value: 120 },
	{ text: '135\u00b0 (rising to the left)', value: 135 },
	{ text: '150\u00b0', value: 150 },
];

/**
 * Status Grid
 *
 * An interface for `json` fields. It draws the cells which the value lists as a grid of small shapes, each in the
 * colours of its state and at a size of its own. A state is picked as the brush and painted onto cells, and a drag
 * resizes a cell. The format of the value is declared in grid.ts and described in docs/format.md; options.ts reads
 * the options below for the component.
 *
 * Two options say what can be changed by hand, the states (`paint`) and the sizes (`resize`). A field which is only
 * a reading is a read-only field, which the field's own settings make it.
 *
 * The id and the option keys are stored in the schema of every project which uses the interface: never rename
 * them. Two keys are longer than they might be, `cellSize` and `cellCount`, because the form passes its own
 * `width`, `type` and `length` to every interface under those names, after the options, so they would win over an
 * option of the same name (app/src/components/v-form/components/form-field-interface.vue:62-79 in Directus
 * 11.17.4).
 */
export default defineInterface({
	id: 'status-grid',
	name: 'Status Grid',
	description: 'A grid of small shapes, each in one of a set of states and at a size of its own, painted with a brush',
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
				// Hexagons of both kinds, triangles and diamonds have one arrangement. The rule looks at the form's own
				// `shape`, which is the default above while the key was never stored
				// (app/src/utils/get-default-values-from-fields.ts:9 in Directus 11.17.4).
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
				note: 'Only for a value which sets no "columns" of its own. Empty or 0: as many as fit the width.',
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
				note: 'Only while the field holds no value: it then draws this many cells in the first state, and the first change stores them.',
			},
		},
		{
			field: 'states',
			name: 'States',
			type: 'json',
			meta: {
				width: 'full',
				interface: 'list',
				note: 'The states every item starts with, in the order the selection wheel shows them. A value can change any part of one, or add its own.',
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
						// The two colours stand side by side, then the pattern beside its angle. What follows the angle names
						// its side: the angle is hidden for most patterns, and a plain half would move up beside the pattern.
						// The colour picker takes a hex colour and a variable of the theme alike
						// (app/src/interfaces/select-color/select-color.vue:85-92 in Directus 11.17.4).
						{
							field: 'color',
							name: 'Primary Color',
							type: 'string',
							meta: { width: 'half', interface: 'select-color' },
						},
						{
							field: 'accent',
							name: 'Secondary Color',
							type: 'string',
							meta: {
								width: 'half',
								interface: 'select-color',
								note: 'The other color of a pattern. Empty: a faint tint of the primary one.',
							},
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
							field: 'angle',
							name: 'Angle',
							type: 'integer',
							meta: {
								width: 'half',
								interface: 'select-dropdown',
								options: { choices: ANGLES, allowNone: true, placeholder: 'That of the shape' },
								note: 'Which way a split is cut and stripes run. Drawn at the nearest angle the shape of the field has.',
								hidden: true,
								conditions: [{ name: 'A pattern with a direction', rule: { pattern: { _in: ['split', 'stripes'] } }, hidden: false }],
							},
						},
						{
							field: 'background',
							name: 'Background',
							type: 'string',
							meta: {
								width: 'half-left',
								interface: 'select-color',
								note: 'Behind a cell of this state: around one which is drawn smaller, and through a tint. Empty: that of the field.',
							},
						},
						{
							field: 'reserved',
							name: 'Reserved',
							type: 'boolean',
							meta: {
								width: 'half-right',
								interface: 'boolean',
								options: { label: 'Cannot be painted' },
								note: 'Never offered as the brush: only a flow or a script gives it. Off: as the state this one is based on.',
							},
							schema: { default_value: false },
						},
						{
							field: 'minScale',
							name: 'Minimum Scale',
							type: 'float',
							meta: {
								width: 'half-left',
								interface: 'input',
								options: { placeholder: 'That of the field' },
								note: 'The least the scale of a cell of this state can be, in the numbers of the field.',
							},
						},
						{
							field: 'maxScale',
							name: 'Maximum Scale',
							type: 'float',
							meta: {
								width: 'half-right',
								interface: 'input',
								options: { placeholder: 'That of the field' },
								note: 'The most it can be.',
							},
						},
						// What follows is what a shared cell of a value can say as well: a row and a value set up a state alike.
						{
							field: 'scale',
							name: 'Scale',
							type: 'float',
							meta: {
								width: 'half-left',
								interface: 'input',
								options: { placeholder: 'The maximum of the field' },
								note: 'The size of a cell of this state which sets none of its own, in the numbers of the field.',
							},
						},
						{
							field: 'use',
							name: 'Based On',
							type: 'string',
							meta: {
								width: 'half-right',
								interface: 'input',
								options: { placeholder: 'ok', font: 'monospace' },
								note: 'The name of another state to start from. This row then says only what differs. States which are based on each other in a circle are based on nothing.',
							},
						},
						{
							field: 'lockState',
							name: 'Lock State',
							type: 'boolean',
							meta: {
								width: 'half-left',
								interface: 'boolean',
								options: { label: 'Keep cells in this state' },
								note: 'The brush leaves a cell of this state alone. Off: as the state this one is based on.',
							},
							schema: { default_value: false },
						},
						{
							field: 'lockScale',
							name: 'Lock Size',
							type: 'boolean',
							meta: {
								width: 'half-right',
								interface: 'boolean',
								options: { label: 'Keep cells at their size' },
								note: 'A drag and the keys leave the size of a cell of this state alone. Off: as the state this one is based on.',
							},
							schema: { default_value: false },
						},
						{
							field: 'link',
							name: 'Link',
							type: 'string',
							meta: {
								width: 'full',
								interface: 'input',
								options: { placeholder: 'https://status.example.com/' },
								note: 'An address which a click on a cell of this state opens, of any kind: a page, or an app such as slack://.',
							},
						},
						{
							field: 'linkCollection',
							name: 'Link Collection',
							type: 'string',
							meta: {
								width: 'half-left',
								interface: 'system-collection',
								note: 'Or an item, which opens in a drawer: its collection, and its key beside this.',
							},
						},
						{
							field: 'linkId',
							name: 'Link Item',
							type: 'string',
							meta: {
								width: 'half-right',
								interface: 'input',
								options: { placeholder: '42', font: 'monospace' },
								note: 'The primary key of the item.',
							},
						},
					],
				},
			},
		},
		// What follows stands in pairs, and every one names its side. The form puts a plain half to the right when
		// the field it shows before it is a plain half too (app/src/components/v-form/utils/update-field-widths.ts:5-16
		// in Directus 11.17.4), so a hidden one (the texts of the size without a tooltip, the sensitivity without
		// resizing) would shift every pair after it. `half-left` and `half-right` are laid where they say
		// (app/src/styles/mixins/_form-grid.scss:30-46).
		{
			field: 'legend',
			name: 'Legend',
			type: 'boolean',
			meta: {
				width: 'half-left',
				interface: 'boolean',
				options: { label: 'Show the legend' },
				note: 'Lists the states under the cells, each with the number of cells in it.',
			},
			schema: { default_value: true },
		},
		{
			field: 'tooltip',
			name: '$t:tooltip',
			type: 'boolean',
			meta: {
				width: 'half-right',
				interface: 'boolean',
				options: { label: 'Show the tooltip' },
				note: 'Over the cell the pointer is on: its text, and its size where sizes say something.',
			},
			schema: { default_value: true },
		},
		// The texts around the size of a cell in its tooltip, by the keys and the names the Meter of this repository
		// has for those around its value, which are the names of the stock Formatted Value display. Kept as typed, so
		// the space of " GB" is the user's to type.
		{
			field: 'prefix',
			name: '$t:displays.formatted-value.prefix',
			type: 'string',
			meta: {
				width: 'half-left',
				interface: 'system-input-translated-string',
				options: { trim: false },
				note: 'Before the size of a cell in its tooltip, which is its scale. As typed: "Load: " needs its space.',
				conditions: [{ name: 'No tooltip', rule: { tooltip: { _eq: false } }, hidden: true }],
			},
		},
		{
			field: 'suffix',
			name: '$t:displays.formatted-value.suffix',
			type: 'string',
			meta: {
				width: 'half-right',
				interface: 'system-input-translated-string',
				options: { placeholder: DEFAULT_SUFFIX, trim: false },
				note: 'After the size. A percent sign unless another text is set, or the range is not from 0 to 100.',
				conditions: [{ name: 'No tooltip', rule: { tooltip: { _eq: false } }, hidden: true }],
			},
		},
		{
			field: 'background',
			name: 'Cell Background',
			type: 'string',
			meta: {
				width: 'half-left',
				interface: 'select-color',
				note: 'Behind every cell: it shows around a cell which is drawn smaller than its place, and through a tint. Empty: none.',
			},
		},
		{
			field: 'paint',
			name: 'Paint States',
			type: 'boolean',
			meta: {
				width: 'half-right',
				interface: 'boolean',
				options: { label: 'Paint with a brush' },
				note: 'Right click or long press the cells to pick a state as the brush, then click or drag to paint.',
			},
			schema: { default_value: true },
		},
		{
			field: 'resize',
			name: 'Resize Cells',
			type: 'boolean',
			meta: {
				width: 'half-left',
				interface: 'boolean',
				options: { label: 'Drag to resize' },
				note: 'Without a brush, drag a cell up or right to grow it, down or left to shrink it.',
			},
			schema: { default_value: false },
		},
		{
			field: 'sensitivity',
			name: 'Sensitivity',
			type: 'float',
			meta: {
				width: 'half-right',
				interface: 'input',
				options: { placeholder: String(DEFAULT_SENSITIVITY), min: 0 },
				note: `At 1, a drag of ${DRAG_LENGTH} pixels covers the whole range. Shift: ten times finer.`,
				hidden: true,
				conditions: [{ name: 'Cells which can be resized', rule: { resize: { _eq: true } }, hidden: false }],
			},
		},
		// The range and the step of the scale of a cell, by the names and the keys of the Meter of this repository,
		// so the two set their numbers alike. The step shows only where a cell can be resized by hand.
		{
			field: 'min',
			name: '$t:interfaces.input.minimum_value',
			type: 'float',
			meta: {
				width: 'half-left',
				interface: 'input',
				options: { placeholder: String(DEFAULT_MIN) },
				note: 'The scale of a cell which is drawn as nothing. A cell says its scale in these numbers.',
			},
		},
		{
			field: 'max',
			name: '$t:interfaces.input.maximum_value',
			type: 'float',
			meta: {
				width: 'half-right',
				interface: 'input',
				options: { placeholder: String(DEFAULT_MAX) },
				note: 'The scale of a cell which fills its place. A cell without a scale has this one.',
			},
		},
		{
			field: 'step',
			name: 'Step',
			type: 'float',
			meta: {
				width: 'half-left',
				interface: 'input',
				options: { placeholder: '$t:automatic', min: 0 },
				note: 'Counted from the minimum. Left empty: a step which suits the range.',
				hidden: true,
				conditions: [{ name: 'Cells which can be resized', rule: { resize: { _eq: true } }, hidden: false }],
			},
		},
	],
	preview,
});
