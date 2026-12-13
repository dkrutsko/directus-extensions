import { defineInterface } from '@directus/extensions-sdk';
import InterfaceComponent from './interface.vue';
import { DEFAULT_PRESETS } from './options';
import { DEFAULT_PLACEMENT } from './place';
import preview from './preview';
import { DEFAULT_INPUT } from './scrub';

/**
 * Color Picker
 *
 * An interface for `string` fields which hold a colour. The field shows the colour and its hex text; a click opens
 * a picker with a colour plane and a slider, where the slider holds one of hue, saturation, brightness, red, green
 * or blue and the plane the other two, with every component as a number, the new colour above the old one, and an
 * eyedropper where the browser has one. How the pointer changes a number is an option, and so is where the picker
 * opens: beside the field or in the middle of the window.
 *
 * It stores what the stock Color interface stores, `#RRGGBB` or `#RRGGBBAA`, and `opacity` and `presets` are that
 * interface's keys in that interface's form (app/src/interfaces/select-color/index.ts in Directus 11.17.4), so a
 * field keeps its value and its options when its interface changes from one to the other.
 *
 * The id and the option keys are stored in the schema of every project which uses the interface: never rename
 * them.
 */
export default defineInterface({
	id: 'color-picker',
	name: 'Color Picker',
	description: 'A color plane and slider for hue, saturation, brightness, red, green or blue, with every value as a number',
	icon: 'palette',
	component: InterfaceComponent,
	types: ['string'],
	group: 'selection',
	recommendedDisplays: ['color'],
	options: ({ field }) => [
		{
			field: 'opacity',
			name: '$t:interfaces.select-color.opacity',
			type: 'boolean',
			meta: {
				width: 'half',
				interface: 'boolean',
				note: 'Adds an opacity to the picker. A color which is not solid is stored as `#RRGGBBAA`.',
			},
			schema: {
				default_value: false,
			},
		},
		{
			field: 'mode',
			name: 'Slider',
			type: 'string',
			meta: {
				width: 'half',
				interface: 'select-dropdown',
				note: 'What the slider holds when the picker opens. The plane shows the other two.',
				options: {
					choices: [
						{ text: 'Hue', value: 'hue' },
						{ text: 'Saturation', value: 'saturation' },
						{ text: 'Brightness', value: 'brightness' },
						{ text: 'Red', value: 'red' },
						{ text: 'Green', value: 'green' },
						{ text: 'Blue', value: 'blue' },
					],
				},
			},
			schema: {
				default_value: 'hue',
			},
		},
		{
			field: 'input',
			name: 'Input Method',
			type: 'string',
			meta: {
				width: 'half',
				interface: 'select-dropdown',
				note: 'How a number is dragged. Relative: the pointer is held in place. Position: its field is a slider.',
				options: {
					choices: [
						{ text: 'Drag', value: 'drag' },
						{ text: 'Relative', value: 'relative' },
						{ text: 'Position', value: 'position' },
					],
				},
			},
			schema: {
				default_value: DEFAULT_INPUT,
			},
		},
		{
			field: 'placement',
			name: 'Placement',
			type: 'string',
			meta: {
				width: 'half',
				interface: 'select-dropdown',
				note: 'Where the picker opens. Automatic: beside the field, where there is room. Start and End follow the text direction. Without room on any side it opens in the middle.',
				options: {
					choices: [
						{ text: '$t:automatic', value: 'auto' },
						{ text: '$t:top', value: 'top' },
						{ text: '$t:bottom', value: 'bottom' },
						{ text: '$t:start', value: 'start' },
						{ text: '$t:end', value: 'end' },
						{ text: '$t:center', value: 'center' },
					],
				},
			},
			schema: {
				default_value: DEFAULT_PLACEMENT,
			},
		},
		{
			field: 'presets',
			name: '$t:interfaces.select-color.preset_colors',
			type: 'json',
			meta: {
				width: 'full',
				interface: 'list',
				note: 'Colors offered under the picker. The list starts with the ones of the stock Color interface; an empty list offers none.',
				options: {
					addLabel: '$t:interfaces.select-color.preset_colors_add_label',
					template: '{{ name }} - {{ color }}',
					fields: [
						{
							field: 'name',
							type: 'string',
							name: '$t:name',
							meta: {
								interface: 'system-input-translated-string',
								width: 'half',
								required: true,
								options: {
									placeholder: '$t:interfaces.select-color.name_placeholder',
								},
							},
						},
						{
							field: 'color',
							type: 'string',
							name: '$t:color',
							meta: {
								interface: 'color-picker',
								width: 'half',
								options: {
									opacity: field.meta?.options?.['opacity'] === true,
								},
							},
						},
					],
				},
			},
			schema: {
				default_value: DEFAULT_PRESETS.map((preset) => ({ ...preset })),
			},
		},
	],
	preview,
});
