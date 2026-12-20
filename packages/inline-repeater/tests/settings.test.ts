import { describe, expect, test } from 'vitest';
import { asText } from '../src/rows';
import {
	DEFAULT,
	defaultValue,
	displayForm,
	DROPPED,
	droppedText,
	fromSettings,
	KEPT,
	literal,
	lostSortText,
	settingsForm,
	subFieldForm,
	toSettings,
	TYPED,
	TYPES,
} from '../src/settings';
import { english } from '../src/texts';

const plain = (_: string, fallback: string) => fallback;

// What the settings of the stock Repeater store for two sub-fields.
const stored = {
	template: '{{service}} · {{url}}',
	addLabel: 'Add a link',
	sort: 'service',
	fields: [
		{
			field: 'service',
			name: 'service',
			type: 'string',
			meta: {
				field: 'service',
				type: 'string',
				width: 'half',
				required: true,
				note: 'Where it lives',
				interface: 'select-dropdown',
				options: { choices: [{ text: 'Video', value: 'video' }] },
				display: null,
				display_options: null,
			},
		},
		{ field: 'url', name: 'url', type: 'string', meta: { field: 'url', type: 'string', interface: 'input' } },
	],
};

describe('toSettings', () => {
	test('gives the sub-field editor one flat row per definition: its meta', () => {
		const values = toSettings(stored);
		expect(values['template']).toBe('{{service}} · {{url}}');
		expect(values['addLabel']).toBe('Add a link');
		expect(values['sort']).toBe('service');
		expect(values['limit']).toBeNull();
		expect(values['fields']).toEqual([stored.fields[0]!.meta, stored.fields[1]!.meta]);
	});

	test('leaves the confirmation out when it was never set, so the form shows its default', () => {
		expect(toSettings(stored)).not.toHaveProperty('confirmRemove');
		expect(toSettings({ confirmRemove: false })['confirmRemove']).toBe(false);
		expect(toSettings({ confirmRemove: 'no' })).not.toHaveProperty('confirmRemove');
	});

	test('leaves the way rows open out when it was never set, or is none it knows, so the form shows its default', () => {
		expect(toSettings(stored)).not.toHaveProperty('expand');
		for (const expand of ['multiple', 'single']) expect(toSettings({ expand })['expand']).toBe(expand);
		for (const expand of ['two', 'no-buttons', '', false, 1, null]) expect(toSettings({ expand })).not.toHaveProperty('expand');
	});

	test('leaves the switch of the two buttons out when it was never set, so the form shows its default', () => {
		expect(toSettings(stored)).not.toHaveProperty('toggleAll');
		expect(toSettings({ toggleAll: false })['toggleAll']).toBe(false);
		expect(toSettings({ toggleAll: true })['toggleAll']).toBe(true);
		expect(toSettings({ toggleAll: 'no' })).not.toHaveProperty('toggleAll');
	});

	test('has no rows for options without sub-fields, whatever they hold', () => {
		for (const options of [null, undefined, 'text', {}, { fields: [] }, { fields: 'x' }, { fields: [null, 3] }]) {
			expect(toSettings(options)['fields']).toBeNull();
		}
	});

	test('takes the key and the type from the definition when its meta lacks them', () => {
		const values = toSettings({ fields: [{ field: 'a', type: 'integer', meta: { width: 'half' } }] });
		expect(values['fields']).toEqual([{ width: 'half', field: 'a', type: 'integer' }]);
	});
});

describe('fromSettings', () => {
	test('stores what the stock Repeater stores, unchanged by a way through the form', () => {
		expect(fromSettings(stored, toSettings(stored))).toEqual(stored);
		expect(fromSettings(stored, {})).toEqual(stored);
		expect(fromSettings(stored, null)).toEqual(stored);
	});

	test('takes what the form changed, and stores nothing for an option which was not touched', () => {
		// The form reports all of its values with the one which changed.
		const next = fromSettings(stored, { ...toSettings(stored), limit: 3 });
		expect(next).toEqual({ ...stored, limit: 3 });
		expect(next['fields']).toBe(stored.fields);
		expect(fromSettings({}, { ...toSettings({}), template: '{{a}}' })).toEqual({ template: '{{a}}' });
	});

	test('stores null for an option which was cleared', () => {
		expect(fromSettings(stored, { ...toSettings(stored), sort: null })).toEqual({ ...stored, sort: null });
	});

	test('keeps options the form does not know', () => {
		const next = fromSettings({ ...stored, placeholder: 'Nothing yet', other: { a: 1 } }, { sort: null });
		expect(next['placeholder']).toBe('Nothing yet');
		expect(next['other']).toEqual({ a: 1 });
		expect(next['sort']).toBeNull();
	});

	test('turns a new row of the editor into a definition named by its key', () => {
		const row = { field: 'day', type: 'string', width: 'half', interface: 'input' };
		const next = fromSettings(null, { fields: [row] });
		expect(next['fields']).toEqual([{ field: 'day', name: 'day', type: 'string', meta: row }]);
	});

	test('stores an empty list of sub-fields when the last one is removed', () => {
		expect(fromSettings(stored, { fields: null })['fields']).toEqual([]);
		expect(fromSettings(stored, { fields: [] })['fields']).toEqual([]);
	});

	test('stores the confirmation when it is switched off', () => {
		expect(fromSettings(stored, { confirmRemove: false })['confirmRemove']).toBe(false);
		expect(fromSettings(stored, {})).not.toHaveProperty('confirmRemove');
	});

	test('stores the way rows open when it is chosen, and the default when it is chosen again', () => {
		expect(fromSettings(stored, { expand: 'single' })['expand']).toBe('single');
		expect(fromSettings({ ...stored, expand: 'single' }, { expand: 'multiple' })['expand']).toBe('multiple');
		expect(fromSettings(stored, {})).not.toHaveProperty('expand');
	});

	test('keeps a way to open rows which it does not know, until another is chosen', () => {
		expect(fromSettings({ ...stored, expand: 'two' }, { limit: 4 })['expand']).toBe('two');
		expect(fromSettings({ ...stored, expand: 'two' }, { expand: 'single' })['expand']).toBe('single');
	});

	test('stores the switch of the two buttons when it is set, and keeps it where one row is open at a time', () => {
		expect(fromSettings(stored, { toggleAll: false })['toggleAll']).toBe(false);
		expect(fromSettings({ ...stored, toggleAll: false }, { toggleAll: true })['toggleAll']).toBe(true);
		expect(fromSettings(stored, { limit: 2 })).not.toHaveProperty('toggleAll');
		// The form has no switch there, and what is stored is back when several rows open again.
		expect(fromSettings({ ...stored, toggleAll: false }, { expand: 'single' })).toMatchObject({ expand: 'single', toggleAll: false });
	});

	test('takes only the sub-fields which are rows of the editor', () => {
		const next = fromSettings({}, { fields: [null, 'x', 3, ['a'], { field: 'a', type: 'string' }] })['fields'];
		expect(next).toEqual([{ field: 'a', name: 'a', type: 'string', meta: { field: 'a', type: 'string' } }]);
		expect(fromSettings(stored, { fields: 'x' })['fields']).toEqual([]);
	});
});

describe('a definition which was written by hand in another shape', () => {
	test('shows the key and the type its meta has where it has none of its own', () => {
		const [row] = toSettings({ fields: [{ meta: { field: 'a', type: 'integer', width: 'half' } }] })['fields'] as Record<string, unknown>[];
		expect(row).toEqual({ field: 'a', type: 'integer', width: 'half' });
	});

	test('keeps a name which a row of the editor carries itself', () => {
		const [definition] = fromSettings({}, { fields: [{ field: 'a', type: 'string', name: 'Shown' }] })['fields'] as Record<string, unknown>[];
		expect(definition!['name']).toBe('Shown');
	});

	test('stores no default, and no empty `schema`, for a default of `null`', () => {
		const handmade = { fields: [{ field: 'a', name: 'a', type: 'string', meta: { field: 'a', type: 'string' }, schema: { default_value: null } }] };
		const rows = toSettings(handmade)['fields'] as Record<string, unknown>[];
		const [definition] = fromSettings(handmade, { fields: [{ ...rows[0], width: 'half' }] })['fields'] as Record<string, unknown>[];

		expect(definition).not.toHaveProperty('schema');
		expect(definition!['meta']).toEqual({ field: 'a', type: 'string', width: 'half' });
	});
});

describe('the default value of a sub-field', () => {
	const typed = (type: string, schema?: object) => ({ fields: [{ field: 'a', name: 'a', type, meta: { field: 'a', type }, ...(schema ? { schema } : {}) }] });
	const row = (options: unknown) => (toSettings(options)['fields'] as Record<string, unknown>[])[0]!;
	const after = (options: unknown, edit: object) =>
		(fromSettings(options, { fields: [{ ...row(options), ...edit }] })['fields'] as Record<string, unknown>[])[0]!;

	test('is text in the editor: text as it is, anything else as JSON, nothing as no key', () => {
		expect(asText('video')).toBe('video');
		expect(asText(3)).toBe('3');
		expect(asText(false)).toBe('false');
		expect(asText(['a', 1])).toBe('["a",1]');
		expect(asText(null)).toBe('');
		expect(asText(undefined)).toBe('');

		expect(row(typed('string', { default_value: 'video' }))[DEFAULT]).toBe('video');
		expect(row(typed('integer', { default_value: 3 }))[DEFAULT]).toBe('3');
		expect(row(typed('string'))).not.toHaveProperty(DEFAULT);
		expect(row(typed('string', { default_value: null }))).not.toHaveProperty(DEFAULT);
	});

	test('is read by the type of the sub-field', () => {
		expect(defaultValue('video', 'string')).toBe('video');
		expect(defaultValue('3', 'string')).toBe('3');
		expect(defaultValue(' 3 ', 'integer')).toBe(3);
		expect(defaultValue('2.5', 'float')).toBe(2.5);
		expect(defaultValue('-4', 'float')).toBe(-4);
		expect(defaultValue('TRUE', 'boolean')).toBe(true);
		expect(defaultValue('false', 'boolean')).toBe(false);
		expect(defaultValue('["a", "b"]', 'json')).toEqual(['a', 'b']);
		expect(defaultValue('{"a": 1}', 'json')).toEqual({ a: 1 });
		expect(defaultValue('["a"]', 'csv')).toEqual(['a']);
		expect(defaultValue('{"type": "Point", "coordinates": [0, 0]}', 'geometry')).toEqual({ type: 'Point', coordinates: [0, 0] });
		expect(defaultValue('2026-01-01', 'date')).toBe('2026-01-01');
	});

	test('keeps text as it was typed, spaces included, and what is no text as it is', () => {
		expect(defaultValue('  two words ', 'string')).toBe('  two words ');
		expect(defaultValue(' {not json ', 'json')).toBe(' {not json ');
		expect(defaultValue(5, 'integer')).toBe(5);
		expect(defaultValue(false, 'boolean')).toBe(false);
		expect(defaultValue(['a'], 'json')).toEqual(['a']);
	});

	test('keeps the number of a big integer and of a decimal as text, as the app holds their values', () => {
		expect(defaultValue('-4', 'decimal')).toBe('-4');
		expect(defaultValue(' 1.50 ', 'decimal')).toBe('1.50');
		expect(defaultValue('9007199254740993', 'bigInteger')).toBe('9007199254740993');
		expect(defaultValue('soon', 'bigInteger')).toBe('soon');

		expect(after(typed('bigInteger'), { [DEFAULT]: '9007199254740993' })['schema']).toEqual({ default_value: '9007199254740993' });
		// One which was written by hand as a number stays one while nobody retypes it.
		expect(after(typed('decimal', { default_value: 1.5 }), { width: 'half' })['schema']).toEqual({ default_value: 1.5 });
		expect(after(typed('integer', { default_value: 5 }), { type: 'decimal' })['schema']).toEqual({ default_value: '5' });
	});

	test('keeps as text what does not read as its type asks, and takes no text for no default', () => {
		expect(defaultValue('many', 'integer')).toBe('many');
		expect(defaultValue('yes', 'boolean')).toBe('yes');
		expect(defaultValue('{not json', 'json')).toBe('{not json');
		for (const type of ['string', 'integer', 'boolean', 'json'])
			for (const text of ['', '   ', null, undefined]) expect(defaultValue(text, type)).toBeUndefined();
	});

	test('is stored as `schema.default_value` of the definition, never in its meta', () => {
		const stored = after(typed('integer'), { [DEFAULT]: '5' });

		expect(stored['schema']).toEqual({ default_value: 5 });
		expect(stored['meta']).toEqual({ field: 'a', type: 'integer' });
		expect(JSON.stringify(stored)).not.toContain(KEPT);
	});

	test('is read anew when only the type of the sub-field is changed', () => {
		// The text "5" under a text sub-field is text; under a number it is a number, though nobody retyped it.
		expect(after(typed('string', { default_value: '5' }), { type: 'integer' })['schema']).toEqual({ default_value: 5 });
		expect(after(typed('integer', { default_value: 5 }), { type: 'string' })['schema']).toEqual({ default_value: '5' });
		expect(after(typed('string', { default_value: 'true' }), { type: 'boolean' })['schema']).toEqual({ default_value: true });
		expect(after(typed('string', { default_value: 'many' }), { type: 'integer' })['schema']).toEqual({ default_value: 'many' });
	});

	test('carries the type it was stored under through the editor, and never stores that', () => {
		expect(row(typed('integer', { default_value: 5 }))[TYPED]).toBe('integer');
		expect(row(typed('string'))).not.toHaveProperty(TYPED);

		const stored = after(typed('integer', { default_value: 5 }), { width: 'half' });
		expect(JSON.stringify(stored)).not.toContain(TYPED);
		expect(stored['meta']).toEqual({ field: 'a', type: 'integer', width: 'half' });
	});

	test('follows a change of the type made with it', () => {
		expect(after(typed('string', { default_value: '5' }), { type: 'integer', [DEFAULT]: '6' })['schema']).toEqual({ default_value: 6 });
	});

	test('takes the key away when the text is emptied, and the schema when nothing else is in it', () => {
		expect(after(typed('string', { default_value: 'video' }), { [DEFAULT]: '' })).not.toHaveProperty('schema');
		expect(after(typed('string', { default_value: 'video' }), { [DEFAULT]: null })).not.toHaveProperty('schema');
		expect(after(typed('string', { default_value: 'video', max_length: 20 }), { [DEFAULT]: '' })['schema']).toEqual({ max_length: 20 });
	});

	test('keeps other keys of the schema, and a default which was not touched as it was stored', () => {
		expect(after(typed('string', { default_value: 'video', max_length: 20 }), { [DEFAULT]: 'photos' })['schema']).toEqual({
			default_value: 'photos',
			max_length: 20,
		});

		// A list as the default of a text sub-field, written by hand: another edit of the row leaves it a list.
		const odd = typed('string', { default_value: ['a', 'b'] });
		expect(row(odd)[DEFAULT]).toBe('["a","b"]');
		expect(after(odd, { width: 'half' })['schema']).toEqual({ default_value: ['a', 'b'] });
		expect(after(odd, { [DEFAULT]: '["a"]' })['schema']).toEqual({ default_value: '["a"]' });
	});

	test('stores read-only and hidden in the meta, where the form of a row reads them', () => {
		const stored = after(typed('string'), { readonly: true, hidden: true });
		expect(stored['meta']).toEqual({ field: 'a', type: 'string', readonly: true, hidden: true });
		expect(row({ fields: [stored] })).toMatchObject({ readonly: true, hidden: true });
	});
});

describe('conditions of a sub-field, which only the raw options can write', () => {
	const conditions = [{ name: 'Simple rows need no detail', rule: { kind: { _eq: 'simple' } }, required: false, hidden: true }];
	const options = { fields: [{ field: 'detail', name: 'detail', type: 'string', meta: { field: 'detail', type: 'string', required: true, conditions } }] };
	const rows = () => toSettings(options)['fields'] as Record<string, unknown>[];
	const back = (edited: Record<string, unknown>[]) => (fromSettings(options, { fields: edited })['fields'] as { meta: Record<string, unknown> }[])[0]!;

	test('are in the row of the editor, which is the meta of the sub-field', () => {
		expect(rows()[0]!['conditions']).toEqual(conditions);
	});

	test('are stored as they were when another input of the sub-field is edited, when it is renamed and when it is moved', () => {
		expect(back([{ ...rows()[0]!, width: 'half' }]).meta['conditions']).toEqual(conditions);
		expect(back([{ ...rows()[0]!, field: 'more' }]).meta).toMatchObject({ field: 'more', conditions });

		const second = { field: 'kind', type: 'string' };
		const moved = fromSettings(options, { fields: [second, rows()[0]!] })['fields'] as { field: string; meta: Record<string, unknown> }[];
		expect(moved.map((entry) => entry.field)).toEqual(['kind', 'detail']);
		expect(moved[1]!.meta['conditions']).toEqual(conditions);
	});
});

describe('the options form of the display', () => {
	const inherited = { fields: stored.fields, template: '{{service}} · {{url}}' };

	test('offers what to show, a template and how many rows, two to a line, with a note under each', () => {
		const form = displayForm(english, inherited);

		// The template under the key of the stock Formatted JSON value display, and with its name.
		expect(form.map((field) => field.field)).toEqual(['show', 'format', 'limit']);
		expect(form[1]!.name).toBe('Display Template');
		expect(form.map((field) => field.meta['width'])).toEqual(['half', 'half', 'half']);
		for (const field of form) expect(field.meta['note'], field.field).toEqual(expect.stringMatching(/\S/));
	});

	test('shows the summaries until it is set otherwise', () => {
		const show = displayForm(english, inherited)[0]!;

		expect(show.schema).toEqual({ default_value: 'rows' });
		expect((show.meta['options'] as { choices: { value: string }[] }).choices.map((choice) => choice.value)).toEqual(['rows', 'count']);
	});

	test('shows the template of the interface as the placeholder of its own, and hides its own while the rows are counted', () => {
		const template = (options: unknown) => displayForm(english, options)[1]!;

		expect((template(inherited).meta['options'] as { placeholder: string }).placeholder).toBe('{{service}} · {{url}}');
		expect((template({ fields: stored.fields }).meta['options'] as { placeholder: string }).placeholder).toBe('{{service}}');
		for (const options of [null, undefined, {}, 'x']) expect((template(options).meta['options'] as { placeholder: string }).placeholder).toBe('{{key}}');
		expect(template(inherited).meta['conditions']).toEqual([{ rule: { show: { _eq: 'count' } }, hidden: true }]);
	});

	test('shows three rows until it is set otherwise, and does not ask how many while the rows are counted', () => {
		const limit = displayForm(english, inherited)[2]!;

		expect(limit.schema).toEqual({ default_value: 3 });
		expect(limit.type).toBe('integer');
		expect((limit.meta['options'] as { min: number }).min).toBe(1);
		expect(limit.meta['conditions']).toEqual([{ rule: { show: { _eq: 'count' } }, hidden: true }]);
	});
});

describe('droppedText', () => {
	const field = (key: unknown) => ({ field: key, name: key, type: 'string', meta: {} });

	test('is empty while every sub-field has a key of its own, and for options without sub-fields', () => {
		for (const fields of [stored.fields, [], null, undefined, 'x', {}]) expect(droppedText(english, fields)).toBe('');
	});

	test('counts the entries without a key', () => {
		expect(droppedText(english, [field('a'), field(''), field(null), 4, null])).toBe('Sub-fields without a key are left out of the rows: 4.');
	});

	test('prints a key as it is written, whatever Markdown or HTML would make of it', () => {
		const text = (key: string) => droppedText(english, [field(key), field(key)]);

		expect(text('first_name')).toBe('A key can be used once. Only the first sub-field is kept for: first\\_name.');
		expect(text('[x](https://example.com)')).toContain('\\[x\\]\\(https\\:\\/\\/example\\.com\\)');
		expect(text('__draft__')).toContain('\\_\\_draft\\_\\_');
		expect(text('<b>a</b>')).toContain('\\<b\\>a\\<\\/b\\>');
		expect(text('a&amp;b')).toContain('a\\&amp\\;b');
		expect(text('plain')).toContain('kept for: plain.');
	});

	test('gives every sign of punctuation a backslash, so an address is no link either, and keeps a key on one line', () => {
		expect(literal('http://example.com/x')).toBe('http\\:\\/\\/example\\.com\\/x');
		expect(literal('www.example.com')).toBe('www\\.example\\.com');
		expect(literal('a@example.com')).toBe('a\\@example\\.com');
		expect(literal('a\n\n    b  \n\tc')).toBe('a b c');
		expect(literal('back\\slash')).toBe('back\\\\slash');
		expect(literal('Größe 2')).toBe('Größe 2');

		// Every sign of punctuation of ASCII, and none of its letters and digits.
		const signs = Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index)).filter((sign) => /[^A-Za-z0-9 ]/.test(sign));
		expect(signs).toHaveLength(32);
		for (const sign of signs) expect(literal(sign)).toBe(`\\${sign}`);
		expect(literal('azAZ09')).toBe('azAZ09');
	});

	test('names each key which is used again, once', () => {
		expect(droppedText(english, [field('a'), field('b'), field('a'), field('a'), field('b')])).toBe(
			'A key can be used once. Only the first sub-field is kept for: a, b.',
		);
	});
});

describe('lostSortText', () => {
	test('is empty without a sort, and for one which names a sub-field', () => {
		for (const sort of [undefined, null, '', 3, 'service', 'url']) expect(lostSortText(english, { ...stored, sort })).toBe('');
		for (const options of [null, undefined, 'x', []]) expect(lostSortText(english, options)).toBe('');
	});

	test('names the key which is no sub-field, as it is written', () => {
		expect(lostSortText(english, { ...stored, sort: 'opens_at' })).toBe(
			'The rows are sorted by opens\\_at, which is not one of the sub-fields. Choose a sub-field, or Manual to move rows by hand.',
		);
		expect(lostSortText(english, { sort: 'url' })).toContain('sorted by url,');
	});

	test('stands in the notice of the settings form, after what is said about sub-fields which are left out', () => {
		const noticeOf = (options: object) => {
			const notice = settingsForm(english, plain, options).find((field) => field.field === DROPPED);
			return notice ? (notice.meta['options'] as { text: string }).text : null;
		};

		expect(noticeOf(stored)).toBeNull();
		expect(noticeOf({ ...stored, sort: 'url' })).toBeNull();
		expect(noticeOf({ ...stored, sort: 'gone' })).toBe(lostSortText(english, { ...stored, sort: 'gone' }));
		expect(noticeOf({ fields: [...stored.fields, stored.fields[0]], sort: 'gone' })).toBe(
			`${droppedText(english, [...stored.fields, stored.fields[0]])} ${lostSortText(english, { ...stored, sort: 'gone' })}`,
		);
	});
});

describe('the start is shown as it counts', () => {
	test('leaves it out when it was never set, or is none it knows', () => {
		expect(toSettings(stored)).not.toHaveProperty('start');
		for (const start of ['closed', 'first', 'opened']) expect(toSettings({ start })['start']).toBe(start);
		for (const start of ['open', 'all', '', true, 1, null]) expect(toSettings({ start })).not.toHaveProperty('start');
	});

	test('shows the first row open for all rows open where one row is open at a time', () => {
		expect(toSettings({ expand: 'single', start: 'opened' })['start']).toBe('first');
		expect(toSettings({ expand: 'single', start: 'closed' })['start']).toBe('closed');
	});

	test('keeps what is stored until another start is chosen, so it is back when several rows open again', () => {
		const single = { ...stored, expand: 'single', start: 'opened' };

		expect(fromSettings(single, { start: 'first', limit: 3 })['start']).toBe('opened');
		expect(fromSettings(single, { expand: 'multiple' })).toMatchObject({ expand: 'multiple', start: 'opened' });
		expect(fromSettings(single, { start: 'closed' })['start']).toBe('closed');
	});

	test('stores a start which is chosen', () => {
		expect(fromSettings(stored, { start: 'first' })['start']).toBe('first');
		expect(fromSettings(stored, {})).not.toHaveProperty('start');
	});

	test('never stores the notice', () => {
		expect(fromSettings(stored, { [DROPPED]: 'x' })).not.toHaveProperty(DROPPED);
	});
});

describe('what was written by hand survives the editor', () => {
	const handmade = {
		fields: [
			{ field: 'kind', name: 'kind', type: 'string', meta: { field: 'kind', type: 'string' }, schema: { default_value: 'video' } },
			{ field: 'url', name: 'Web address', type: 'string', meta: { field: 'url', type: 'string' } },
		],
	};

	test('carries a default value and a name of its own through the editor', () => {
		const rows = toSettings(handmade)['fields'] as Record<string, unknown>[];
		expect(rows[0]![KEPT]).toEqual({ schema: { default_value: 'video' } });
		expect(rows[1]![KEPT]).toEqual({ name: 'Web address' });
		expect(fromSettings(handmade, { fields: rows })['fields']).toEqual(handmade.fields);
	});

	test('keeps them when the sub-field is renamed, moved or edited', () => {
		const [kind, url] = toSettings(handmade)['fields'] as Record<string, unknown>[];
		const next = fromSettings(handmade, {
			fields: [
				{ ...url, width: 'half' },
				{ ...kind, field: 'sort_of' },
			],
		})['fields'] as Record<string, unknown>[];

		expect(next[0]).toEqual({ field: 'url', name: 'Web address', type: 'string', meta: { field: 'url', type: 'string', width: 'half' } });
		expect(next[1]).toEqual({
			field: 'sort_of',
			name: 'sort_of',
			type: 'string',
			meta: { field: 'sort_of', type: 'string' },
			schema: { default_value: 'video' },
		});
	});

	test('never stores the key it carries them under', () => {
		const rows = toSettings(handmade)['fields'] as Record<string, unknown>[];
		expect(JSON.stringify(fromSettings(handmade, { fields: rows }))).not.toContain(KEPT);
	});
});

describe('the forms', () => {
	test('offer every option of the README, in order', () => {
		expect(settingsForm(english, plain, stored).map((field) => field.field)).toEqual([
			'template',
			'addLabel',
			'sort',
			'confirmRemove',
			'expand',
			'toggleAll',
			'start',
			'limit',
			'fields',
		]);
	});

	test('put the options two to a line, and the sub-fields on a line of their own', () => {
		expect(settingsForm(english, plain, stored).map((field) => field.meta['width'])).toEqual([
			'half',
			'half',
			'half',
			'half',
			'half',
			'half',
			'half',
			'half',
			'full',
		]);
	});

	test('have no switch for the two buttons where one row is open at a time, which never has them', () => {
		const keys = settingsForm(english, plain, { ...stored, expand: 'single', toggleAll: false }).map((field) => field.field);
		expect(keys).toEqual(['template', 'addLabel', 'sort', 'confirmRemove', 'expand', 'start', 'limit', 'fields']);
	});

	test('ask before a row is removed, open several rows with the buttons and start closed, until they are set', () => {
		const defaults = Object.fromEntries(
			settingsForm(english, plain, stored).flatMap((field) => (field.schema ? [[field.field, field.schema['default_value']]] : [])),
		);
		expect(defaults).toEqual({ confirmRemove: true, expand: 'multiple', toggleAll: true, start: 'closed' });
	});

	test('offer no limit below one', () => {
		const limit = settingsForm(english, plain, stored).find((field) => field.field === 'limit')!;
		expect(limit.type).toBe('integer');
		expect(limit.meta['options']).toMatchObject({ min: 1 });
	});

	test('are in the language of the user: the texts of the interface by their names', () => {
		const german = (name: string, values?: Record<string, string>) =>
			name === 'expand' ? 'Zeilen öffnen' : english(name as Parameters<typeof english>[0], values);
		expect(settingsForm(german, plain, stored).find((field) => field.field === 'expand')!.name).toBe('Zeilen öffnen');
		expect(subFieldForm(german, plain)[0]!.name).toBe('Key');
	});

	test('say under every option what it does', () => {
		for (const field of settingsForm(english, plain, stored)) expect(field.meta['note'], field.field).toEqual(expect.stringMatching(/\S/));
	});

	test('offer the two ways to open rows, the default first, each by its name', () => {
		const expand = settingsForm(english, plain, stored).find((field) => field.field === 'expand')!;
		expect((expand.meta['options'] as { choices: unknown }).choices).toEqual([
			{ value: 'multiple', text: 'Multiple' },
			{ value: 'single', text: 'Single' },
		]);
	});

	const startChoices = (options: unknown) => {
		const start = settingsForm(english, plain, options).find((field) => field.field === 'start')!;
		return (start.meta['options'] as { choices: { value: string }[] }).choices.map((choice) => choice.value);
	};

	test('offer the three ways to start, the default first, in the words of the stock Accordion', () => {
		expect(startChoices(stored)).toEqual(['closed', 'first', 'opened']);
		expect(startChoices({ ...stored, toggleAll: false })).toEqual(['closed', 'first', 'opened']);

		const start = settingsForm(english, plain, stored).find((field) => field.field === 'start')!;
		expect((start.meta['options'] as { choices: { text: string }[] }).choices.map((choice) => choice.text)).toEqual([
			'All Closed',
			'First Opened',
			'All Opened',
		]);
	});

	test('do not offer all rows open where one row is open at a time', () => {
		expect(startChoices({ ...stored, expand: 'single' })).toEqual(['closed', 'first']);
	});

	test('have no notice while every sub-field is there', () => {
		expect(settingsForm(english, plain, stored).some((field) => field.field === DROPPED)).toBe(false);
		expect(settingsForm(english, plain, null).some((field) => field.field === DROPPED)).toBe(false);
	});

	test('say above the sub-fields which of them are left out', () => {
		const fields = [...stored.fields, { field: 'url', name: 'url', type: 'string', meta: {} }, { name: 'nameless', type: 'string', meta: {} }];
		const form = settingsForm(english, plain, { ...stored, fields });
		const at = form.findIndex((field) => field.field === DROPPED);

		expect(form[at + 1]!.field).toBe('fields');
		expect(form[at]!.meta['interface']).toBe('presentation-notice');
		expect(form[at]!.meta['width']).toBe('full');
		expect(form[at]!.meta['special']).toEqual(['alias', 'no-data']);
		expect((form[at]!.meta['options'] as { text: string }).text).toBe(
			'Sub-fields without a key are left out of the rows: 1. A key can be used once. Only the first sub-field is kept for: url.',
		);
	});

	test('list the sub-fields to sort by, with their labels, and let the sort be taken away again', () => {
		const sort = settingsForm(english, plain, stored).find((field) => field.field === 'sort')!;
		expect((sort.meta['options'] as { choices: unknown }).choices).toEqual([
			{ value: 'service', text: 'Service' },
			{ value: 'url', text: 'URL' },
		]);
		expect(sort.meta['options']).toMatchObject({ allowNone: true, placeholder: 'Manual' });
	});

	test('take an add label which can be translated', () => {
		expect(settingsForm(english, plain, stored).find((field) => field.field === 'addLabel')!.meta['interface']).toBe('system-input-translated-string');
	});

	test('show the defaults as placeholders: the first sub-field as the template, and the real add label', () => {
		const form = settingsForm(english, plain, stored);
		expect((form[0]!.meta['options'] as { placeholder: string }).placeholder).toBe('{{service}}');
		expect((form[1]!.meta['options'] as { placeholder: string }).placeholder).toBe('Create New');
		expect((settingsForm(english, plain, null)[0]!.meta['options'] as { placeholder: string }).placeholder).toBe('{{key}}');
	});

	test('edit the sub-fields with the stock Repeater', () => {
		const editor = settingsForm(english, plain, stored).find((field) => field.field === 'fields')!;
		expect(editor.meta['interface']).toBe('list');
		expect((editor.meta['options'] as { fields: { field: string }[] }).fields.map((field) => field.field)).toEqual(
			subFieldForm(english, plain).map((field) => field.field),
		);
		// A row of that editor is named by the key of the sub-field and its interface.
		expect((editor.meta['options'] as { template: string }).template).toBe('{{ field }} · {{ interface }}');
	});

	test('ask for the key of a sub-field, in letters a key can have, and start with text at full width', () => {
		const form = subFieldForm(english, plain);
		const of = (key: string) => form.find((field) => field.field === key)!;

		expect(of('field').meta).toMatchObject({ required: true, options: { dbSafe: true } });
		expect(of('type').schema).toEqual({ default_value: 'string' });
		expect(of('width').schema).toEqual({ default_value: 'full' });
	});

	// The app's pickers and the forms of their options are told which field of the row holds what they follow.
	test('offer the interfaces and the displays of the type which is chosen, and the options of the one which is chosen', () => {
		const form = subFieldForm(english, plain);
		const of = (key: string) => form.find((field) => field.field === key)!;

		expect(of('interface').meta).toMatchObject({ interface: 'system-interface', group: 'interface_group', options: { typeField: 'type' } });
		expect(of('options').meta).toMatchObject({ interface: 'system-interface-options', group: 'interface_group', options: { interfaceField: 'interface' } });
		expect(of('display').meta).toMatchObject({ interface: 'system-display', group: 'display_group', options: { typeField: 'type' } });
		expect(of('display_options').meta).toMatchObject({
			interface: 'system-display-options',
			group: 'display_group',
			options: { displayField: 'display' },
		});

		for (const [key, start] of [
			['interface_group', 'open'],
			['display_group', 'closed'],
		] as const) {
			expect(of(key).type).toBe('alias');
			expect(of(key).meta).toMatchObject({ interface: 'group-detail', special: ['alias', 'no-data', 'group'], options: { start } });
		}
	});

	test('store the display of a sub-field and its options in the meta of the definition', () => {
		const [service] = toSettings(stored)['fields'] as Record<string, unknown>[];
		const chosen = { ...service, display: 'labels', display_options: { choices: [{ text: 'Video', value: 'video' }] } };
		const [definition] = fromSettings(stored, { fields: [chosen] })['fields'] as { meta: Record<string, unknown> }[];

		expect(definition!.meta).toMatchObject({ display: 'labels', display_options: { choices: [{ text: 'Video', value: 'video' }] } });
		expect((toSettings({ fields: [definition] })['fields'] as Record<string, unknown>[])[0]).toMatchObject({ display: 'labels' });
	});

	test('give a sub-field everything the stored shape holds', () => {
		const keys = subFieldForm(english, plain).map((field) => field.field);
		for (const key of ['field', 'type', 'width', 'required', 'readonly', 'hidden', 'note', 'interface', 'options', 'display', 'display_options'])
			expect(keys).toContain(key);
		expect(keys).toContain(DEFAULT);
		expect(keys.slice(0, 7)).toEqual(['field', 'type', 'width', DEFAULT, 'required', 'readonly', 'hidden']);
	});

	test('name the field types in the language of the user', () => {
		const german = (key: string, fallback: string) => (key === 'string' ? 'Zeichenkette' : fallback);
		const type = subFieldForm(english, german).find((field) => field.field === 'type')!;
		const choices = (type.meta['options'] as { choices: { value: string; text: string }[] }).choices;

		expect(choices).toHaveLength(TYPES.length);
		expect(choices[0]).toEqual({ value: 'string', text: 'Zeichenkette' });
		expect(choices.find((choice) => choice.value === 'geometry')!.text).toBe('Geometry (All)');
		expect(choices.find((choice) => choice.value === 'dateTime')!.text).toBe('DateTime');
	});
});
