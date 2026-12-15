// The options of the interface, without Vue, DOM or Directus: the sub-field
// definitions, what a new row holds, the summary of a row, the limit, and how
// an edit which the row's form reports becomes the row. The unit tests run
// this file in Node.
//
// The options come from the schema of someone else's project and may have
// been written by hand, so everything here takes `unknown` and gives back
// something safe.
import formatTitle from '@directus/format-title';
import { isRow, sameValue, type Row } from './rows';

/**
 * A sub-field as the row's form takes it: the definition as stored, in the
 * stock Repeater's shape (the settings write `field`, `name`, `type` and
 * `meta`; `schema.default_value` can be written by hand), with `name` turned
 * into the label.
 */
export type SubField = Row & {
	field: string;
	name: string;
	type: string;
	meta: Row;
	schema?: Row;
};

/**
 * The sub-fields of the `fields` option. An entry which is not an object or
 * has no key is left out, and so is a key which was already seen.
 *
 * The label is the name, or the key, in title case, exactly as the stock
 * Repeater makes it (list.vue:94-101), so `url` reads "URL" in both.
 */
export function readFields(fields: unknown): SubField[] {
	if (!Array.isArray(fields)) return [];

	const seen = new Set<string>();
	const result: SubField[] = [];

	for (const entry of fields) {
		if (!isRow(entry)) continue;

		const key = entry['field'];
		if (typeof key !== 'string' || key === '' || seen.has(key)) continue;
		seen.add(key);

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

		result.push(field);
	}

	return result;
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
	const row: Row = {};

	for (const field of fields) {
		const value = defaultOf(field);
		if (value !== undefined) row[field.field] = value;
	}

	return row;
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
 *   its key (form-field.vue:119-128, v-form.vue:355-364 in Directus 11.17.4),
 *   and a group of fields reports only the keys it knows (v-form.vue:305-346).
 *   A key which is missing means "as before", never "remove".
 * - Two fields which report in the same instant both start from the row as it
 *   was drawn, so the second report still holds the old value of the first.
 *
 * So only what differs from `shown` is taken, and laid over `row`. Every key
 * the definitions do not know stays as it is.
 *
 * A sub-field which the row has no key for shows its default value in the
 * form. With the first real edit of the row that default is written, as the
 * stock Repeater does (list.vue:133-136), so the row holds what the user saw.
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
 * sub-field in braces (list.vue:51-53). Without sub-fields there is none.
 */
export function templateOf(template: unknown, fields: readonly SubField[]): string {
	if (typeof template === 'string' && template.trim() !== '') return template;
	return fields[0] ? `{{${fields[0].field}}}` : '';
}

const PLACEHOLDER = /{{(.*?)}}/g;

function plain(value: unknown): string {
	if (typeof value === 'string') return value;
	if (typeof value === 'number' || typeof value === 'boolean') return String(value);
	if (Array.isArray(value)) return value.map(plain).filter(Boolean).join(', ');
	return '';
}

/**
 * The summary of a row as plain text, for the names of its buttons and for
 * the dialog which asks before it is removed. What is drawn in the header is
 * the stock template renderer's business; this is the same template with the
 * raw values, and empty when no placeholder has a value, so that the caller
 * can say "row 3" instead.
 */
export function summaryText(template: string, row: unknown, fields: readonly SubField[]): string {
	if (!isRow(row)) return '';

	const defaults = newRow(fields);
	let filled = false;

	const text = template.replace(PLACEHOLDER, (_, name: string) => {
		const key = name.trim();
		const value = plain(Object.hasOwn(row, key) ? row[key] : defaults[key]);
		if (value !== '') filled = true;
		return value;
	});

	return filled ? text.replace(/\s+/g, ' ').trim() : '';
}

/** The `limit` option: a whole number of rows, or `null` for no limit. */
export function readLimit(limit: unknown): number | null {
	const number = typeof limit === 'string' && limit.trim() !== '' ? Number(limit) : limit;
	return typeof number === 'number' && Number.isFinite(number) && number >= 0 ? Math.floor(number) : null;
}

/** Whether one more row fits. Rows above the limit, written elsewhere, are kept and shown. */
export function canAdd(count: number, limit: number | null): boolean {
	return limit === null || count < limit;
}

/** The `sort` option: the key of the sub-field the rows are ordered by, or `null` for the order they are given. */
export function readSort(sort: unknown): string | null {
	return typeof sort === 'string' && sort !== '' ? sort : null;
}

/**
 * How the rows of a field open: any number of them, with Expand All and
 * Collapse All (`all`); any number, without the two buttons (`many`); or one at
 * a time, where opening a row closes the one which was open (`one`).
 */
export type Expand = 'all' | 'many' | 'one';

export const EXPANDS: readonly Expand[] = ['all', 'many', 'one'];

/** The `expand` option. Anything which is not one of its values is the default, `all`. */
export function readExpand(expand: unknown): Expand {
	return EXPANDS.find((known) => known === expand) ?? 'all';
}

/**
 * Which rows are open when a list arrives: none (`closed`), the first one
 * (`first`) or all of them (`all`).
 */
export type Start = 'closed' | 'first' | 'all';

export const STARTS: readonly Start[] = ['closed', 'first', 'all'];

/**
 * The `start` option. Anything which is not one of its values is the default,
 * `closed`. Where one row is open at a time, `all` cannot be and is `first`.
 */
export function readStart(start: unknown, expand: Expand): Start {
	const known = STARTS.find((value) => value === start) ?? 'closed';
	return known === 'all' && expand === 'one' ? 'first' : known;
}

/**
 * The entries of the `fields` option which `readFields` leaves out: how many
 * have no key (or are no objects at all), and the keys which were used again
 * by a later entry, each once.
 */
export function droppedFields(fields: unknown): { unnamed: number; repeated: string[] } {
	const seen = new Set<string>();
	const repeated = new Set<string>();
	let unnamed = 0;

	for (const entry of Array.isArray(fields) ? fields : []) {
		const key = isRow(entry) ? entry['field'] : null;

		if (typeof key !== 'string' || key === '') unnamed++;
		else if (seen.has(key)) repeated.add(key);
		else seen.add(key);
	}

	return { unnamed, repeated: [...repeated] };
}

/** An option which is text: trimmed, and `null` when there is none. */
export function readText(value: unknown): string | null {
	return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}
