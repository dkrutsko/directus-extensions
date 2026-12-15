import { describe, expect, it } from 'vitest';
import { canAdd, defaultOf, droppedFields, EXPANDS, mergeEdit, newRow, readExpand, readFields, readLimit, readSort, readStart, readText, STARTS, summaryText, templateOf } from '../src/fields';

const stored = [
	{ field: 'service', name: 'service', type: 'string', meta: { field: 'service', type: 'string', width: 'half', required: true, interface: 'select-dropdown' } },
	{ field: 'url', name: 'url', type: 'string', meta: { field: 'url', type: 'string', interface: 'input' } },
];

describe('readFields', () => {
	it('reads the definitions the settings write, in order', () => {
		const fields = readFields(stored);
		expect(fields.map((field) => field.field)).toEqual(['service', 'url']);
		expect(fields[0]!.meta).toBe(stored[0]!.meta);
		expect(fields[0]!.type).toBe('string');
	});

	it('makes the label from the name, in title case, as the stock Repeater does', () => {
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

	it('leaves out a definition without a key, and anything which is not a definition', () => {
		const fields = readFields([{ name: 'No key' }, { field: '' }, { field: 7 }, null, 'text', [], { field: 'kept' }]);
		expect(fields.map((field) => field.field)).toEqual(['kept']);
	});

	it('leaves out a key which was already seen', () => {
		const fields = readFields([{ field: 'a', name: 'first' }, { field: 'a', name: 'second' }]);
		expect(fields).toHaveLength(1);
		expect(fields[0]!.name).toBe('First');
	});

	it('is empty for options which are not a list', () => {
		for (const value of [undefined, null, 'fields', 3, {}, { 0: { field: 'a' } }]) expect(readFields(value)).toEqual([]);
	});

	it('gives every definition a type and a meta object, whatever was stored', () => {
		const [field] = readFields([{ field: 'a', type: 5, meta: 'broken', schema: 'broken' }]);
		expect(field).toEqual({ field: 'a', name: 'A', type: 'string', meta: {} });
	});

	it('keeps what was written by hand', () => {
		const [field] = readFields([{ field: 'a', meta: { hidden: true, conditions: [{ rule: {} }] }, schema: { default_value: 1 }, extra: true }]);
		expect(field!.meta).toEqual({ hidden: true, conditions: [{ rule: {} }] });
		expect(field!.schema).toEqual({ default_value: 1 });
		expect(field!['extra']).toBe(true);
	});
});

describe('newRow', () => {
	it('holds the default values and nothing else', () => {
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

	it('is an empty object without defaults', () => {
		expect(newRow(readFields(stored))).toEqual({});
		expect(newRow([])).toEqual({});
	});

	it('is a new object every time', () => {
		const fields = readFields([{ field: 'a', schema: { default_value: 1 } }]);
		expect(newRow(fields)).not.toBe(newRow(fields));
	});

	it('knows the default of a sub-field', () => {
		const [none, zero, nothing] = readFields([{ field: 'a' }, { field: 'b', schema: { default_value: 0 } }, { field: 'c', schema: { default_value: null } }]);
		expect(defaultOf(none!)).toBeUndefined();
		expect(defaultOf(zero!)).toBe(0);
		expect(defaultOf(nothing!)).toBeUndefined();
	});
});

describe('mergeEdit', () => {
	const fields = readFields(stored);

	it('lays an edit over the row', () => {
		const row = { service: 'video', url: 'a' };
		expect(mergeEdit(row, row, { service: 'video', url: 'b' }, fields)).toEqual({ service: 'video', url: 'b' });
	});

	it('keeps keys the definitions do not know', () => {
		const row = { service: 'video', url: 'a', extra: { id: 7 }, $meta: 1 };
		expect(mergeEdit(row, row, { service: 'audio', url: 'a' }, fields)).toEqual({ service: 'audio', url: 'a', extra: { id: 7 }, $meta: 1 });
	});

	it('takes a key which the form dropped as unchanged, never as removed', () => {
		const row = { service: 'video', url: 'a' };
		// The form of 11.17.4 drops the key of a field which reports its initial value.
		expect(mergeEdit(row, row, { service: 'video' }, fields)).toBe(row);
		expect(mergeEdit(row, row, {}, fields)).toBe(row);
	});

	it('gives back the very same row when nothing changed', () => {
		const row = { service: 'video', url: 'a', tags: ['x'] };
		expect(mergeEdit(row, row, { service: 'video', url: 'a', tags: ['x'] }, fields)).toBe(row);
		expect(mergeEdit(row, row, null, fields)).toBe(row);
		expect(mergeEdit(row, row, 'text', fields)).toBe(row);
	});

	it('takes only what differs from the row the form was drawn from', () => {
		// Two fields report in the same instant: the second still holds the old value of the first.
		const drawn = { service: 'video', url: 'a' };
		const afterFirst = mergeEdit(drawn, drawn, { service: 'audio', url: 'a' }, fields);
		expect(mergeEdit(afterFirst, drawn, { service: 'video', url: 'b' }, fields)).toEqual({ service: 'audio', url: 'b' });
	});

	it('stores null for a value which was cleared', () => {
		const row = { service: 'video', url: 'a' };
		expect(mergeEdit(row, row, { service: 'video', url: null }, fields)).toEqual({ service: 'video', url: null });
	});

	it('writes the defaults the form showed, with the first real edit only', () => {
		const withDefault = readFields([{ field: 'kind', schema: { default_value: 'video' } }, { field: 'url' }]);
		const row = { url: 'a' };
		expect(mergeEdit(row, row, { url: 'a' }, withDefault)).toBe(row);
		expect(mergeEdit(row, row, { url: 'b' }, withDefault)).toEqual({ kind: 'video', url: 'b' });
		expect(mergeEdit(row, row, { url: 'b', kind: 'audio' }, withDefault)).toEqual({ kind: 'audio', url: 'b' });
	});
});

describe('templateOf', () => {
	const fields = readFields(stored);

	it('is the option, exactly as written', () => {
		expect(templateOf('{{service}} · {{url}}', fields)).toBe('{{service}} · {{url}}');
		expect(templateOf('  {{ url }}  ', fields)).toBe('  {{ url }}  ');
	});

	it('is the first sub-field without one', () => {
		for (const value of [undefined, null, '', '   ', 5, {}]) expect(templateOf(value, fields)).toBe('{{service}}');
	});

	it('is nothing without sub-fields', () => {
		expect(templateOf(undefined, [])).toBe('');
	});
});

describe('summaryText', () => {
	const fields = readFields(stored);

	it('fills the template with the values of the row, and keeps its text', () => {
		expect(summaryText('{{service}} · {{url}}', { service: 'video', url: 'https://example.com/a' }, fields)).toBe('video · https://example.com/a');
		expect(summaryText('{{ service }}', { service: 'video' }, fields)).toBe('video');
		expect(summaryText('{{count}} of {{done}}', { count: 0, done: false }, fields)).toBe('0 of false');
		expect(summaryText('{{tags}}', { tags: ['a', 'b'] }, fields)).toBe('a, b');
	});

	it('is empty when no placeholder has a value, so the caller can name the row by its number', () => {
		expect(summaryText('{{service}} · {{url}}', {}, fields)).toBe('');
		expect(summaryText('{{service}}', { service: null }, fields)).toBe('');
		expect(summaryText('{{service}}', { service: '' }, fields)).toBe('');
		expect(summaryText('{{service}}', { service: { nested: 1 } }, fields)).toBe('');
		expect(summaryText('Fixed text', { service: 'video' }, fields)).toBe('');
		expect(summaryText('', { service: 'video' }, fields)).toBe('');
	});

	it('is empty for an element which is not a row', () => {
		for (const item of [null, 'text', 3, ['a']]) expect(summaryText('{{service}}', item, fields)).toBe('');
	});

	it('uses the default of a sub-field the row has no key for, as the header does', () => {
		const withDefault = readFields([{ field: 'kind', schema: { default_value: 'video' } }]);
		expect(summaryText('{{kind}}', {}, withDefault)).toBe('video');
		expect(summaryText('{{kind}}', { kind: null }, withDefault)).toBe('');
	});

	it('does not read keys an object inherits', () => {
		expect(summaryText('{{constructor}}{{toString}}', {}, fields)).toBe('');
	});
});

describe('limit', () => {
	it('reads a number of rows', () => {
		expect(readLimit(3)).toBe(3);
		expect(readLimit('3')).toBe(3);
		expect(readLimit(2.9)).toBe(2);
		expect(readLimit(0)).toBe(0);
	});

	it('is no limit for anything else', () => {
		for (const value of [undefined, null, '', ' ', 'many', -1, NaN, Infinity, true, {}, []]) expect(readLimit(value)).toBeNull();
	});

	it('allows another row below the limit only', () => {
		expect(canAdd(0, null)).toBe(true);
		expect(canAdd(500, null)).toBe(true);
		expect(canAdd(1, 2)).toBe(true);
		expect(canAdd(2, 2)).toBe(false);
		expect(canAdd(3, 2)).toBe(false);
		expect(canAdd(0, 0)).toBe(false);
	});
});

describe('readExpand', () => {
	it('takes each of its values', () => {
		expect(EXPANDS).toEqual(['all', 'many', 'one']);
		for (const value of EXPANDS) expect(readExpand(value)).toBe(value);
	});

	it('is `all` for anything else', () => {
		for (const value of [undefined, null, '', 'One', 'none', 1, true, false, {}, ['one']]) expect(readExpand(value)).toBe('all');
	});
});

describe('readStart', () => {
	it('takes each of its values', () => {
		expect(STARTS).toEqual(['closed', 'first', 'all']);
		for (const expand of ['all', 'many'] as const) for (const value of STARTS) expect(readStart(value, expand)).toBe(value);
	});

	it('is `closed` for anything else', () => {
		for (const value of [undefined, null, '', 'open', 'All', 0, true, {}, ['first']]) expect(readStart(value, 'all')).toBe('closed');
	});

	it('opens the first row, not all, where one row is open at a time', () => {
		expect(readStart('all', 'one')).toBe('first');
		expect(readStart('first', 'one')).toBe('first');
		expect(readStart('closed', 'one')).toBe('closed');
	});
});

describe('droppedFields', () => {
	const field = (key: unknown) => ({ field: key, meta: {} });

	it('is what readFields leaves out', () => {
		const fields = [field('a'), field(''), field('b'), field('a'), 7, field(3), field('b'), field('a')];

		expect(droppedFields(fields)).toEqual({ unnamed: 3, repeated: ['a', 'b'] });
		expect(readFields(fields).map((kept) => kept.field)).toEqual(['a', 'b']);
	});

	it('is nothing for sub-fields which are all there, and for options which hold no list', () => {
		for (const fields of [[field('a'), field('b')], [], null, undefined, 'a', {}]) expect(droppedFields(fields)).toEqual({ unnamed: 0, repeated: [] });
	});
});

describe('readSort and readText', () => {
	it('reads the key to sort by', () => {
		expect(readSort('day')).toBe('day');
		for (const value of [undefined, null, '', 0, {}, ['day']]) expect(readSort(value)).toBeNull();
	});

	it('reads text, trimmed, and nothing as null', () => {
		expect(readText('  Add a link ')).toBe('Add a link');
		for (const value of [undefined, null, '', '   ', 4, {}]) expect(readText(value)).toBeNull();
	});
});
