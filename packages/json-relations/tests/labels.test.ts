import { describe, expect, test } from 'vitest';
import { fieldsOf, placeholders, prefixOf, prefixTree, render, templateOf } from '../src/shared/labels';

describe('the template of an item', () => {
	test('that of the field, then that of the collection, then the key', () => {
		expect(templateOf('{{ name }}', '{{ title }}', 'id')).toBe('{{ name }}');
		expect(templateOf(null, '{{ title }}', 'id')).toBe('{{ title }}');
		expect(templateOf('  ', undefined, 'uuid')).toBe('{{ uuid }}');
	});
});

describe('the fields a template needs', () => {
	test('each path it names, once, in its order', () => {
		expect(placeholders('{{ first }} {{last}} ({{ team.name }}, {{ first }})')).toEqual(['first', 'last', 'team.name']);
		expect(placeholders('No fields')).toEqual([]);
	});

	test('the key is always among them', () => {
		expect(fieldsOf('{{ name }} ({{ team.name }})', 'id')).toEqual(['id', 'name', 'team.name']);
		expect(fieldsOf('{{ id }}', 'id')).toEqual(['id']);
	});

	test('a part which starts with $ is not a field: everything of what is before it is asked for', () => {
		expect(fieldsOf('{{ avatar.$thumbnail }} {{ name }}', 'id')).toEqual(['id', 'avatar.*', 'name']);
		expect(fieldsOf('{{ $thumbnail }}', 'id')).toEqual(['id']);
	});
});

describe('drawing a template over data', () => {
	const entry = { collection: 'people', item: '17', fields: { role: 'backup', weight: 2, tags: ['a', 'b'], off: false } };

	test('each placeholder is the value at its path', () => {
		expect(render('{{ fields.role }} ({{ fields.weight }}) of {{collection}}', entry)).toBe('backup (2) of people');
	});

	test('a list is joined, false and 0 are shown, and a path which leads nowhere gives nothing', () => {
		expect(render('{{ fields.tags }}|{{ fields.off }}|{{ fields.none }}|{{ via.item }}', entry)).toBe('a, b|false||');
	});
});

describe('the prefix of an entry', () => {
	const backup = { collection: 'people', item: '17', fields: { role: 'backup' } };
	const bare = { collection: 'people', item: '18' };

	test('the template drawn over the extra fields of the entry', () => {
		expect(prefixOf('{{ fields.role }}:', backup)).toBe('backup:');
	});

	test('the extra fields are all it can name: the item and the way to it give nothing', () => {
		const picked = { ...backup, via: [{ collection: 'teams', item: '1', field: 'members' }] };

		expect(prefixOf('{{ collection }}', picked)).toBeNull();
		expect(prefixOf('{{ item }}', picked)).toBeNull();
		expect(prefixOf('{{ via }}', picked)).toBeNull();
		expect(prefixOf('{{ collection }} {{ fields.role }}:', picked)).toBe('backup:');
	});

	test('an entry without any of the values has no prefix, so no lone colon is left', () => {
		expect(prefixOf('{{ fields.role }}:', bare)).toBeNull();
		expect(prefixOf('{{ fields.role }} / {{ fields.weight }}', bare)).toBeNull();
	});

	test('with one of several values it is shown', () => {
		expect(prefixOf('{{ fields.role }} / {{ fields.weight }}', backup)).toBe('backup /');
	});

	test('a prefix which names no value is always shown', () => {
		expect(prefixOf('Owner', bare)).toBe('Owner');
		expect(prefixOf('→', bare)).toBe('→');
	});

	test('no template and no entry give none', () => {
		expect(prefixOf(null, backup)).toBeNull();
		expect(prefixOf('{{ fields.role }}', null)).toBeNull();
	});
});

describe('what the Prefix option offers', () => {
	const tree = prefixTree([
		{ field: 'role', name: 'Role', type: 'string' },
		{ field: 'weight', name: 'Weight', type: 'integer' },
	]);

	test('the extra fields under "Fields", and nothing else', () => {
		expect(tree.map((node) => node.key)).toEqual(['fields']);
		expect(tree[0]!.children!.map((node) => node.key)).toEqual(['fields.role', 'fields.weight']);
		expect(tree[0]!.children![0]).toMatchObject({ name: 'Role', field: 'role', path: 'fields.role', type: 'string' });
	});

	test('a placeholder is found by walking the tree along its path, as the stock input does', () => {
		const find = (nodes: typeof tree | undefined, parts: string[]): (typeof tree)[number] | undefined => {
			const found = nodes?.find((node) => node.field === parts[0]);
			return parts.length === 1 || !found ? found : find(found.children, parts.slice(1));
		};

		expect(find(tree, 'fields.weight'.split('.'))?.name).toBe('Weight');
		expect(find(tree, ['item'])).toBeUndefined();
		expect(find(tree, 'fields.none'.split('.'))).toBeUndefined();
	});

	test('whatever it offers, a prefix can draw: each path gives the value of an entry which has one', () => {
		const entry = { collection: 'people', item: '7', fields: { role: 'Lead', weight: 2 } };
		const paths = tree.flatMap((node) => (node.children ?? [node]).map((leaf) => leaf.path));

		expect(paths).toEqual(['fields.role', 'fields.weight']);
		for (const path of paths) expect(prefixOf(`{{ ${path} }}`, entry)).not.toBeNull();
	});

	test('without extra fields there is nothing to offer', () => {
		expect(prefixTree([])).toEqual([]);
	});
});
