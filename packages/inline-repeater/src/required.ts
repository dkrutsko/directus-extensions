// Required sub-fields, without Vue, DOM or Directus: which values are missing
// in which row, and how that is reported to the item form. The unit tests run
// this file in Node.
import { defaultOf, ID, readFields, type SubField } from './fields';
import { isRow, own, rowOf, type Row } from './rows';
import { english, type TextOf } from './texts';

/**
 * Whether a condition of the sub-field decides if it is required.
 *
 * The item form applies a field's conditions before it asks whether the field
 * is required (app/src/utils/validate-item.ts:25-31 in Directus 11.17.4), and
 * a condition which matches lays its `required` over the field's, whichever
 * value it has; a condition without that key leaves it as it is
 * (app/src/utils/apply-conditions.ts:29-41). The row's form does the same for
 * a sub-field, against the values of the row, and shows the asterisk or not.
 *
 * Whether a condition matches is the app's to work out: its rules are not
 * available to an extension. A guess here would refuse a save for a value the
 * form shows as optional, or wave through one it shows as required. So such a
 * sub-field is never counted as missing: no mark, no line in the notice, no
 * refused save. A condition which only hides the sub-field or makes it
 * read-only changes nothing here.
 */
export function requiredByCondition(field: SubField): boolean {
	const conditions = field.meta['conditions'];
	return Array.isArray(conditions) && conditions.some((condition) => isRow(condition) && condition['required'] !== undefined);
}

/**
 * Whether a required sub-field has no value in a row.
 *
 * A sub-field counts as missing exactly when a required field of the item
 * itself would: when its value is `null`, or when the row has no such key and
 * the sub-field has no default value to show. An empty text and an empty list
 * are values.
 *
 * That is the rule of the item form in Directus 11.17.4. For a required field
 * app/src/utils/validate-item.ts:56-70 asks for `_nnull`, and for `_submitted`
 * as well when the item is new and the field has no default; and
 * packages/utils/shared/generate-joi.ts turns `_nnull` into "anything but
 * null" and `_submitted` into "the key is there". A row is checked like a new
 * item, since nothing but the row itself can supply a key it does not have.
 * The stock Repeater asks the same of the row in its drawer
 * (app/src/interfaces/list/list.vue:64-78).
 *
 * A sub-field whose conditions can change whether it is required is left out
 * altogether: see `requiredByCondition`.
 */
export function isMissing(row: Row, field: SubField): boolean {
	if (field.meta['required'] !== true || requiredByCondition(field)) return false;

	const value = own(row, field.field);
	return value === null || (value === undefined && defaultOf(field) === undefined);
}

/**
 * One missing value, from the row it was looked for in: the keys which lead to
 * it, and the same steps as a person reads them. For a sub-field of the row it
 * is one step. For a row of a repeater inside the row it is the inner field,
 * the position of the inner row, and so on down.
 */
export interface Missing {
	path: string[];
	labels: string[];
}

/** The words which need the user's language. */
export interface Words {
	/** The name of a row which has no summary, by its place from 1: "Row 3". */
	row: (number: number) => string;
}

/** The words in the language `text` speaks. */
export function wordsOf(text: TextOf): Words {
	return { row: (number) => text('row', { number: String(number) }) };
}

/** The words in English: for the unit tests, and for a caller which has no language. */
export const WORDS: Words = wordsOf(english);

/** Whether a sub-field is a repeater inside a repeater: its interface is this one. */
export function isNested(field: SubField): boolean {
	return field.meta['interface'] === ID;
}

/** The sub-fields of a repeater which is itself a sub-field. */
function innerFields(field: SubField): SubField[] {
	return readFields(rowOf(field.meta['options'])['fields']);
}

/**
 * Everything which is missing in one row, the rows of repeaters inside it
 * included. Those are checked here, from the stored value alone, and not by
 * the inner repeater when it is drawn: a row which is closed has no form in
 * the page, and what it lacks must still stop the item from being saved.
 */
export function missingIn(row: unknown, fields: readonly SubField[], words: Words = WORDS): Missing[] {
	if (!isRow(row)) return [];

	const found: Missing[] = [];

	for (const field of fields) {
		if (isMissing(row, field)) {
			found.push({ path: [field.field], labels: [field.name] });
			continue;
		}

		const value = own(row, field.field);
		if (!isNested(field) || !Array.isArray(value)) continue;

		const inner = innerFields(field);

		value.forEach((entry, index) => {
			for (const missing of missingIn(entry, inner, words)) {
				found.push({
					path: [field.field, String(index), ...missing.path],
					labels: [field.name, words.row(index + 1), ...missing.labels],
				});
			}
		});
	}

	return found;
}

/** What is missing in a row, as one line of text: each value by its labels, for the mark on a closed row. */
export function missingText(missing: readonly Missing[]): string {
	return missing.map(({ labels }) => labels.join(' → ')).join(', ');
}

/**
 * One line of the item form's error notice, in the shape the app's own
 * interfaces report (see nested-validation.ts). `field` is a path whose first
 * step is the key of the item's field; the notice prints the name of that
 * field and, for every further step, the label `nestedNames` has for it
 * (app/src/composables/use-validation-error-details.ts:24, 54-58).
 */
export interface NestedError {
	field: string;
	type: string;
	nestedNames: Record<string, string>;
	validation_message?: string;
	[key: string]: unknown;
}

function named(path: readonly string[], labels: readonly string[]): Record<string, string> {
	return Object.fromEntries(path.map((step, index) => [step, labels[index] ?? step]));
}

/**
 * The errors of a whole field: one for each missing value of each row, as
 * `<field>.<position>.<sub-field>`. `perRow` is what is missing in each row,
 * by its place in the stored list (see `missingIn`): the list works that out
 * once, and marks each closed row with it as well.
 *
 * The path holds the place of the row in the stored list, from 0. The label
 * says which row the user sees, from 1: `places[i]` is the place on screen of
 * the i-th stored row. The two differ while a sort option holds an open row
 * out of its sorted place, and everything else which names a row (its
 * buttons, the announcement of a move) counts rows as they are shown. Without
 * `places` the rows are shown as they are stored.
 *
 * `message`, when given, is printed instead of the app's text for `nnull`,
 * "Value can't be null", which says little about a value nobody entered.
 */
export function errorsOf(
	fieldKey: string,
	perRow: readonly (readonly Missing[])[],
	words: Words = WORDS,
	message?: string,
	places?: readonly number[],
): NestedError[] {
	return perRow.flatMap((ofRow, index) =>
		ofRow.map((missing) => {
			const path = [String(index), ...missing.path];
			const labels = [words.row(places?.[index] ?? index + 1), ...missing.labels];

			return {
				field: [fieldKey, ...path].join('.'),
				type: 'nnull',
				nestedNames: named(path, labels),
				...(message ? { validation_message: message } : {}),
			};
		}),
	);
}

/**
 * Errors which an interface inside a row reported for itself, as errors of
 * the repeater: the path gets the repeater's field and the row in front, and
 * the labels get the row and the sub-field. `index` is the place of the row in
 * the stored list, from 0, and `place` its place on screen, from 1 (see
 * `errorsOf`). An inner error without a usable path is left out.
 */
export function foldErrors(
	fieldKey: string,
	index: number,
	fields: readonly SubField[],
	errors: unknown,
	words: Words = WORDS,
	place = index + 1,
): NestedError[] {
	if (!Array.isArray(errors)) return [];

	const folded: NestedError[] = [];

	for (const error of errors) {
		if (!isRow(error) || typeof error['field'] !== 'string' || error['field'] === '') continue;

		const inner = error['field'];
		const subKey = inner.split('.')[0]!;
		const label = fields.find((field) => field.field === subKey)?.name ?? subKey;
		const names = isRow(error['nestedNames']) ? (error['nestedNames'] as Record<string, string>) : {};

		folded.push({
			...error,
			field: [fieldKey, String(index), inner].join('.'),
			type: typeof error['type'] === 'string' ? error['type'] : 'nnull',
			nestedNames: { ...names, [String(index)]: words.row(place), [subKey]: label },
		});
	}

	return folded;
}
