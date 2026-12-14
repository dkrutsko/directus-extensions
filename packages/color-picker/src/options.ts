// The options of a field as the component uses them. No Vue, no DOM library and no Directus, so the unit tests run
// this in Node.
import { parseHex, stored, toHex, type Rgb } from './color';
import { DEFAULT_MODE, isMode, type Mode } from './picker';
import { DEFAULT_PLACEMENT, isPlacement, type Placement } from './place';
import { RECENT_MOST } from './recent';
import { DEFAULT_INPUT, isInput, type Input } from './scrub';

/** A colour offered under the picker: what it is called, and the colour as the field would store it. */
export interface Preset {
	name: string;
	color: string;
}

/**
 * A colour the picker shows the contrast with: what it is called, the field of the item whose colour it is, and
 * the colour it is where it has no such field or that field holds no colour. It has one of the two at least.
 */
export interface Compared {
	name: string;
	color: string | null;
	field: string | null;
}

export interface Options {
	/** Whether the field takes an opacity. */
	opacity: boolean;
	/** The component the slider starts on. */
	slider: Mode;
	/** How the pointer changes a number. */
	input: Input;
	/** Where the dialog of the picker opens. */
	placement: Placement;
	/** How many of the colours which were picked last the picker offers. With 0 the field remembers none either. */
	recent: number;
	/** The colours the picker shows the contrast with, each with a name. Without any it shows none. */
	contrast: Compared[];
	/** The colours offered under the picker: the default ones, where the field has them, and then its own. */
	presets: Preset[];
}

/**
 * The default colours, which a field offers before its own presets unless its option `defaults` is off: the ones
 * the stock Color interface offers a field without presets (app/src/interfaces/select-color/select-color.vue:41-81
 * in Directus 11.17.4). The names are the app's translations (`colors.*`), which the interface puts into the
 * user's language.
 */
export const DEFAULT_PRESETS: readonly Preset[] = Object.freeze([
	{ name: '$t:colors.purple', color: '#6644FF' },
	{ name: '$t:colors.blue', color: '#3399FF' },
	{ name: '$t:colors.green', color: '#2ECDA7' },
	{ name: '$t:colors.yellow', color: '#FFC23B' },
	{ name: '$t:colors.orange', color: '#FFA439' },
	{ name: '$t:colors.red', color: '#E35169' },
	{ name: '$t:colors.black', color: '#18222F' },
	{ name: '$t:colors.gray', color: '#A2B5CD' },
	{ name: '$t:colors.white', color: '#FFFFFF' },
]);

/** More presets of its own than this a field does not show: the options of a field are data, and a list of thousands would be drawn. */
export const MOST_PRESETS = 60;

/** The contrast with more colours than this a field does not show: they stand in one line under the picker. */
export const MOST_CONTRAST = 5;

const NAME_LENGTH = 80;

/** The longest name a field of a collection may have in Directus, and no key of a field is a path. */
const FIELD_LENGTH = 64;

/** The name of a colour as it is stored: cut to a length which a tooltip holds, or nothing. */
const nameOf = (name: unknown) => (typeof name === 'string' ? name.trim().slice(0, NAME_LENGTH) : '');

/**
 * Reads the presets of a field, in the form the stock Color interface stores them. What is no hex colour is left
 * out, a colour without a name is called by its hex text, and `opacity` keeps the opacity of a colour.
 */
function readPresets(raw: unknown, opacity: boolean): Preset[] {
	const colors: Preset[] = [];
	if (!Array.isArray(raw)) return colors;

	for (const entry of raw as unknown[]) {
		if (colors.length >= MOST_PRESETS) break;
		if (typeof entry !== 'object' || entry === null) continue;

		const { name, color } = entry as { name?: unknown; color?: unknown };
		const parsed = parseHex(color);
		if (!parsed) continue;

		const hex = stored(parsed, opacity);

		colors.push({ name: nameOf(name) || hex, color: hex });
	}

	return colors;
}

/**
 * Reads the colours to show the contrast with: presets which may name a field. A colour is taken as a solid one.
 * An entry with neither a colour nor a field is left out; any other is taken as it is set, also one whose colour
 * or field the list already has. An entry without a name is called by its field, else by its hex text.
 */
function readContrast(raw: unknown): Compared[] {
	const entries: Compared[] = [];
	if (!Array.isArray(raw)) return entries;

	for (const entry of raw as unknown[]) {
		if (entries.length >= MOST_CONTRAST) break;
		if (typeof entry !== 'object' || entry === null) continue;

		const { name, color, field: key } = entry as { name?: unknown; color?: unknown; field?: unknown };
		const parsed = parseHex(color);
		const hex = parsed ? toHex(parsed) : null;
		const trimmed = typeof key === 'string' ? key.trim() : '';
		const field = trimmed !== '' && trimmed.length <= FIELD_LENGTH && !trimmed.includes('.') ? trimmed : null;

		if (field === null && hex === null) continue;

		entries.push({ name: nameOf(name) || field || hex!, color: hex, field });
	}

	return entries;
}

/**
 * The colours of the contrast for one item, in the form of presets. An entry with a field has the colour which
 * that field holds, as `colorOf` reads it, without its opacity. Where the field holds no colour, and where it is
 * the field of the picker itself (`own`), the entry has its own colour, and without one it is left out.
 */
export function contrastFor(contrast: readonly Compared[], own: string | null, colorOf: (field: string) => Rgb | null): Preset[] {
	return contrast.flatMap(({ name, color, field }) => {
		const held = field !== null && field !== own ? colorOf(field) : null;
		const hex = held ? toHex(held) : color;

		return hex === null ? [] : [{ name, color: hex }];
	});
}

/**
 * Reads the options as they are stored, which may be anything. `opacity` and `presets` are the keys and the forms
 * of the stock Color interface, so a field keeps them when its interface changes. A preset which is no hex colour
 * is left out, and the opacity of one is dropped where the field takes none.
 *
 * The colours a field offers (`presets` of the result) are the default ones and then its own. The default ones are
 * there unless `defaults` is off, so a field without options offers what it does under the stock interface. One
 * of them which the field has among its own presets is offered once, as the field's own, under the name it has
 * there.
 *
 * `contrast` has the form of `presets`, a list of colours with names, and an entry may name a field of the item
 * as well, whose colour it then stands for (`contrastFor`).
 */
export function readOptions(raw: {
	opacity?: unknown;
	slider?: unknown;
	input?: unknown;
	placement?: unknown;
	recent?: unknown;
	defaults?: unknown;
	contrast?: unknown;
	presets?: unknown;
}): Options {
	const opacity = raw.opacity === true;
	const presets = readPresets(raw.presets, opacity);

	// On unless it was turned off: a field from before the option, or from the stock interface, has them.
	const own = new Set(presets.map((preset) => preset.color));
	const defaults = raw.defaults === false ? [] : DEFAULT_PRESETS.filter((preset) => !own.has(preset.color)).map((preset) => ({ ...preset }));

	return {
		opacity,
		slider: isMode(raw.slider) ? raw.slider : DEFAULT_MODE,
		input: isInput(raw.input) ? raw.input : DEFAULT_INPUT,
		placement: isPlacement(raw.placement) ? raw.placement : DEFAULT_PLACEMENT,
		// A whole number up to the most there is. Anything else, which the options form does not store, is none.
		recent: typeof raw.recent === 'number' && Number.isFinite(raw.recent) ? Math.min(Math.max(Math.trunc(raw.recent), 0), RECENT_MOST) : 0,
		contrast: readContrast(raw.contrast),
		presets: [...defaults, ...presets],
	};
}
