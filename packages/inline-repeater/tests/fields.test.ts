import { describe, expect, test } from 'vitest';
import {
	canAdd,
	DEFAULT_EXPAND,
	DEFAULT_START,
	defaultOf,
	droppedFields,
	EXPANDS,
	holdsNumbers,
	ID,
	isTemplate,
	mergeEdit,
	newRow,
	oneOf,
	readExpand,
	readFields,
	readLimit,
	readOptions,
	readSort,
	readStart,
	readText,
	STARTS,
	summaryText,
	templateHint,
	templateOf,
	viewOf,
	wholeNumber,
} from '../src/fields';

const stored = [
	{
		field: 'service',
		name: 'service',
		type: 'string',
		meta: { field: 'service', type: 'string', width: 'half', required: true, interface: 'select-dropdown' },
	},
	{ field: 'url', name: 'url', type: 'string', meta: { field: 'url', type: 'string', interface: 'input' } },
];

describe('readFields', () => {
	test('reads the definitions the settings write, in order', () => {
		const fields = readFields(stored);
		expect(fields.map((field) => field.field)).toEqual(['service', 'url']);
		expect(fields[0]!.meta).toBe(stored[0]!.meta);
		expect(fields[0]!.type).toBe('string');
	});

	test('makes the label from the name, in title case, as the stock Repeater does', () => {
		const fields = readFields([
			{ field: 'url' },
			{ field: 'first_name' },
			{ field: 'faqId' },
			{ field: 'x', name: 'opening hours' },
			{ field: 'y', name: '' },
			{ field: 'z', name: 42 },
		]);

		expect(fields.map((field) => field.name)).toEqual(['URL', 'First Name', 'FAQ ID', 'Opening Hours', 'Y', 'Z']);
	});

	test('makes the label from the key where the name is blank, and the type text where it is none', () => {
		const [blank, untyped] = readFields([
			{ field: 'first_name', name: '   ' },
			{ field: 'a', type: '' },
		]);

		expect(blank!.name).toBe('First Name');
		expect(untyped!.type).toBe('string');
	});

	test('leaves out a definition without a key, and anything which is not a definition', () => {
		const fields = readFields([{ name: 'No key' }, { field: '' }, { field: 7 }, null, 'text', [], { field: 'kept' }]);
		expect(fields.map((field) => field.field)).toEqual(['kept']);
	});

	test('leaves out a key which was already seen', () => {
		const fields = readFields([
			{ field: 'a', name: 'first' },
			{ field: 'a', name: 'second' },
		]);
		expect(fields).toHaveLength(1);
		expect(fields[0]!.name).toBe('First');
	});

	test('is empty for options which are not a list', () => {
		for (const value of [undefined, null, 'fields', 3, {}, { 0: { field: 'a' } }]) expect(readFields(value)).toEqual([]);
	});

	test('gives every definition a type and a meta object, whatever was stored', () => {
		const [field] = readFields([{ field: 'a', type: 5, meta: 'broken', schema: 'broken' }]);
		expect(field).toEqual({ field: 'a', name: 'A', type: 'string', meta: {} });
	});

	test('keeps what was written by hand', () => {
		const [field] = readFields([{ field: 'a', meta: { hidden: true, conditions: [{ rule: {} }] }, schema: { default_value: 1 }, extra: true }]);
		expect(field!.meta).toEqual({ hidden: true, conditions: [{ rule: {} }] });
		expect(field!.schema).toEqual({ default_value: 1 });
		expect(field!['extra']).toBe(true);
	});
});

describe('newRow', () => {
	test('holds the default values and nothing else', () => {
		const fields = readFields([
			{ field: 'kind', schema: { default_value: 'video' } },
			{ field: 'url' },
			{ field: 'count', schema: { default_value: 0 } },
			{ field: 'on', schema: { default_value: false } },
			{ field: 'none', schema: { default_value: null } },
			{ field: 'tags', schema: { default_value: [] } },
		]);

		expect(newRow(fields)).toEqual({ kind: 'video', count: 0, on: false, tags: [] });
	});

	test('is an empty object without defaults', () => {
		expect(newRow(readFields(stored))).toEqual({});
		expect(newRow([])).toEqual({});
	});

	test('is a new object every time', () => {
		const fields = readFields([{ field: 'a', schema: { default_value: 1 } }]);
		expect(newRow(fields)).not.toBe(newRow(fields));
	});

	test('knows the default of a sub-field', () => {
		const [none, zero, nothing] = readFields([
			{ field: 'a' },
			{ field: 'b', schema: { default_value: 0 } },
			{ field: 'c', schema: { default_value: null } },
		]);
		expect(defaultOf(none!)).toBeUndefined();
		expect(defaultOf(zero!)).toBe(0);
		expect(defaultOf(nothing!)).toBeUndefined();
	});
});

describe('mergeEdit', () => {
	const fields = readFields(stored);

	test('lays an edit over the row', () => {
		const row = { service: 'video', url: 'a' };
		expect(mergeEdit(row, row, { service: 'video', url: 'b' }, fields)).toEqual({ service: 'video', url: 'b' });
	});

	test('keeps keys the definitions do not know', () => {
		const row = { service: 'video', url: 'a', extra: { id: 7 }, $meta: 1 };
		expect(mergeEdit(row, row, { service: 'audio', url: 'a' }, fields)).toEqual({ service: 'audio', url: 'a', extra: { id: 7 }, $meta: 1 });
	});

	test('takes a key which the form dropped as unchanged, never as removed', () => {
		const row = { service: 'video', url: 'a' };
		// The form of 11.17.4 drops the key of a field which reports its initial value.
		expect(mergeEdit(row, row, { service: 'video' }, fields)).toBe(row);
		expect(mergeEdit(row, row, {}, fields)).toBe(row);
	});

	test('gives back the very same row when nothing changed', () => {
		const row = { service: 'video', url: 'a', tags: ['x'] };
		expect(mergeEdit(row, row, { service: 'video', url: 'a', tags: ['x'] }, fields)).toBe(row);
		expect(mergeEdit(row, row, null, fields)).toBe(row);
		expect(mergeEdit(row, row, 'text', fields)).toBe(row);
	});

	test('takes only what differs from the row the form was drawn from', () => {
		// Two fields report in the same instant: the second still holds the old value of the first.
		const drawn = { service: 'video', url: 'a' };
		const afterFirst = mergeEdit(drawn, drawn, { service: 'audio', url: 'a' }, fields);
		expect(mergeEdit(afterFirst, drawn, { service: 'video', url: 'b' }, fields)).toEqual({ service: 'audio', url: 'b' });
	});

	test('stores null for a value which was cleared', () => {
		const row = { service: 'video', url: 'a' };
		expect(mergeEdit(row, row, { service: 'video', url: null }, fields)).toEqual({ service: 'video', url: null });
	});

	test('writes the defaults the form showed, with the first real edit only', () => {
		const withDefault = readFields([{ field: 'kind', schema: { default_value: 'video' } }, { field: 'url' }]);
		const row = { url: 'a' };
		expect(mergeEdit(row, row, { url: 'a' }, withDefault)).toBe(row);
		expect(mergeEdit(row, row, { url: 'b' }, withDefault)).toEqual({ kind: 'video', url: 'b' });
		expect(mergeEdit(row, row, { url: 'b', kind: 'audio' }, withDefault)).toEqual({ kind: 'audio', url: 'b' });
	});
});

describe('templateOf', () => {
	const fields = readFields(stored);

	test('is the option, exactly as written', () => {
		expect(templateOf('{{service}} · {{url}}', fields)).toBe('{{service}} · {{url}}');
		expect(templateOf('  {{ url }}  ', fields)).toBe('  {{ url }}  ');
	});

	test('is the first sub-field without one', () => {
		for (const value of [undefined, null, '', '   ', 5, {}]) expect(templateOf(value, fields)).toBe('{{service}}');
	});

	test('is nothing without sub-fields', () => {
		expect(templateOf(undefined, [])).toBe('');
	});

	test('knows a template from an option which holds none', () => {
		for (const value of ['{{a}}', ' x ', 'text']) expect(isTemplate(value)).toBe(true);
		for (const value of [undefined, null, '', '   ', 5, {}, ['{{a}}']]) expect(isTemplate(value)).toBe(false);
	});
});

describe('summaryText', () => {
	const fields = readFields(stored);

	test('fills the template with the values of the row, and keeps its text', () => {
		expect(summaryText('{{service}} · {{url}}', { service: 'video', url: 'https://example.com/a' }, fields)).toBe('video · https://example.com/a');
		expect(summaryText('{{ service }}', { service: 'video' }, fields)).toBe('video');
		expect(summaryText('{{count}} of {{done}}', { count: 0, done: false }, fields)).toBe('0 of false');
		expect(summaryText('{{tags}}', { tags: ['a', 'b'] }, fields)).toBe('a, b');
	});

	test('leaves out what a list holds no text for, and makes one space of many', () => {
		expect(summaryText('{{tags}}', { tags: ['a', null, '', { x: 1 }, 'b', 0] }, fields)).toBe('a, b, 0');
		expect(summaryText('  {{service}} \n\t {{url}}  ', { service: 'video', url: 'a' }, fields)).toBe('video a');
		expect(summaryText('{{service}}   ·   {{url}}', { service: 'video' }, fields)).toBe('video ·');
	});

	test('is empty when no placeholder has a value, so the caller can name the row by its number', () => {
		expect(summaryText('{{service}} · {{url}}', {}, fields)).toBe('');
		expect(summaryText('{{service}}', { service: null }, fields)).toBe('');
		expect(summaryText('{{service}}', { service: '' }, fields)).toBe('');
		expect(summaryText('{{service}}', { service: { nested: 1 } }, fields)).toBe('');
		expect(summaryText('Fixed text', { service: 'video' }, fields)).toBe('');
		expect(summaryText('', { service: 'video' }, fields)).toBe('');
	});

	test('is empty for an element which is not a row', () => {
		for (const item of [null, 'text', 3, ['a']]) expect(summaryText('{{service}}', item, fields)).toBe('');
	});

	test('uses the default of a sub-field the row has no key for, as the header does', () => {
		const withDefault = readFields([{ field: 'kind', schema: { default_value: 'video' } }]);
		expect(summaryText('{{kind}}', {}, withDefault)).toBe('video');
		expect(summaryText('{{kind}}', { kind: null }, withDefault)).toBe('');
	});

	test('does not read keys an object inherits', () => {
		expect(summaryText('{{constructor}}{{toString}}', {}, fields)).toBe('');
	});
});

describe('a placeholder which is a path', () => {
	const fields = readFields([
		{ field: 'address', type: 'json' },
		{ field: 'tags', type: 'json' },
	]);

	test('is followed through the row, as the header of the row draws it', () => {
		const row = { address: { city: 'Leeds', geo: { lat: 53.8 } }, tags: ['a', 'b'] };

		expect(summaryText('{{address.city}}', row, fields)).toBe('Leeds');
		expect(summaryText('{{ address.geo.lat }} / {{tags.1}}', row, fields)).toBe('53.8 / b');
		expect(summaryText('{{address.city}} ({{tags}})', row, fields)).toBe('Leeds (a, b)');
	});

	test('is nothing where the way ends early, and never a key the row only inherits', () => {
		const row = { address: { city: 'Leeds' }, name: 'x' };

		for (const template of [
			'{{address.street}}',
			'{{address.city.first}}',
			'{{name.length}}',
			'{{address.constructor}}',
			'{{toString}}',
			'{{address.__proto__}}',
			'{{constructor.name}}',
			'{{address.constructor.name}}',
			'{{name.constructor.name}}',
		]) {
			expect(summaryText(template, row, fields), template).toBe('');
		}
	});

	// The stock renderer reads such a step as a mark of its own and not as a key (render-template.vue:32-45).
	test('passes over a step which starts with a dollar sign', () => {
		const row = { address: { city: 'Leeds' } };

		expect(summaryText('{{address.$thumbnail.city}}', row, fields)).toBe('Leeds');
		expect(summaryText('{{$x.address.city}}', row, fields)).toBe('Leeds');
	});

	test('reads the default value of a sub-field the row has no key for', () => {
		const withDefault = readFields([{ field: 'address', type: 'json', schema: { default_value: { city: 'York' } } }]);
		expect(summaryText('{{address.city}}', {}, withDefault)).toBe('York');
	});
});

describe('viewOf', () => {
	const fields = readFields([{ field: 'kind', schema: { default_value: 'draft' } }, { field: 'note' }]);

	test('is the row over the default values of its sub-fields, and its summary', () => {
		expect(viewOf({ note: 'x', extra: 1 }, fields, '{{kind}}: {{note}}')).toEqual({ values: { kind: 'draft', note: 'x', extra: 1 }, summary: 'draft: x' });
		expect(viewOf({}, fields, '{{note}}')).toEqual({ values: { kind: 'draft' }, summary: '' });
	});

	test('is nothing for an element which is no row', () => {
		for (const item of [null, undefined, 'text', 3, true, ['a']]) expect(viewOf(item, fields, '{{kind}}')).toBeNull();
	});

	test('is worked out once for a row, and again when its sub-fields or its template are others', () => {
		const row = { note: 'x' };
		const view = viewOf(row, fields, '{{note}}');

		expect(viewOf(row, fields, '{{note}}')).toBe(view);
		expect(viewOf({ note: 'x' }, fields, '{{note}}')).not.toBe(view);
		expect(viewOf(row, fields, '{{kind}}')!.summary).toBe('draft');
		expect(viewOf(row, readFields([{ field: 'note' }]), '{{kind}}')!.summary).toBe('');
	});
});

describe('a list which a sub-field shows by the display of this package', () => {
	const inner = (count: number) => Array.from({ length: count }, (_, index) => ({ name: `Row ${index + 1}` }));
	const shownBy = (display: unknown, options?: unknown) =>
		readFields([{ field: 'title' }, { field: 'steps', type: 'json', meta: { display, ...(options === undefined ? {} : { display_options: options }) } }]);

	test('is cut in the values of a summary to the rows that display shows, three unless it says otherwise', () => {
		const row = { title: 'a', steps: inner(10) };

		expect(viewOf(row, shownBy('inline-repeater'), '{{title}}')!.values['steps']).toEqual(inner(3));
		expect(viewOf({ ...row }, shownBy('inline-repeater', { limit: 5 }), '{{title}}')!.values['steps']).toEqual(inner(5));
		expect(viewOf({ ...row }, shownBy('inline-repeater', { limit: 'x' }), '{{title}}')!.values['steps']).toEqual(inner(3));
		expect(viewOf({ ...row }, shownBy('inline-repeater', 'x'), '{{title}}')!.values['steps']).toEqual(inner(3));
	});

	test('is cut from the first row above the limit on', () => {
		expect(viewOf({ steps: inner(4) }, shownBy(ID), '{{title}}')!.values['steps']).toEqual(inner(3));
		expect(viewOf({ steps: inner(2) }, shownBy(ID, { limit: 1 }), '{{title}}')!.values['steps']).toEqual(inner(1));
	});

	test('is left as it is where it is short enough, and under any other display', () => {
		const short = { title: 'a', steps: inner(3) };
		expect(viewOf(short, shownBy('inline-repeater'), '{{title}}')!.values['steps']).toBe(short.steps);

		const long = { title: 'a', steps: inner(10) };
		for (const display of [undefined, null, 'labels', 'formatted-json-value'])
			expect(viewOf({ ...long }, shownBy(display), '{{title}}')!.values['steps']).toBe(long.steps);
	});

	test('leaves the row itself alone, and a value which is no list', () => {
		const row = { title: 'a', steps: inner(10) };
		viewOf(row, shownBy('inline-repeater'), '{{title}}');
		expect(row.steps).toHaveLength(10);

		for (const steps of [null, 'text', { a: 1 }]) expect(viewOf({ steps }, shownBy('inline-repeater'), '{{title}}')!.values['steps']).toBe(steps);
		expect(viewOf({ title: 'a' }, shownBy('inline-repeater'), '{{title}}')!.values).toEqual({ title: 'a' });
	});
});

describe('the same list of definitions is read once', () => {
	test('gives the very same sub-fields for the very same list, and equal ones for an equal list', () => {
		const definitions = [{ field: 'a' }, { field: 'b' }];

		expect(readFields(definitions)).toBe(readFields(definitions));
		expect(readFields([{ field: 'a' }, { field: 'b' }])).not.toBe(readFields(definitions));
		expect(readFields([{ field: 'a' }, { field: 'b' }])).toEqual(readFields(definitions));
	});
});

describe('a sub-field whose key is a name every object has', () => {
	test('gets a key of that name in a new row, and no other prototype', () => {
		const fields = readFields([
			{ field: '__proto__', schema: { default_value: 'p' } },
			{ field: 'constructor', schema: { default_value: 'c' } },
		]);
		const row = newRow(fields);

		expect(Object.keys(row).sort()).toEqual(['__proto__', 'constructor']);
		expect(Object.getPrototypeOf(row)).toBe(Object.prototype);
		expect(summaryText('{{constructor}}', {}, fields)).toBe('c');
		expect(summaryText('{{constructor}}', {}, readFields([{ field: 'constructor' }]))).toBe('');
	});
});

describe('wholeNumber', () => {
	test('is a whole number from a number or its text, at least the least', () => {
		expect(wholeNumber(3, 0)).toBe(3);
		expect(wholeNumber('4', 1)).toBe(4);
		expect(wholeNumber(2.9, 1)).toBe(2);
		expect(wholeNumber(0, 0)).toBe(0);
		expect(wholeNumber(0, 1)).toBeNull();
		for (const value of [undefined, null, '', ' ', 'many', -1, NaN, Infinity, true, {}, []]) expect(wholeNumber(value, 0)).toBeNull();
	});
});

describe('limit', () => {
	test('reads a number of rows', () => {
		expect(readLimit(3)).toBe(3);
		expect(readLimit('3')).toBe(3);
		expect(readLimit(2.9)).toBe(2);
		expect(readLimit(1)).toBe(1);
	});

	test('is no limit for anything else, and for a number below one', () => {
		for (const value of [undefined, null, '', ' ', 'many', -1, NaN, Infinity, true, {}, []]) expect(readLimit(value)).toBeNull();
		for (const value of [0, '0', 0.9, -0]) expect(readLimit(value)).toBeNull();
	});

	test('allows another row below the limit only', () => {
		expect(canAdd(0, null)).toBe(true);
		expect(canAdd(500, null)).toBe(true);
		expect(canAdd(1, 2)).toBe(true);
		expect(canAdd(2, 2)).toBe(false);
		expect(canAdd(3, 2)).toBe(false);
	});
});

describe('oneOf', () => {
	test('is the value where the option knows it, else null', () => {
		expect(oneOf(['a', 'b'], 'b')).toBe('b');
		for (const value of [undefined, null, '', 'B', 'c', 0, true, {}, ['a']]) expect(oneOf(['a', 'b'], value)).toBeNull();
		expect(oneOf([], 'a')).toBeNull();
	});
});

describe('holdsNumbers', () => {
	const typed = readFields([
		{ field: 'name' },
		{ field: 'count', type: 'integer' },
		{ field: 'price', type: 'decimal' },
		{ field: 'id', type: 'bigInteger' },
		{ field: 'ratio', type: 'float' },
		{ field: 'day', type: 'date' },
	]);

	test('is so for the four types of numbers, and for no other', () => {
		for (const key of ['count', 'price', 'id', 'ratio']) expect(holdsNumbers(typed, key)).toBe(true);
		for (const key of ['name', 'day']) expect(holdsNumbers(typed, key)).toBe(false);
	});

	test('is not so for a key which is no sub-field, or none', () => {
		for (const key of ['gone', '', null]) expect(holdsNumbers(typed, key)).toBe(false);
		expect(holdsNumbers([], 'count')).toBe(false);
	});
});

describe('templateHint', () => {
	test('is the template a row has, and an example where there is none', () => {
		const fields = readFields(stored);

		expect(templateHint('{{url}}', fields)).toBe('{{url}}');
		expect(templateHint(null, fields)).toBe('{{service}}');
		expect(templateHint('  ', fields)).toBe('{{service}}');
		expect(templateHint(null, [])).toBe('{{key}}');
	});
});

describe('readExpand', () => {
	test('takes each of its values', () => {
		expect(EXPANDS).toEqual(['multiple', 'single']);
		expect(DEFAULT_EXPAND).toBe('multiple');
		for (const value of EXPANDS) expect(readExpand(value)).toBe(value);
	});

	test('is `multiple` for anything else', () => {
		for (const value of [undefined, null, '', 'Single', 'all', 'many', 'one', 'no-buttons', 1, true, false, {}, ['single']])
			expect(readExpand(value)).toBe('multiple');
	});
});

describe('readStart', () => {
	test('takes each of its values', () => {
		expect(STARTS).toEqual(['closed', 'first', 'opened']);
		expect(DEFAULT_START).toBe('closed');
		for (const value of STARTS) expect(readStart(value, 'multiple')).toBe(value);
	});

	test('is `closed` for anything else', () => {
		for (const value of [undefined, null, '', 'open', 'all', 'Opened', 0, true, {}, ['first']]) expect(readStart(value, 'multiple')).toBe('closed');
	});

	test('opens the first row, not all, where one row is open at a time', () => {
		expect(readStart('opened', 'single')).toBe('first');
		expect(readStart('first', 'single')).toBe('first');
		expect(readStart('closed', 'single')).toBe('closed');
	});
});

describe('droppedFields', () => {
	const field = (key: unknown) => ({ field: key, meta: {} });

	test('is what readFields leaves out', () => {
		const fields = [field('a'), field(''), field('b'), field('a'), 7, field(3), field('b'), field('a')];

		expect(droppedFields(fields)).toEqual({ unnamed: 3, repeated: ['a', 'b'] });
		expect(readFields(fields).map((kept) => kept.field)).toEqual(['a', 'b']);
	});

	test('is nothing for sub-fields which are all there, and for options which hold no list', () => {
		for (const fields of [[field('a'), field('b')], [], null, undefined, 'a', {}]) expect(droppedFields(fields)).toEqual({ unnamed: 0, repeated: [] });
	});
});

describe('readOptions', () => {
	test('gives every option its default for options which hold nothing', () => {
		for (const raw of [undefined, null, 'text', 3, [], {}]) {
			expect(readOptions(raw)).toEqual({
				fields: [],
				template: '',
				addLabel: null,
				sort: null,
				limit: null,
				placeholder: null,
				confirmRemove: true,
				expand: 'multiple',
				toggleAll: true,
				start: 'closed',
			});
		}
	});

	test('reads what is stored', () => {
		const options = readOptions({
			fields: stored,
			template: '{{url}}',
			addLabel: ' Add a link ',
			sort: 'url',
			limit: '4',
			placeholder: 'No links yet',
			confirmRemove: false,
			expand: 'multiple',
			toggleAll: false,
			start: 'opened',
		});

		expect(options).toMatchObject({
			template: '{{url}}',
			addLabel: 'Add a link',
			sort: 'url',
			limit: 4,
			placeholder: 'No links yet',
			confirmRemove: false,
			expand: 'multiple',
			toggleAll: false,
			start: 'opened',
		});
		expect(options.fields).toBe(readFields(stored));
	});

	test('has the first sub-field for a template where none is stored', () => {
		expect(readOptions({ fields: stored }).template).toBe('{{service}}');
		expect(readOptions({ fields: stored, template: '  ' }).template).toBe('{{service}}');
	});

	test('takes anything but `false` for a switch which is on', () => {
		for (const value of [undefined, null, true, 'false', 0, '']) {
			expect(readOptions({ confirmRemove: value }).confirmRemove).toBe(true);
			expect(readOptions({ toggleAll: value }).toggleAll).toBe(true);
		}
	});

	test('has neither the two buttons nor all rows open where one row is open at a time', () => {
		expect(readOptions({ expand: 'single', toggleAll: true, start: 'opened' })).toMatchObject({ expand: 'single', toggleAll: false, start: 'first' });
		expect(readOptions({ expand: 'single' })).toMatchObject({ toggleAll: false, start: 'closed' });
	});

	test('has no limit for a limit of nothing', () => {
		for (const limit of [0, '0', -3, 'many']) expect(readOptions({ limit }).limit).toBeNull();
	});
});

describe('readSort and readText', () => {
	test('reads the key to sort by', () => {
		expect(readSort('day')).toBe('day');
		for (const value of [undefined, null, '', 0, {}, ['day']]) expect(readSort(value)).toBeNull();
	});

	test('reads text, trimmed, and nothing as null', () => {
		expect(readText('  Add a link ')).toBe('Add a link');
		for (const value of [undefined, null, '', '   ', 4, {}]) expect(readText(value)).toBeNull();
	});
});
