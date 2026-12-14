// The texts of the interface, in English, each under the name a project translates it by. No Vue, no DOM library
// and no Directus, so the unit tests run this in Node.
//
// A text is looked up in three places, and the first which has it is taken:
//
// 1. the project's own translation, under the key `color-picker.` and the name. A project writes these in
//    Settings, Translations, and the app merges them into its translations for the user's language
//    (app/src/stores/translations.ts:50-62 in Directus 11.17.4);
// 2. the app's own text, where the app has one which says the same (`app`), so such a text follows the user's
//    language without anybody translating it;
// 3. the English text here.
//
// The names and the places for values (`{name}`) are stored in the translations of every project which translates
// the interface: never rename them.

/** What every key of a project's translations starts with. */
export const PREFIX = 'color-picker.';

interface Text {
	/** The text in English. `{name}` is the place of a value. */
	text: string;
	/** The key of a text of the app which says the same. */
	app?: string;
}

export const TEXTS = {
	// The field in the form.
	open: { text: 'Open the color picker' },
	placeholder: { text: 'Choose a color...', app: 'interfaces.select-color.placeholder' },
	clear: { text: 'Clear Value', app: 'clear_value' },

	// The dialog.
	title: { text: 'Pick a color' },
	cancel: { text: 'Cancel', app: 'cancel' },
	select: { text: 'Select' },

	// The new colour above the old one.
	new: { text: 'New' },
	old: { text: 'Old' },
	new_tip: { text: 'Compare with this color' },
	new_label: { text: 'New color: compare with this color' },
	old_tip: { text: 'Back to this color' },
	old_label: { text: 'Old color: back to this color' },
	old_none: { text: 'Old color: none' },
	sample: { text: 'Pick a color from the screen' },

	// The components of a colour, which name the numbers and the choices of the option "Slider".
	red: { text: 'Red', app: 'colors.red' },
	green: { text: 'Green', app: 'colors.green' },
	blue: { text: 'Blue', app: 'colors.blue' },
	opacity: { text: 'Opacity', app: 'interfaces.select-color.opacity' },
	hue: { text: 'Hue' },
	saturation: { text: 'Saturation' },
	brightness: { text: 'Brightness' },

	// What the plane shows with each component on the slider.
	plane_hue: { text: 'Saturation and brightness' },
	plane_saturation: { text: 'Hue and brightness' },
	plane_brightness: { text: 'Hue and saturation' },
	plane_red: { text: 'Blue and green' },
	plane_green: { text: 'Blue and red' },
	plane_blue: { text: 'Red and green' },

	// The buttons in front of the numbers and of the hex colour.
	on_slider: { text: '{name} on the slider' },
	solid: { text: 'Make the color solid' },
	copy_label: { text: 'Copy the hex color' },
	copy_tip: { text: 'Copy the hex color. Hold for other formats.' },
	copy_as: { text: 'Copy as' },
	copied: { text: 'Copied', app: 'copy_raw_value_success' },
	hex: { text: 'Hex color' },

	// The contrast of the new colour with the colours of the option "Contrast Colors": the name of the line, and the
	// two lines which say one contrast, the second of them what it is enough for. The last two are that second line
	// where a click on the contrast picks the nearest colour which is enough for text.
	contrast: { text: 'Contrast' },
	contrast_with: { text: '{ratio} with {name}' },
	contrast_aaa: { text: 'Enough for any text (AAA)' },
	contrast_aa: { text: 'Enough for text (AA)' },
	contrast_large: { text: 'Enough for large text only' },
	contrast_low: { text: 'Not enough for text' },
	contrast_large_fix: { text: 'Enough for large text only. Click to fix.' },
	contrast_low_fix: { text: 'Not enough for text. Click to fix.' },

	// The swatches at the foot of the picker.
	presets: { text: 'Preset Colors', app: 'interfaces.select-color.preset_colors' },
	presets_recent: { text: 'Preset and recent colors' },
	recent_tip: { text: 'Recent: {color}' },
	recent_label: { text: 'Recent color {color}' },

	// The options form in Data Model. The note of an option is named after the option. "Opacity" and "Preset
	// Colors" are named by the texts of the picker above; the choices of "Placement" and the names of the parts of
	// a colour in a list are the app's own.
	opacity_note: { text: 'Adds an opacity to the picker. A color which is not solid is stored as `#RRGGBBAA`.' },
	slider: { text: 'Slider' },
	slider_note: { text: 'What the slider holds when the picker opens. The plane shows the other two.' },
	input: { text: 'Input Method' },
	input_note: { text: 'How a number is dragged. Relative: the pointer is held in place. Position: its field is a slider.' },
	input_drag: { text: 'Drag' },
	input_relative: { text: 'Relative' },
	input_position: { text: 'Position' },
	placement: { text: 'Placement' },
	placement_note: {
		text: 'Where the picker opens. Automatic: beside the field, where there is room. Start and End follow the text direction. Without room on any side it opens in the middle.',
	},
	recent_colors: { text: 'Recent Colors' },
	recent_colors_note: { text: 'How many of the colors picked last are offered after the presets. 0: none. They are kept in the browser.' },
	default_colors: { text: 'Default Colors' },
	default_colors_note: { text: 'Offers the nine colors of the stock Color interface, before the presets of the field.' },
	contrast_colors: { text: 'Contrast Colors' },
	contrast_colors_note: {
		text: 'Up to five colors, each a fixed one or the color of another field. The picker shows how well the color reads on each, as the contrast ratio of WCAG.',
	},
	contrast_field_note: { text: 'Compares with the color this field of the item holds. While it holds none, the color of this entry is used.' },
	presets_note: { text: 'Colors of the field, offered under the picker after the default ones.' },
} as const satisfies Record<string, Text>;

export type TextName = keyof typeof TEXTS;

/** The names of all texts. */
export const TEXT_NAMES = Object.keys(TEXTS) as TextName[];

/**
 * The app's translation of a key, with values for its places. It answers the key itself, or nothing, where it has
 * no such text.
 */
export type Lookup = (key: string, values?: Record<string, string>) => unknown;

/** The places for values in a text: `{name}`. */
const PLACE = /\{([a-z_]+)\}/g;

/** Every place a text of the interface has, each standing for itself. */
const PLACES: Record<string, string> = {};

for (const name of TEXT_NAMES) {
	for (const [place, value] of TEXTS[name].text.matchAll(PLACE)) PLACES[value!] = place;
}

/** Puts values into the places of a text. A place without a value stays as it is. */
export function fill(text: string, values: Record<string, string>): string {
	return text.replace(PLACE, (place, name: string) => (Object.hasOwn(values, name) ? values[name]! : place));
}

/** What the app has under a key, or `null`. The places of the text are kept, to be filled when it is used. */
function found(lookup: Lookup, key: string): string | null {
	try {
		const text = lookup(key, PLACES);
		return typeof text === 'string' && text.trim() !== '' && text !== key ? text : null;
	} catch {
		// A translation which the app cannot read is none.
		return null;
	}
}

/**
 * Every text, as the user reads it: the project's translation, else the app's own text, else English. Without a
 * `lookup`, which is the app's `$t`, all of them are English.
 */
export function textsFor(lookup: Lookup | null): Record<TextName, string> {
	const texts = {} as Record<TextName, string>;

	for (const name of TEXT_NAMES) {
		const { text, app } = TEXTS[name] as Text;
		texts[name] = (lookup && (found(lookup, PREFIX + name) ?? (app ? found(lookup, app) : null))) || text;
	}

	return texts;
}
