// The texts of the interface, in English, each under the name a project
// translates it by. No Vue, no DOM library and no Directus, so the unit tests
// run this in Node.
//
// A text is looked up in three places, and the first which has it is taken:
//
// 1. the project's own translation, under the key `inline-repeater.` and the
//    name. A project writes these in Settings, Translations, and the app
//    merges them into its translations for the user's language
//    (app/src/stores/translations.ts:50-62 in Directus 11.17.4);
// 2. the app's own text, where the app has one which says the same (`app`),
//    so such a text follows the user's language without anybody translating
//    it;
// 3. the English text here.
//
// The names and the places for values (`{name}`) are stored in the
// translations of every project which translates the interface: never rename
// them.

/** What every key of a project's translations starts with. */
export const PREFIX = 'inline-repeater.';

interface Text {
	/** The text in English. `{name}` is the place of a value. */
	text: string;
	/** The key of a text of the app which says the same. */
	app?: string;
}

export const TEXTS = {
	// The list in the form. `add` and `empty` are what the stock Repeater shows
	// (app/src/interfaces/list/list.vue:224, 276 in Directus 11.17.4).
	add: { text: 'Create New', app: 'create_new' },
	empty: { text: 'No items', app: 'no_items' },
	expand_all: { text: 'Expand All', app: 'expand_all' },
	collapse_all: { text: 'Collapse All', app: 'collapse_all' },
	count: { text: '{count} of {limit}' },
	no_fields: { text: 'This form has no visible fields.', app: 'no_visible_fields_copy' },
	incompatible: {
		text: 'The current data is not compatible with the repeater interface and will be overridden when adding items to the repeater',
		app: 'interfaces.list.incompatible_data',
	},

	// A row: its name where it has no summary, its buttons and its menu, and what is said when it was moved.
	row: { text: 'Row {number}' },
	actions: { text: 'Actions for {row}' },
	duplicate: { text: 'Duplicate', app: 'duplicate' },
	move_up: { text: 'Move up' },
	move_down: { text: 'Move down' },
	remove: { text: 'Remove Item', app: 'remove_item' },
	remove_row: { text: 'Remove {row}' },
	moved: { text: '{row} of {count}' },

	// Required sub-fields: the mark on a closed row, and the line in the notice of the item.
	missing: { text: 'Required value missing: {fields}' },
	value_required: { text: 'Value is required', app: 'validationError.required' },

	// The two questions.
	cancel: { text: 'Cancel', app: 'cancel' },
	remove_question: { text: 'Remove "{row}"?' },
	replace_question: { text: 'Replace the current value?' },
	replace_copy: { text: 'The field holds data which is not a list of rows. Adding a row replaces it.' },
	replace: { text: 'Replace' },

	// The settings in Data Model. The note of an option is named after the option.
	template: { text: 'Template', app: 'template' },
	template_note: { text: 'The summary of a row. A sub-field key in double braces stands for its value.' },
	add_label: { text: '"Create New" Label', app: 'interfaces.list.add_label' },
	add_label_note: { text: 'The text of the button which adds a row.' },
	sort: { text: 'Sort', app: 'interfaces.list.sort' },
	sort_manual: { text: 'Manual', app: 'interfaces.list.sort_placeholder' },
	sort_note: { text: 'Keeps the rows in ascending order of one sub-field. Rows cannot be moved by hand then.' },
	sort_missing: { text: 'The rows are sorted by {key}, which is not one of the sub-fields. Choose a sub-field, or Manual to move rows by hand.' },
	confirm_remove: { text: 'Confirm Removal' },
	confirm_remove_label: { text: 'Ask before a row is removed' },
	confirm_remove_note: { text: 'Without it, a click on the remove button removes the row at once.' },
	expand: { text: 'Opening Rows' },
	expand_multiple: { text: 'Multiple' },
	expand_no_buttons: { text: 'Multiple no Buttons' },
	expand_single: { text: 'Single' },
	expand_note: { text: 'The buttons are Expand All and Collapse All. Single closes the open row when another is opened.' },
	start: { text: 'Starting Rows' },
	start_closed: { text: 'Closed' },
	start_first: { text: 'First Open' },
	start_all: { text: 'All Open' },
	start_note: { text: 'Which rows are open when an item is opened. What is opened or closed afterwards stays so through a save.' },
	limit: { text: 'Limit', app: 'limit' },
	limit_none: { text: 'No limit' },
	limit_note: { text: 'The number of rows at which no more can be added.' },
	fields: { text: 'Edit Fields', app: 'interfaces.list.edit_fields' },
	fields_note: { text: 'The sub-fields of a row. Interfaces which need a relation are not offered.' },
	dropped_no_key: { text: 'Sub-fields without a key are left out of the rows: {count}.' },
	dropped_repeated: { text: 'A key can be used once. Only the first sub-field is kept for: {keys}.' },

	// The display, in layouts: how many rows there are, in the plural forms of the language, how many are not
	// shown, and its three options.
	items: { text: 'No Items | One Item | {count} Items', app: 'item_count' },
	show: { text: 'Show' },
	show_rows: { text: 'Row Summaries' },
	show_count: { text: 'Number of Rows' },
	show_note: { text: 'What a layout shows of the rows: the summary of each, or how many there are.' },
	more: { text: '+{count} more' },
	rows_shown: { text: 'Rows Shown' },
	rows_shown_note: { text: 'What does not fit is summed up as "+2 more".' },
	display_template: { text: 'Display Template', app: 'display_template' },
	display_template_note: { text: 'The summary of a row in layouts. Empty: the template of the interface.' },

	// The form of one sub-field, in the drawer of the settings. The text beside a checkbox is named after its input, with `_label`.
	key: { text: 'Key', app: 'key' },
	key_placeholder: { text: 'Enter field name...', app: 'field_name_placeholder' },
	key_note: { text: 'What a row stores the value under.' },
	type: { text: 'Type', app: 'type' },
	width: { text: 'Field Width', app: 'field_width' },
	width_half: { text: 'Half Width', app: 'half_width' },
	width_full: { text: 'Full Width', app: 'full_width' },
	default_value: { text: 'Default Value', app: 'default_value' },
	default_value_note: { text: 'What a new row starts with. A number as it is, true or false, and JSON for a list or an object.' },
	required: { text: 'Required', app: 'required' },
	required_label: { text: 'Requires value', app: 'requires_value' },
	readonly: { text: 'Readonly', app: 'readonly' },
	readonly_label: { text: 'Show the value without editing it' },
	hidden: { text: 'Hidden', app: 'hidden' },
	hidden_label: { text: 'Keep it out of the form of a row' },
	note: { text: 'Note', app: 'note' },
	note_placeholder: { text: 'Enter field note...', app: 'interfaces.list.field_note_placeholder' },
	interface: { text: 'Interface', app: 'interface_label' },
	interface_options: { text: 'Interface Options', app: 'interface_options' },
	display: { text: 'Display', app: 'display_label' },
	display_options: { text: 'Display Options', app: 'display_options' },
} as const satisfies Record<string, Text>;

export type TextName = keyof typeof TEXTS;

/** The names of all texts. */
export const TEXT_NAMES = Object.keys(TEXTS) as TextName[];

/** A text of the interface as the user reads it, with values for its places. */
export type TextOf = (name: TextName, values?: Record<string, string>) => string;

/**
 * The app's translation of a key, with values for its places. It answers the
 * key itself, or nothing, where it has no such text.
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

/** The app's own text under a key, or the fallback: for texts which are the app's and not ours. */
export type Translate = (key: string, fallback: string) => string;

/**
 * What the app answered for a key, where that is a text: the app answers the
 * key itself, or nothing, where it has none.
 */
export function usable(answer: unknown, key: string): string | null {
	return typeof answer === 'string' && answer.trim() !== '' && answer !== key ? answer : null;
}

/** What the app answers when it is asked for a key, where that is a text, else `null`. A translation which the app cannot read is none. */
export function answered(ask: () => unknown, key: string): string | null {
	try {
		return usable(ask(), key);
	} catch {
		return null;
	}
}

/** What the app has under a key, or `null`. The places of the text are kept, to be filled when it is used. */
const found = (lookup: Lookup, key: string) => answered(() => lookup(key, PLACES), key);

/**
 * Every text, as the user reads it: the project's translation, else the app's
 * own text, else English. Without a `lookup`, which is the app's `$t`, all of
 * them are English.
 */
export function textsFor(lookup: Lookup | null): Record<TextName, string> {
	const texts = {} as Record<TextName, string>;

	for (const name of TEXT_NAMES) {
		const { text, app } = TEXTS[name] as Text;
		texts[name] = (lookup && (found(lookup, PREFIX + name) ?? (app ? found(lookup, app) : null))) || text;
	}

	return texts;
}

/**
 * One of the plural forms of a text, with the number in its place. The forms
 * are divided by `|`, as the app's translations write them: for nothing, for
 * one and for more ("No Items | One Item | {count} Items"), or for one and for
 * more, or one form for all.
 */
export function plural(text: string, count: number): string {
	const forms = text.split('|').map((form) => form.trim());
	const form = forms.length >= 3 ? forms[Math.min(count, 2)]! : forms.length === 2 ? forms[count === 1 ? 0 : 1]! : forms[0]!;

	return fill(form, { count: String(count) });
}

/** The texts in English: for the unit tests, and where there is no app. */
export const english: TextOf = (name, values) => (values ? fill(TEXTS[name].text, values) : TEXTS[name].text);
