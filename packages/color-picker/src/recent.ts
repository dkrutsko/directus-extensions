// The colours which were picked last, which the picker offers again after the presets. They are kept in the
// browser's storage, so they are the same for every field of the Data Studio in that browser, and nowhere else.
// No Vue, no DOM library and no Directus: the storage is handed in, so the unit tests run this in Node.
import { parseHex, toHex } from './color';

/** The one key of the browser's storage which the extension writes. */
export const RECENT_KEY = 'directus-extension-color-picker.recent';

/** The most a field shows, which is the most its option takes: two lines of swatches beside the buttons. */
export const RECENT_MOST = 28;

/** How many colours are remembered. More than a field shows, since a field leaves out the ones it has as presets. */
export const RECENT_KEPT = 40;

/** As much of the browser's `Storage` as is used, so the tests can hand in one of their own. */
export interface Store {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
}

/** A colour as it is remembered: `#RRGGBB`, or `#RRGGBBAA` when it is not solid. `null` for what is no hex colour. */
function normal(value: unknown): string | null {
	const color = parseHex(value);
	return color ? toHex(color, color.a < 1 ? color.a : undefined) : null;
}

/** What is in the storage, which may be anything: the hex colours of a list, each once, newest first. */
export function parseRecent(text: unknown): string[] {
	if (typeof text !== 'string' || text.length > 4000) return [];

	let list: unknown;

	try {
		list = JSON.parse(text);
	} catch {
		return [];
	}

	if (!Array.isArray(list)) return [];

	const colors: string[] = [];

	for (const entry of list as unknown[]) {
		const color = normal(entry);
		if (color && !colors.includes(color)) colors.push(color);
		if (colors.length >= RECENT_KEPT) break;
	}

	return colors;
}

/** The list with a colour put first. One which was in it moves to the front, and the oldest falls out. */
export function withRecent(list: readonly string[], value: unknown): string[] {
	const color = normal(value);
	if (!color) return [...list];

	return [color, ...list.filter((entry) => entry !== color)].slice(0, RECENT_KEPT);
}

/** The remembered colours. Storage which is missing or refuses remembers nothing, and is never an error. */
export function loadRecent(store: Store | null | undefined): string[] {
	try {
		return store ? parseRecent(store.getItem(RECENT_KEY)) : [];
	} catch {
		return [];
	}
}

/** Remembers a colour which was picked. Storage which is missing, full or refuses remembers nothing. */
export function saveRecent(store: Store | null | undefined, value: unknown): void {
	try {
		if (store && normal(value)) store.setItem(RECENT_KEY, JSON.stringify(withRecent(loadRecent(store), value)));
	} catch {
		// Nothing is remembered.
	}
}

/**
 * The recent colours a field shows: as the field would store them, so without their opacity where the field
 * takes none, without the ones the field offers as presets anyway, each once, and no more than `most`.
 */
export function recentFor(list: readonly string[], presets: readonly string[], opacity: boolean, most: number): string[] {
	const fit = (value: string) => {
		const color = parseHex(value);
		return color ? toHex(color, opacity && color.a < 1 ? color.a : undefined) : null;
	};

	const taken = new Set(presets.map(fit));
	const colors: string[] = [];

	for (const entry of list) {
		const color = fit(entry);
		if (!color || taken.has(color)) continue;

		if (colors.length >= most) break;

		taken.add(color);
		colors.push(color);
	}

	return colors;
}
