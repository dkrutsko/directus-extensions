// The labels of the entries: which template an item is drawn with, which fields that template needs from the API, and
// the prefix, which is a template over the extra fields of an entry. No Vue, no DOM and no Directus: the unit tests
// run this file in Node.

import { isObject } from './object';
import type { Entry } from './value';

const PLACEHOLDER = /{{\s*([^{}]+?)\s*}}/g;

/**
 * The template an item of a collection is drawn with: that of its place in the Collections option, or the display
 * template of the collection, or the primary key alone.
 */
export function templateOf(own: string | null | undefined, ofCollection: string | null | undefined, primaryKey: string): string {
	if (typeof own === 'string' && own.trim() !== '') return own;
	if (typeof ofCollection === 'string' && ofCollection.trim() !== '') return ofCollection;
	return `{{ ${primaryKey} }}`;
}

/** The paths a template names, in the order it names them, each once. */
export function placeholders(template: string): string[] {
	const paths: string[] = [];

	for (const match of template.matchAll(PLACEHOLDER)) {
		const path = match[1]!.trim();
		if (path !== '' && !paths.includes(path)) paths.push(path);
	}

	return paths;
}

/**
 * The fields to ask the API for so that a template can be drawn, the primary key among them. A part of a path which
 * starts with `$` is not a field but something the app makes of one, such as `$thumbnail` of a file: the path is cut
 * there and everything of what is before it is asked for.
 */
export function fieldsOf(template: string, primaryKey: string): string[] {
	const fields = new Set<string>([primaryKey]);

	for (const path of placeholders(template)) {
		const parts = path.split('.');
		const special = parts.findIndex((part) => part.startsWith('$'));

		if (special === -1) fields.add(path);
		else if (special > 0) fields.add(`${parts.slice(0, special).join('.')}.*`);
	}

	return [...fields];
}

function shown(value: unknown): string {
	if (value === null || value === undefined) return '';
	if (Array.isArray(value))
		return value
			.map(shown)
			.filter((part) => part !== '')
			.join(', ');
	if (typeof value === 'object') return JSON.stringify(value);
	return String(value);
}

/** The text at a path in `data`. A path which leads nowhere gives nothing. */
function at(data: unknown, path: string): string {
	let value: unknown = data;

	for (const key of path.trim().split('.')) {
		if (!isObject(value)) return '';
		value = value[key];
	}

	return shown(value);
}

/** A template with each placeholder replaced by the value at its path in `data`. */
export function render(template: string, data: unknown): string {
	return template.replace(PLACEHOLDER, (_, path: string) => at(data, path));
}

/**
 * The prefix of an entry: the Prefix option drawn over the extra fields of the entry, so `{{ fields.role }}` is the
 * value of its extra field `role`. `null` when there is no prefix, and when the template names values of which the
 * entry has none: `{{ fields.role }}:` then leaves no lone colon behind. A template which names no value is always
 * shown.
 *
 * `fields` is all a prefix can name. A template is stored in the options of the projects which use the field, so what
 * it can reach is a promise: the item and the way to it are left out of that, and a path to them gives nothing.
 */
export function prefixOf(template: string | null, entry: Entry | null): string | null {
	if (template === null || entry === null) return null;

	const data = { fields: entry.fields ?? {} };
	const paths = placeholders(template);
	if (paths.length > 0 && paths.every((path) => at(data, path) === '')) return null;

	const text = render(template, data).trim();
	return text !== '' ? text : null;
}

/** A node of the tree which the stock template input offers fields from (app/src/composables/use-field-tree.ts:9-20 in Directus 11.17.4). */
export interface TreeNode {
	name: string;
	field: string;
	collection: string;
	key: string;
	path: string;
	type: string;
	children?: TreeNode[];
	group?: boolean;
}

/**
 * What the Prefix option offers to click together: the extra fields, under "Fields", and the two keys every entry has.
 * The stock template input takes such a tree in place of the fields of a collection
 * (app/src/interfaces/_system/system-display-template/system-display-template.vue:16,59-62). It finds the field of a
 * placeholder by walking the tree along the parts of its path
 * (app/src/components/v-field-template/v-field-template.vue:180-188), so `fields.role` is the child `role` of a node
 * `fields`, as a field of a related item is the child of its relation.
 */
export function prefixTree(fields: readonly { field: string; name: string; type: string }[]): TreeNode[] {
	const node = (key: string, name: string, type: string): TreeNode => ({ name, field: key.split('.').pop()!, collection: '', key, path: key, type });

	const own = [node('collection', 'Collection', 'string'), node('item', 'Item Key', 'string')];
	if (fields.length === 0) return own;

	return [{ ...node('fields', 'Fields', 'alias'), children: fields.map((field) => node(`fields.${field.field}`, field.name, field.type)) }, ...own];
}
