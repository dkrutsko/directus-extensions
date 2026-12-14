// The demo of the Color Picker interface: one form (a singleton) with every option at least once. The sandbox
// builds it from this file; how a definition works is in sandbox/README.md, "Demos".
import { collection, field, group } from '../../../sandbox/demo/define.mjs';

/** A text field on the Color Picker, half as wide as the form, with the Color display the interface suggests. */
const color = (key, name, spec) => field(key, name, { interface: 'color-picker', display: 'color', width: 'half', ...spec });

const BRAND = [
	{ name: 'Harbor', color: '#1F6FEB' },
	{ name: 'Moss', color: '#2DA44E' },
	{ name: 'Amber', color: '#D4A72C' },
	{ name: 'Clay', color: '#BC4C00' },
	{ name: 'Plum', color: '#8250DF' },
	{ name: 'Slate', color: '#57606A' },
	{ name: 'Paper', color: '#F6F8FA' },
];

export default collection('demo_color_picker', {
	name: 'Color Picker',
	icon: 'palette',
	note: 'The Color Picker interface with every option',
	singleton: true,
	about:
		'**Color Picker** shows a color with its hex text, and opens a picker with a color plane and a slider. ' +
		'The letter in front of a number puts that component on the slider, and the plane shows the other two. ' +
		'Drag a number sideways to change it, or click it to type. ' +
		'A field can show the contrast of the color with other colors, and offer the colors which were picked last.',

	fields: [
		group('recipes', 'Recipes', { open: true, icon: 'menu_book', text: 'The set-ups most fields want.' }, [
			color('accent', 'No options', {
				note: 'A solid color, stored as `#RRGGBB`. The slider starts on hue.',
				options: {},
				value: '#1F6FEB',
			}),
			color('overlay', 'With an opacity', {
				note: 'A fourth number, A, and a color which is not solid is stored as `#RRGGBBAA`.',
				options: { opacity: true },
				value: '#BC4C0099',
			}),
			color('brand', 'A palette of its own', {
				note: 'The presets of the field under the picker and nothing else: the default colors are turned off. One click picks one, two pick it and close the picker.',
				options: { defaults: false, presets: BRAND },
				value: '#2DA44E',
			}),
			color('extra', 'Default colors and presets', {
				note: 'The default colors, which every field has until they are turned off, and after them three presets of the field.',
				options: { presets: BRAND.slice(0, 3) },
				value: '#D4A72C',
			}),
			color('highlight', 'Presets and an opacity', {
				note: 'A preset may hold an opacity of its own.',
				options: {
					opacity: true,
					defaults: false,
					presets: [...BRAND, { name: 'Shade', color: '#00000066' }, { name: 'Glow', color: '#FFFFFF99' }],
				},
				value: '#8250DFCC',
			}),
			color('recall', 'With recent colors', {
				note: 'After the presets, the colors which were picked last in a field like this one: up to six here. Pick a few and open it again.',
				options: { defaults: false, presets: BRAND, recent: 6 },
				value: '#1F6FEB',
			}),
			color('legible', 'With the contrast', {
				note: 'Under the numbers, how well the color reads on white, on black and on a color of the field: the contrast ratio, and a sign for what it is enough for. The third is not enough for text: click it, and the nearest color which is enough is picked.',
				options: {
					contrast: [
						{ name: 'White', color: '#FFFFFF' },
						{ name: 'Black', color: '#000000' },
						{ name: 'Paper', color: '#F6F8FA' },
					],
				},
				value: '#1F6FEB',
			}),
			color('surface', 'A background', {
				note: 'A color which the next field compares itself with.',
				options: {},
				value: '#F6F8FA',
			}),
			color('ink', 'With the contrast to another field', {
				note: 'How well the color reads on three colors: the background, which is the field before this one, as that field has it now, saved or not; the first color of this form, which has no color to fall back on here; and white. Change the background and open this one again.',
				options: {
					contrast: [
						{ name: 'Background', color: '#FFFFFF', field: 'surface' },
						{ name: 'Accent', field: 'accent' },
						{ name: 'White', color: '#FFFFFF' },
					],
				},
				value: '#57606A',
			}),
		]),

		group('slider', 'Slider', { icon: 'tune', text: 'What the slider holds when the picker opens. The letters in the picker change it at any time.' }, [
			color('by_saturation', 'Saturation', {
				note: 'The plane is hue by brightness.',
				options: { slider: 'saturation' },
				value: '#D4A72C',
			}),
			color('by_brightness', 'Brightness', {
				note: 'The plane is hue by saturation.',
				options: { slider: 'brightness' },
				value: '#2DA44E',
			}),
			color('by_red', 'Red', {
				note: 'The plane is blue by green.',
				options: { slider: 'red' },
				value: '#BC4C00',
			}),
			color('by_green', 'Green', {
				note: 'The plane is blue by red.',
				options: { slider: 'green' },
				value: '#8250DF',
			}),
			color('by_blue', 'Blue', {
				note: 'The plane is red by green.',
				options: { slider: 'blue' },
				value: '#1F6FEB',
			}),
		]),

		group(
			'placement',
			'Placement',
			{ icon: 'flip_to_front', text: 'Where the picker opens. Every other field of this form is on Automatic: beside the field, where there is room.' },
			[
				color('at_top', 'Top', {
					note: 'Above the field. Below it when there is no room above.',
					options: { placement: 'top' },
					value: '#2DA44E',
				}),
				color('at_bottom', 'Bottom', {
					note: 'Below the field. Above it when there is no room below.',
					options: { placement: 'bottom' },
					value: '#D4A72C',
				}),
				color('at_start', 'Start', {
					note: 'Before the field, in the direction of the text, and after it when there is no room before. Below it in a window which has room on neither side, as most have.',
					options: { placement: 'start' },
					value: '#BC4C00',
				}),
				color('at_end', 'End', {
					note: 'After the field, in the direction of the text, and before it when there is no room after. Below it in a window which has room on neither side, as most have.',
					options: { placement: 'end' },
					value: '#8250DF',
				}),
				color('in_middle', 'Center', {
					note: 'In the middle of the window, wherever the field is.',
					options: { placement: 'center' },
					value: '#57606A',
				}),
			],
		),

		group(
			'numbers',
			'Numbers',
			{ icon: 'pin', text: 'How the pointer changes a number in the picker. Shift makes a drag ten times finer, but not with Position.' },
			[
				color('by_lock', 'Relative', {
					note: 'The pointer is held in place while a number is dragged, so the drag has no edge of the screen to run into.',
					options: { input: 'relative' },
					value: '#1F6FEB',
				}),
				color('by_place', 'Position', {
					note: 'A number is where the pointer is along its field, as on a slider.',
					options: { input: 'position' },
					value: '#2DA44E',
				}),
			],
		),

		group('states', 'States', { icon: 'toggle_on', text: 'What a field looks like without a color, read-only, and with a value which is no hex color.' }, [
			color('empty', 'No color yet', {
				note: 'The picker opens on black, and has no old color to go back to.',
				options: {},
				value: null,
			}),
			color('locked', 'Read-only', {
				note: 'The color shows, and the picker does not open.',
				options: {},
				readonly: true,
				value: '#57606A',
			}),
			color('themed', 'A variable of the theme', {
				note: 'A value which was written elsewhere, such as `var(--theme--primary)`, is shown as the color it stands for. Picking one replaces it by a hex color.',
				options: {},
				value: 'var(--theme--primary)',
			}),
			color('named', 'A name of CSS', {
				note: 'So is a name or a function of CSS, such as `rebeccapurple`.',
				options: {},
				value: 'rebeccapurple',
			}),
		]),
	],
});
