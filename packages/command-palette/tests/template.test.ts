import { describe, expect, it } from 'vitest';
import { mayRead, mayWrite, themeOf } from '../src/core/account';
import { confirmed, titleOf, triggerBody } from '../src/core/flows';
import { displayReads, MISSING, requestFields, steps, templateFields } from '../src/core/template';

describe('templateFields', () => {
	it('reads the fields of a template, each once, in their order', () => {
		expect(templateFields('{{ title }}')).toEqual(['title']);
		expect(templateFields('{{first_name}} {{ last_name }} ({{first_name}})')).toEqual(['first_name', 'last_name']);
		expect(templateFields('{{ author.name }} wrote {{title}}')).toEqual(['author.name', 'title']);
	});

	it('reads nothing from text without a field', () => {
		expect(templateFields('')).toEqual([]);
		expect(templateFields('No fields')).toEqual([]);
		expect(templateFields('{{ }} {title} {{')).toEqual([]);
	});
});

describe('requestFields', () => {
	const fields = (...args: Parameters<typeof requestFields>) => requestFields(...args).fields;

	it('asks for the primary key and the fields of the template, and draws the template as it is', () => {
		expect(requestFields('{{ title }} by {{ author.name }}', 'id')).toEqual({ fields: ['id', 'title', 'author.name'], template: '{{ title }} by {{ author.name }}' });
		expect(fields('{{ id }}: {{ title }}', 'id')).toEqual(['id', 'title']);
	});

	it('asks for the primary key alone without a template, and has no template to draw', () => {
		expect(requestFields(null, 'slug')).toEqual({ fields: ['slug'], template: null });
		expect(requestFields('', 'slug')).toEqual({ fields: ['slug'], template: null });
		expect(requestFields('No field in here', 'slug')).toEqual({ fields: ['slug'], template: null });
	});

	it('asks for what the display of a field reads instead of the field', () => {
		const expand = (path: string) => (path === 'author' ? ['author.first_name', 'author.last_name'] : [path]);
		expect(requestFields('{{ title }} {{ author }}', 'id', expand)).toEqual({ fields: ['id', 'title', 'author.first_name', 'author.last_name'], template: '{{ title }} {{ author }}' });
	});

	it('leaves out a part which is not a field, and asks for the whole item when nothing is left', () => {
		expect(fields('{{ $thumbnail }} {{ title }}', 'id')).toEqual(['id', '*', 'title']);
		expect(fields('{{ cover.$thumbnail }}', 'id')).toEqual(['id', 'cover']);
		expect(fields('{{ author }}', 'id', () => ['author.avatar.$thumbnail', 'author.name'])).toEqual(['id', 'author.avatar', 'author.name']);
		expect(fields('{{ $thumbnail }}', 'id', () => ['$thumbnail.id', '$thumbnail.type', '$thumbnail.title'])).toEqual(['id', 'type', 'title']);
		expect(requestFields('{{ $thumbnail }} {{ title }}', 'id').template).toBe('{{ $thumbnail }} {{ title }}');
	});

	it('leaves out a field the user may not read, and marks its part of the template as missing', () => {
		const readable = (path: string) => path !== 'secret';
		expect(requestFields('{{ name }} ({{ secret }})', 'id', undefined, readable)).toEqual({ fields: ['id', 'name'], template: `{{ name }} (${MISSING})` });
		expect(requestFields('{{secret}} {{name}} {{secret}}', 'id', undefined, readable).template).toBe(`${MISSING} {{name}} ${MISSING}`);
	});

	it('has no template when no field of it may be read: the row is the primary key', () => {
		expect(requestFields('{{ secret }}', 'id', undefined, () => false)).toEqual({ fields: ['id'], template: null });
		expect(requestFields('{{ first }} {{ last }}', 'id', undefined, (path) => path === 'other')).toEqual({ fields: ['id'], template: null });
	});

	it('cuts a relational part whose display reads nothing the user may read, and never asks for the bare field instead', () => {
		// The user may read `region` itself, but nothing of the collection it points to.
		const expand = (path: string) => (path === 'region' ? ['region.title', 'region.code'] : [path]);
		const readable = (path: string) => !path.startsWith('region.');
		expect(requestFields('{{ label }} / {{ region }}', 'id', expand, readable)).toEqual({ fields: ['id', 'label'], template: `{{ label }} / ${MISSING}` });

		// The same when the display could not say what it reads at all.
		const lost = (path: string) => (path === 'region' ? [] : [path]);
		expect(requestFields('{{ label }} / {{ region }}', 'id', lost)).toEqual({ fields: ['id', 'label'], template: `{{ label }} / ${MISSING}` });
	});

	it('keeps a relational part of which the user may read something', () => {
		const expand = (path: string) => (path === 'region' ? ['region.title', 'region.code'] : [path]);
		const readable = (path: string) => path !== 'region.code';
		expect(requestFields('{{ label }} / {{ region }}', 'id', expand, readable)).toEqual({ fields: ['id', 'label', 'region.title'], template: '{{ label }} / {{ region }}' });
	});

	it('asks whether each field which a display reads may be read, without the parts which are no fields', () => {
		const asked: string[] = [];
		const readable = (path: string) => (asked.push(path), path !== 'author.email');
		const expand = (path: string) => (path === 'author' ? ['author.name', 'author.email', 'author.avatar.$thumbnail'] : [path]);

		expect(fields('{{ author }} {{ $thumbnail }}', 'id', expand, readable)).toEqual(['id', 'author.name', 'author.avatar', '*']);
		expect(asked).toEqual(['author.name', 'author.email', 'author.avatar']);
	});

	it('always asks for the primary key, readable or not: without it there is no row', () => {
		expect(fields('{{ title }}', 'id', undefined, () => false)).toEqual(['id']);
	});

	it('marks a missing part with a name no field can have', () => {
		expect(MISSING).toBe('{{-}}');
		expect(templateFields(MISSING)).toEqual(['-']);
	});
});

describe('displayReads', () => {
	const call = (declared: (...args: never[]) => unknown) => declared();

	it('asks for the field itself where the display declares nothing', () => {
		expect(displayReads('status', undefined, call)).toEqual(['status']);
		expect(displayReads('status', null, call)).toEqual(['status']);
		expect(displayReads('status', [], call)).toEqual(['status']);
		expect(displayReads('status', 'title', call)).toEqual(['status']);
	});

	it('asks for the fields of the related item which the display lists', () => {
		expect(displayReads('cover', ['id', 'type', 'title'], call)).toEqual(['cover.id', 'cover.type', 'cover.title']);
	});

	it('asks for what a display answers when its fields depend on its options', () => {
		expect(displayReads('region', () => ['title', 'code'], call)).toEqual(['region.title', 'region.code']);
	});

	it('asks for nothing when such a display cannot say what it reads: the part is not drawn', () => {
		// What the stock display of related values does for a user who may not see the collection the field points to.
		const throws = () => {
			throw new TypeError("Cannot read properties of null (reading 'relatedCollection')");
		};

		expect(displayReads('region', throws, call)).toEqual([]);
		expect(displayReads('region', () => [], call)).toEqual([]);
		expect(displayReads('region', () => null, call)).toEqual([]);
		expect(displayReads('region', () => 'title', call)).toEqual([]);
	});

	it('hands the declared function to the caller, who knows its arguments', () => {
		const seen: unknown[] = [];
		const declared = (options: { template: string }) => [options.template];
		expect(displayReads('region', declared, (fields) => (seen.push(fields), (fields as unknown as typeof declared)({ template: 'title' })))).toEqual(['region.title']);
		expect(seen).toEqual([declared]);
	});
});

describe('steps', () => {
	it('gives every step of a path, the path itself last', () => {
		expect(steps('title')).toEqual(['title']);
		expect(steps('author.city.name')).toEqual(['author', 'author.city', 'author.city.name']);
	});
});

describe('confirmed', () => {
	const fields = [{ field: 'reason', meta: { required: true } }, { field: 'note', meta: { required: false } }, { field: 'copy' }, { meta: { required: true } }];

	it('waits for every required field', () => {
		expect(confirmed(fields, null)).toBe(false);
		expect(confirmed(fields, {})).toBe(false);
		expect(confirmed(fields, { note: 'x' })).toBe(false);
		expect(confirmed(fields, { reason: null })).toBe(false);
		expect(confirmed(fields, { reason: 'Because' })).toBe(true);
	});

	it('takes any value which is there, also an empty or a false one', () => {
		expect(confirmed(fields, { reason: '' })).toBe(true);
		expect(confirmed(fields, { reason: false })).toBe(true);
		expect(confirmed(fields, { reason: 0 })).toBe(true);
	});

	it('needs nothing without required fields', () => {
		expect(confirmed([], null)).toBe(true);
		expect(confirmed([{ field: 'note' }], null)).toBe(true);
	});
});

describe('titleOf', () => {
	it('makes a name of a key', () => {
		expect(titleOf('send_copy')).toBe('Send Copy');
		expect(titleOf('reason')).toBe('Reason');
		expect(titleOf('first-name')).toBe('First Name');
		expect(titleOf('__odd__key')).toBe('Odd Key');
		expect(titleOf('')).toBe('');
	});
});

describe('triggerBody', () => {
	it('sends the collection, and the key of an item', () => {
		expect(triggerBody('articles', '12', null)).toEqual({ collection: 'articles', keys: ['12'] });
		expect(triggerBody('articles', null, null)).toEqual({ collection: 'articles' });
	});

	it('sends the values of the confirmation, which cannot change the collection or the keys', () => {
		expect(triggerBody('articles', '12', { reason: 'Because', collection: 'other', keys: ['1', '2'] })).toEqual({ reason: 'Because', collection: 'articles', keys: ['12'] });
		expect(triggerBody('articles', null, { reason: 'Because' })).toEqual({ reason: 'Because', collection: 'articles' });
	});
});

describe('themeOf', () => {
	it.each([
		['the user says dark', 'dark', 'light', false, 'dark'],
		['the user says light on a dark system', 'light', 'dark', true, 'light'],
		['the project says dark and the user nothing', null, 'dark', false, 'dark'],
		['the user says auto: the system decides, not the project', 'auto', 'dark', false, 'light'],
		['nobody says anything on a dark system', null, null, true, 'dark'],
		['nobody says anything on a light system', undefined, undefined, false, 'light'],
		['the project says auto', null, 'auto', true, 'dark'],
		['an appearance which is none', 'purple', 'dark', false, 'light'],
	])('%s', (_, user, project, system, expected) => {
		expect(themeOf(user, project, system)).toBe(expected);
	});
});

describe('mayWrite', () => {
	it('needs access and the field', () => {
		expect(mayWrite({ access: 'full', fields: ['*'] }, 'appearance')).toBe(true);
		expect(mayWrite({ access: 'partial', fields: ['appearance', 'language'] }, 'appearance')).toBe(true);
		expect(mayWrite({ access: 'partial', fields: ['language'] }, 'appearance')).toBe(false);
		expect(mayWrite({ access: 'none', fields: ['*'] }, 'appearance')).toBe(false);
		expect(mayWrite({ access: 'full', fields: null }, 'appearance')).toBe(false);
		expect(mayWrite({ fields: ['*'] }, 'appearance')).toBe(false);
		expect(mayWrite(null, 'appearance')).toBe(false);
		expect(mayWrite(undefined, 'appearance')).toBe(false);
	});
});

describe('mayRead', () => {
	it('needs access and the field, as for writing', () => {
		expect(mayRead({ access: 'full', fields: ['*'] }, 'secret')).toBe(true);
		expect(mayRead({ access: 'partial', fields: ['id', 'name'] }, 'name')).toBe(true);
		expect(mayRead({ access: 'partial', fields: ['id', 'name'] }, 'secret')).toBe(false);
		expect(mayRead({ access: 'none', fields: ['*'] }, 'name')).toBe(false);
		expect(mayRead(null, 'name')).toBe(false);
	});
});
