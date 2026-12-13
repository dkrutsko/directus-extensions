// The options of a field as the component uses them. No Vue, no DOM library and no Directus, so the unit tests run
// this in Node.
import { parseHex, toHex } from './color';
import { isMode, type Mode } from './picker';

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
	presets: Preset[];
}

/** More presets than this are not shown: the options of a field are data, and a list of thousands would be drawn. */
export const MOST_PRESETS = 60;

const NAME_LENGTH = 80;

/**
 * Reads the options as they are stored, which may be anything. `opacity` and `presets` are the keys and the forms
 * of the stock Color interface, so a field keeps them when its interface changes. A preset which is no hex colour
 * is left out, and the opacity of one is dropped where the field takes none.
 */
export function readOptions(raw: { opacity?: unknown; mode?: unknown; presets?: unknown }): Options {
	const opacity = raw.opacity === true;
	const presets: Preset[] = [];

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

	return { opacity, mode: isMode(raw.mode) ? raw.mode : 'hue', presets };
}
