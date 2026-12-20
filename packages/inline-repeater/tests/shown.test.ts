import { describe, expect, it } from 'vitest';
import { BETWEEN, readShow, readShown, ROWS_SHOWN, shownOf, shownTemplate, shownText, SHOWS } from '../src/shown';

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

describe('readShow', () => {
	it('takes each of its values, and is `rows` for anything else', () => {
		expect(SHOWS).toEqual(['rows', 'count']);
		for (const value of SHOWS) expect(readShow(value)).toBe(value);
		for (const value of [undefined, null, '', 'Rows', 'all', 1, true, {}]) expect(readShow(value)).toBe('rows');
	});
});

describe('readShown', () => {
	it('is a whole number of summaries, at least one', () => {
		expect(ROWS_SHOWN).toBe(3);
		expect(readShown(1)).toBe(1);
		expect(readShown(5)).toBe(5);
		expect(readShown('4')).toBe(4);
		expect(readShown(2.9)).toBe(2);
	});

	it('is three for anything else', () => {
		for (const value of [undefined, null, '', ' ', 'many', 0, -2, 0.5, NaN, Infinity, true, {}, []]) expect(readShown(value)).toBe(3);
	});
});

describe('shownTemplate', () => {
	it("is the display's own template before the one of the interface, and that before the first sub-field", () => {
		expect(shownTemplate({ format: '{{url}}' }, LINKS)).toBe('{{url}}');
		expect(shownTemplate({}, LINKS)).toBe('{{service}} · {{url}}');
		expect(shownTemplate({ format: '  ' }, { fields: LINKS.fields })).toBe('{{service}}');
	});

	it('is nothing where neither has one and the field has no sub-fields', () => {
		for (const inherited of [null, undefined, {}, 'x', { fields: [] }]) expect(shownTemplate(null, inherited)).toBe('');
	});
});

describe('shownOf', () => {
	it('is nothing for a field without rows', () => {
		for (const value of [null, undefined, []]) expect(shownOf(value, {}, LINKS)).toEqual({ kind: 'none' });
	});

	it('is the summary of each row, made as the interface makes it', () => {
		expect(shownOf(ROWS, {}, LINKS)).toEqual({ kind: 'rows', summaries: ['video · https://example.com/a', 'photos · https://example.com/b'], places: [1, 2], items: ROWS, rest: 0 });
		expect(shownOf(ROWS, null, LINKS)).toEqual(shownOf(ROWS, {}, LINKS));
	});

	it("uses the display's own template where it has one", () => {
		expect(shownOf(ROWS, { format: '{{service}}' }, LINKS)).toMatchObject({ summaries: ['video', 'photos'] });
	});

	it('leaves a row without a summary to be named by its place, and leaves out what is no row', () => {
		const shown = shownOf(['text', { service: 'video' }, {}, null, { url: 'x' }], { format: '{{service}}' }, LINKS);
		expect(shown).toEqual({ kind: 'rows', summaries: ['video', null, null], places: [2, 3, 5], items: [{ service: 'video' }, {}, { url: 'x' }], rest: 0 });
	});

	it('draws the default value of a sub-field where the row has no key, as the header of a row does', () => {
		const fields = [{ ...field('kind'), schema: { default_value: 'draft' } }];
		expect(shownOf([{}, { kind: 'final' }], {}, { fields })).toMatchObject({ summaries: ['draft', 'final'] });
	});

	it('hands on the rows it shows, each over the default values of its sub-fields, for the template renderer', () => {
		const fields = [{ ...field('kind'), schema: { default_value: 'draft' } }, field('note')];
		const shown = shownOf([{ note: 'x', extra: 1 }, 'text', { kind: 'final' }, { kind: 'late' }], { limit: 2 }, { fields });

		expect(shown).toMatchObject({ items: [{ kind: 'draft', note: 'x', extra: 1 }, { kind: 'final' }], places: [1, 3], rest: 1 });
	});

	it('reads a template which the stock Formatted JSON value display left with the field, spaces and all', () => {
		expect(shownOf(ROWS, { format: '{{ service }} ({{url}})' }, LINKS)).toMatchObject({ summaries: ['video (https://example.com/a)', 'photos (https://example.com/b)'] });
	});

	it('does not take the template of the interface for its own key: `template` among its options says nothing', () => {
		expect(shownOf(ROWS, { template: '{{url}}' }, LINKS)).toMatchObject({ summaries: ['video · https://example.com/a', 'photos · https://example.com/b'] });
	});

	it('shows the first three rows and says how many there are after them', () => {
		expect(shownOf(FIVE, {}, SERVICES)).toEqual({ kind: 'rows', summaries: ['a', 'b', 'c'], places: [1, 2, 3], items: FIVE.slice(0, 3), rest: 2 });
		expect(shownOf(FIVE.slice(0, 3), {}, SERVICES)).toMatchObject({ summaries: ['a', 'b', 'c'], rest: 0 });
	});

	it('shows as many as the display says', () => {
		expect(shownOf(FIVE, { limit: 1 }, SERVICES)).toMatchObject({ summaries: ['a'], rest: 4 });
		expect(shownOf(FIVE, { limit: '4' }, SERVICES)).toMatchObject({ summaries: ['a', 'b', 'c', 'd'], rest: 1 });
		expect(shownOf(FIVE, { limit: 50 }, SERVICES)).toMatchObject({ summaries: ['a', 'b', 'c', 'd', 'e'], rest: 0 });
		expect(shownOf(FIVE, { limit: 0 }, SERVICES)).toMatchObject({ summaries: ['a', 'b', 'c'], rest: 2 });
	});

	it('counts only rows among the rest, as it shows only rows', () => {
		const mixed = ['x', { service: 'a' }, null, { service: 'b' }, 7, { service: 'c' }, 'y'];
		expect(shownOf(mixed, { limit: 2 }, SERVICES)).toEqual({ kind: 'rows', summaries: ['a', 'b'], places: [2, 4], items: [{ service: 'a' }, { service: 'b' }], rest: 1 });
	});

	it('counts the rows when it is asked to', () => {
		expect(shownOf(ROWS, { show: 'count' }, LINKS)).toEqual({ kind: 'count', count: 2 });
		expect(shownOf(['text', {}, 3], { show: 'count' }, LINKS)).toEqual({ kind: 'count', count: 3 });
	});

	it('counts them as well where there is nothing to make a summary with', () => {
		expect(shownOf(ROWS, {}, {})).toEqual({ kind: 'count', count: 2 });
		expect(shownOf(ROWS, {}, null)).toEqual({ kind: 'count', count: 2 });
		expect(shownOf(['a', 'b', 'c'], {}, LINKS)).toEqual({ kind: 'count', count: 3 });
	});

	it('shows a value which is not a list as the text it is', () => {
		expect(shownOf('just some text', {}, LINKS)).toEqual({ kind: 'other', text: 'just some text' });
		expect(shownOf({ not: 'a list' }, {}, LINKS)).toEqual({ kind: 'other', text: '{"not":"a list"}' });
		expect(shownOf(12, { show: 'count' }, LINKS)).toEqual({ kind: 'other', text: '12' });
	});

	it('never throws on options which are not what they should be', () => {
		for (const options of [null, undefined, 3, 'x', [], { show: 4, format: {} }]) {
			for (const inherited of [null, 3, 'x', [], { fields: 'x', template: 9 }, { fields: [null, 3, {}] }]) {
				expect(() => shownOf(ROWS, options, inherited)).not.toThrow();
			}
		}
	});
});

describe('shownText', () => {
	it('is one line: the summaries, one after the other', () => {
		expect(shownText(shownOf(ROWS, {}, LINKS), row, count)).toBe(`video · https://example.com/a${BETWEEN}photos · https://example.com/b`);
		expect(BETWEEN).toBe(', ');
	});

	it('names a row without a summary by its place in the list', () => {
		expect(shownText(shownOf([{ service: 'video' }, 'x', {}], { format: '{{service}}' }, LINKS), row, count)).toBe('video, Row 3');
	});

	it('ends with how many rows are not shown, where it is told how to say so', () => {
		expect(shownText(shownOf(FIVE, {}, SERVICES), row, count, more)).toBe('a, b, c +2 more');
		expect(shownText(shownOf(FIVE, {}, SERVICES), row, count)).toBe('a, b, c');
		expect(shownText(shownOf(FIVE, { limit: 5 }, SERVICES), row, count, more)).toBe('a, b, c, d, e');
		expect(shownText(shownOf(FIVE, { show: 'count' }, SERVICES), row, count, more)).toBe('5 Items');
	});

	it('says how many rows there are in the words it is given', () => {
		expect(shownText(shownOf(ROWS, { show: 'count' }, LINKS), row, count)).toBe('2 Items');
	});

	it('is nothing without rows, and the text of a value which is not a list', () => {
		expect(shownText(shownOf(null, {}, LINKS), row, count)).toBeNull();
		expect(shownText(shownOf('text', {}, LINKS), row, count)).toBe('text');
	});
});
