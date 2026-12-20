import { describe, expect, test } from 'vitest';
import { DEFAULT_DISPLAY_LIMIT, readDisplayLimit } from '../src/fields';
import { BETWEEN, DEFAULT_SHOW, readDisplayOptions, shownOf, shownText, SHOWS } from '../src/shown';

// What the settings of the interface store, under ours and under the stock Repeater alike.
const field = (key: string) => ({ field: key, name: key, type: 'string', meta: { field: key, type: 'string' } });
const LINKS = { fields: [field('service'), field('url')], template: '{{service}} · {{url}}' };

const ROWS = [
	{ service: 'video', url: 'https://example.com/a' },
	{ service: 'photos', url: 'https://example.com/b' },
];

const row = (place: number) => `Row ${place}`;
const count = (number: number) => `${number} Items`;
const more = (rest: number) => `+${rest} more`;

const FIVE = ['a', 'b', 'c', 'd', 'e'].map((service) => ({ service }));

// The same sub-fields without a template: a summary is the first of them.
const SERVICES = { fields: LINKS.fields };

const showOf = (show: unknown) => readDisplayOptions({ show }, LINKS).show;
const templateOf = (own: unknown, inherited: unknown) => readDisplayOptions(own, inherited).template;

describe('readDisplayOptions', () => {
	test('gives every option a usable value, whatever was stored', () => {
		expect(readDisplayOptions({ show: 'count', format: '{{url}}', limit: 5 }, LINKS)).toMatchObject({ show: 'count', template: '{{url}}', limit: 5 });
		expect(readDisplayOptions({ show: 'count', format: '{{url}}', limit: 5 }, LINKS).fields.map((field) => field.field)).toEqual(['service', 'url']);

		for (const own of [undefined, null, 'x', 3, [], {}]) {
			expect(readDisplayOptions(own, LINKS)).toMatchObject({ show: 'rows', template: '{{service}} · {{url}}', limit: 3 });
			expect(readDisplayOptions(own, null)).toEqual({ show: 'rows', template: '', limit: 3, fields: [] });
		}
	});

	test('takes each value of `show`, and is `rows` for anything else', () => {
		expect(SHOWS).toEqual(['rows', 'count']);
		expect(DEFAULT_SHOW).toBe('rows');
		for (const value of SHOWS) expect(showOf(value)).toBe(value);
		for (const value of [undefined, null, '', 'Rows', 'all', 1, true, {}]) expect(showOf(value)).toBe('rows');
	});

	test("has the display's own template before the one of the interface, and that before the first sub-field", () => {
		expect(templateOf({ format: '{{url}}' }, LINKS)).toBe('{{url}}');
		expect(templateOf({ format: ' {{url}} ' }, LINKS)).toBe(' {{url}} ');
		expect(templateOf({}, LINKS)).toBe('{{service}} · {{url}}');
		expect(templateOf({ format: '  ' }, { fields: LINKS.fields })).toBe('{{service}}');
		expect(templateOf({ format: 7 }, LINKS)).toBe('{{service}} · {{url}}');
	});

	test('has no template where neither has one and the field has no sub-fields', () => {
		for (const inherited of [null, undefined, {}, 'x', { fields: [] }]) expect(templateOf(null, inherited)).toBe('');
	});
});

describe('readDisplayLimit', () => {
	test('is a whole number of summaries, at least one', () => {
		expect(DEFAULT_DISPLAY_LIMIT).toBe(3);
		expect(readDisplayLimit(1)).toBe(1);
		expect(readDisplayLimit(5)).toBe(5);
		expect(readDisplayLimit('4')).toBe(4);
		expect(readDisplayLimit(2.9)).toBe(2);
	});

	test('is three for anything else', () => {
		for (const value of [undefined, null, '', ' ', 'many', 0, -2, 0.5, NaN, Infinity, true, {}, []]) expect(readDisplayLimit(value)).toBe(3);
	});
});

describe('shownOf', () => {
	test('is nothing for a field without rows', () => {
		for (const value of [null, undefined, []]) expect(shownOf(value, {}, LINKS)).toEqual({ kind: 'none' });
	});

	test('is the summary of each row, made as the interface makes it', () => {
		expect(shownOf(ROWS, {}, LINKS)).toMatchObject({
			kind: 'rows',
			summaries: ['video · https://example.com/a', 'photos · https://example.com/b'],
			places: [1, 2],
			items: ROWS,
			rest: 0,
		});
		expect(shownOf(ROWS, null, LINKS)).toEqual(shownOf(ROWS, {}, LINKS));
	});

	test('hands on the sub-fields and the template the summaries were made with, for the template renderer', () => {
		const shown = shownOf(ROWS, { format: '{{url}}' }, LINKS);

		expect(shown).toMatchObject({ template: '{{url}}' });
		expect((shown as { fields: { field: string }[] }).fields.map((field) => field.field)).toEqual(['service', 'url']);
	});

	test('follows a path in the template, as the header of a row does', () => {
		const rows = [{ place: { city: 'Leeds' } }, { place: { city: 'York' } }];
		expect(shownOf(rows, { format: '{{place.city}}' }, { fields: [field('place')] })).toMatchObject({ summaries: ['Leeds', 'York'] });
	});

	test("uses the display's own template where it has one", () => {
		expect(shownOf(ROWS, { format: '{{service}}' }, LINKS)).toMatchObject({ summaries: ['video', 'photos'] });
	});

	test('leaves a row without a summary to be named by its place, and leaves out what is no row', () => {
		const shown = shownOf(['text', { service: 'video' }, {}, null, { url: 'x' }], { format: '{{service}}' }, LINKS);
		expect(shown).toMatchObject({
			kind: 'rows',
			summaries: ['video', null, null],
			places: [2, 3, 5],
			items: [{ service: 'video' }, {}, { url: 'x' }],
			rest: 0,
		});
	});

	test('draws the default value of a sub-field where the row has no key, as the header of a row does', () => {
		const fields = [{ ...field('kind'), schema: { default_value: 'draft' } }];
		expect(shownOf([{}, { kind: 'final' }], {}, { fields })).toMatchObject({ summaries: ['draft', 'final'] });
	});

	test('hands on the rows it shows, each over the default values of its sub-fields, for the template renderer', () => {
		const fields = [{ ...field('kind'), schema: { default_value: 'draft' } }, field('note')];
		const shown = shownOf([{ note: 'x', extra: 1 }, 'text', { kind: 'final' }, { kind: 'late' }], { limit: 2 }, { fields });

		expect(shown).toMatchObject({ items: [{ kind: 'draft', note: 'x', extra: 1 }, { kind: 'final' }], places: [1, 3], rest: 1 });
	});

	test('reads a template which the stock Formatted JSON value display left with the field, spaces and all', () => {
		expect(shownOf(ROWS, { format: '{{ service }} ({{url}})' }, LINKS)).toMatchObject({
			summaries: ['video (https://example.com/a)', 'photos (https://example.com/b)'],
		});
	});

	test('does not take the template of the interface for its own key: `template` among its options says nothing', () => {
		expect(shownOf(ROWS, { template: '{{url}}' }, LINKS)).toMatchObject({ summaries: ['video · https://example.com/a', 'photos · https://example.com/b'] });
	});

	test('shows the first three rows and says how many there are after them', () => {
		expect(shownOf(FIVE, {}, SERVICES)).toMatchObject({ kind: 'rows', summaries: ['a', 'b', 'c'], places: [1, 2, 3], items: FIVE.slice(0, 3), rest: 2 });
		expect(shownOf(FIVE.slice(0, 3), {}, SERVICES)).toMatchObject({ summaries: ['a', 'b', 'c'], rest: 0 });
	});

	test('shows as many as the display says', () => {
		expect(shownOf(FIVE, { limit: 1 }, SERVICES)).toMatchObject({ summaries: ['a'], rest: 4 });
		expect(shownOf(FIVE, { limit: '4' }, SERVICES)).toMatchObject({ summaries: ['a', 'b', 'c', 'd'], rest: 1 });
		expect(shownOf(FIVE, { limit: 50 }, SERVICES)).toMatchObject({ summaries: ['a', 'b', 'c', 'd', 'e'], rest: 0 });
		expect(shownOf(FIVE, { limit: 0 }, SERVICES)).toMatchObject({ summaries: ['a', 'b', 'c'], rest: 2 });
	});

	test('counts only rows among the rest, as it shows only rows', () => {
		const mixed = ['x', { service: 'a' }, null, { service: 'b' }, 7, { service: 'c' }, 'y'];
		expect(shownOf(mixed, { limit: 2 }, SERVICES)).toMatchObject({
			kind: 'rows',
			summaries: ['a', 'b'],
			places: [2, 4],
			items: [{ service: 'a' }, { service: 'b' }],
			rest: 1,
		});
	});

	test('counts the rows when it is asked to', () => {
		expect(shownOf(ROWS, { show: 'count' }, LINKS)).toEqual({ kind: 'count', count: 2 });
		expect(shownOf(['text', {}, 3], { show: 'count' }, LINKS)).toEqual({ kind: 'count', count: 3 });
	});

	test('counts them as well where there is nothing to make a summary with', () => {
		expect(shownOf(ROWS, {}, {})).toEqual({ kind: 'count', count: 2 });
		expect(shownOf(ROWS, {}, null)).toEqual({ kind: 'count', count: 2 });
		expect(shownOf(['a', 'b', 'c'], {}, LINKS)).toEqual({ kind: 'count', count: 3 });
	});

	test('shows one row, as a template hands the rows over one by one, by its summary: no limit and no number there', () => {
		expect(shownOf(ROWS[0], {}, LINKS)).toMatchObject({
			kind: 'rows',
			summaries: ['video · https://example.com/a'],
			places: [1],
			items: [ROWS[0]],
			rest: 0,
		});
		expect(shownOf(ROWS[1], { format: '{{service}}', limit: 1 }, LINKS)).toMatchObject({ kind: 'rows', summaries: ['photos'], rest: 0 });
		expect(shownOf(ROWS[0], { show: 'count' }, LINKS)).toMatchObject({ kind: 'rows', summaries: ['video · https://example.com/a'] });
		expect(shownText(shownOf(ROWS[0], {}, LINKS), row, count, more)).toBe('video · https://example.com/a');
	});

	test('shows an object which is no row of the field as the text it is, and so any object where there is no template', () => {
		expect(shownOf({ unrelated: 1 }, {}, LINKS)).toEqual({ kind: 'other', text: '{"unrelated":1}' });
		expect(shownOf(ROWS[0], {}, {})).toEqual({ kind: 'other', text: JSON.stringify(ROWS[0]) });
	});

	test('shows a value which is not a list as the text it is', () => {
		expect(shownOf('just some text', {}, LINKS)).toEqual({ kind: 'other', text: 'just some text' });
		expect(shownOf({ not: 'a list' }, {}, LINKS)).toEqual({ kind: 'other', text: '{"not":"a list"}' });
		expect(shownOf(12, { show: 'count' }, LINKS)).toEqual({ kind: 'other', text: '12' });
	});

	test('never throws on options which are not what they should be', () => {
		for (const options of [null, undefined, 3, 'x', [], { show: 4, format: {} }]) {
			for (const inherited of [null, 3, 'x', [], { fields: 'x', template: 9 }, { fields: [null, 3, {}] }]) {
				expect(() => shownOf(ROWS, options, inherited)).not.toThrow();
			}
		}
	});
});

describe('shownText', () => {
	test('is one line: the summaries, one after the other', () => {
		expect(shownText(shownOf(ROWS, {}, LINKS), row, count)).toBe(`video · https://example.com/a${BETWEEN}photos · https://example.com/b`);
		expect(BETWEEN).toBe(', ');
	});

	test('names a row without a summary by its place in the list', () => {
		expect(shownText(shownOf([{ service: 'video' }, 'x', {}], { format: '{{service}}' }, LINKS), row, count)).toBe('video, Row 3');
	});

	test('ends with how many rows are not shown, where it is told how to say so', () => {
		expect(shownText(shownOf(FIVE, {}, SERVICES), row, count, more)).toBe('a, b, c +2 more');
		expect(shownText(shownOf(FIVE, {}, SERVICES), row, count)).toBe('a, b, c');
		expect(shownText(shownOf(FIVE, { limit: 5 }, SERVICES), row, count, more)).toBe('a, b, c, d, e');
		expect(shownText(shownOf(FIVE, { show: 'count' }, SERVICES), row, count, more)).toBe('5 Items');
	});

	test('says how many rows there are in the words it is given', () => {
		expect(shownText(shownOf(ROWS, { show: 'count' }, LINKS), row, count)).toBe('2 Items');
	});

	test('is nothing without rows, and the text of a value which is not a list', () => {
		expect(shownText(shownOf(null, {}, LINKS), row, count)).toBeNull();
		expect(shownText(shownOf('text', {}, LINKS), row, count)).toBe('text');
	});
});
