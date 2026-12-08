// The form of the interface's options: its fields, and how the stored options go into the form and come out of it.
// Plain data, so the unit tests run this file in Node. `options.vue` hands the fields to a stock `v-form`.
//
// Why the options are a component and not just this list of fields (all paths are of the Directus 11.17.4 source):
//
// 1. A row of Edit Fields is stored in the shape of a Directus field, `{ field, name, type, meta }`, which is how the
//    stock Repeater stores the rows of its own Edit Fields, so a definition can go from one to the other. The Repeater
//    makes that shape in its options component (app/src/interfaces/list/options.vue:22-41); a `list` in a plain array
//    of options would store its rows flat.
// 2. Prefix offers the extra fields to click together, which needs the rows of Edit Fields as they are right now. Options
//    which are a function do not get them where the interface is a field of a Repeater: the dialog of that field calls
//    the function with a stand-in (app/src/interfaces/_system/system-interface-options/system-interface-options.vue:47-75).
//    A component gets the current options there as everywhere else (the same file, 107-113).

import { prefixTree } from './labels';
import { PAGE_SIZE, readFields } from './options';

/** A field of the options form, as far as `v-form` reads it. */
export interface FormField {
	field: string;
	name?: string;
	type: string;
	meta: Record<string, unknown>;
	schema?: { default_value: unknown };
}

/** What `collectionName` returns for a collection: what the form calls it. */
export type CollectionName = (collection: string) => string;

/** The keys of the options. They are stored in the schema of every project which uses the interface: never rename one. */
export const OPTION_KEYS = [
	'collections',
	'collectionSettings',
	'maxItems',
	'enableSelect',
	'enableCreate',
	'enableLink',
	'enableSort',
	'allowDuplicates',
	'limit',
	'viewLimit',
	'prefix',
	'addLabel',
	'fields',
] as const;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** What the add button says when Add Button Label is empty. */
export const ADD_LABEL = 'Add item';

/** A collapsible section, the stock `group-detail`. Its fields name it in `group`. */
function section(field: string, name: string, icon: string, open: boolean): FormField {
	return {
		field,
		name,
		type: 'alias',
		meta: {
			field,
			interface: 'group-detail',
			special: ['alias', 'no-data', 'group'],
			width: 'full',
			options: { start: open ? 'open' : 'closed', headerIcon: icon },
		},
	};
}

function toggle(field: string, name: string, group: string, fallback: boolean, note?: string): FormField {
	return {
		field,
		name,
		type: 'boolean',
		meta: { field, interface: 'boolean', width: 'half', group, note: note ?? null },
		schema: { default_value: fallback },
	};
}

/** The types a field of Edit Fields can have: those of a value which fits into JSON. */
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
 * The rows of Collection Settings. A row is opened in the drawer of the stock Repeater, whose form hands its values to
 * the fields inside, so `collectionField` finds the collection of the same row
 * (app/src/components/v-form/v-form.vue:172, app/src/interfaces/_system/system-display-template/system-display-template.vue:31-46).
 *
 * The names are plain text: the Repeater makes a title of the name of each of its fields
 * (app/src/interfaces/list/list.vue:94-100), which would spell out a `$t:` key.
 */
function settingsRows(collections: readonly string[], collectionName: CollectionName): FormField[] {
	return [
		{
			field: 'collection',
			name: 'Collection',
			type: 'string',
			meta: {
				interface: 'select-dropdown',
				width: 'half',
				required: true,
				// The stock collection picker cannot be limited to a list, so the choices are the collections of the field.
				options: { choices: collections.map((collection) => ({ text: collectionName(collection), value: collection })) },
				note: 'One of the Collections of this field.',
			},
		},
		{
			field: 'direct',
			name: 'Direct Selection',
			type: 'boolean',
			meta: { interface: 'boolean', width: 'half', options: { label: 'Items can be picked directly' }, note: 'Off leaves picking through another item.' },
			schema: { default_value: true },
		},
		{
			field: 'template',
			name: 'Display Template',
			type: 'string',
			meta: {
				interface: 'system-display-template',
				width: 'full',
				options: { collectionField: 'collection' },
				note: 'The label of an item. Empty uses the display template of the collection, then the primary key.',
			},
		},
		{
			field: 'filter',
			name: 'Filter',
			type: 'json',
			meta: {
				interface: 'system-filter',
				width: 'full',
				options: { collectionField: 'collection' },
				note: 'Limits the items which can be picked. `{{ field }}` is the value of that field in the form the interface is in.',
			},
		},
		{
			field: 'through',
			name: 'Pick Through',
			type: 'string',
			meta: {
				interface: 'system-collection',
				width: 'half',
				options: { includeSystem: true, includeSingleton: false, allowNone: true },
				note: 'An item of this collection is picked first, then items which belong to it.',
			},
		},
		{
			field: 'throughField',
			name: 'Through Field',
			type: 'string',
			meta: {
				interface: 'system-field',
				width: 'half',
				// A relational field which lists items is an alias; every other field is greyed out.
				options: { collectionField: 'through', typeAllowList: ['alias'], allowNone: true },
				note: 'A One to Many, Many to Many or Many to Any field of the through collection which lists the items.',
			},
		},
		{
			field: 'throughFilter',
			name: 'Through Filter',
			type: 'json',
			meta: {
				interface: 'system-filter',
				width: 'full',
				options: { collectionField: 'collection' },
				note: 'For what no field lists: a filter on the collection in which `{{ $THROUGH }}` is the key of the item picked through. With a Through Field too, both apply.',
			},
		},
	];
}

/** The rows of Edit Fields, edited as the `meta` of a field, like the rows of the stock Repeater. */
function fieldRows(): FormField[] {
	return [
		{
			field: 'field',
			name: 'Key',
			type: 'string',
			meta: {
				interface: 'input',
				width: 'half',
				required: true,
				options: { dbSafe: true, font: 'monospace', placeholder: 'role' },
				note: 'The key of the value in `fields` of an entry.',
			},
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
 * The fields of the options form, for the options as they are right now: the collections which Collection Settings
 * offers and the fields which Prefix offers both come from them.
 */
export function optionFields(stored: unknown, collectionName: CollectionName = (collection) => collection): FormField[] {
	const value = isObject(stored) ? stored : {};
	const collections = Array.isArray(value['collections']) ? value['collections'].filter((entry): entry is string => typeof entry === 'string') : [];

	return [
		section('group_collections', 'Collections', 'link', true),
		{
			field: 'collections',
			name: 'Collections',
			type: 'json',
			meta: {
				field: 'collections',
				interface: 'system-collections',
				width: 'full',
				required: true,
				group: 'group_collections',
				options: { includeSystem: true, includeSingleton: false },
				note: 'The collections an entry can link to. Their order is the order of the menu to add entries.',
			},
		},
		{
			field: 'collectionSettings',
			name: 'Collection Settings',
			type: 'json',
			meta: {
				field: 'collectionSettings',
				interface: 'list',
				width: 'full',
				group: 'group_collections',
				options: { fields: settingsRows(collections, collectionName), template: '{{ collection }}', addLabel: 'Add Settings' },
				note: 'One row for each collection which needs more than the defaults: a template, a filter, or picking through another collection.',
			},
		},

		section('group_items', 'Items', 'checklist', false),
		{
			field: 'maxItems',
			name: 'Maximum Items',
			type: 'integer',
			meta: {
				field: 'maxItems',
				interface: 'input',
				width: 'half',
				group: 'group_items',
				options: { min: 1, placeholder: 'No limit' },
				note: 'With 1 the field looks and works like a Many to One.',
			},
		},
		toggle('allowDuplicates', '$t:allow_duplicates', 'group_items', false),
		toggle('enableSelect', '$t:selecting_items', 'group_items', true),
		toggle(
			'enableCreate',
			'$t:creating_items',
			'group_items',
			false,
			'An item made or changed from this field is saved at once, not with the item the field is on.',
		),
		toggle('enableSort', 'Sort', 'group_items', true, 'Entries can be dragged into another order.'),
		toggle('enableLink', '$t:item_link', 'group_items', false, 'Each entry gets a link to the page of its item.'),

		section('group_display', 'Display', 'visibility', false),
		{
			field: 'limit',
			name: '$t:per_page',
			type: 'integer',
			meta: { field: 'limit', interface: 'input', width: 'half', group: 'group_display', options: { min: 1 } },
			schema: { default_value: PAGE_SIZE },
		},
		{
			field: 'viewLimit',
			name: 'Items Shown When Read-only',
			type: 'integer',
			meta: {
				field: 'viewLimit',
				interface: 'input',
				width: 'half',
				group: 'group_display',
				options: { min: -1 },
				note: 'A read-only field has no pagination. -1 lists all.',
			},
			schema: { default_value: -1 },
		},
		{
			field: 'prefix',
			name: '$t:prefix',
			type: 'string',
			meta: {
				field: 'prefix',
				interface: 'system-display-template',
				width: 'full',
				group: 'group_display',
				options: { fields: prefixTree(readFields(value['fields'])), placeholder: '{{ fields.role }}:' },
				note: 'Shown before each item, made of the entry itself: `{{ fields.role }}` is the value of the extra field `role`.',
			},
		},
		{
			field: 'addLabel',
			name: 'Add Button Label',
			type: 'string',
			meta: { field: 'addLabel', interface: 'input', width: 'full', group: 'group_display', options: { placeholder: ADD_LABEL } },
		},

		section('group_fields', 'Extra Fields', 'edit_note', false),
		{
			field: 'fields',
			name: 'Edit Fields',
			type: 'json',
			meta: {
				field: 'fields',
				interface: 'list',
				width: 'full',
				group: 'group_fields',
				options: { fields: fieldRows(), template: '{{ field }}', addLabel: 'Add Field' },
				note: 'Fields of each entry, kept in the value beside the link, such as a role.',
			},
		},
	];
}

/** The stored options as the form holds them: each row of Edit Fields as its `meta`, which is what its drawer edits. */
export function toForm(stored: unknown): Record<string, unknown> {
	const value = isObject(stored) ? stored : {};
	const form: Record<string, unknown> = {};

	for (const key of OPTION_KEYS) {
		if (value[key] !== undefined) form[key] = value[key];
	}

	if (Array.isArray(value['fields'])) {
		form['fields'] = value['fields'].filter(isObject).map((row) => {
			const meta: Record<string, unknown> = isObject(row['meta']) ? { ...row['meta'] } : {};

			if (meta['field'] === undefined && row['field'] !== undefined) meta['field'] = row['field'];
			if (meta['type'] === undefined && row['type'] !== undefined) meta['type'] = row['type'];
			if (meta['name'] === undefined && typeof row['name'] === 'string' && row['name'] !== row['field']) meta['name'] = row['name'];

			return meta;
		});
	}

	return form;
}

/**
 * The options to store, from what the form holds. Only the keys of the options go out: the form also holds its
 * sections. A row of Edit Fields is stored as `{ field, name, type, meta }`, with the key standing in for a name
 * which was not given, exactly as the stock Repeater stores a row (app/src/interfaces/list/options.vue:27-32).
 * Options which were there and are not ours to know stay.
 */
export function fromForm(form: Record<string, unknown>, stored: unknown): Record<string, unknown> {
	const next: Record<string, unknown> = isObject(stored) ? { ...stored } : {};

	for (const key of OPTION_KEYS) {
		if (form[key] === undefined) delete next[key];
		else next[key] = form[key];
	}

	if (Array.isArray(form['fields'])) {
		next['fields'] = form['fields'].filter(isObject).map((meta) => ({
			field: meta['field'],
			name: typeof meta['name'] === 'string' && meta['name'] !== '' ? meta['name'] : meta['field'],
			type: meta['type'],
			meta,
		}));
	}

	return next;
}
