// The settings of the interface in Data Model, without Vue, DOM or Directus:
// the fields of the settings form, and the way between what that form edits
// and what is stored. The unit tests run this file in Node.
//
// What is stored is the stock Repeater's: `template`, `addLabel`, `sort`,
// `limit` and `fields`, beside the options of our own (`confirmRemove`,
// `expand`, `toggleAll`, `start`), where `fields` holds one definition per sub-field as
// `{ field, name, type, meta }`. The sub-fields are edited with the stock
// Repeater itself, whose rows are flat (`field`, `type`, `width`, `required`,
// `note`, `interface`, `options`, `display`, `display_options`): what one row
// of that editor holds is the `meta` of a definition. `hidden` and `readonly`
// are keys of the `meta` as well. The default value of a sub-field is not: it
// is `schema.default_value` of the definition, and the editor has it as text
// under `default_value`.
import {
	DEFAULT_DISPLAY_LIMIT,
	DEFAULT_EXPAND,
	DEFAULT_START,
	droppedFields,
	EXPANDS,
	NUMBER_TYPES,
	oneOf,
	readExpand,
	readFields,
	readSort,
	readStart,
	STARTS,
	templateHint,
	TEXT_NUMBER_TYPES,
} from './fields';
import { asText, isRow, rowOf, sameValue, type Row } from './rows';
import { DEFAULT_SHOW, SHOWS } from './shown';
import type { TextOf, Translate } from './texts';

/** A field of a form, as the app's form takes it. */
export interface FormField {
	field: string;
	name: string;
	type: string;
	meta: Row;
	schema?: Row;
}

/**
 * The field types a sub-field can have, with the key of the app's name for
 * each and that name in English: the data types of Directus which hold a
 * value of their own.
 */
export const TYPES: readonly (readonly [type: string, key: string, name: string])[] = [
	['string', 'string', 'String'],
	['text', 'text', 'Text'],
	['boolean', 'boolean', 'Boolean'],
	['integer', 'integer', 'Integer'],
	['bigInteger', 'bigInteger', 'Big Integer'],
	['float', 'float', 'Float'],
	['decimal', 'decimal', 'Decimal'],
	['date', 'date', 'Date'],
	['time', 'time', 'Time'],
	['dateTime', 'datetime', 'DateTime'],
	['timestamp', 'timestamp', 'Timestamp'],
	['json', 'json', 'JSON'],
	['csv', 'csv', 'CSV'],
	['uuid', 'uuid', 'UUID'],
	['hash', 'hash', 'Hash'],
	['geometry', 'geometry.All', 'Geometry (All)'],
];

/**
 * A definition's own keys besides `meta`, carried through the editor in each
 * row under this key, so that what was written by hand and the editor has no
 * input for (`schema.default_value`, a `name` which is not the key) is still
 * there afterwards, also when the sub-field was renamed or moved. The form
 * keeps keys which start with `$` whatever it does to a row
 * (app/src/components/v-form/v-form.vue:348-353 and
 * app/src/components/v-form/utils/selective-clone.ts in Directus 11.17.4).
 * It is taken out again before anything is stored.
 */
export const KEPT = '$definition';

/** The key the sub-field editor has the default value under, as text. It is not stored: see `fromEditorRow`. */
export const DEFAULT = 'default_value';

/**
 * The key a row of the sub-field editor carries the type under which its
 * default value was stored, so that a change of the type is told from none.
 * Like `KEPT`, the form keeps it and nothing stores it.
 */
export const TYPED = '$type';

const PARSED = ['json', 'csv', 'geometry'];

/**
 * The default value which a text of the editor stands for, by the type of
 * the sub-field: a number for the number types, `true` or `false` for a
 * boolean, what the JSON says for the types which hold a list or an object,
 * and the text itself for every other type. A `bigInteger` and a `decimal`
 * keep their number as text, as the app holds a value of theirs (see
 * `TEXT_NUMBER_TYPES`): a new row then starts with what the input of the
 * sub-field would write, and a number too large for JavaScript loses no
 * digit. Text which does not read as what the type asks for is kept as text,
 * so nothing which was typed is lost. No text is no default.
 *
 * The editor shows a default as `asText` writes it.
 */
export function defaultValue(text: unknown, type: unknown): unknown {
	if (typeof text !== 'string') return text ?? undefined;

	const trimmed = text.trim();
	if (trimmed === '') return undefined;

	if (type === 'boolean') {
		if (trimmed.toLowerCase() === 'true') return true;
		if (trimmed.toLowerCase() === 'false') return false;
	}

	if (NUMBER_TYPES.includes(type as string) && Number.isFinite(Number(trimmed)))
		return TEXT_NUMBER_TYPES.includes(type as string) ? trimmed : Number(trimmed);

	if (PARSED.includes(type as string)) {
		try {
			return JSON.parse(trimmed) as unknown;
		} catch {
			return text;
		}
	}

	return text;
}

/** The field of the settings form which says that sub-fields are left out. It stores nothing. */
export const DROPPED = 'dropped';

const group = (key: string, name: string, open: boolean): FormField => ({
	field: key,
	name,
	type: 'alias',
	meta: { field: key, interface: 'group-detail', special: ['alias', 'no-data', 'group'], width: 'full', options: { start: open ? 'open' : 'closed' } },
});

/**
 * The form of one sub-field, which the stock Repeater opens in a drawer: its
 * key, type, width, default value, whether it is required, read-only or
 * hidden, a note, and the interface and the display with their options. The
 * pickers of interfaces and displays and the forms of their options are the
 * app's own, as in the settings of any field, and follow the chosen type.
 * `text` gives the texts of the interface, `t` the app's names of the field
 * types.
 */
export function subFieldForm(text: TextOf, t: Translate): FormField[] {
	return [
		{
			field: 'field',
			name: text('subfield_key'),
			type: 'string',
			meta: {
				interface: 'input',
				width: 'half',
				required: true,
				options: { dbSafe: true, font: 'monospace', placeholder: text('subfield_key_placeholder') },
				note: text('subfield_key_note'),
			},
		},
		{
			field: 'type',
			name: text('subfield_type'),
			type: 'string',
			meta: {
				interface: 'select-dropdown',
				width: 'half',
				options: { choices: TYPES.map(([value, key, name]) => ({ value, text: t(key, name) })) },
			},
			schema: { default_value: 'string' },
		},
		{
			field: 'width',
			name: text('subfield_width'),
			type: 'string',
			meta: {
				interface: 'select-dropdown',
				width: 'half',
				options: {
					choices: [
						{ value: 'half', text: text('subfield_width_half') },
						{ value: 'full', text: text('subfield_width_full') },
					],
				},
			},
			schema: { default_value: 'full' },
		},
		{
			field: DEFAULT,
			name: text('subfield_default'),
			type: 'string',
			meta: { interface: 'input', width: 'half', options: { font: 'monospace' }, note: text('subfield_default_note') },
		},
		{
			field: 'required',
			name: text('subfield_required'),
			type: 'boolean',
			meta: { interface: 'boolean', width: 'half', options: { label: text('subfield_required_label') } },
		},
		{
			field: 'readonly',
			name: text('subfield_readonly'),
			type: 'boolean',
			meta: { interface: 'boolean', width: 'half', options: { label: text('subfield_readonly_label') } },
		},
		{
			field: 'hidden',
			name: text('subfield_hidden'),
			type: 'boolean',
			meta: { interface: 'boolean', width: 'half', options: { label: text('subfield_hidden_label') } },
		},
		{
			field: 'note',
			name: text('subfield_note'),
			type: 'string',
			meta: {
				interface: 'system-input-translated-string',
				width: 'full',
				options: { placeholder: text('subfield_note_placeholder') },
			},
		},
		group('interface_group', text('subfield_interface'), true),
		{
			field: 'interface',
			name: text('subfield_interface'),
			type: 'string',
			meta: { interface: 'system-interface', width: 'half', group: 'interface_group', options: { typeField: 'type' } },
		},
		{
			field: 'options',
			name: text('subfield_interface_options'),
			type: 'json',
			meta: { interface: 'system-interface-options', width: 'full', group: 'interface_group', options: { interfaceField: 'interface' } },
		},
		group('display_group', text('subfield_display'), false),
		{
			field: 'display',
			name: text('subfield_display'),
			type: 'string',
			meta: { interface: 'system-display', width: 'half', group: 'display_group', options: { typeField: 'type' } },
		},
		{
			field: 'display_options',
			name: text('subfield_display_options'),
			type: 'json',
			meta: { interface: 'system-display-options', width: 'full', group: 'display_group', options: { displayField: 'display' } },
		},
	];
}

/**
 * What the settings say about sub-fields which are left out of the rows: one
 * line for those without a key, one for the keys which are used again. Empty
 * when every sub-field is there.
 */
export function droppedText(text: TextOf, fields: unknown): string {
	const { unnamed, repeated } = droppedFields(fields);

	return [
		...(unnamed > 0 ? [text('dropped_no_key', { count: String(unnamed) })] : []),
		...(repeated.length > 0 ? [text('dropped_repeated', { keys: repeated.map(literal).join(', ') })] : []),
	].join(' ');
}

/**
 * What the settings say about a `sort` option which names no sub-field: the
 * key was renamed or removed, and the rows can then neither be put in order
 * nor moved by hand. Empty when the option is not set or names a sub-field.
 */
export function lostSortText(text: TextOf, options: unknown): string {
	const stored = rowOf(options);
	const sort = readSort(stored['sort']);

	if (sort === null || readFields(stored['fields']).some((field) => field.field === sort)) return '';
	return text('sort_missing', { key: literal(sort) });
}

/**
 * A key as the notice prints it. The stock notice reads its text as Markdown
 * (app/src/interfaces/presentation-notice/presentation-notice.vue:20 in
 * Directus 11.17.4), and a key is whatever somebody wrote into the options.
 * Every sign of punctuation gets a backslash, which Markdown takes for the
 * sign itself, and a run of spaces or line ends becomes one space: the key is
 * shown as it is written and never as a link (not one which is merely an
 * address either), as emphasis, as markup or as a block of its own.
 */
export function literal(key: string): string {
	return key.replace(/\s+/g, ' ').replace(/[!-/:-@[-`{-~]/g, '\\$&');
}

/**
 * The settings form. `values` are the stored options: the sort dropdown lists
 * the sub-fields they define, the placeholder of the template is the template
 * a row gets without one, and where one row is open at a time, there is no
 * switch for Expand All and Collapse All, which such a field never has, and
 * all rows cannot start open. The options come two to a line, and the
 * sub-fields last, since their list grows. A notice stands above them while
 * some of them are left out, or the rows are sorted by a key which is none of
 * them.
 */
export function settingsForm(text: TextOf, t: Translate, values: unknown): FormField[] {
	const stored = rowOf(values);
	const fields = readFields(stored['fields']);
	const dropped = [droppedText(text, stored['fields']), lostSortText(text, stored)].filter(Boolean).join(' ');
	const single = readExpand(stored['expand']) === 'single';

	return [
		{
			field: 'template',
			name: text('template'),
			type: 'string',
			meta: {
				interface: 'input',
				width: 'half',
				options: { font: 'monospace', placeholder: templateHint(null, fields) },
				note: text('template_note'),
			},
		},
		{
			field: 'addLabel',
			name: text('add_label'),
			type: 'string',
			meta: {
				interface: 'system-input-translated-string',
				width: 'half',
				options: { placeholder: text('add') },
				note: text('add_label_note'),
			},
		},
		{
			field: 'sort',
			name: text('sort'),
			type: 'string',
			meta: {
				interface: 'select-dropdown',
				width: 'half',
				options: {
					choices: fields.map((field) => ({ value: field.field, text: field.name })),
					allowNone: true,
					placeholder: text('sort_manual'),
				},
				note: text('sort_note'),
			},
		},
		{
			field: 'confirmRemove',
			name: text('confirm_remove'),
			type: 'boolean',
			meta: {
				interface: 'boolean',
				width: 'half',
				options: { label: text('confirm_remove_label') },
				note: text('confirm_remove_note'),
			},
			schema: { default_value: true },
		},
		{
			field: 'expand',
			name: text('expand'),
			type: 'string',
			meta: {
				interface: 'select-dropdown',
				width: 'half',
				options: { choices: EXPANDS.map((value) => ({ value, text: text(`expand_${value}`) })) },
				note: text('expand_note'),
			},
			schema: { default_value: DEFAULT_EXPAND },
		},
		...(single
			? []
			: [
					{
						field: 'toggleAll',
						name: text('toggle_all'),
						type: 'boolean',
						meta: {
							interface: 'boolean',
							width: 'half',
							options: { label: text('toggle_all_label') },
							note: text('toggle_all_note'),
						},
						schema: { default_value: true },
					},
				]),
		{
			field: 'start',
			name: text('start'),
			type: 'string',
			meta: {
				interface: 'select-dropdown',
				width: 'half',
				options: {
					choices: STARTS.filter((value) => !single || value !== 'opened').map((value) => ({ value, text: text(`start_${value}`) })),
				},
				note: text('start_note'),
			},
			schema: { default_value: DEFAULT_START },
		},
		{
			field: 'limit',
			name: text('limit'),
			type: 'integer',
			meta: {
				interface: 'input',
				width: 'half',
				options: { min: 1, placeholder: text('limit_none') },
				note: text('limit_note'),
			},
		},
		...(dropped === ''
			? []
			: [
					{
						field: DROPPED,
						name: DROPPED,
						type: 'alias',
						meta: {
							interface: 'presentation-notice',
							special: ['alias', 'no-data'],
							width: 'full',
							options: { color: 'warning', icon: 'warning', text: dropped },
						},
					},
				]),
		{
			field: 'fields',
			name: text('fields'),
			type: 'json',
			meta: {
				interface: 'list',
				width: 'full',
				options: { fields: subFieldForm(text, t), template: '{{ field }} · {{ interface }}' },
				note: text('fields_note'),
			},
		},
	];
}

/**
 * The options form of the display: what it shows, and for the summaries a
 * template of its own and how many of them are shown, neither of which is
 * asked for while the rows are counted. The template is stored as `format`,
 * the key of the stock Formatted JSON value display (see shown.ts).
 * `inherited` are the options of the field's interface, whose template is the
 * one a summary is made with unless the display has its own.
 */
export function displayForm(text: TextOf, inherited: unknown): FormField[] {
	const field = rowOf(inherited);

	return [
		{
			field: 'show',
			name: text('display_show'),
			type: 'string',
			meta: {
				interface: 'select-dropdown',
				width: 'half',
				options: { choices: SHOWS.map((value) => ({ value, text: text(`display_show_${value}`) })) },
				note: text('display_show_note'),
			},
			schema: { default_value: DEFAULT_SHOW },
		},
		{
			field: 'format',
			name: text('display_format'),
			type: 'string',
			meta: {
				interface: 'input',
				width: 'half',
				options: { font: 'monospace', placeholder: templateHint(field['template'], readFields(field['fields'])) },
				note: text('display_format_note'),
				conditions: [{ rule: { show: { _eq: 'count' } }, hidden: true }],
			},
		},
		{
			field: 'limit',
			name: text('display_limit'),
			type: 'integer',
			meta: {
				interface: 'input',
				width: 'half',
				options: { min: 1 },
				note: text('display_limit_note'),
				conditions: [{ rule: { show: { _eq: 'count' } }, hidden: true }],
			},
			schema: { default_value: DEFAULT_DISPLAY_LIMIT },
		},
	];
}

/** The `schema` of a definition, or nothing where it has none. */
const schemaOf = (definition: Row): Row => rowOf(definition['schema']);

/**
 * One definition as a row of the sub-field editor: its `meta`, with the key
 * and the type the definition itself has, and its default value as text. Its
 * other keys are carried along, but a `name` only when it is not the key,
 * which is what the settings write.
 */
function toEditorRow(definition: Row): Row {
	const { field, type, meta, name, ...rest } = definition;
	const inner = rowOf(meta);
	const kept = { ...(typeof name === 'string' && name !== '' && name !== field ? { name } : {}), ...rest };
	const text = asText(schemaOf(definition)['default_value']);

	return {
		...inner,
		field: field ?? inner['field'],
		type: type ?? inner['type'],
		...(text !== '' ? { [DEFAULT]: text, [TYPED]: type ?? inner['type'] } : {}),
		...(Object.keys(kept).length > 0 ? { [KEPT]: kept } : {}),
	};
}

/**
 * One row of the sub-field editor as a definition, in the stock Repeater's
 * shape. The editor has no input for a name, so the name is the key, unless
 * one was written by hand.
 */
function fromEditorRow(row: Row): Row {
	const { [KEPT]: carried, [DEFAULT]: text, [TYPED]: typed, ...meta } = row;
	const { name, ...rest } = rowOf(carried);
	const own = typeof meta['name'] === 'string' && meta['name'] !== '' ? meta['name'] : meta['field'];

	// The default value: the one which was stored while its text and the type
	// of the sub-field are as they were shown, so that a value of another shape
	// than its type asks for stays what it is; else what the text stands for
	// under the type the sub-field has now. Without one, no key is stored, and
	// no `schema` which would be empty.
	const { default_value: before, ...schema } = schemaOf(rest);
	const untouched = asText(before) === asText(text) && (typed === undefined || typed === meta['type']);
	const value = untouched ? before : defaultValue(text, meta['type']);
	const stored = { ...schema, ...(value === undefined || value === null ? {} : { default_value: value }) };
	const { schema: _, ...others } = rest;

	return { field: meta['field'], name: name ?? own, type: meta['type'], meta, ...others, ...(Object.keys(stored).length > 0 ? { schema: stored } : {}) };
}

/** The stored options as the values of the settings form. Options the form does not know are left out, and come back in `fromSettings`. */
export function toSettings(options: unknown): Row {
	const stored = rowOf(options);
	const fields = Array.isArray(stored['fields']) ? stored['fields'].filter(isRow) : null;

	return {
		template: stored['template'] ?? null,
		addLabel: stored['addLabel'] ?? null,
		sort: stored['sort'] ?? null,
		limit: stored['limit'] ?? null,
		fields: fields && fields.length > 0 ? fields.map(toEditorRow) : null,
		...(typeof stored['confirmRemove'] === 'boolean' ? { confirmRemove: stored['confirmRemove'] } : {}),
		...(oneOf(EXPANDS, stored['expand']) ? { expand: stored['expand'] } : {}),
		...(typeof stored['toggleAll'] === 'boolean' ? { toggleAll: stored['toggleAll'] } : {}),
		// The start is shown as it counts: where one row is open at a time, `opened` is `first`.
		...(oneOf(STARTS, stored['start']) ? { start: readStart(stored['start'], readExpand(stored['expand'])) } : {}),
	};
}

/**
 * The options to store after the settings form reported `edited`. The form
 * reports all of its values, or only some of its keys (see `mergeEdit` in
 * fields.ts), so only what differs from what it was given is taken. An option
 * which was not touched is stored as it was, or not at all, and so is every
 * option the form does not know.
 */
export function fromSettings(options: unknown, edited: unknown): Row {
	const stored = rowOf(options);
	const next = { ...stored };
	const given = toSettings(stored);

	for (const [key, value] of Object.entries(rowOf(edited))) {
		if (key === DROPPED || sameValue(value ?? null, given[key] ?? null)) continue;
		next[key] = key === 'fields' ? (Array.isArray(value) ? value.filter(isRow) : []).map(fromEditorRow) : value;
	}

	return next;
}
