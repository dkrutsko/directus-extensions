// Reads the options of a field. They arrive as the schema stores them, which a schema written by hand can fill
// with anything, so every one is checked and falls back to its default. No Vue, DOM or Directus.
import { SHAPES, STAGGERABLE } from './layout';
import type { Tiling, Shape } from './layout';
import {
	DEFAULT_MAX,
	DEFAULT_MIN,
	DEFAULT_SENSITIVITY,
	DEFAULT_SUFFIX,
	MAX_CELLS,
	MAX_COLUMNS,
	MAX_SHARED,
	MAX_SHARED_DEPTH,
	PATTERNS,
	TURNABLE,
	isColor,
	linkOf,
	numberOf,
	stepOf,
} from './grid';
import type { Pattern, Preset } from './grid';

export const DEFAULT_SHAPE: Shape = 'square';
export const DEFAULT_SIZE = 20;
export const MIN_SIZE = 6;
export const MAX_SIZE = 96;
export const DEFAULT_GAP = 2;
export const MAX_GAP = 24;

export interface Options {
	tiling: Tiling;
	/** The cells of one row. `null`: as many as fit the width. */
	columns: number | null;
	/** The shared cells every item of the field starts with. */
	presets: Preset[];
	/** How many cells a field without a value draws. */
	count: number;
	/** The states of the cells can be changed: a right click or a long press picks a brush, a click or a drag paints. */
	paint: boolean;
	/** The size of a cell can be changed: without a brush, a drag from a cell makes it larger or smaller. */
	resize: boolean;
	/** How much of the way from nothing to the full size a drag of `DRAG_LENGTH` pixels covers. Above 0. */
	sensitivity: number;
	/** The text before the size of a cell in its tooltip, as it was typed. */
	prefix: string;
	/** The text after it, as it was typed. A percent sign where none is set and the range is from 0 to 100. */
	suffix: string;
	/**
	 * The range the scale of every cell is in: a cell at the minimum is drawn as nothing, one at the maximum as
	 * all of its place. The minimum is never above the maximum.
	 */
	min: number;
	max: number;
	/** The distance between two scales which can be set by hand, counted from the minimum. Above 0. */
	step: number;
	legend: boolean;
	/** The background every cell has unless a state or the cell names its own. `null`: none. */
	background: string | null;
	/** A cell shows its tooltip. Off: there is none, not while a cell is resized either. */
	tooltip: boolean;
}

// Every number of the options is read by one rule (`numberOf`): a number, or the text of a plain decimal one.

/** A whole number between two others, or `null` where the option holds no number. */
function whole(value: unknown, min: number, max: number): number | null {
	const number = numberOf(value);
	return number === null ? null : Math.min(max, Math.max(min, Math.round(number)));
}

function positive(value: unknown): number | null {
	const number = numberOf(value);
	return number !== null && number > 0 ? number : null;
}

/** Text which is joined to a number: kept as it was typed, with its spaces. A blank one counts as not set. */
function affix(value: unknown): string | null {
	return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function oneOf<T extends string>(value: unknown, list: readonly T[], fallback: T): T {
	return typeof value === 'string' && (list as readonly string[]).includes(value) ? (value as T) : fallback;
}

/**
 * The rows of the States option, each a state by name, as shared cells of the value's format. A row without a name
 * is left out, and so is a second row of a name. A name is taken without the spaces around it: typed by mistake
 * into the form, a space would make a state which no value names, and every value which names the state as it
 * reads would be refused. A colour which is no colour is left out of its row, and with it
 * the pattern: the form should still draw while its settings are half typed. A pattern takes the second colour
 * where there is one, and is drawn with a tint of the first where there is none. The angle of a row counts for a
 * split and for stripes, its background and the limits of its scale for every pattern. A row which is ticked as
 * reserved is a state the brush cannot be.
 *
 * **A row can say everything a shared cell of a value can,** so that a state is set up in one place or the other,
 * or in both: its scale, the two locks, a link, and another state it starts from (`use`). What a row holds which
 * is none of these is left out and never refused, as its colour is: a link which is no address, a state to start
 * from which is no other row. A link to an item is the two fields `linkCollection` and `linkId` of a row, and one
 * to an address its `link`; where a row has both, the item counts.
 *
 * **Rows which start from each other in a circle start from nothing,** each of them, and so does a row at the end
 * of a chain which is longer than a value may have. Handed on as they are, they would refuse the value of every
 * item of the field, the empty one too, and no value could put that right: the rows are the field's.
 *
 * A toggle of a row says something only where it is on: `reserved` and the two locks. So a row which starts from
 * another keeps a lock or a reservation of that one, and cannot take it away. A value can, with `false`.
 */
export function readStates(value: unknown): Preset[] {
	if (!Array.isArray(value)) return [];

	const presets: Preset[] = [];
	const seen = new Set<string>();

	// The names of all rows, so that a row can start from one which stands after it.
	const rows = (value as unknown[]).filter((row): row is Record<string, unknown> => typeof row === 'object' && row !== null);
	const nameOf = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null);
	const named = new Set(rows.map((row) => nameOf(row['name'])).filter((name) => name !== null));

	for (const row of rows) {
		const {
			label,
			color,
			pattern,
			accent,
			angle,
			background,
			minScale,
			maxScale,
			reserved,
			scale,
			lockState,
			lockScale,
			link,
			linkCollection,
			linkId,
			use,
		} = row;
		const name = nameOf(row['name']);
		if (name === null || seen.has(name)) continue;
		seen.add(name);

		// One row more than a field can have shared cells is enough for every value to be refused with the notice
		// which says so. The rows after it change nothing, and are not walked.
		if (presets.length > MAX_SHARED) break;

		const cell: Record<string, unknown> = {};
		const kind: Pattern = oneOf(pattern, PATTERNS, 'solid');

		if (isColor(color)) {
			// The dropdown of the form stores a number, a schema written by hand may hold it as text.
			const degrees = numberOf(angle);
			const turned = TURNABLE.includes(kind) && degrees !== null ? { angle: degrees } : {};

			if (kind === 'solid') cell['color'] = color;
			else cell['color'] = { type: kind, colors: isColor(accent) ? [color, accent] : [color], ...turned };
		}

		if (isColor(background)) cell['background'] = background;

		const least = numberOf(minScale);
		const most = numberOf(maxScale);
		if (least !== null) cell['minScale'] = least;
		if (most !== null) cell['maxScale'] = most;

		const size = numberOf(scale);
		if (size !== null) cell['scale'] = size;

		if (lockState === true) cell['lockState'] = true;
		if (lockScale === true) cell['lockScale'] = true;

		// An item where the row names both of its parts, an address otherwise. The form stores an id as it was typed.
		const item = typeof linkId === 'number' ? String(linkId) : linkId;
		const leads = linkOf({ collection: linkCollection, id: item }) ?? linkOf(link);
		if (leads !== null) cell['link'] = leads;

		// Another row, by its name. A row cannot start from itself.
		const from = nameOf(use);
		if (from !== null && from !== name && named.has(from)) cell['use'] = from;

		// A row without a label has that of the row it starts from. Where neither has one, each is called by its own
		// name, as a state of a value is: the name is not written here as a label, or a row which starts from another
		// would be called by the other's name.
		if (typeof label === 'string' && label.trim() !== '') cell['tip'] = label;

		if (reserved === true) cell['reserved'] = true;
		presets.push({ name, cell });
	}

	const byName = new Map(presets.map((preset) => [preset.name, preset]));
	const alone = (preset: Preset) => {
		delete preset.cell['use'];
	};
	const from = (preset: Preset) => (typeof preset.cell['use'] === 'string' ? byName.get(preset.cell['use']) : undefined);

	// The circles first: a walk from a row which comes back to a row it has passed has found one, and every row
	// from there on is in it.
	for (const preset of presets) {
		const walked: Preset[] = [];

		for (let next: Preset | undefined = preset; next; next = from(next)) {
			const at = walked.indexOf(next);

			if (at !== -1) {
				walked.slice(at).forEach(alone);
				break;
			}

			walked.push(next);
		}
	}

	// Then the chains, each from its end: the row which would be one too many starts from nothing, and those which
	// lead to it count from there.
	const lengths = new Map<Preset, number>();
	const lengthOf = (preset: Preset): number => {
		const known = lengths.get(preset);
		if (known !== undefined) return known;

		const base = from(preset);
		let length = base ? lengthOf(base) + 1 : 0;

		if (length > MAX_SHARED_DEPTH) {
			alone(preset);
			length = 0;
		}

		lengths.set(preset, length);
		return length;
	};

	presets.forEach(lengthOf);

	return presets;
}

/**
 * Whether a field can be changed by hand, by what the form says about it: not while it is disabled, which is what
 * read-only comes to, be it by the settings of the field, by a condition, by the permissions of the user or in a
 * batch edit; not where it is shown and not edited, as in the comparison of revisions; and not while it is
 * loading. Each of the three alone is enough. The form hands all three to every interface
 * (app/src/components/v-form/components/form-field-interface.vue:64-66 in Directus 11.17.4).
 */
export function canEdit(state: { disabled?: unknown; nonEditable?: unknown; loading?: unknown }): boolean {
	return !state.disabled && !state.nonEditable && !state.loading;
}

export function readOptions(raw: Record<string, unknown>): Options {
	const shape = oneOf(raw['shape'], SHAPES, DEFAULT_SHAPE);

	// The limits, each on its own. A minimum above the maximum is read as the two swapped.
	const low = numberOf(raw['min']) ?? DEFAULT_MIN;
	const high = numberOf(raw['max']) ?? DEFAULT_MAX;
	const min = Math.min(low, high);
	const max = Math.max(low, high);

	// From 0 to 100 the size is a percentage and says so. Any other numbers are the user's own, and so is their unit.
	const percentage = min === DEFAULT_MIN && max === DEFAULT_MAX;

	return {
		tiling: {
			shape,
			staggered: raw['staggered'] === true && STAGGERABLE.includes(shape),
			size: whole(raw['cellSize'], MIN_SIZE, MAX_SIZE) ?? DEFAULT_SIZE,
			gap: whole(raw['gap'], 0, MAX_GAP) ?? DEFAULT_GAP,
		},
		// 0 and an emptied input both mean that the width decides.
		columns: whole(raw['columns'], 0, MAX_COLUMNS) || null,
		presets: readStates(raw['states']),
		count: whole(raw['cellCount'], 0, MAX_CELLS) ?? 0,
		paint: raw['paint'] !== false,
		resize: raw['resize'] === true,
		sensitivity: positive(raw['sensitivity']) ?? DEFAULT_SENSITIVITY,
		prefix: affix(raw['prefix']) ?? '',
		suffix: affix(raw['suffix']) ?? (percentage ? DEFAULT_SUFFIX : ''),
		min,
		max,
		step: stepOf(min, max, raw['step']),
		legend: raw['legend'] !== false,
		background: isColor(raw['background']) ? raw['background'] : null,
		tooltip: raw['tooltip'] !== false,
	};
}
