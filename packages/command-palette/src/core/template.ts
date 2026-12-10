// Display templates: what has to be asked of the API to draw an item through one. No Vue, DOM or Directus: the unit
// tests run it in Node.

/** The field paths a display template names, each once, in their order: `{{ author.name }} ({{ year }})`. */
export function templateFields(template: string): string[] {
	const fields = new Set<string>();

	for (const [, inside] of template.matchAll(/\{\{(.*?)\}\}/g)) {
		const path = (inside ?? '').trim();
		if (path !== '') fields.add(path);
	}

	return [...fields];
}

/**
 * What stands in a template for a part which is not drawn. No field has this name, so the app's template component
 * finds neither a value nor a field for it and draws its mark for a missing value.
 */
export const MISSING = '{{-}}';

/**
 * The paths which the display of a field reads, from what the display declares as its `fields`.
 *
 * - Nothing declared, or an empty list: the display draws the value of the field itself, and the path is asked for.
 * - A list: those fields of the related item.
 * - A function of the display's options: what it answers. `ask` calls it. When it throws, or answers nothing, the
 *   fields cannot be worked out, which is what happens for a user who may read the field but not the collection it
 *   points to: there is no path then, and the part is not drawn. Handing such a display the bare key would make it
 *   draw the key and complain.
 */
export function displayReads(path: string, declared: unknown, ask: (declared: (...args: never[]) => unknown) => unknown): string[] {
	if (typeof declared !== 'function') return Array.isArray(declared) && declared.length > 0 ? declared.map((inner) => `${path}.${inner}`) : [path];

	try {
		const answered = ask(declared as (...args: never[]) => unknown);
		return Array.isArray(answered) ? answered.map((inner) => `${path}.${inner}`) : [];
	} catch {
		return [];
	}
}

/**
 * The fields to request for a template, with the primary key always among them, and the template to draw with them.
 *
 * - `expand` gives, for a path whose field has a display which reads fields of a related item, those paths instead
 *   (`displayReads`).
 * - `readable` says whether the user may read a path. One they may not read is left out, so the API never refuses a
 *   search because of the template.
 * - A part which starts with `$`, such as `$thumbnail`, is not a field: the app draws it from the item itself, so its
 *   path is asked for without it, and all fields of the item when nothing is left.
 *
 * A part of the template of which nothing is asked for is replaced by `MISSING` in the template which is handed back:
 * the row shows the mark of a missing value there, and no display is handed a value it cannot draw. The template is
 * `null` when no part is left: the row is then the primary key.
 */
export function requestFields(
	template: string | null,
	primaryKey: string,
	expand: (path: string) => string[] = (path) => [path],
	readable: (path: string) => boolean = () => true,
): { fields: string[]; template: string | null } {
	const fields = new Set<string>([primaryKey]);
	const cut = new Set<string>();

	for (const path of templateFields(template ?? '')) {
		let asked = false;

		for (const wanted of expand(path)) {
			const real = wanted
				.split('.')
				.filter((part) => !part.startsWith('$'))
				.join('.');

			if (real !== '' && !readable(real)) continue;
			fields.add(real === '' ? '*' : real);
			asked = true;
		}

		if (!asked) cut.add(path);
	}

	const parts = templateFields(template ?? '');
	if (template === null || parts.length === cut.size) return { fields: [...fields], template: null };
	return { fields: [...fields], template: template.replace(/\{\{(.*?)\}\}/g, (part, inside: string) => (cut.has(inside.trim()) ? MISSING : part)) };
}

/** The steps of a path which a user has to be able to read to read its end: `author.city.name` needs `author`, `author.city` and all of it. */
export function steps(path: string): string[] {
	const parts = path.split('.');
	return parts.map((_, index) => parts.slice(0, index + 1).join('.'));
}
