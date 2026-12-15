import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { fill, PREFIX, TEXT_NAMES, TEXTS, textsFor, type Lookup } from '../src/texts';

/** A stand-in for the app's `$t`: what it has under a key, with the values in their places, else the key itself. */
function app(messages: Record<string, string>): Lookup {
	return (key, values = {}) => (key in messages ? messages[key]!.replace(/\{([a-z_]+)\}/g, (place, name: string) => values[name] ?? place) : key);
}

describe('fill', () => {
	test('puts the values into their places', () => {
		expect(fill('{name} on the slider', { name: 'Hue' })).toBe('Hue on the slider');
		expect(fill('{a} and {b}, and {a} again', { a: 'one', b: 'two' })).toBe('one and two, and one again');
	});

	test('leaves a place without a value, and what is no place, as they are', () => {
		expect(fill('Recent: {color}', {})).toBe('Recent: {color}');
		expect(fill('{Color} {} { color } {color', { color: 'x' })).toBe('{Color} {} { color } {color');
		expect(fill('no place', { color: 'x' })).toBe('no place');
	});

	test('does not read a value as a text with places of its own', () => {
		expect(fill('{name} and {color}', { name: '{color}', color: 'red' })).toBe('{color} and red');
		expect(fill('{name}', { name: '$& $1' })).toBe('$& $1');
		expect(fill('{constructor} {toString}', {})).toBe('{constructor} {toString}');
	});
});

describe('textsFor', () => {
	test('is English without the app', () => {
		const texts = textsFor(null);

		expect(texts.title).toBe('Pick a color');
		expect(texts.on_slider).toBe('{name} on the slider');
		for (const name of TEXT_NAMES) expect(texts[name]).toBe(TEXTS[name].text);
	});

	test('is English where neither the project nor the app has the text', () => {
		const texts = textsFor(app({}));
		for (const name of TEXT_NAMES) expect(texts[name]).toBe(TEXTS[name].text);
	});

	test("takes the app's own text where the app has one which says the same", () => {
		const texts = textsFor(app({ cancel: 'Abbrechen', 'colors.red': 'Rot', 'interfaces.select-color.opacity': 'Deckkraft', title: 'not ours' }));

		expect(texts.cancel).toBe('Abbrechen');
		expect(texts.red).toBe('Rot');
		expect(texts.opacity).toBe('Deckkraft');
		expect(texts.title).toBe('Pick a color');
		expect(texts.green).toBe('Green');
	});

	test("takes the project's translation before the app's text and before English", () => {
		const texts = textsFor(app({ cancel: 'Abbrechen', [`${PREFIX}cancel`]: 'Verwerfen', [`${PREFIX}title`]: 'Farbe wählen' }));

		expect(texts.cancel).toBe('Verwerfen');
		expect(texts.title).toBe('Farbe wählen');
		expect(texts.select).toBe('Select');
	});

	test('keeps the places of a translation, wherever the translation has them', () => {
		const texts = textsFor(app({ [`${PREFIX}on_slider`]: 'Regler: {name}', [`${PREFIX}recent_tip`]: '{color} (zuletzt)' }));

		expect(fill(texts.on_slider, { name: 'Farbton' })).toBe('Regler: Farbton');
		expect(fill(texts.recent_tip, { color: '#112233' })).toBe('#112233 (zuletzt)');
		expect(fill(texts.recent_label, { color: '#112233' })).toBe('Recent color #112233');
	});

	test('takes nothing which is no text: the key itself, an empty text, another type, or a lookup which throws', () => {
		const answers: unknown[] = ['', '   ', null, undefined, 12, {}, ['x']];

		for (const answer of answers) expect(textsFor(() => answer).title).toBe('Pick a color');
		expect(textsFor((key) => key).cancel).toBe('Cancel');

		const throwing: Lookup = (key) => {
			if (key.startsWith(PREFIX)) throw new Error('unreadable');
			return key === 'cancel' ? 'Abbrechen' : key;
		};

		expect(textsFor(throwing).cancel).toBe('Abbrechen');
		expect(textsFor(throwing).title).toBe('Pick a color');
	});
});

describe('the names of the texts', () => {
	// The keys are in the translations of every project which translates the interface.
	test('are the ones which were published', () => {
		expect([...TEXT_NAMES].sort()).toEqual(
			[
				'blue',
				'brightness',
				'cancel',
				'clear',
				'contrast',
				'contrast_aa',
				'contrast_aaa',
				'contrast_colors',
				'contrast_colors_note',
				'contrast_field_note',
				'contrast_large',
				'contrast_large_fix',
				'contrast_low',
				'contrast_low_fix',
				'contrast_with',
				'copied',
				'copy_as',
				'copy_label',
				'copy_tip',
				'default_colors',
				'default_colors_note',
				'green',
				'hex',
				'hue',
				'input',
				'input_drag',
				'input_note',
				'input_position',
				'input_relative',
				'new',
				'new_label',
				'new_tip',
				'old',
				'old_label',
				'old_none',
				'old_tip',
				'on_slider',
				'opacity',
				'opacity_note',
				'open',
				'placeholder',
				'placement',
				'placement_note',
				'plane_blue',
				'plane_brightness',
				'plane_green',
				'plane_hue',
				'plane_red',
				'plane_saturation',
				'presets',
				'presets_note',
				'presets_recent',
				'recent_colors',
				'recent_colors_note',
				'recent_label',
				'recent_tip',
				'red',
				'sample',
				'saturation',
				'select',
				'slider',
				'slider_note',
				'solid',
				'title',
			].sort(),
		);
	});

	test('are lower-case words, and their texts have no place but `{name}`, `{color}` and `{ratio}`', () => {
		for (const name of TEXT_NAMES) {
			expect(name).toMatch(/^[a-z]+(?:_[a-z]+)*$/);

			const places = [...TEXTS[name].text.matchAll(/\{([^}]*)\}/g)].map((match) => match[1]);
			const others = places.filter((place) => place !== 'name' && place !== 'color' && place !== 'ratio');
			expect(others, name).toEqual([]);
		}
	});

	test('are all in the table of the README, each with its English text', () => {
		const readme = readFileSync(fileURLToPath(new URL('../README.md', import.meta.url)), 'utf8');

		for (const name of TEXT_NAMES) {
			const text = TEXTS[name].text.replaceAll('|', '\\|');
			expect(readme, name).toContain(`| \`${PREFIX}${name}\` | ${text} |`);
		}
	});
});
