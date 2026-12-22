import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { answered, english, fill, plural, PREFIX, TEXT_NAMES, TEXTS, textsFor, usable, type Lookup } from '../src/texts';

/**
 * A stand-in for the app's `$t`: what it has under a key, with the values in
 * their places, else the key itself. A place it is given no value for is left
 * empty, as the app leaves it.
 */
function app(messages: Record<string, string>): Lookup {
	return (key, values = {}) => (key in messages ? messages[key]!.replace(/\{([a-z_]+)\}/g, (_, name: string) => values[name] ?? '') : key);
}

describe('fill', () => {
	test('puts the values into their places', () => {
		expect(fill('Row {number}', { number: '3' })).toBe('Row 3');
		expect(fill('{a} and {b}, and {a} again', { a: 'one', b: 'two' })).toBe('one and two, and one again');
	});

	test('leaves a place without a value, and what is no place, as they are', () => {
		expect(fill('Remove {row}', {})).toBe('Remove {row}');
		expect(fill('{Row} {} { row } {row', { row: 'x' })).toBe('{Row} {} { row } {row');
		expect(fill('no place', { row: 'x' })).toBe('no place');
	});

	test('does not read a value as a text with places of its own', () => {
		expect(fill('{row} of {count}', { row: '{count}', count: '3' })).toBe('{count} of 3');
		expect(fill('{row}', { row: '$& $1' })).toBe('$& $1');
		expect(fill('{constructor} {toString}', {})).toBe('{constructor} {toString}');
	});
});

describe('plural', () => {
	test('picks the form for nothing, for one and for more, and puts the number in', () => {
		const forms = 'No Items | One Item | {count} Items';

		expect(plural(forms, 0)).toBe('No Items');
		expect(plural(forms, 1)).toBe('One Item');
		expect(plural(forms, 2)).toBe('2 Items');
		expect(plural(forms, 40)).toBe('40 Items');
	});

	test('reads two forms as one and more, and a single form as all', () => {
		expect(plural('{count} row | {count} rows', 1)).toBe('1 row');
		expect(plural('{count} row | {count} rows', 0)).toBe('0 rows');
		expect(plural('{count} rows', 1)).toBe('1 rows');
	});

	test('is what the display says in English', () => {
		expect(plural(TEXTS.display_items.text, 3)).toBe('3 Items');
	});
});

describe('what the app answers for a key', () => {
	test('is a text where it is one, and none where it is the key, empty or no text', () => {
		expect(usable('Speichern', 'save')).toBe('Speichern');
		for (const answer of ['save', '', '   ', undefined, null, 3, {}]) expect(usable(answer, 'save')).toBeNull();
	});

	test('is none where asking fails', () => {
		expect(answered(() => 'Speichern', 'save')).toBe('Speichern');
		expect(answered(() => 'save', 'save')).toBeNull();
		expect(
			answered(() => {
				throw new Error('a translation which cannot be read');
			}, 'save'),
		).toBeNull();
	});
});

describe('english', () => {
	test('is every text as it is written here, with its values', () => {
		expect(english('move_up')).toBe('Move up');
		expect(english('limit_count', { count: '2', limit: '3' })).toBe('2 of 3');
		expect(english('remove_question', { row: 'Video' })).toBe('Remove "Video"?');
	});
});

describe('textsFor', () => {
	test('is English without the app', () => {
		const texts = textsFor(null);

		expect(texts.move_down).toBe('Move down');
		expect(texts.row).toBe('Row {number}');
		for (const name of TEXT_NAMES) expect(texts[name]).toBe(TEXTS[name].text);
	});

	test('is English where neither the project nor the app has the text', () => {
		const texts = textsFor(app({}));
		for (const name of TEXT_NAMES) expect(texts[name]).toBe(TEXTS[name].text);
	});

	test("takes the app's own text where the app has one which says the same", () => {
		const texts = textsFor(app({ cancel: 'Abbrechen', create_new: 'Neu erstellen', 'interfaces.list.sort': 'Sortierung', move_up: 'not ours' }));

		expect(texts.cancel).toBe('Abbrechen');
		expect(texts.add).toBe('Neu erstellen');
		expect(texts.sort).toBe('Sortierung');
		expect(texts.move_up).toBe('Move up');
		expect(texts.duplicate).toBe('Duplicate');
	});

	test("takes the project's translation before the app's text and before English", () => {
		const texts = textsFor(app({ cancel: 'Abbrechen', [`${PREFIX}cancel`]: 'Verwerfen', [`${PREFIX}move_up`]: 'Nach oben' }));

		expect(texts.cancel).toBe('Verwerfen');
		expect(texts.move_up).toBe('Nach oben');
		expect(texts.move_down).toBe('Move down');
	});

	test('keeps the places of a translation, wherever the translation has them', () => {
		const texts = textsFor(app({ [`${PREFIX}limit_count`]: '{limit} höchstens, {count} vorhanden', [`${PREFIX}row`]: 'Zeile {number}' }));

		expect(fill(texts.limit_count, { count: '2', limit: '3' })).toBe('3 höchstens, 2 vorhanden');
		expect(fill(texts.row, { number: '4' })).toBe('Zeile 4');
		expect(fill(texts.moved, { row: 'Zeile 4', count: '5' })).toBe('Zeile 4 of 5');
	});

	// The app empties a place it is given no value for, and the texts are looked up before any value is known.
	test("keeps the places of a text of the app's own as well", () => {
		const texts = textsFor(app({ item_count: 'Keine Elemente | Ein Element | {count} Elemente' }));
		expect(texts.display_items).toBe('Keine Elemente | Ein Element | {count} Elemente');
	});

	test('takes nothing which is no text: the key itself, an empty text, another type, or a lookup which throws', () => {
		const answers: unknown[] = ['', '   ', null, undefined, 12, {}, ['x']];

		for (const answer of answers) expect(textsFor(() => answer).move_up).toBe('Move up');
		expect(textsFor((key) => key).cancel).toBe('Cancel');

		const throwing: Lookup = (key) => {
			if (key.startsWith(PREFIX)) throw new Error('unreadable');
			return key === 'cancel' ? 'Abbrechen' : key;
		};

		expect(textsFor(throwing).cancel).toBe('Abbrechen');
		expect(textsFor(throwing).move_up).toBe('Move up');
	});
});

describe('the names of the texts', () => {
	// The keys are in the translations of every project which translates the interface.
	test('are the ones which were published', () => {
		expect([...TEXT_NAMES].sort()).toEqual(
			[
				'actions',
				'add',
				'add_label',
				'add_label_note',
				'cancel',
				'collapse_all',
				'confirm_remove',
				'confirm_remove_label',
				'confirm_remove_note',
				'display_format',
				'display_format_note',
				'display_items',
				'display_limit',
				'display_limit_note',
				'display_more',
				'display_show',
				'display_show_count',
				'display_show_note',
				'display_show_rows',
				'dropped_no_key',
				'dropped_repeated',
				'duplicate',
				'empty',
				'expand',
				'expand_all',
				'expand_multiple',
				'expand_note',
				'expand_single',
				'fields',
				'fields_note',
				'incompatible',
				'limit',
				'limit_count',
				'limit_none',
				'limit_note',
				'missing',
				'move_down',
				'move_up',
				'moved',
				'no_fields',
				'remove',
				'remove_question',
				'remove_row',
				'replace',
				'replace_copy',
				'replace_question',
				'row',
				'sort',
				'sort_manual',
				'sort_missing',
				'sort_note',
				'start',
				'start_closed',
				'start_first',
				'start_note',
				'start_opened',
				'subfield_default',
				'subfield_default_note',
				'subfield_display',
				'subfield_display_options',
				'subfield_hidden',
				'subfield_hidden_label',
				'subfield_interface',
				'subfield_interface_options',
				'subfield_key',
				'subfield_key_note',
				'subfield_key_placeholder',
				'subfield_note',
				'subfield_note_placeholder',
				'subfield_readonly',
				'subfield_readonly_label',
				'subfield_required',
				'subfield_required_label',
				'subfield_type',
				'subfield_width',
				'subfield_width_full',
				'subfield_width_half',
				'template',
				'template_note',
				'toggle_all',
				'toggle_all_label',
				'toggle_all_note',
				'value_required',
			].sort(),
		);
	});

	// The rule of the header of texts.ts: a text of the display and one of the form of a sub-field say so.
	test('say where the text stands: the display, the form of a sub-field, or the field and its settings', () => {
		const of = (prefix: string) => TEXT_NAMES.filter((name) => name.startsWith(prefix));

		expect(of('display_')).toHaveLength(10);
		expect(of('subfield_')).toHaveLength(21);
		expect(TEXT_NAMES).toHaveLength(83);
	});

	test('are lower case with underscores, and so are the places for values', () => {
		for (const name of TEXT_NAMES) {
			expect(name).toMatch(/^[a-z]+(_[a-z]+)*$/);
			for (const [, place] of TEXTS[name].text.matchAll(/\{([^}]*)\}/g)) expect(place, name).toMatch(/^[a-z_]+$/);
		}
	});

	// The table of the README is what a project translates from.
	test('are in the README, each with its English text and the text of the app it follows', () => {
		const readme = readFileSync(fileURLToPath(new URL('../README.md', import.meta.url)), 'utf8');

		for (const name of TEXT_NAMES) {
			const { text, app } = TEXTS[name] as { text: string; app?: string };
			// A bar inside a text would end the cell of the table.
			expect(readme, name).toContain(`| \`${PREFIX}${name}\` | ${text.replaceAll('|', '\\|')} | ${app ? `\`${app}\`` : ''} |`);
		}

		expect(readme.match(/^\| `inline-repeater\./gm)).toHaveLength(TEXT_NAMES.length);
	});

	test('no English text is empty', () => {
		for (const name of TEXT_NAMES) expect(TEXTS[name].text.trim(), name).not.toBe('');
	});
});
