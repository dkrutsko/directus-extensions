// The options of a field as the component uses them. No Vue, no DOM library and no Directus, so the unit tests run
// this in Node.
import { parseHex, toHex } from './color';
import { isMode, type Mode } from './picker';
import { DEFAULT_PLACEMENT, isPlacement, type Placement } from './place';
import { RECENT_MOST } from './recent';
import { DEFAULT_INPUT, isInput, type Input } from './scrub';

/** A colour offered under the picker: what it is called, and the colour as the field would store it. */
export interface Preset {
	name: string;
	color: string;
}

export interface Options {
	/** Whether the field takes an opacity. */
	opacity: boolean;
	/** The component the slider starts on. */
	mode: Mode;
	/** How the pointer changes a number. */
	input: Input;
	/** Where the dialog of the picker opens. */
	placement: Placement;
	/** How many of the colours which were picked last the picker offers. With 0 the field remembers none either. */
	recent: number;
	/** The colours the picker shows the contrast with, each solid and with a name. Without any it shows none. */
	contrast: Preset[];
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
 * `contrast` has the form of `presets`: a list of colours with names. Each colour counts once and as a solid
 * colour.
 */
/**
 * Reads a list of colours with names, in the form the stock Color interface stores its presets. What is no hex
 * colour is left out, a colour without a name is called by its hex text, and no more than `most` are taken.
 * `opacity` keeps the opacity of a colour, and `once` leaves out a colour the list already has.
 */
function readColors(raw: unknown, most: number, opacity: boolean, once: boolean): Preset[] {
	const colors: Preset[] = [];
	if (!Array.isArray(raw)) return colors;

	for (const entry of raw as unknown[]) {
		if (colors.length >= most) break;
		if (typeof entry !== 'object' || entry === null) continue;

		const { name, color } = entry as { name?: unknown; color?: unknown };
		const parsed = parseHex(color);
		if (!parsed) continue;

		const hex = toHex(parsed, opacity && parsed.a < 1 ? parsed.a : undefined);
		if (once && colors.some((other) => other.color === hex)) continue;

		const label = typeof name === 'string' ? name.trim().slice(0, NAME_LENGTH) : '';

		colors.push({ name: label || hex, color: hex });
	}

	return colors;
}

export function readOptions(raw: {
	opacity?: unknown;
	mode?: unknown;
	input?: unknown;
	placement?: unknown;
	recent?: unknown;
	defaults?: unknown;
	contrast?: unknown;
	presets?: unknown;
}): Options {
	const opacity = raw.opacity === true;
	const presets = readColors(raw.presets, MOST_PRESETS, opacity, false);

	// On unless it was turned off: a field from before the option, or from the stock interface, has them.
	const own = new Set(presets.map((preset) => preset.color));
	const defaults = raw.defaults === false ? [] : DEFAULT_PRESETS.filter((preset) => !own.has(preset.color)).map((preset) => ({ ...preset }));

	return {
		opacity,
		mode: isMode(raw.mode) ? raw.mode : 'hue',
		input: isInput(raw.input) ? raw.input : DEFAULT_INPUT,
		placement: isPlacement(raw.placement) ? raw.placement : DEFAULT_PLACEMENT,
		// A whole number up to the most there is. Anything else, which the options form does not store, is none.
		recent: typeof raw.recent === 'number' && Number.isFinite(raw.recent) ? Math.min(Math.max(Math.trunc(raw.recent), 0), RECENT_MOST) : 0,
		contrast: readColors(raw.contrast, MOST_CONTRAST, false, true),
		presets: [...defaults, ...presets],
	};
}
