import { defineInterface } from '@directus/extensions-sdk';
import { useTexts } from './i18n';
import InterfaceComponent from './interface.vue';
import { MOST_CONTRAST } from './options';
import { DEFAULT_PLACEMENT } from './place';
import { MODES } from './picker';
import preview from './preview';
import { RECENT_MOST } from './recent';
import { DEFAULT_INPUT, INPUTS } from './scrub';

/**
 * Color Picker
 *
 * An interface for `string` fields which hold a colour. The field shows the colour and its hex text; a click opens
 * a picker with a colour plane and a slider, where the slider holds one of hue, saturation, brightness, red, green
 * or blue and the plane the other two, with every component as a number, the new colour above the old one, and an
 * eyedropper where the browser has one. How the pointer changes a number is an option, and so is where the picker
 * opens: beside the field or in the middle of the window. Where the field names colours to compare with, fixed
 * ones or the colours of other fields of the item, the picker shows the contrast of the new colour with each. Under the picker are the default colours, the presets of the
 * field and, where the field asks for them, the colours which were picked last, which the browser keeps.
 *
 * It stores what the stock Color interface stores, `#RRGGBB` or `#RRGGBBAA`, and `opacity` and `presets` are that
 * interface's keys in that interface's form (app/src/interfaces/select-color/index.ts in Directus 11.17.4), so a
 * field keeps its value and its options when its interface changes from one to the other.
 *
 * The id and the option keys are stored in the schema of every project which uses the interface: never rename
 * them.
 *
 * The texts of the options form are in the user's language where the project or the app has them (texts.ts). The
 * name and the description of the interface itself are read by the app when the extension loads, before there
 * is a language to ask for, and stay English.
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
	options: ({ field, collection }) => {
		const text = useTexts();

		return [
			{
				field: 'opacity',
				name: '$t:interfaces.select-color.opacity',
				type: 'boolean',
				meta: {
					width: 'half',
					interface: 'boolean',
					note: text('opacity_note'),
				},
				schema: {
					default_value: false,
				},
			},
			{
				field: 'mode',
				name: text('slider'),
				type: 'string',
				meta: {
					width: 'half',
					interface: 'select-dropdown',
					note: text('slider_note'),
					options: {
						choices: MODES.map((mode) => ({ text: text(mode), value: mode })),
					},
				},
				schema: {
					default_value: 'hue',
				},
			},
			{
				field: 'input',
				name: text('input'),
				type: 'string',
				meta: {
					width: 'half',
					interface: 'select-dropdown',
					note: text('input_note'),
					options: {
						choices: INPUTS.map((input) => ({ text: text(input), value: input })),
					},
				},
				schema: {
					default_value: DEFAULT_INPUT,
				},
			},
			{
				field: 'placement',
				name: text('placement'),
				type: 'string',
				meta: {
					width: 'half',
					interface: 'select-dropdown',
					note: text('placement_note'),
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
				field: 'recent',
				name: text('recent_colors'),
				type: 'integer',
				meta: {
					width: 'half',
					interface: 'input',
					note: text('recent_colors_note'),
					options: {
						min: 0,
						max: RECENT_MOST,
					},
				},
				schema: {
					default_value: 0,
				},
			},
			{
				field: 'defaults',
				name: text('default_colors'),
				type: 'boolean',
				meta: {
					width: 'half',
					interface: 'boolean',
					note: text('default_colors_note'),
				},
				schema: {
					default_value: true,
				},
			},
			{
				field: 'contrast',
				name: text('contrast_colors'),
				type: 'json',
				meta: {
					width: 'full',
					interface: 'list',
					note: text('contrast_note'),
					options: {
						addLabel: '$t:interfaces.select-color.preset_colors_add_label',
						// A row is called by its name alone: an entry with a field may have no colour, and the app
						// writes a missing value as two dashes.
						template: '{{ name }}',
						limit: MOST_CONTRAST,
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
								},
							},
							// The colour of another field of the item. The app's own select of a field needs the collection,
							// which a field has unless its collection is being made.
							...(collection
								? [
										{
											field: 'field',
											type: 'string' as const,
											name: '$t:field',
											meta: {
												interface: 'system-field',
												width: 'full' as const,
												note: text('contrast_field_note'),
												options: {
													collectionName: collection,
													typeAllowList: ['string'],
													allowNone: true,
												},
											},
										},
									]
								: []),
						],
					},
				},
			},
			{
				field: 'presets',
				name: '$t:interfaces.select-color.preset_colors',
				type: 'json',
				meta: {
					width: 'full',
					interface: 'list',
					note: text('presets_note'),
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
			},
		];
	},
	preview,
});
