// What the display shows of a list of rows, without Vue, DOM or Directus: the
// summaries of the rows, or how many there are. The unit tests run this file
// in Node.
//
// The display has three options of its own, `show`, `format` and `limit`.
// `limit` is how many summaries are shown before the rest is summed up as
// "+2 more", as the display of the Builder (JSON) does it. `format` is a
// template for the summary of a row, under the key the stock Formatted JSON
// value display keeps its template under
// (app/src/displays/formatted-json-value/index.ts:18-30 in Directus 11.17.4):
// the options of a display stay with the field when its display is changed,
// so a template written for the one is the template of the other. The
// sub-fields and the template of a row are the field's: Directus hands a
// display the options of the field's interface, so a field is configured
// once, in its interface. They are the same keys under the stock Repeater.
import { readFields, templateOf, viewOf, wholeNumber, type SubField } from './fields';
import { isRow, readValue, type Row } from './rows';

/** What the display shows: the summary of every row (`rows`), or the number of rows (`count`). */
export type Show = 'rows' | 'count';

export const SHOWS: readonly Show[] = ['rows', 'count'];

/** The `show` option. Anything which is not one of its values is the default, `rows`. */
export function readShow(show: unknown): Show {
	return SHOWS.find((known) => known === show) ?? 'rows';
}

/** How many summaries are shown where the display does not say. */
export const ROWS_SHOWN = 3;

/** The `limit` option: a whole number of summaries, at least one. Anything else is the default. */
export function readShown(limit: unknown): number {
	return wholeNumber(limit, 1) ?? ROWS_SHOWN;
}

/**
 * What there is to show of a value.
 *
 * - `none`: no rows. The app draws its own sign for no value.
 * - `rows`: the summary of each of the first rows, in stored order, and how
 *   many rows there are after them (`rest`). A row without a summary has
 *   `null`, to be named by its place; an element which is no row is left out,
 *   and is not counted among the rest. For a caller which draws the
 *   summaries with the displays of the sub-fields instead of as text, there
 *   is what the stock template renderer needs: `items`, the same rows over
 *   the default values of their sub-fields, which is what the header of a row
 *   in the form is drawn from, the sub-fields and the template.
 * - `count`: the number of elements of the list.
 * - `other`: the value is not a list, and is shown as the text it is.
 *
 * A value which is one row, and not a list of them, is shown as that row.
 * That is what the display is handed inside a template, of a related item or
 * of a card: the stock template renderer calls a display once for every
 * element of a list, unless the display is one of four of its own
 * (app/src/views/private/components/render-template.vue:104-135 in Directus
 * 11.17.4). Each row is then a display of its own: its summary, with neither
 * a limit nor a number of rows, which nobody can know there.
 */
export type Shown =
	| { kind: 'none' }
	| { kind: 'rows'; summaries: (string | null)[]; places: number[]; items: Row[]; rest: number; fields: SubField[]; template: string }
	| { kind: 'count'; count: number }
	| { kind: 'other'; text: string };

/** The template the summaries are made with: the display's own, else the one of the field's interface, else its first sub-field, else none. */
export function shownTemplate(own: unknown, inherited: unknown): string {
	const options = isRow(own) ? own : {};
	const field = isRow(inherited) ? inherited : {};
	const template = options['format'];

	return typeof template === 'string' && template.trim() !== '' ? template : templateOf(field['template'], readFields(field['fields']));
}

/**
 * What the display shows of `value`. `own` are the options of the display,
 * `inherited` those of the field's interface. Without any template there is
 * nothing to make a summary with, and the rows are counted.
 */
export function shownOf(value: unknown, own: unknown, inherited: unknown): Shown {
	const reading = readValue(value);

	if (reading.state === 'empty') return { kind: 'none' };

	const template = shownTemplate(own, inherited);

	if (reading.state === 'incompatible') {
		// One row, which has a summary. Any other object is not a row of this field, and is text like any value.
		const fields = readFields(isRow(inherited) ? inherited['fields'] : null);
		const view = template === '' ? null : viewOf(value, fields, template);

		if (view && view.summary !== '') return { kind: 'rows', summaries: [view.summary], places: [1], items: [view.values], rest: 0, fields, template };
		return { kind: 'other', text: typeof value === 'string' ? value : (JSON.stringify(value) ?? '') };
	}

	if (readShow(isRow(own) ? own['show'] : null) === 'count' || template === '') return { kind: 'count', count: reading.items.length };

	const fields = readFields(isRow(inherited) ? inherited['fields'] : null);
	const limit = readShown(isRow(own) ? own['limit'] : null);
	const summaries: (string | null)[] = [];
	const places: number[] = [];
	const items: Row[] = [];
	let rest = 0;

	// A table draws this in every row: only the rows which are shown get a summary, however many the value holds.
	reading.items.forEach((item, index) => {
		if (!isRow(item)) return;

		if (summaries.length < limit) {
			const view = viewOf(item, fields, template)!;
			summaries.push(view.summary || null);
			places.push(index + 1);
			items.push(view.values);
		} else {
			rest++;
		}
	});

	return summaries.length > 0 ? { kind: 'rows', summaries, places, items, rest, fields, template } : { kind: 'count', count: reading.items.length };
}

/** What stands between two summaries. */
export const BETWEEN = ', ';

/**
 * What is shown, as one line of text. `row` names a row without a summary by
 * its place, `count` says how many rows there are, and `more` how many are
 * not shown ("+2 more"): without it the line ends with the last summary, for
 * a caller which draws the rest itself.
 */
export function shownText(shown: Shown, row: (place: number) => string, count: (count: number) => string, more?: (rest: number) => string): string | null {
	if (shown.kind === 'none') return null;
	if (shown.kind === 'other') return shown.text;
	if (shown.kind === 'count') return count(shown.count);

	const line = shown.summaries.map((summary, index) => summary ?? row(shown.places[index]!)).join(BETWEEN);
	return more && shown.rest > 0 ? `${line} ${more(shown.rest)}` : line;
}
