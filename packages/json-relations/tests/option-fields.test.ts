import { describe, expect, test } from 'vitest';
import { fromForm, OPTION_KEYS, optionFields, toForm } from '../src/shared/option-fields';
import { readFields, readOptions } from '../src/shared/options';

const byKey = (stored: unknown, key: string) => optionFields(stored).find((field) => field.field === key)!;

describe('the options form', () => {
	test('has a field for every option, and each sits in a section', () => {
		const fields = optionFields({});
		const sections = fields.filter((field) => field.meta['interface'] === 'group-detail').map((field) => field.field);

		for (const key of OPTION_KEYS) {
			const field = fields.find((entry) => entry.field === key);

			expect(field, key).toBeDefined();
			expect(sections, key).toContain(field!.meta['group']);
		}

		expect(fields).toHaveLength(OPTION_KEYS.length + sections.length);
	});

	test('the keys of the options are the ones the interface reads', () => {
		const stored = Object.fromEntries(OPTION_KEYS.map((key) => [key, undefined]));
		expect(Object.keys(stored).sort()).toEqual([...OPTION_KEYS].sort());

		// Every key which `readOptions` hands out is an option of the form, but for the settings, which it reads into a map.
		const read = Object.keys(readOptions({})).filter((key) => key !== 'settings');
		expect([...read, 'collectionSettings'].sort()).toEqual([...OPTION_KEYS].sort());
	});

	test('the defaults the form shows are the ones the interface falls back to', () => {
		const shown = Object.fromEntries(
			optionFields({})
				.filter((field) => field.schema)
				.map((field) => [field.field, field.schema!.default_value]),
		);

		expect(shown).toEqual({
			allowDuplicates: false,
			enableSelect: true,
			enableCreate: false,
			enableSort: true,
			enableLink: false,
			limit: 15,
			viewLimit: -1,
		});
		expect(readOptions(shown)).toMatchObject({ ...shown, viewLimit: null });
		expect(readOptions({})).toMatchObject({ ...shown, viewLimit: null });
	});

	test('a row of Collection Settings picks its collection among those of the field', () => {
		const rows = byKey({ collections: ['teams', 'people'] }, 'collectionSettings').meta['options'] as {
			fields: { field: string; meta: Record<string, any> }[];
		};
		const collection = rows.fields.find((field) => field.field === 'collection')!;

		expect(collection.meta['options'].choices).toEqual([
			{ text: 'teams', value: 'teams' },
			{ text: 'people', value: 'people' },
		]);

		expect(rows.fields.map((field) => field.field)).toEqual(['collection', 'direct', 'template', 'filter', 'through', 'throughField', 'throughFilter']);
	});

	test('the collections are named as the app names them', () => {
		const fields = optionFields({ collections: ['people'] }, (collection) => collection.toUpperCase());
		const rows = fields.find((field) => field.field === 'collectionSettings')!.meta['options'] as { fields: { meta: Record<string, any> }[] };

		expect(rows.fields[0]!.meta['options'].choices).toEqual([{ text: 'PEOPLE', value: 'people' }]);
	});

	test('the fields of a row find their collection in the same row', () => {
		const rows = (byKey({}, 'collectionSettings').meta['options'] as { fields: { field: string; meta: Record<string, any> }[] }).fields;
		const optionsOf = (key: string) => rows.find((field) => field.field === key)!.meta['options'];

		expect(optionsOf('template').collectionField).toBe('collection');
		expect(optionsOf('filter').collectionField).toBe('collection');
		expect(optionsOf('throughFilter').collectionField).toBe('collection');
		expect(optionsOf('throughField').collectionField).toBe('through');
	});

	test('Prefix offers the extra fields as they are right now', () => {
		const stored = { fields: [{ field: 'role', name: 'role', type: 'string', meta: {} }] };
		const tree = (byKey(stored, 'prefix').meta['options'] as { fields: { key: string; children?: { key: string; name: string }[] }[] }).fields;

		expect(tree.map((node) => node.key)).toEqual(['fields', 'collection', 'item']);
		expect(tree[0]!.children).toMatchObject([{ key: 'fields.role', name: 'Role' }]);
	});
});

describe('the rows of Edit Fields', () => {
	const stored = {
		collections: ['people'],
		fields: [
			{ field: 'role', name: 'role', type: 'string', meta: { field: 'role', type: 'string', interface: 'input', width: 'half', required: true } },
			{ field: 'weight', name: 'Weight (kg)', type: 'integer', meta: { field: 'weight', type: 'integer', interface: 'input', name: 'Weight (kg)' } },
		],
	};

	test('are edited as the meta of a field', () => {
		expect(toForm(stored)['fields']).toEqual([stored.fields[0]!.meta, stored.fields[1]!.meta]);
	});

	test('are stored in the shape of a field, as the stock Repeater stores its own', () => {
		expect(fromForm(toForm(stored), stored)).toEqual(stored);
	});

	test('a row made here reads back as the field it describes', () => {
		const form = { fields: [{ field: 'start_date', type: 'date', interface: 'datetime', note: 'From when' }] };
		const next = fromForm(form, null);

		expect(next['fields']).toEqual([{ field: 'start_date', name: 'start_date', type: 'date', meta: form.fields[0] }]);
		expect(readFields(next['fields'])[0]).toMatchObject({ field: 'start_date', name: 'Start Date', type: 'date' });
	});

	test('a row which only has the outer keys, as written by hand, is opened with them', () => {
		expect(toForm({ fields: [{ field: 'role', name: 'Role', type: 'string' }] })['fields']).toEqual([{ field: 'role', type: 'string', name: 'Role' }]);
	});
});

describe('what goes in and out of the form', () => {
	test('only the options go in: not what the form would not know as a field', () => {
		expect(toForm({ limit: 5, group_display: 'x', somethingElse: true })).toEqual({ limit: 5 });
	});

	test('only the options come out of the form, and an option the form let go of is gone', () => {
		const next = fromForm({ collections: ['people'], group_items: null, enableSort: false }, { limit: 5, collections: ['teams'] });
		expect(next).toEqual({ collections: ['people'], enableSort: false });
	});

	test('a stored key which is no option of this version stays', () => {
		expect(fromForm({ limit: 3 }, { limit: 5, laterOption: 'kept' })).toEqual({ limit: 3, laterOption: 'kept' });
	});
});
