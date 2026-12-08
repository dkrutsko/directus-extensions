// The form of the interface's options: its fields, and how the stored options go into the forms and come out of them.
// Plain data, so the unit tests run this file in Node. `options.vue` hands the fields to stock `v-form`s.
//
// Why the options are a component and not just a list of fields (all paths are of the Directus 11.17.4 source):
//
// 1. Collections is a tree: a collection, the fields of it which list items, the fields of those. What can be chosen at
//    a place depends on the place above it, which no stock options interface knows.
// 2. A row of Edit Fields is stored in the shape of a Directus field, `{ field, name, type, meta }`, which is how the
//    stock Repeater stores the rows of its own Edit Fields, so a definition can go from one to the other. The Repeater
//    makes that shape in its options component (app/src/interfaces/list/options.vue:22-41); a `list` in a plain array
//    of options would store its rows flat.
// 3. Prefix offers the extra fields to click together, which needs them as they are right now. Options which are a
//    function do not get them where the interface is a field of a Repeater: the dialog of that field calls the
//    function with a stand-in (app/src/interfaces/_system/system-interface-options/system-interface-options.vue:47-75).
//    A component gets the current options there as everywhere else (the same file, 107-113).

import { prefixTree } from './labels';
import { PAGE_SIZE } from './options';

/** A field of a form, as far as `v-form` reads it. */
export interface FormField {
	field: string;
	name?: string;
	type: string;
	meta: Record<string, unknown>;
	schema?: { default_value: unknown };
}

export interface Choice {
	text: string;
	value: string;
}

/**
 * What a place under another is, as one value of its form: the field, and the collection of the items it lists there.
 * A Many to Any field and a Builder (JSON) field list several collections and are a choice for each, so the key of the
 * field alone would not say which is meant. A row stores the two apart, as `field` and `collection`.
 */
export const listId = (list: { field: string; collection: string }): string => JSON.stringify([list.field, list.collection]);

/** A stored row of Collections: a place, with the places under it in `children`. */
export type Row = Record<string, unknown>;

/** The keys of the options. They are stored in the schema of every project which uses the interface: never rename one. */
export const OPTION_KEYS = [
	'collections',
	'maxItems',
	'limit',
	'viewLimit',
	'allowDuplicates',
	'enableSelect',
	'enableSort',
	'enableCreate',
	'enableLink',
	'prefix',
	'addLabel',
] as const;

/**
 * The keys of a place which its form edits. `children` is edited by the tree, and stays through the form. A collection
 * has `collection` alone; a place under another has `field`, and the `collection` of the items which that field lists.
 */
export const PLACE_KEYS = ['collection', 'field', 'selectable', 'template', 'filter', 'fields'] as const;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** What the add button says when Add Button Label is empty. */
export const ADD_LABEL = 'Add item';

function toggle(field: string, name: string, fallback: boolean, note?: string): FormField {
	return { field, name, type: 'boolean', meta: { field, interface: 'boolean', width: 'half', note: note ?? null }, schema: { default_value: fallback } };
}

/** The types an extra field can have: those of a value which fits into JSON. */
const TYPES = [
	{ text: 'String', value: 'string' },
	{ text: 'Text', value: 'text' },
	{ text: 'Boolean', value: 'boolean' },
	{ text: 'Integer', value: 'integer' },
	{ text: 'Float', value: 'float' },
	{ text: 'Decimal', value: 'decimal' },
	{ text: 'Date', value: 'date' },
	{ text: 'Time', value: 'time' },
	{ text: 'Datetime', value: 'dateTime' },
	{ text: 'Timestamp', value: 'timestamp' },
	{ text: 'UUID', value: 'uuid' },
	{ text: 'JSON', value: 'json' },
	{ text: 'CSV', value: 'csv' },
];

/**
 * The rows of Edit Fields, edited as the `meta` of a field, like the rows of the stock Repeater. The names are plain
 * text: the Repeater makes a title of the name of each of its fields (app/src/interfaces/list/list.vue:94-100), which
 * would spell out a `$t:` key.
 */
function fieldRows(): FormField[] {
	return [
		{
			field: 'field',
			name: 'Key',
			type: 'string',
			meta: { interface: 'input', width: 'half', required: true, options: { dbSafe: true, font: 'monospace', placeholder: 'role' } },
		},
		{
			field: 'name',
			name: 'Name',
			type: 'string',
			meta: { interface: 'input', width: 'half', options: { placeholder: 'Made of the key' } },
		},
		{
			field: 'type',
			name: 'Type',
			type: 'string',
			meta: { interface: 'select-dropdown', width: 'half', required: true, options: { choices: TYPES } },
		},
		{
			field: 'width',
			name: 'Width',
			type: 'string',
			meta: {
				interface: 'select-dropdown',
				width: 'half',
				options: {
					choices: [
						{ text: 'Half', value: 'half' },
						{ text: 'Full', value: 'full' },
					],
				},
			},
			schema: { default_value: 'full' },
		},
		{
			field: 'required',
			name: 'Required',
			type: 'boolean',
			meta: { interface: 'boolean', width: 'half', options: { label: 'A value is required' } },
			schema: { default_value: false },
		},
		{
			field: 'note',
			name: 'Note',
			type: 'string',
			meta: { interface: 'input', width: 'half' },
		},
		{
			field: 'interface',
			name: 'Interface',
			type: 'string',
			meta: { interface: 'system-interface', width: 'full', options: { typeField: 'type' } },
		},
		{
			field: 'options',
			name: 'Interface Options',
			type: 'json',
			meta: { interface: 'system-interface-options', width: 'full', options: { interfaceField: 'interface' } },
		},
	];
}

/**
 * The fields of the options under Collections, which `options.vue` draws itself. They are a plain list, like the
 * options of a stock interface. A note is one short line, and the two fields of a row both have one or neither: a note
 * under one field alone leaves a gap under the other.
 *
 * `extraFields` are the extra fields of every place as they are right now, which Prefix offers.
 */
export function optionFields(extraFields: readonly { field: string; name: string; type: string }[] = []): FormField[] {
	return [
		{
			field: 'maxItems',
			name: 'Maximum Items',
			type: 'integer',
			meta: { field: 'maxItems', interface: 'input', width: 'half', options: { min: 1, placeholder: 'No limit' }, note: '1 works like a Many to One.' },
		},
		{
			field: 'viewLimit',
			name: 'Items Shown When Read-only',
			type: 'integer',
			meta: { field: 'viewLimit', interface: 'input', width: 'half', options: { min: -1 }, note: 'No pagination then. -1 lists all.' },
			schema: { default_value: -1 },
		},
		{
			field: 'limit',
			name: '$t:per_page',
			type: 'integer',
			meta: { field: 'limit', interface: 'input', width: 'half', options: { min: 1 } },
			schema: { default_value: PAGE_SIZE },
		},
		toggle('allowDuplicates', '$t:allow_duplicates', false),
		toggle('enableSelect', '$t:selecting_items', true),
		toggle('enableSort', 'Sort', true),
		toggle('enableCreate', '$t:creating_items', false, 'Saved at once, not with this item.'),
		toggle('enableLink', '$t:item_link', false, 'A link to the page of each item.'),
		{
			field: 'prefix',
			name: '$t:prefix',
			type: 'string',
			meta: {
				field: 'prefix',
				interface: 'system-display-template',
				width: 'half',
				options: { fields: prefixTree(extraFields), placeholder: '{{ fields.role }}:' },
				note: 'Before each item, from its extra fields.',
			},
		},
		{
			field: 'addLabel',
			name: 'Add Button Label',
			type: 'string',
			meta: { field: 'addLabel', interface: 'input', width: 'half', options: { placeholder: ADD_LABEL }, note: 'What the button to add says.' },
		},
	];
}

/**
 * The form of one place. A collection is chosen among `choices`, the collections which are not a place yet; a place
 * under another among the fields of the place above which list items and are not a place there yet, a Many to Any and
 * a Builder (JSON) field once for each collection they list, by its `listId`. With places under
 * it, what a place is cannot be changed: they are fields of what it is now. Until it is chosen there is nothing a
 * template or a filter could be of, so they are not shown.
 *
 * `collection` is the collection of the items which are picked at the place: the stock template and filter inputs are
 * told it by name.
 */
export function placeFields(kind: 'collection' | 'field', choices: readonly Choice[], collection: string | null, locked: boolean): FormField[] {
	const hidden = collection === null;

	return [
		{
			field: kind,
			name: kind === 'collection' ? 'Collection' : 'Field',
			type: 'string',
			meta: {
				interface: 'select-dropdown',
				width: 'half',
				required: true,
				readonly: locked,
				options: { choices: [...choices], placeholder: kind === 'collection' ? 'Choose a collection' : 'Choose a field which lists items' },
				note: locked
					? 'Remove the fields under it to change it.'
					: kind === 'collection'
						? 'A collection is listed once.'
						: 'A field of the place above, and the items it lists.',
			},
		},
		{
			field: 'selectable',
			name: 'Selectable',
			type: 'boolean',
			meta: { interface: 'boolean', width: 'half', options: { label: 'Items can be picked here' }, note: 'Off: only a step to what is under it.' },
			schema: { default_value: true },
		},
		{
			field: 'template',
			name: 'Display Template',
			type: 'string',
			meta: {
				interface: 'system-display-template',
				width: 'full',
				hidden,
				options: { collectionName: collection ?? undefined },
				note: 'The label of an item. Empty uses the display template of its collection, then the primary key.',
			},
		},
		{
			field: 'filter',
			name: 'Filter',
			type: 'json',
			meta: {
				interface: 'system-filter',
				width: 'full',
				hidden,
				options: { collectionName: collection ?? undefined },
				note: 'Limits the items which can be picked here. `{{ field }}` is the value of that field in the form the interface is in.',
			},
		},
		{
			field: 'fields',
			name: 'Edit Fields',
			type: 'json',
			meta: {
				interface: 'list',
				width: 'full',
				hidden,
				options: { fields: fieldRows(), template: '{{ field }}', addLabel: 'Add Field' },
				note: 'Extra fields of each entry picked here, kept in the value beside the link, such as a role.',
			},
		},
	];
}

/** The options under Collections as their form holds them. */
export function toForm(stored: unknown): Record<string, unknown> {
	const value = isObject(stored) ? stored : {};
	const form: Record<string, unknown> = {};

	for (const key of OPTION_KEYS) {
		if (key !== 'collections' && value[key] !== undefined) form[key] = value[key];
	}

	return form;
}

/**
 * The options to store, from what the form under Collections holds. Only the keys of the options go out, and an
 * option the form let go of is gone. Collections is not the form's, and stays, as do stored keys which are no option
 * of this version.
 */
export function fromForm(form: Record<string, unknown>, stored: unknown): Record<string, unknown> {
	const next: Record<string, unknown> = isObject(stored) ? { ...stored } : {};

	for (const key of OPTION_KEYS) {
		if (key === 'collections') continue;
		if (form[key] === undefined || form[key] === null) delete next[key];
		else next[key] = form[key];
	}

	return next;
}

/** A place as its form holds it: each row of Edit Fields as its `meta`, which is what its drawer edits. */
export function placeToForm(row: Row): Record<string, unknown> {
	const form: Record<string, unknown> = {};

	for (const key of PLACE_KEYS) {
		if (row[key] !== undefined) form[key] = row[key];
	}

	if (Array.isArray(row['fields'])) {
		form['fields'] = row['fields'].filter(isObject).map((field) => {
			const meta: Record<string, unknown> = isObject(field['meta']) ? { ...field['meta'] } : {};

			if (meta['field'] === undefined && field['field'] !== undefined) meta['field'] = field['field'];
			if (meta['type'] === undefined && field['type'] !== undefined) meta['type'] = field['type'];
			if (meta['name'] === undefined && typeof field['name'] === 'string' && field['name'] !== field['field']) meta['name'] = field['name'];

			return meta;
		});
	}

	return form;
}

/**
 * A place to store, from what its form holds. A key the form holds nothing for is left out. A row of Edit Fields is
 * stored as `{ field, name, type, meta }`, with the key standing in for a name which was not given, exactly as the
 * stock Repeater stores a row (app/src/interfaces/list/options.vue:27-32). The places under it stay, and so does
 * every key of the row which this version does not know.
 */
export function placeFromForm(form: Record<string, unknown>, row: Row): Row {
	const next: Row = { ...row };

	for (const key of PLACE_KEYS) {
		const value = form[key];
		const empty = value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);

		if (empty) delete next[key];
		else next[key] = value;
	}

	if (Array.isArray(next['fields'])) {
		next['fields'] = next['fields'].filter(isObject).map((meta) => ({
			field: meta['field'],
			name: typeof meta['name'] === 'string' && meta['name'] !== '' ? meta['name'] : meta['field'],
			type: meta['type'],
			meta,
		}));
	}

	return next;
}

// ---------------------------------------------------------------------------------------------------------------------
// The tree of Collections, as stored. A place is named by where it is: the index of its collection, then the index of
// each place on the way down.

export type Where = readonly number[];

/** The rows of Collections as stored. A collection which is only its name is a row of that name. */
export function rowsOf(stored: unknown): Row[] {
	const list = isObject(stored) ? stored['collections'] : stored;
	if (!Array.isArray(list)) return [];

	return list.flatMap((row): Row[] => (typeof row === 'string' && row !== '' ? [{ collection: row }] : isObject(row) ? [row] : []));
}

/** The rows under a row. */
export const childrenOf = (row: Row): Row[] => (Array.isArray(row['children']) ? row['children'].filter(isObject) : []);

/** The row at a place, or `null` where there is none. */
export function rowAt(rows: readonly Row[], where: Where): Row | null {
	const [index, ...rest] = where;
	const row = index === undefined ? undefined : rows[index];

	if (!row) return null;
	return rest.length === 0 ? row : rowAt(childrenOf(row), rest);
}

/** The rows with the list of rows which holds a place changed: `change` gets that list and the index of the place in it. */
function within(rows: readonly Row[], where: Where, change: (siblings: Row[], index: number) => Row[]): Row[] {
	const [index, ...rest] = where;
	if (index === undefined) return [...rows];
	if (rest.length === 0) return change([...rows], index);

	return rows.map((row, at) => {
		if (at !== index) return row;

		// A place with nothing under it has no list of what is under it.
		const { children: _, ...own } = row;
		const children = within(childrenOf(row), rest, change);

		return children.length > 0 ? { ...own, children } : own;
	});
}

/** The rows with the one at a place replaced. */
export function setRow(rows: readonly Row[], where: Where, row: Row): Row[] {
	return within(rows, where, (siblings, index) => siblings.map((sibling, at) => (at === index ? row : sibling)));
}

/** The rows with one more at the end of those under a place, or at the end of the collections for no place. */
export function addRow(rows: readonly Row[], under: Where, row: Row): Row[] {
	if (under.length === 0) return [...rows, row];

	const parent = rowAt(rows, under);
	return parent === null ? [...rows] : setRow(rows, under, { ...parent, children: [...childrenOf(parent), row] });
}

/** The rows without the one at a place, and without everything under it. */
export function removeRow(rows: readonly Row[], where: Where): Row[] {
	return within(rows, where, (siblings, index) => siblings.filter((_, at) => at !== index));
}

/**
 * The rows with the one at a place moved to the place `to` among the rows beside it, with everything under it. The
 * rows between the two close the gap. A place which is not among them changes nothing.
 */
export function moveRow(rows: readonly Row[], where: Where, to: number): Row[] {
	return within(rows, where, (siblings, index) => {
		if (!Number.isInteger(to) || to < 0 || to >= siblings.length || to === index || index >= siblings.length) return siblings;

		const [moved] = siblings.splice(index, 1);
		siblings.splice(to, 0, moved!);
		return siblings;
	});
}
