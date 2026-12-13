// The options of a field as the component uses them. No Vue, no DOM library and no Directus, so the unit tests run
// this in Node.
import { parseHex, toHex } from './color';
import { isMode, type Mode } from './picker';
import { DEFAULT_PLACEMENT, isPlacement, type Placement } from './place';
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
	presets: Preset[];
}

/**
 * The presets a field starts with, as the default of the option: the colours the stock Color interface offers a
 * field without presets (app/src/interfaces/select-color/select-color.vue:41-81 in Directus 11.17.4). They are in
 * the list of the options form from the start, where each can be changed or removed. The names are the app's
 * translations (`colors.*`); the app and the interface put them into the user's language.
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

/** More presets than this are not shown: the options of a field are data, and a list of thousands would be drawn. */
export const MOST_PRESETS = 60;

const NAME_LENGTH = 80;

/**
 * Reads the options as they are stored, which may be anything. `opacity` and `presets` are the keys and the forms
 * of the stock Color interface, so a field keeps them when its interface changes. A preset which is no hex colour
 * is left out, and the opacity of one is dropped where the field takes none.
 *
 * Presets which were never set are the default ones, which is what the options form shows for such a field. Once
 * set they are taken as they are: an empty list offers nothing, and neither does `null`, which is what the form
 * stores when the last preset is removed (app/src/interfaces/list/list.vue:201-207). The stock interface offers
 * its colours for `null` as well, so there they cannot be removed.
 */
export function readOptions(raw: { opacity?: unknown; mode?: unknown; input?: unknown; placement?: unknown; presets?: unknown }): Options {
	const opacity = raw.opacity === true;
	const presets: Preset[] = raw.presets === undefined ? DEFAULT_PRESETS.map((preset) => ({ ...preset })) : [];

	if (Array.isArray(raw.presets)) {
		for (const entry of raw.presets as unknown[]) {
			if (presets.length >= MOST_PRESETS) break;
			if (typeof entry !== 'object' || entry === null) continue;

			const { name, color } = entry as { name?: unknown; color?: unknown };
			const parsed = parseHex(color);
			if (!parsed) continue;

			const hex = toHex(parsed, opacity && parsed.a < 1 ? parsed.a : undefined);
			const label = typeof name === 'string' ? name.trim().slice(0, NAME_LENGTH) : '';

			presets.push({ name: label || hex, color: hex });
		}
	}

	return {
		opacity,
		mode: isMode(raw.mode) ? raw.mode : 'hue',
		input: isInput(raw.input) ? raw.input : DEFAULT_INPUT,
		placement: isPlacement(raw.placement) ? raw.placement : DEFAULT_PLACEMENT,
		presets,
	};
}
