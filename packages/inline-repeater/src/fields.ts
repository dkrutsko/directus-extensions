// The options of the interface, without Vue, DOM or Directus: the sub-field
// definitions, what a new row holds, the summary of a row, how an edit which
// the row's form reports becomes the row, and every other option
// (`readOptions`). The unit tests run this file in Node.
//
// The options come from the schema of someone else's project and may have
// been written by hand, so everything here takes `unknown` and gives back
// something safe.
//
// The words of an option which has choices are listed once: the type is
// derived from the list, the reading function checks against it, and the
// settings form builds its dropdown from it (settings.ts).
import formatTitle from '@directus/format-title';
import { isRow, own, rowOf, sameValue, type Row } from './rows';

/**
 * The id of the interface and of the display, which share it (see display.ts).
 * It is stored in the schema of every project which uses either: never rename
 * it.
 */
export const ID = 'inline-repeater';

/**
 * A sub-field as the row's form takes it: the definition as stored, in the
 * stock Repeater's shape (the settings write `field`, `name`, `type` and
 * `meta`; `schema.default_value` can be written by hand), with `name` turned
 * into the label.
 */
export interface SubField extends Row {
	/** The key a row holds the value under. */
	field: string;
	/** The label, in title case. */
	name: string;
	type: string;
	meta: Row;
	/** Only there for a default value, under `default_value`. */
	schema?: Row;
}

/**
 * The entries of a `fields` option, told apart: those which define a
 * sub-field, how many have no key (or are no objects at all), and the keys
 * which a later entry used again, each once.
 */
function sift(fields: unknown): { kept: Row[]; unnamed: number; repeated: string[] } {
	const seen = new Set<string>();
	const repeated = new Set<string>();
	const kept: Row[] = [];
	let unnamed = 0;

	for (const entry of Array.isArray(fields) ? fields : []) {
		const key = isRow(entry) ? entry['field'] : null;

		if (typeof key !== 'string' || key === '') unnamed++;
		else if (seen.has(key)) repeated.add(key);
		else {
			seen.add(key);
			kept.push(entry as Row);
		}
	}

	return { kept, unnamed, repeated: [...repeated] };
}

/** The sub-fields which were read from a list of definitions, by that list: see `readFields`. */
const read = new WeakMap<object, SubField[]>();

/**
 * The sub-fields of the `fields` option. An entry which is not an object or
 * has no key is left out, and so is a key which was already seen.
 *
 * The label is the name, or the key, in title case, exactly as the stock
 * Repeater makes it (app/src/interfaces/list/list.vue:94-101 in Directus
 * 11.17.4), so `url` reads "URL" in both.
 *
 * The same list of definitions is read once: a field keeps the list it was
 * handed while a new one holds the same data (`definitions` in
 * interface.vue), and a table hands over the same for every cell of a column.
 * The result is shared, and nobody changes it.
 */
export function readFields(fields: unknown): SubField[] {
	if (!Array.isArray(fields)) return [];

	const known = read.get(fields);
	if (known) return known;

	const result = sift(fields).kept.map((entry) => {
		const key = entry['field'] as string;
		const name = entry['name'];
		const type = entry['type'];
		const meta = entry['meta'];

		const field: SubField = {
			...entry,
			field: key,
			name: formatTitle(typeof name === 'string' && name.trim() !== '' ? name : key),
			type: typeof type === 'string' && type !== '' ? type : 'string',
			meta: isRow(meta) ? meta : {},
		};

		// A `schema` which is not an object says nothing, and the form reads into it.
		if (!isRow(entry['schema'])) delete field.schema;

		return field;
	});

	read.set(fields, result);
	return result;
}

/**
 * The entries of the `fields` option which `readFields` leaves out: how many
 * have no key (or are no objects at all), and the keys which were used again
 * by a later entry, each once.
 */
export function droppedFields(fields: unknown): { unnamed: number; repeated: string[] } {
	const { unnamed, repeated } = sift(fields);
	return { unnamed, repeated };
}

/** The field types which hold a number. */
export const NUMBER_TYPES: readonly string[] = ['integer', 'bigInteger', 'float', 'decimal'];

/**
 * Those of them which the app holds as text, so that no digit is lost
 * (app/src/constants.ts:170-173 in Directus 11.17.4).
 */
export const TEXT_NUMBER_TYPES: readonly string[] = ['bigInteger', 'decimal'];

/** Whether the sub-field under `key` holds numbers. A key which is no sub-field does not. */
export function holdsNumbers(fields: readonly SubField[], key: string | null): boolean {
	return fields.some((field) => field.field === key && NUMBER_TYPES.includes(field.type));
}

/** The default value of a sub-field, or `undefined` when it has none. `null` is none. */
export function defaultOf(field: SubField): unknown {
	const value = field.schema?.['default_value'];
	return value === null ? undefined : value;
}

/**
 * What a new row holds: the default values of the sub-fields which have one,
 * and nothing else. Without defaults it is an empty object.
 */
export function newRow(fields: readonly SubField[]): Row {
	// Made of entries, so that a sub-field whose key is `__proto__` gets a key of that name and not another prototype.
	return Object.fromEntries(
		fields.flatMap((field) => {
			const value = defaultOf(field);
			return value === undefined ? [] : [[field.field, value]];
		}),
	);
}

/**
 * The row after its form reported an edit.
 *
 * `row` is the row as it is now, `shown` the row the form was drawn from, and
 * `emitted` what the form reported. The form is given the row both as its
 * values and as its initial values, so that no sub-field is marked as edited
 * (the field as a whole is marked by the item form). What it reports is then
 * not a row to store:
 *
 * - A form field which reports the value it started with makes the form drop
 *   its key (app/src/components/v-form/components/form-field.vue:119-128 and
 *   app/src/components/v-form/v-form.vue:355-364 in Directus 11.17.4), and a
 *   group of fields reports only the keys it knows
 *   (app/src/components/v-form/v-form.vue:305-346).
 *   A key which is missing means "as before", never "remove".
 * - Two fields which report in the same instant both start from the row as it
 *   was drawn, so the second report still holds the old value of the first.
 *
 * So only what differs from `shown` is taken, and laid over `row`. Every key
 * the definitions do not know stays as it is.
 *
 * A sub-field which the row has no key for shows its default value in the
 * form. With the first real edit of the row that default is written, as the
 * stock Repeater does (app/src/interfaces/list/list.vue:133-136), so the row
 * holds what the user saw.
 * Without a change the result is `row` itself, which tells the caller that
 * there is nothing to write.
 */
export function mergeEdit(row: Row, shown: Row, emitted: unknown, fields: readonly SubField[]): Row {
	if (!isRow(emitted)) return row;

	const changed = Object.entries(emitted).filter(([key, value]) => !Object.hasOwn(shown, key) || !sameValue(value, shown[key]));
	const next = { ...row, ...Object.fromEntries(changed) };

	return sameValue(next, row) ? row : { ...newRow(fields), ...next };
}

/**
 * The template of a row's summary: the `template` option, or the first
 * sub-field in braces (app/src/interfaces/list/list.vue:51-53). Without
 * sub-fields there is none.
 */
export function templateOf(template: unknown, fields: readonly SubField[]): string {
	if (isTemplate(template)) return template;
	return fields[0] ? `{{${fields[0].field}}}` : '';
}

/** Whether an option holds a template: text which is not blank. It is used as it is written, spaces at its ends included. */
export function isTemplate(template: unknown): template is string {
	return typeof template === 'string' && template.trim() !== '';
}

/** What an input for a template shows while it is empty: the template a row has without one, or an example where there are no sub-fields. */
export function templateHint(template: unknown, fields: readonly SubField[]): string {
	return templateOf(template, fields) || '{{key}}';
}

const PLACEHOLDER = /{{(.*?)}}/g;

function plain(value: unknown): string {
	if (typeof value === 'string') return value;
	if (typeof value === 'number' || typeof value === 'boolean') return String(value);
	if (Array.isArray(value)) return value.map(plain).filter(Boolean).join(', ');
	return '';
}

/**
 * What a placeholder of a template stands for in a row: the value under its
 * key, or at the end of a path of keys divided by dots, as the stock template
 * renderer reads `{{address.city}}`
 * (app/src/views/private/components/render-template.vue:32-45, 77 in Directus
 * 11.17.4). Only keys of their own are followed.
 */
function valueAt(values: Row, path: string): unknown {
	let value: unknown = values;

	for (const step of path.split('.')) {
		if (step.startsWith('$')) continue;
		if (typeof value !== 'object' || value === null || !Object.hasOwn(value, step)) return undefined;
		value = (value as Row)[step];
	}

	return value;
}

/**
 * The summary of a row as plain text, for the names of its buttons, for the
 * dialog which asks before it is removed and for the display where it is
 * asked for text. What is drawn in the header is the stock template
 * renderer's business; this is the same template with the raw values, and
 * empty when no placeholder has a value, so that the caller can say "row 3"
 * instead. A sub-field which the row has no key for counts with its default
 * value, as it is drawn.
 */
export function summaryText(template: string, row: unknown, fields: readonly SubField[]): string {
	if (!isRow(row)) return '';

	const values = { ...newRow(fields), ...row };
	let filled = false;

	const text = template.replace(PLACEHOLDER, (_, name: string) => {
		const value = plain(valueAt(values, name.trim()));
		if (value !== '') filled = true;
		return value;
	});

	return filled ? text.replace(/\s+/g, ' ').trim() : '';
}

/**
 * A row as it is drawn and named: its values over the default values of the
 * sub-fields, which is what the header of a row and its summary in a layout
 * are drawn from (app/src/interfaces/list/list.vue:258-263), and its summary
 * as text, empty where it has none.
 */
export interface RowView {
	values: Row;
	summary: string;
}

/** How many summaries the display shows where it does not say. */
export const DEFAULT_DISPLAY_LIMIT = 3;

/** The `limit` option of the display: a whole number of summaries, at least one. Anything else is the default. */
export function readDisplayLimit(limit: unknown): number {
	return wholeNumber(limit, 1) ?? DEFAULT_DISPLAY_LIMIT;
}

/**
 * The values of a row as a summary is drawn from them: a list which a
 * sub-field shows by the display of this package is cut to the rows that
 * display shows.
 *
 * Inside a template the app draws such a list one element at a time, each by
 * a display of its own
 * (app/src/views/private/components/render-template.vue:119-131 in Directus
 * 11.17.4), so nothing there can count the rows or stop after the first few.
 * A summary is one line, cut where it ends, and without this a row with a
 * hundred rows inside would draw a hundred displays for it.
 */
function summed(values: Row, fields: readonly SubField[]): Row {
	let cut: Row | null = null;

	for (const field of fields) {
		const value = own(values, field.field);
		// A sub-field which is shown by the display of this package holds rows of its own.
		if (field.meta['display'] !== ID || !Array.isArray(value)) continue;

		const limit = readDisplayLimit(rowOf(field.meta['display_options'])['limit']);
		if (value.length > limit) cut = { ...(cut ?? values), [field.field]: value.slice(0, limit) };
	}

	return cut ?? values;
}

const views = new WeakMap<object, { fields: readonly SubField[]; template: string; view: RowView }>();

/**
 * The view of an element of the list, or `null` for one which is no row. It
 * is worked out once for a row, its sub-fields and its template: the list
 * asks for it whenever any row changes, and the rows which did not change are
 * the objects they were.
 */
export function viewOf(item: unknown, fields: readonly SubField[], template: string): RowView | null {
	if (!isRow(item)) return null;

	const known = views.get(item);
	if (known && known.fields === fields && known.template === template) return known.view;

	const view = { values: summed({ ...newRow(fields), ...item }, fields), summary: summaryText(template, item, fields) };
	views.set(item, { fields, template, view });
	return view;
}

/** A whole number which is at least `least`, from a number or its text, or `null`. */
export function wholeNumber(value: unknown, least: number): number | null {
	const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
	return typeof number === 'number' && Number.isFinite(number) && number >= least ? Math.floor(number) : null;
}

/**
 * The `limit` option: a whole number of rows, at least one, or `null` for no
 * limit. Nothing and anything below one are no limit: a field which can never
 * hold a row is not what anybody means by 0, and the settings offer no number
 * below one.
 */
export function readLimit(limit: unknown): number | null {
	return wholeNumber(limit, 1);
}

/** Whether one more row fits. Rows above the limit, written elsewhere, are kept and shown. */
export function canAdd(count: number, limit: number | null): boolean {
	return limit === null || count < limit;
}

/** The `sort` option: the key of the sub-field the rows are ordered by, or `null` for the order they are given. */
export function readSort(sort: unknown): string | null {
	return typeof sort === 'string' && sort !== '' ? sort : null;
}

/** `value` when it is one of the values an option knows, else `null`. */
export function oneOf<T extends string>(known: readonly T[], value: unknown): T | null {
	return known.find((one) => one === value) ?? null;
}

/**
 * How the rows of a field open: any number of them (`multiple`), or one at a
 * time, where opening a row closes the one which was open (`single`).
 */
export const EXPANDS = ['multiple', 'single'] as const;
export type Expand = (typeof EXPANDS)[number];

/**
 * Which rows are open when a list arrives: none (`closed`), the first one
 * (`first`) or all of them (`opened`). The values are those of the same
 * option of the stock Accordion
 * (app/src/interfaces/group-accordion/index.ts:34-76 in Directus 11.17.4).
 */
export const STARTS = ['closed', 'first', 'opened'] as const;
export type Start = (typeof STARTS)[number];

export const DEFAULT_EXPAND: Expand = 'multiple';
export const DEFAULT_START: Start = 'closed';

/** The `expand` option. Anything which is not one of its values is the default. */
export function readExpand(expand: unknown): Expand {
	return oneOf(EXPANDS, expand) ?? DEFAULT_EXPAND;
}

/**
 * The `start` option. Anything which is not one of its values is the default.
 * Where one row is open at a time, `opened` cannot be and is `first`.
 */
export function readStart(start: unknown, expand: Expand): Start {
	const known = oneOf(STARTS, start) ?? DEFAULT_START;
	return known === 'opened' && expand === 'single' ? 'first' : known;
}

/** An option which is text: trimmed, and `null` when there is none. */
export function readText(value: unknown): string | null {
	return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

/** The options after `readOptions`: every one has a usable value. */
export interface Options {
	/** The sub-fields of a row, in the order of their definitions. */
	fields: SubField[];
	/** The template of the summary of a row. Empty only where there are no sub-fields. */
	template: string;
	/** The text of the add button, or `null` for the app's own. */
	addLabel: string | null;
	/** The key of the sub-field the rows are ordered by, or `null` for the order they are given. */
	sort: string | null;
	/** The number of rows at which no more can be added, or `null` for any number. */
	limit: number | null;
	/** The text of a list without rows, or `null` for the app's own. */
	placeholder: string | null;
	/** Whether removing a row asks first. */
	confirmRemove: boolean;
	expand: Expand;
	/** Whether Expand All and Collapse All are drawn. Never where one row is open at a time. */
	toggleAll: boolean;
	/** As it counts: where one row is open at a time, `opened` is `first`. */
	start: Start;
}

/**
 * The options of the interface, each with a usable value whatever was stored.
 * `confirmRemove` and `toggleAll` are on unless they are `false`, which is
 * what the switch of the settings stores.
 */
export function readOptions(raw: unknown): Options {
	const options = rowOf(raw);
	const fields = readFields(options['fields']);
	const expand = readExpand(options['expand']);

	return {
		fields,
		template: templateOf(options['template'], fields),
		addLabel: readText(options['addLabel']),
		sort: readSort(options['sort']),
		limit: readLimit(options['limit']),
		placeholder: readText(options['placeholder']),
		confirmRemove: options['confirmRemove'] !== false,
		expand,
		toggleAll: expand === 'multiple' && options['toggleAll'] !== false,
		start: readStart(options['start'], expand),
	};
}
