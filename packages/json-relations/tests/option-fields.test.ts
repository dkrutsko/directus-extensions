import { describe, expect, test } from 'vitest';
import {
	addRow,
	childrenOf,
	fromForm,
	listId,
	moveRow,
	OPTION_KEYS,
	optionFields,
	PLACE_KEYS,
	placeFields,
	placeFromForm,
	placeToForm,
	removeRow,
	rowAt,
	rowsOf,
	setRow,
	toForm,
} from '../src/shared/option-fields';
import { readFields, readOptions } from '../src/shared/options';

/** A project with no relation and no field: the options which are read here name no place under another. */
const NONE = { relations: [], fields: [] };

describe('the form of the options under Collections', () => {
	const fields = optionFields();

	test('has a field for every option but Collections, which is a tree of its own', () => {
		expect(fields.map((field) => field.field).sort()).toEqual(OPTION_KEYS.filter((key) => key !== 'collections').sort());
	});

	test('is a plain list: no sections to open, and nothing which belongs to one', () => {
		for (const field of fields) {
			expect(field.meta['interface'], field.field).not.toMatch(/^group-/);
			expect(field.meta['group'], field.field).toBeUndefined();
		}
	});

	test('the keys of the options are the ones the interface reads', () => {
		// Every key which `readOptions` hands out is an option, but for the places, which it reads out of Collections.
		const read = Object.keys(readOptions({}, NONE)).filter((key) => key !== 'places');
		expect([...read, 'collections'].sort()).toEqual([...OPTION_KEYS].sort());
	});

	test('the defaults the form shows are the ones the interface falls back to', () => {
		const shown = Object.fromEntries(fields.filter((field) => field.schema).map((field) => [field.field, field.schema!.default_value]));

		expect(shown).toEqual({
			allowDuplicates: false,
			enableSelect: true,
			enableCreate: false,
			enableSort: true,
			enableLink: false,
			limit: 15,
			viewLimit: -1,
		});
		expect(readOptions(shown, NONE)).toMatchObject({ ...shown, viewLimit: null });
		expect(readOptions({}, NONE)).toMatchObject({ ...shown, viewLimit: null });
	});

	test('every field is half as wide as the form, so they stand in pairs', () => {
		expect(fields.map((field) => field.meta['width'])).toEqual(fields.map(() => 'half'));
		expect(fields.length % 2).toBe(0);
	});

	test('the two fields of a row both have a note or neither, and a note is one short line', () => {
		for (let index = 0; index < fields.length; index += 2) {
			const [left, right] = [fields[index]!, fields[index + 1]!];
			const noted = (field: typeof left) => typeof field.meta['note'] === 'string';

			expect(noted(left), `${left.field} and ${right.field}`).toBe(noted(right));
		}

		for (const field of fields) expect(String(field.meta['note'] ?? '').length, field.field).toBeLessThanOrEqual(50);
	});

	test('Prefix and the label of the add button share the last row', () => {
		expect(fields.slice(-2).map((field) => field.field)).toEqual(['prefix', 'addLabel']);
	});

	test('Prefix offers the extra fields it is given', () => {
		const extra = readFields([{ field: 'role', name: 'role', type: 'string', meta: {} }]);
		const prefix = optionFields(extra).find((field) => field.field === 'prefix')!;
		const tree = (prefix.meta['options'] as { fields: { key: string; children?: { key: string; name: string }[] }[] }).fields;

		expect(tree.map((node) => node.key)).toEqual(['fields', 'collection', 'item']);
		expect(tree[0]!.children).toMatchObject([{ key: 'fields.role', name: 'Role' }]);
	});

	test('only its own options go in and come out, and Collections stays as stored', () => {
		const stored = { collections: [{ collection: 'teams' }], limit: 5, laterOption: 'kept' };

		expect(toForm(stored)).toEqual({ limit: 5 });
		expect(fromForm({ limit: 3, enableSort: false }, stored)).toEqual({
			collections: [{ collection: 'teams' }],
			limit: 3,
			enableSort: false,
			laterOption: 'kept',
		});
	});

	test('an option the form let go of is gone', () => {
		expect(fromForm({ maxItems: null }, { maxItems: 4, limit: 5 })).toEqual({});
	});
});

describe('the form of one place', () => {
	const choices = [
		{ text: 'Teams', value: 'teams' },
		{ text: 'People', value: 'people' },
	];

	const byKey = (fields: ReturnType<typeof placeFields>, key: string) => fields.find((field) => field.field === key)!;

	test('a collection is chosen from a dropdown of the collections on offer', () => {
		const field = byKey(placeFields('collection', choices, null, false), 'collection');

		expect(field.meta).toMatchObject({ interface: 'select-dropdown', required: true, readonly: false });
		expect((field.meta['options'] as { choices: unknown }).choices).toEqual(choices);
	});

	test('a place under another is chosen among fields, and has no collection of its own to choose', () => {
		const fields = placeFields('field', [{ text: 'Members → People', value: 'members' }], 'people', false);

		expect(fields.map((field) => field.field)).toEqual(['field', 'selectable', 'template', 'filter', 'fields']);
		expect(byKey(fields, 'field').meta['interface']).toBe('select-dropdown');
	});

	test('a field and the collection it lists are one choice, and no two of them are the same one', () => {
		const ids = [
			listId({ field: 'assets', collection: 'rooms' }),
			listId({ field: 'assets', collection: 'people' }),
			listId({ field: 'members', collection: 'people' }),
			// Whatever the keys are made of, two pairs never run together into the same choice.
			listId({ field: 'a', collection: 'b:c' }),
			listId({ field: 'a:b', collection: 'c' }),
		];

		expect(new Set(ids).size).toBe(ids.length);
		expect(listId({ field: 'assets', collection: 'rooms' })).toBe(listId({ field: 'assets', collection: 'rooms' }));
	});

	test('a place under another stores its field and the collection of what that lists', () => {
		const row = placeFromForm({ field: 'assets', collection: 'rooms', selectable: false }, { children: [{ field: 'shelves' }] });

		expect(row).toEqual({ field: 'assets', collection: 'rooms', selectable: false, children: [{ field: 'shelves' }] });
		expect(placeToForm(row)).toEqual({ field: 'assets', collection: 'rooms', selectable: false });
	});

	test('the template and the filter are told the collection of the items which are picked there', () => {
		const fields = placeFields('field', [], 'people', false);

		expect(byKey(fields, 'template').meta['options']).toMatchObject({ collectionName: 'people' });
		expect(byKey(fields, 'filter').meta['options']).toMatchObject({ collectionName: 'people' });
	});

	test('until something is chosen there is nothing a template, a filter or a field could be of', () => {
		const unchosen = placeFields('collection', choices, null, false);
		const chosen = placeFields('collection', choices, 'teams', false);

		for (const key of ['template', 'filter', 'fields']) {
			expect(byKey(unchosen, key).meta['hidden'], key).toBe(true);
			expect(byKey(chosen, key).meta['hidden'], key).toBe(false);
		}

		expect(byKey(unchosen, 'selectable').meta['hidden']).toBeUndefined();
	});

	test('a place with places under it cannot become another: they are fields of what it is', () => {
		expect(byKey(placeFields('collection', choices, 'teams', true), 'collection').meta['readonly']).toBe(true);
	});

	test('an item can be picked at a place unless that is switched off', () => {
		expect(byKey(placeFields('collection', choices, 'teams', false), 'selectable').schema).toEqual({ default_value: true });
	});

	test('the form edits every key of a place but the places under it', () => {
		const keys = new Set([...placeFields('collection', [], 'x', false), ...placeFields('field', [], 'x', false)].map((field) => field.field));
		expect([...keys].sort()).toEqual([...PLACE_KEYS].sort());
	});
});

describe('a place in and out of its form', () => {
	const ROLE = { field: 'role', name: 'role', type: 'string', meta: { field: 'role', type: 'string', interface: 'input', required: true } };
	const WEIGHT = {
		field: 'weight',
		name: 'Weight (kg)',
		type: 'integer',
		meta: { field: 'weight', type: 'integer', interface: 'input', name: 'Weight (kg)' },
	};

	const row = { field: 'members', template: '{{ name }}', selectable: false, fields: [ROLE, WEIGHT], children: [{ field: 'duties' }], later: 'kept' };

	test('the rows of Edit Fields are edited as the meta of a field', () => {
		expect(placeToForm(row)).toEqual({ field: 'members', template: '{{ name }}', selectable: false, fields: [ROLE.meta, WEIGHT.meta] });
	});

	test('and are stored in the shape of a field, as the stock Repeater stores its own', () => {
		expect(placeFromForm(placeToForm(row), row)).toEqual(row);
	});

	test('the places under it and the keys this version does not know stay through the form', () => {
		const next = placeFromForm({ field: 'members', selectable: true }, row);

		expect(next['children']).toEqual([{ field: 'duties' }]);
		expect(next['later']).toBe('kept');
	});

	test('what the form holds nothing for is left out of the row', () => {
		expect(placeFromForm({ collection: 'teams', template: null, filter: undefined, fields: [], selectable: false }, {})).toEqual({
			collection: 'teams',
			selectable: false,
		});
		expect(placeFromForm({ collection: 'teams', template: '' }, { collection: 'teams', template: '{{ name }}' })).toEqual({ collection: 'teams' });
	});

	test('a row of Edit Fields made here reads back as the field it describes', () => {
		const meta = { field: 'start_date', type: 'date', interface: 'datetime', note: 'From when' };
		const next = placeFromForm({ collection: 'teams', fields: [meta] }, {});

		expect(next['fields']).toEqual([{ field: 'start_date', name: 'start_date', type: 'date', meta }]);
		expect(readFields(next['fields'])[0]).toMatchObject({ field: 'start_date', name: 'Start Date', type: 'date' });
	});

	test('a row which only has the outer keys, as written by hand, is opened with them', () => {
		expect(placeToForm({ collection: 'teams', fields: [{ field: 'role', name: 'Role', type: 'string' }] })['fields']).toEqual([
			{ field: 'role', type: 'string', name: 'Role' },
		]);
	});
});

describe('the tree of Collections', () => {
	const stored = [
		{ collection: 'teams', children: [{ field: 'members', children: [{ field: 'duties' }] }, { field: 'guests' }] },
		{ collection: 'people' },
		{ collection: 'rooms' },
	];

	const names = (rows: Record<string, unknown>[]): unknown[] => rows.map((row) => [row['collection'] ?? row['field'], ...names(childrenOf(row))]);

	test('the rows are read out of the options, and a collection which is only its name is a row', () => {
		expect(rowsOf({ collections: stored })).toEqual(stored);
		expect(rowsOf({ collections: ['teams', { collection: 'people' }, 4, null, ''] })).toEqual([{ collection: 'teams' }, { collection: 'people' }]);
		expect(rowsOf({})).toEqual([]);
		expect(rowsOf(null)).toEqual([]);
	});

	test('a place is found by where it is', () => {
		expect(rowAt(stored, [0])?.['collection']).toBe('teams');
		expect(rowAt(stored, [0, 0, 0])).toEqual({ field: 'duties' });
		expect(rowAt(stored, [0, 1])).toEqual({ field: 'guests' });
		expect(rowAt(stored, [0, 5])).toBeNull();
		expect(rowAt(stored, [1, 0])).toBeNull();
		expect(rowAt(stored, [])).toBeNull();
	});

	test('a collection is added at the end, and a field at the end of those under its place', () => {
		expect(names(addRow(stored, [], { collection: 'duties' })).at(-1)).toEqual(['duties']);
		expect(names(addRow(stored, [1], { field: 'duties' }))[1]).toEqual(['people', ['duties']]);
		expect(names(addRow(stored, [0, 0], { field: 'notes' }))[0]).toEqual(['teams', ['members', ['duties'], ['notes']], ['guests']]);
	});

	test('a place is replaced where it is, with what is under the new row', () => {
		const next = setRow(stored, [0, 0], { field: 'members', selectable: false, children: [{ field: 'duties' }] });

		expect(rowAt(next, [0, 0])).toMatchObject({ selectable: false });
		expect(names(next)).toEqual(names(stored));
	});

	test('a place is removed with everything under it', () => {
		expect(names(removeRow(stored, [0, 0]))[0]).toEqual(['teams', ['guests']]);
		expect(names(removeRow(stored, [0]))).toEqual([['people'], ['rooms']]);
	});

	test('a place whose last place under it is removed has no list of them left', () => {
		const next = removeRow(removeRow(stored, [0, 1]), [0, 0]);

		expect(next[0]).toEqual({ collection: 'teams' });
		expect(rowAt(removeRow(stored, [0, 0, 0]), [0, 0])).toEqual({ field: 'members' });
	});

	const first = (rows: unknown) => names(rows as never).map((row) => (row as unknown[])[0]);

	test('a place moves to another place among the rows beside it, with what is under it, and the rows between close the gap', () => {
		expect(first(moveRow(stored, [1], 0))).toEqual(['people', 'teams', 'rooms']);
		expect(first(moveRow(stored, [0], 2))).toEqual(['people', 'rooms', 'teams']);
		expect(first(moveRow(stored, [2], 0))).toEqual(['rooms', 'teams', 'people']);
		expect(names(moveRow(stored, [0], 2))[2]).toEqual(names(stored)[0]);
		expect(names(moveRow(stored, [0, 0], 1))[0]).toEqual(['teams', ['guests'], ['members', ['duties']]]);
	});

	test('a move to where it is, or to no place among the rows beside it, changes nothing', () => {
		expect(moveRow(stored, [0], 0)).toEqual(stored);
		expect(moveRow(stored, [0], -1)).toEqual(stored);
		expect(moveRow(stored, [2], 3)).toEqual(stored);
		expect(moveRow(stored, [1], 0.5)).toEqual(stored);
		expect(moveRow(stored, [7], 0)).toEqual(stored);
	});

	test('no change touches the rows it is given', () => {
		const before = JSON.stringify(stored);

		addRow(stored, [0], { field: 'x' });
		setRow(stored, [0, 0], { field: 'y' });
		removeRow(stored, [0, 1]);
		moveRow(stored, [0, 0], 1);

		expect(JSON.stringify(stored)).toBe(before);
	});
});
