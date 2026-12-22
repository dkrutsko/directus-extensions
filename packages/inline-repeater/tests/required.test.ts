import { describe, expect, test } from 'vitest';
import { readFields } from '../src/fields';
import { errorsOf, foldErrors, isMissing, isNested, missingIn, missingText, requiredByCondition, WORDS, wordsOf, type Words } from '../src/required';
import { english } from '../src/texts';

/** The errors of a whole list, as the field reports them: what is missing in each row first, then the errors of that. */
const rowErrors = (
	fieldKey: string,
	items: readonly unknown[],
	of: Parameters<typeof missingIn>[1],
	words?: Words,
	message?: string,
	places?: readonly number[],
) =>
	errorsOf(
		fieldKey,
		items.map((item) => missingIn(item, of, words)),
		words,
		message,
		places,
	);

const fields = readFields([
	{ field: 'service', meta: { required: true } },
	{ field: 'url', meta: {} },
]);

const [service] = fields;

describe('isMissing', () => {
	test('is true for null and for a key the row does not have', () => {
		expect(isMissing({ service: null }, service!)).toBe(true);
		expect(isMissing({}, service!)).toBe(true);
		expect(isMissing({ service: undefined }, service!)).toBe(true);
	});

	test('is false for a value, an empty text and an empty list included, as for a field of the item', () => {
		for (const value of ['video', '', 0, false, [], {}, ['a']]) expect(isMissing({ service: value }, service!), JSON.stringify(value)).toBe(false);
	});

	test('is false for a sub-field which is not required', () => {
		const [, url] = fields;
		expect(isMissing({}, url!)).toBe(false);
		expect(isMissing({ url: null }, url!)).toBe(false);
	});

	test('only takes `required: true` for required', () => {
		for (const required of ['true', 1, {}, null, false]) {
			const [field] = readFields([{ field: 'a', meta: { required } }]);
			expect(isMissing({}, field!)).toBe(false);
		}
	});

	test('counts the default value the form shows for a key the row does not have, but not for null', () => {
		const [field] = readFields([{ field: 'a', meta: { required: true }, schema: { default_value: 'x' } }]);
		expect(isMissing({}, field!)).toBe(false);
		expect(isMissing({ a: null }, field!)).toBe(true);
	});
});

describe('a required sub-field whose key is a name every object has', () => {
	test('is missing in a row which has no such key of its own', () => {
		for (const key of ['constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
			const [field] = readFields([{ field: key, meta: { required: true } }]);

			expect(isMissing({}, field!), key).toBe(true);
			expect(isMissing({ [key]: 'x' }, field!), key).toBe(false);
		}
	});
});

describe('errorsOf', () => {
	test('takes what is missing in each row, by its place in the list', () => {
		const items = [{ service: 'video' }, {}, 'text', { service: null }];
		const perRow = items.map((item) => missingIn(item, fields));

		expect(errorsOf('links', perRow, undefined, 'Value is required', [2, 1, 3, 4]).map((error) => error.field)).toEqual([
			'links.1.service',
			'links.3.service',
		]);
		expect(errorsOf('links', perRow)).toHaveLength(2);
		expect(errorsOf('links', [])).toEqual([]);
	});
});

describe('a sub-field whose conditions decide whether it is required', () => {
	const rule = { kind: { _eq: 'simple' } };
	const withConditions = (required: unknown, conditions: unknown) => readFields([{ field: 'detail', meta: { required, conditions } }])[0]!;

	test('is never counted as missing when a condition can make it optional', () => {
		const field = withConditions(true, [{ name: 'Simple', rule, required: false }]);
		expect(requiredByCondition(field)).toBe(true);

		// Whether the condition matches this row or not: the rule is the form's to evaluate.
		for (const row of [{ kind: 'simple' }, { kind: 'other' }, {}, { detail: null }]) expect(isMissing(row, field)).toBe(false);
		expect(rowErrors('steps', [{ kind: 'simple' }, { kind: 'other' }], [field])).toEqual([]);
		expect(missingText(missingIn({ kind: 'simple' }, [field]))).toBe('');
	});

	test('is never counted as missing when a condition can make it required', () => {
		for (const required of [false, undefined, true]) {
			const field = withConditions(required, [{ name: 'Needed', rule, required: true }]);
			expect(requiredByCondition(field)).toBe(true);
			expect(isMissing({}, field)).toBe(false);
			expect(isMissing({ detail: null }, field)).toBe(false);
		}
	});

	test('counts as any other when its conditions only hide it or make it read-only', () => {
		const field = withConditions(true, [
			{ name: 'Hidden', rule, hidden: true },
			{ name: 'Locked', rule, readonly: true, options: { placeholder: 'x' } },
		]);

		expect(requiredByCondition(field)).toBe(false);
		expect(isMissing({}, field)).toBe(true);
		expect(isMissing({ detail: 'x' }, field)).toBe(false);
		expect(rowErrors('steps', [{}], [field]).map((error) => error.field)).toEqual(['steps.0.detail']);
	});

	test('looks at every condition, and takes any value for `required` as setting it', () => {
		expect(
			requiredByCondition(
				withConditions(true, [
					{ rule, hidden: true },
					{ rule, required: false },
				]),
			),
		).toBe(true);
		expect(requiredByCondition(withConditions(true, [{ rule, required: null }]))).toBe(true);
	});

	test('takes conditions which are not a list of objects as none', () => {
		for (const conditions of [undefined, null, 'required', {}, { required: false }, [], [null, 'required', 3, []]]) {
			const field = withConditions(true, conditions);
			expect(requiredByCondition(field)).toBe(false);
			expect(isMissing({}, field)).toBe(true);
		}
	});

	test('leaves the other sub-fields of the row in the check', () => {
		const both = readFields([
			{ field: 'kind', meta: { required: true } },
			{ field: 'detail', meta: { required: true, conditions: [{ rule, required: false }] } },
		]);

		expect(rowErrors('steps', [{}], both).map((error) => error.field)).toEqual(['steps.0.kind']);
	});

	test('holds for the sub-fields of a repeater inside a row as well', () => {
		const outer = readFields([
			{
				field: 'items',
				meta: {
					interface: 'inline-repeater',
					options: {
						fields: [
							{ field: 'label', meta: { required: true, conditions: [{ rule, required: false }] } },
							{ field: 'code', meta: { required: true } },
						],
					},
				},
			},
		]);

		expect(rowErrors('sections', [{ items: [{}] }], outer).map((error) => error.field)).toEqual(['sections.0.items.0.code']);
	});
});

describe('the errors of a whole list', () => {
	test('has one error for each row which misses the value, and none for a row which has it', () => {
		const items = [{ service: 'video' }, { service: null }, {}, { service: '' }, { service: [] }];

		expect(rowErrors('links', items, fields)).toEqual([
			{ field: 'links.1.service', type: 'nnull', nestedNames: { '1': 'Row 2', service: 'Service' } },
			{ field: 'links.2.service', type: 'nnull', nestedNames: { '2': 'Row 3', service: 'Service' } },
		]);
	});

	test('names the row from 1 and the sub-field by its label', () => {
		const labelled = readFields([{ field: 'url', meta: { required: true } }]);
		const [error] = rowErrors('links', [{}], labelled);
		expect(error!.field).toBe('links.0.url');
		expect(error!.nestedNames).toEqual({ '0': 'Row 1', url: 'URL' });
	});

	test('has one error for each missing sub-field of a row', () => {
		const both = readFields([
			{ field: 'a', meta: { required: true } },
			{ field: 'b', meta: { required: true } },
		]);

		expect(rowErrors('f', [{}], both).map((error) => error.field)).toEqual(['f.0.a', 'f.0.b']);
	});

	test('has none without rows, without required sub-fields, and for elements which are not rows', () => {
		expect(rowErrors('links', [], fields)).toEqual([]);
		expect(rowErrors('links', [{}, {}], readFields([{ field: 'a' }]))).toEqual([]);
		expect(rowErrors('links', [null, 'text', 3, ['a']], fields)).toEqual([]);
	});

	test('carries the message to print, when one is given', () => {
		expect(rowErrors('links', [{}], fields, undefined, 'Value is required')[0]!.validation_message).toBe('Value is required');
		expect(rowErrors('links', [{}], fields)[0]).not.toHaveProperty('validation_message');
	});

	test('names a row by its place on screen, and keeps its place in the stored list in the path', () => {
		// Stored in sorted order; on screen the third stored row is held first, where it was opened.
		const items = [{ service: 'a' }, { service: 'b' }, { service: null }];
		const places = [2, 3, 1];

		expect(rowErrors('links', items, fields, undefined, undefined, places)).toEqual([
			{ field: 'links.2.service', type: 'nnull', nestedNames: { '2': 'Row 1', service: 'Service' } },
		]);

		// Shown as stored, with or without the places.
		expect(rowErrors('links', items, fields, undefined, undefined, [1, 2, 3])[0]!.nestedNames['2']).toBe('Row 3');
		expect(rowErrors('links', items, fields)[0]!.nestedNames['2']).toBe('Row 3');
	});

	test('falls back to the stored place of a row it was given no place for', () => {
		expect(rowErrors('links', [{}, {}], fields, undefined, undefined, [5]).map((error) => error.nestedNames)).toEqual([
			{ '0': 'Row 5', service: 'Service' },
			{ '1': 'Row 2', service: 'Service' },
		]);
	});

	test('uses the words it is given for a row', () => {
		const [error] = rowErrors('links', [{}], fields, { row: (number) => `Zeile ${number}` });
		expect(error!.nestedNames['0']).toBe('Zeile 1');
	});
});

describe('a repeater inside a repeater', () => {
	const outer = readFields([
		{ field: 'title', meta: { required: true } },
		{
			field: 'items',
			meta: {
				interface: 'inline-repeater',
				options: { fields: [{ field: 'label', meta: { required: true } }, { field: 'note' }] },
			},
		},
	]);

	test('reports the inner rows through the outer field, with the full path and every label', () => {
		const value = [{ title: 'First', items: [{ label: 'ok' }, { label: null }] }];

		expect(rowErrors('sections', value, outer)).toEqual([
			{
				field: 'sections.0.items.1.label',
				type: 'nnull',
				nestedNames: { '0': 'Row 1', items: 'Items', '1': 'Row 2', label: 'Label' },
			},
		]);
	});

	test('reports what is missing at both levels', () => {
		const value = [{ title: 'ok', items: [{ label: 'ok' }] }, { items: [{}, { label: 'ok' }, {}] }];

		expect(rowErrors('sections', value, outer).map((error) => error.field)).toEqual([
			'sections.1.title',
			'sections.1.items.0.label',
			'sections.1.items.2.label',
		]);
	});

	test('goes as deep as the definitions go', () => {
		const deep = readFields([
			{
				field: 'a',
				meta: {
					interface: 'inline-repeater',
					options: {
						fields: [{ field: 'b', meta: { interface: 'inline-repeater', options: { fields: [{ field: 'c', meta: { required: true } }] } } }],
					},
				},
			},
		]);

		const [error] = rowErrors('top', [{ a: [{ b: [{ c: 1 }, {}] }] }], deep);
		expect(error!.field).toBe('top.0.a.0.b.1.c');
		expect(missingText(missingIn({ a: [{ b: [{ c: 1 }, {}] }] }, deep))).toBe('A → Row 1 → B → Row 2 → C');
	});

	test('reports nothing for an inner list which is empty, not a list, or has no definitions', () => {
		expect(rowErrors('sections', [{ title: 'ok', items: null }], outer)).toEqual([]);
		expect(rowErrors('sections', [{ title: 'ok', items: 'text' }], outer)).toEqual([]);
		expect(rowErrors('sections', [{ title: 'ok' }], outer)).toEqual([]);

		const bare = readFields([{ field: 'items', meta: { interface: 'inline-repeater', options: 'broken' } }]);
		expect(rowErrors('sections', [{ items: [{}] }], bare)).toEqual([]);
	});

	test('reports a required inner repeater without rows as one missing value', () => {
		const needed = readFields([
			{ field: 'items', meta: { required: true, interface: 'inline-repeater', options: { fields: [{ field: 'label', meta: { required: true } }] } } },
		]);
		expect(rowErrors('sections', [{ items: null }], needed).map((error) => error.field)).toEqual(['sections.0.items']);
	});

	test('does not look into the rows of another interface', () => {
		const stock = readFields([{ field: 'items', meta: { interface: 'list', options: { fields: [{ field: 'label', meta: { required: true } }] } } }]);
		expect(rowErrors('sections', [{ items: [{}] }], stock)).toEqual([]);
	});
});

describe('missingText', () => {
	test('lists what a row misses by its labels', () => {
		const both = readFields([
			{ field: 'service', meta: { required: true } },
			{ field: 'url', meta: { required: true } },
		]);

		expect(missingText(missingIn({}, both))).toBe('Service, URL');
		expect(missingText(missingIn({ service: 'a', url: 'b' }, both))).toBe('');
		expect(missingText(missingIn('not a row', both))).toBe('');
	});
});

describe('foldErrors', () => {
	const inner = [{ field: 'items.2.label', type: 'nnull', code: 'X', nestedNames: { '2': 'Row 3', label: 'Label' } }];
	const outer = readFields([{ field: 'items', name: 'entries' }]);

	test('puts the field and the row in front of the path, and adds their labels', () => {
		expect(foldErrors('sections', 0, outer, inner)).toEqual([
			{
				field: 'sections.0.items.2.label',
				type: 'nnull',
				code: 'X',
				nestedNames: { '0': 'Row 1', items: 'Entries', '2': 'Row 3', label: 'Label' },
			},
		]);
	});

	test('names the row by its place on screen when it is given one', () => {
		const [folded] = foldErrors('sections', 0, outer, inner, undefined, 4);
		expect(folded!.field).toBe('sections.0.items.2.label');
		expect(folded!.nestedNames).toEqual({ '0': 'Row 4', items: 'Entries', '2': 'Row 3', label: 'Label' });
	});

	test('names a sub-field it has no definition for by its key', () => {
		expect(foldErrors('sections', 4, [], inner)[0]!.nestedNames).toEqual({ '4': 'Row 5', items: 'items', '2': 'Row 3', label: 'Label' });
	});

	test('passes the type of an error through, and whatever else it holds', () => {
		const [folded] = foldErrors('f', 0, outer, [{ field: 'items', type: 'regex', valid: '^a' }]);
		expect(folded).toMatchObject({ field: 'f.0.items', type: 'regex', valid: '^a' });
	});

	test('takes an error without names or type', () => {
		expect(foldErrors('f', 1, outer, [{ field: 'items' }])).toEqual([
			{ field: 'f.1.items', type: 'nnull', nestedNames: { '1': 'Row 2', items: 'Entries' } },
		]);
	});

	test('leaves out what is not an error with a path, and takes anything for a list', () => {
		expect(foldErrors('f', 0, outer, [null, 'text', {}, { field: '' }, { field: 7 }])).toEqual([]);
		for (const value of [null, undefined, 'text', {}]) expect(foldErrors('f', 0, outer, value)).toEqual([]);
	});
});

describe('the words which name a row', () => {
	test('are in the language of the texts they are made from', () => {
		expect(WORDS.row(3)).toBe('Row 3');
		expect(wordsOf(english).row(1)).toBe('Row 1');
		expect(wordsOf((name, values) => `${name}: ${values?.['number']}`).row(4)).toBe('row: 4');
	});
});

describe('isNested', () => {
	test('is so for a sub-field whose interface is this one, and for no other', () => {
		const [inner, list, plain] = readFields([
			{ field: 'a', meta: { interface: 'inline-repeater' } },
			{ field: 'b', meta: { interface: 'list' } },
			{ field: 'c' },
		]);

		expect(isNested(inner!)).toBe(true);
		expect(isNested(list!)).toBe(false);
		expect(isNested(plain!)).toBe(false);
	});
});
