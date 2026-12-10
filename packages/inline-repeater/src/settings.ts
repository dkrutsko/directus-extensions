// The settings of the interface in Data Model, without Vue, DOM or Directus:
// the fields of the settings form, and the way between what that form edits
// and what is stored. The unit tests run this file in Node.
//
// What is stored is the stock Repeater's: `template`, `addLabel`, `sort`,
// `limit` and `fields`, where `fields` holds one definition per sub-field as
// `{ field, name, type, meta }`. The sub-fields are edited with the stock
// Repeater itself, whose rows are flat (`field`, `type`, `width`, `required`,
// `note`, `interface`, `options`, `display`, `display_options`): what one row
// of that editor holds is the `meta` of a definition.
import { readFields } from './fields';
import { isRow, sameValue, type Row } from './rows';

export type Translate = (key: string, fallback: string) => string;

/** A field of a form, as the app's form takes it. */
export type FormField = { field: string; name: string; type: string; meta: Row; schema?: Row };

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
 * (app/src/components/v-form/v-form.vue:348-353 and utils/selective-clone.ts
 * in Directus 11.17.4). It is taken out again before anything is stored.
 */
export const KEPT = '$definition';

const group = (key: string, name: string, open: boolean): FormField => ({
	field: key,
	name,
	type: 'alias',
	meta: { field: key, interface: 'group-detail', special: ['alias', 'no-data', 'group'], width: 'full', options: { start: open ? 'open' : 'closed' } },
});

/**
 * The form of one sub-field, which the stock Repeater opens in a drawer: its
 * key, type, width, whether it is required, a note, and the interface and the
 * display with their options. The pickers of interfaces and displays and the
 * forms of their options are the app's own, as in the settings of any field,
 * and follow the chosen type.
 */
export function subFieldForm(t: Translate): FormField[] {
	return [
		{
			field: 'field',
			name: t('key', 'Key'),
			type: 'string',
			meta: {
				interface: 'input',
				width: 'half',
				required: true,
				options: { dbSafe: true, font: 'monospace', placeholder: t('field_name_placeholder', 'Enter field name...') },
				note: 'What a row stores the value under.',
			},
		},
		{
			field: 'type',
			name: t('type', 'Type'),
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
			name: t('field_width', 'Field Width'),
			type: 'string',
			meta: {
				interface: 'select-dropdown',
				width: 'half',
				options: {
					choices: [
						{ value: 'half', text: t('half_width', 'Half Width') },
						{ value: 'full', text: t('full_width', 'Full Width') },
					],
				},
			},
			schema: { default_value: 'full' },
		},
		{
			field: 'required',
			name: t('required', 'Required'),
			type: 'boolean',
			meta: { interface: 'boolean', width: 'half', options: { label: t('requires_value', 'Requires value') } },
		},
		{
			field: 'note',
			name: t('note', 'Note'),
			type: 'string',
			meta: {
				interface: 'system-input-translated-string',
				width: 'full',
				options: { placeholder: t('interfaces.list.field_note_placeholder', 'Enter field note...') },
			},
		},
		group('interface_group', t('interface_label', 'Interface'), true),
		{
			field: 'interface',
			name: t('interface_label', 'Interface'),
			type: 'string',
			meta: { interface: 'system-interface', width: 'half', group: 'interface_group', options: { typeField: 'type' } },
		},
		{
			field: 'options',
			name: t('interface_options', 'Interface Options'),
			type: 'json',
			meta: { interface: 'system-interface-options', width: 'full', group: 'interface_group', options: { interfaceField: 'interface' } },
		},
		group('display_group', t('display_label', 'Display'), false),
		{
			field: 'display',
			name: t('display_label', 'Display'),
			type: 'string',
			meta: { interface: 'system-display', width: 'half', group: 'display_group', options: { typeField: 'type' } },
		},
		{
			field: 'display_options',
			name: t('display_options', 'Display Options'),
			type: 'json',
			meta: { interface: 'system-display-options', width: 'full', group: 'display_group', options: { displayField: 'display' } },
		},
	];
}

/**
 * The settings form. `values` are the stored options: the sort dropdown lists
 * the sub-fields they define, and the placeholder of the template is the
 * template a row gets without one.
 */
export function settingsForm(t: Translate, values: unknown): FormField[] {
	const fields = readFields(isRow(values) ? values['fields'] : null);

	return [
		{
			field: 'template',
			name: t('template', 'Template'),
			type: 'string',
			meta: {
				interface: 'input',
				width: 'half',
				options: { font: 'monospace', placeholder: `{{${fields[0]?.field ?? 'key'}}}` },
				note: 'The summary of a row. A sub-field key in double braces stands for its value.',
			},
		},
		{
			field: 'addLabel',
			name: t('interfaces.list.add_label', '"Create New" Label'),
			type: 'string',
			meta: {
				interface: 'system-input-translated-string',
				width: 'half',
				options: { placeholder: t('create_new', 'Create New') },
				note: 'The text of the button which adds a row.',
			},
		},
		{
			field: 'sort',
			name: t('interfaces.list.sort', 'Sort'),
			type: 'string',
			meta: {
				interface: 'select-dropdown',
				width: 'half',
				options: {
					choices: fields.map((field) => ({ value: field.field, text: field.name })),
					allowNone: true,
					placeholder: t('interfaces.list.sort_placeholder', 'Manual'),
				},
				note: 'Keeps the rows in ascending order of one sub-field. Rows cannot be moved by hand then.',
			},
		},
		{
			field: 'limit',
			name: t('limit', 'Limit'),
			type: 'integer',
			meta: {
				interface: 'input',
				width: 'half',
				options: { min: 1, placeholder: 'No limit' },
				note: 'The number of rows at which no more can be added.',
			},
		},
		{
			field: 'fields',
			name: t('interfaces.list.edit_fields', 'Edit Fields'),
			type: 'json',
			meta: {
				interface: 'list',
				width: 'full',
				options: { fields: subFieldForm(t), template: '{{ field }} · {{ interface }}' },
				note: 'The sub-fields of a row. Interfaces which need a relation are not offered.',
			},
		},
		{
			field: 'confirmRemove',
			name: 'Confirm Removal',
			type: 'boolean',
			meta: { interface: 'boolean', width: 'full', options: { label: 'Ask before a row is removed' } },
			schema: { default_value: true },
		},
	];
}

/**
 * One definition as a row of the sub-field editor: its `meta`, with the key
 * and the type the definition itself has. Its other keys are carried along,
 * but a `name` only when it is not the key, which is what the settings write.
 */
function toEditorRow(definition: Row): Row {
	const { field, type, meta, name, ...rest } = definition;
	const inner = isRow(meta) ? meta : {};
	const kept = { ...(typeof name === 'string' && name !== '' && name !== field ? { name } : {}), ...rest };

	return {
		...inner,
		field: field ?? inner['field'],
		type: type ?? inner['type'],
		...(Object.keys(kept).length > 0 ? { [KEPT]: kept } : {}),
	};
}

/**
 * One row of the sub-field editor as a definition, in the stock Repeater's
 * shape. The editor has no input for a name, so the name is the key, unless
 * one was written by hand.
 */
function fromEditorRow(row: Row): Row {
	const { [KEPT]: carried, ...meta } = row;
	const { name, ...rest } = isRow(carried) ? carried : {};
	const own = typeof meta['name'] === 'string' && meta['name'] !== '' ? meta['name'] : meta['field'];

	return { field: meta['field'], name: name ?? own, type: meta['type'], meta, ...rest };
}

/** The stored options as the values of the settings form. Options the form does not know are left out, and come back in `fromSettings`. */
export function toSettings(options: unknown): Row {
	const stored = isRow(options) ? options : {};
	const fields = Array.isArray(stored['fields']) ? stored['fields'].filter(isRow) : null;

	return {
		template: stored['template'] ?? null,
		addLabel: stored['addLabel'] ?? null,
		sort: stored['sort'] ?? null,
		limit: stored['limit'] ?? null,
		fields: fields && fields.length > 0 ? fields.map(toEditorRow) : null,
		...(typeof stored['confirmRemove'] === 'boolean' ? { confirmRemove: stored['confirmRemove'] } : {}),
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
	const stored = isRow(options) ? options : {};
	const next = { ...stored };
	const given = toSettings(stored);

	for (const [key, value] of Object.entries(isRow(edited) ? edited : {})) {
		if (sameValue(value ?? null, given[key] ?? null)) continue;
		next[key] = key === 'fields' ? (Array.isArray(value) ? value.filter(isRow) : []).map(fromEditorRow) : value;
	}

	return next;
}
