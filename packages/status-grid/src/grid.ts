// The value of a status grid: what a field stores, how it is read, and what the brush and a drag write back. No
// Vue, DOM or Directus, so the unit tests run it in Node. docs/format.md describes the format for whoever writes a value.

export const VERSION = 1;

export const PATTERNS = ['solid', 'split', 'dot', 'stripes', 'checker', 'hollow'] as const;
export type Pattern = (typeof PATTERNS)[number];

/** The patterns which have a direction, and so take an angle. */
export const TURNABLE: readonly Pattern[] = ['split', 'stripes'];

export const MAX_CELLS = 10_000;
export const MAX_COLUMNS = 1_000;
export const MAX_SHARED = 500;
export const MAX_TIP = 200;
/** How many shared cells may each start from the next. */
export const MAX_DEPTH = 32;

/** The colour of a cell which names none: a quiet grey of the theme. */
export const NEUTRAL = 'var(--theme--background-accent)';

export interface Fill {
	pattern: Pattern;
	color: string;
	/**
	 * The second colour of a pattern: the other half of a split, the dot, the stripes, every second field of a
	 * checkerboard, the inside of a hollow cell. `null`: a faint tint of the first colour takes its place. A solid
	 * cell has none.
	 */
	accent: string | null;
	/**
	 * The angle of a split and of stripes, in degrees as a protractor reads them, from 0 up to 180. `null`: the
	 * angle of the shape, and for every pattern which has no direction.
	 */
	angle: number | null;
}

export interface Cell {
	fill: Fill;
	tip: string | null;
	/**
	 * The colour of the place of the cell, behind the cell: it shows around a cell that is drawn smaller than its
	 * place, and through a cell which is see-through. `null`: none.
	 */
	background: string | null;
	/** The name of the shared cell this one names, which is its state. `null` for a cell which is written out. */
	state: string | null;
	/** The brush leaves the state of the cell alone. */
	lockState: boolean;
	/** A drag and the keys leave the size of the cell alone. */
	lockScale: boolean;
	/**
	 * How large the cell is drawn within its place: from 0, which is nothing, to 1, which is all of it. It is
	 * within the two limits below, whatever the value says.
	 */
	scale: number;
	/** The least and the most the scale of the cell can be: what it is drawn within, and where a drag stops. */
	minScale: number;
	maxScale: number;
}

/** What every cell of a field has until a shared cell or the cell itself says otherwise: the field's options. */
export interface Defaults {
	background?: string | null;
	minScale?: number | null;
	maxScale?: number | null;
}

export interface State {
	name: string;
	fill: Fill;
	tip: string | null;
	/** The scale a cell of this state has unless it sets its own, before the limits of that cell. */
	scale: number;
	/** Only a writer of the value gives this state: it is never the brush. */
	reserved: boolean;
}

export interface StatusGrid {
	/** One entry per place, in reading order. `null` is a place which is left empty. */
	cells: (Cell | null)[];
	/** The cells of one row, where the value says so. */
	columns: number | null;
	/** Every shared cell: those of the field's options first, then those the value adds. */
	states: State[];
	/** The names of the states the brush can be, in the order the selection wheel shows them. None is reserved. */
	choices: string[];
}

export type Reading = { ok: true; grid: StatusGrid | null } | { ok: false; message: string };

/** A shared cell as the options of a field give it, already in the form the value uses. */
export interface Preset {
	name: string;
	cell: Record<string, unknown>;
}

class Refusal extends Error {}

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const THEME = /^var\(--theme--[a-z0-9-]+\)$/;

/** A hex colour or a variable of the theme, and nothing else: the string goes into a style as it is. */
export function isColor(value: unknown): value is string {
	return typeof value === 'string' && (HEX.test(value) || THEME.test(value));
}

const SHEER = /^#(?:[0-9a-f]{4}|[0-9a-f]{8})$/i;

/**
 * Whether a fill lets what is behind the cell show through it: a pattern of one colour, whose second is a tint,
 * or a hex colour which is written with an alpha. A colour of the theme is taken to be solid.
 *
 * A cell at its full size which is not see-through covers its background, so the background need not be drawn.
 */
export function seeThrough(fill: Fill): boolean {
	if (fill.pattern !== 'solid' && fill.accent === null) return true;
	return SHEER.test(fill.color) || (fill.accent !== null && SHEER.test(fill.accent));
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Text for a tooltip: control characters become spaces, and a long text is cut. */
export function cleanText(value: string): string {
	// eslint-disable-next-line no-control-regex
	const text = value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').trim();
	return text.length > MAX_TIP ? `${text.slice(0, MAX_TIP - 3)}...` : text;
}

function readFill(value: unknown, where: string): Fill {
	if (typeof value === 'string') {
		if (!isColor(value)) throw new Refusal(`${where}: "${cleanText(value)}" is not a hex color or a theme variable.`);
		return { pattern: 'solid', color: value, accent: null, angle: null };
	}

	if (!isRecord(value)) throw new Refusal(`${where}: "color" must be a color or an object with "type" and "colors".`);

	const pattern = value['type'];
	if (typeof pattern !== 'string' || !(PATTERNS as readonly string[]).includes(pattern)) {
		throw new Refusal(`${where}: the "type" of a color must be one of ${PATTERNS.join(', ')}.`);
	}

	// One colour or two, for every pattern. One alone need not be a list.
	const colors: unknown[] = typeof value['colors'] === 'string' ? [value['colors']] : Array.isArray(value['colors']) ? value['colors'] : [];
	if (colors.length < 1 || colors.length > 2) throw new Refusal(`${where}: "${pattern}" needs one color or two in "colors".`);

	for (const color of colors) {
		if (!isColor(color)) throw new Refusal(`${where}: "${cleanText(String(color))}" is not a hex color or a theme variable.`);
	}

	// The angle counts only where the pattern has a direction. A line at 200 degrees is the line at 20.
	let angle: number | null = null;
	if (TURNABLE.includes(pattern as Pattern) && value['angle'] !== undefined && value['angle'] !== null) {
		if (typeof value['angle'] !== 'number' || !Number.isFinite(value['angle'])) throw new Refusal(`${where}: "angle" must be a number of degrees.`);
		angle = (((Math.round(value['angle'] * 100) / 100) % 180) + 180) % 180;
	}

	// A solid cell draws its first colour and nothing else: a second one is taken and not used.
	const accent = pattern !== 'solid' && colors.length === 2 ? (colors[1] as string) : null;

	return { pattern: pattern as Pattern, color: colors[0] as string, accent, angle };
}

/**
 * Reads the fields of one cell on top of what it starts from. A field which is `null` takes away what was
 * inherited; one which is missing keeps it; one the format does not know is ignored.
 */
function readFields(raw: Record<string, unknown>, base: Omit<Cell, 'state'>, where: string): Omit<Cell, 'state'> {
	const cell = { ...base };

	if (raw['color'] === null) cell.fill = { pattern: 'solid', color: NEUTRAL, accent: null, angle: null };
	else if (raw['color'] !== undefined) cell.fill = readFill(raw['color'], where);

	if (raw['background'] === null) cell.background = null;
	else if (raw['background'] !== undefined) {
		if (!isColor(raw['background'])) throw new Refusal(`${where}: "background" must be a hex color or a theme variable.`);
		cell.background = raw['background'];
	}

	if (raw['tip'] === null) cell.tip = null;
	else if (raw['tip'] !== undefined) {
		if (typeof raw['tip'] !== 'string') throw new Refusal(`${where}: "tip" must be text.`);
		cell.tip = cleanText(raw['tip']) || null;
	}

	for (const lock of ['lockState', 'lockScale'] as const) {
		if (raw[lock] === null) cell[lock] = false;
		else if (raw[lock] !== undefined) {
			if (typeof raw[lock] !== 'boolean') throw new Refusal(`${where}: "${lock}" must be true or false.`);
			cell[lock] = raw[lock];
		}
	}

	if (raw['scale'] === null) cell.scale = 1;
	else if (raw['scale'] !== undefined) {
		const scale = raw['scale'];
		if (typeof scale !== 'number' || !(scale >= 0 && scale <= 1)) throw new Refusal(`${where}: "scale" must be a number from 0 to 1.`);
		cell.scale = scale;
	}

	for (const limit of ['minScale', 'maxScale'] as const) {
		if (raw[limit] === null) cell[limit] = BLANK[limit];
		else if (raw[limit] !== undefined) {
			const value = raw[limit];
			if (typeof value !== 'number' || !(value >= 0 && value <= 1)) throw new Refusal(`${where}: "${limit}" must be a number from 0 to 1.`);
			cell[limit] = value;
		}
	}

	return cell;
}

/**
 * A cell as it is drawn: its scale within its limits. The limits are handed down like every other field, each on
 * its own, so the least may come out above the most: the most then counts for both.
 */
function settled<T extends Omit<Cell, 'state'>>(cell: T): T {
	const maxScale = cell.maxScale;
	const minScale = Math.min(cell.minScale, maxScale);

	return { ...cell, minScale, maxScale, scale: Math.min(maxScale, Math.max(minScale, cell.scale)) };
}

const BLANK: Omit<Cell, 'state'> = { fill: { pattern: 'solid', color: NEUTRAL, accent: null, angle: null }, background: null, tip: null, lockState: false, lockScale: false, scale: 1, minScale: 0, maxScale: 1 };

/**
 * Reads what a field holds into what is drawn.
 *
 * - `presets` are the shared cells of the field's options. The value's own `shared` is laid over them by name, so
 *   an item can change one, add one, or bring all of its own.
 * - A field which holds nothing draws `count` cells in the first of the states, where the options give it
 *   both; without them there is nothing to draw, which is `grid: null`.
 * - A value which does not follow the format is refused as a whole, with a message which names the place.
 * - `defaults` are the background and the limits of the scale of the field's options: what every cell has until
 *   a shared cell or the cell itself says otherwise. One which is not what it should be counts as not set.
 */
export function read(value: unknown, presets: Preset[] = [], count = 0, defaults: Defaults = {}): Reading {
	try {
		return { ok: true, grid: parse(value, presets, count, defaults) };
	} catch (error) {
		if (error instanceof Refusal) return { ok: false, message: error.message };
		throw error;
	}
}

/** A value which arrives as text, as it does from the raw editor, is JSON. */
function unwrap(value: unknown): unknown {
	if (typeof value !== 'string') return value;
	if (value.trim() === '') return null;

	try {
		return JSON.parse(value);
	} catch {
		throw new Refusal('The value is not valid JSON.');
	}
}

function parse(input: unknown, presets: Preset[], count: number, defaults: Defaults): StatusGrid | null {
	const value = unwrap(input);

	// What a cell is before it says anything: nothing but what the field gives every cell.
	const limit = (given: unknown, otherwise: number) => (typeof given === 'number' && given >= 0 && given <= 1 ? given : otherwise);
	const blank = {
		...BLANK,
		background: isColor(defaults.background) ? defaults.background : null,
		minScale: limit(defaults.minScale, BLANK.minScale),
		maxScale: limit(defaults.maxScale, BLANK.maxScale),
	};

	let data: Record<string, unknown>;

	if (value === null || value === undefined) {
		data = {};
	} else {
		if (!isRecord(value) || value['version'] !== VERSION) throw new Refusal(`The value is not a status grid of version ${VERSION}.`);
		if (!isRecord(value['data'])) throw new Refusal('"data" must be an object.');
		data = value['data'];
	}

	// The shared cells as they were written, by name, in the order which becomes the order of the states.
	const written = new Map<string, Record<string, unknown>>();
	for (const preset of presets) written.set(preset.name, preset.cell);

	if (data['shared'] !== undefined && data['shared'] !== null) {
		if (!isRecord(data['shared'])) throw new Refusal('"shared" must be an object of cells by name.');

		for (const [name, cell] of Object.entries(data['shared'])) {
			if (!isRecord(cell)) throw new Refusal(`The shared cell "${cleanText(name)}" must be an object.`);
			written.set(name, cell);
		}
	}

	if (written.size > MAX_SHARED) throw new Refusal(`There can be ${MAX_SHARED} shared cells at most.`);

	const resolved = new Map<string, Omit<Cell, 'state'>>();
	// Which shared cells are reserved. It is a field of a shared cell alone: a cell which uses one does not read it.
	const reserved = new Map<string, boolean>();

	function shared(name: string, where: string, depth: number): Omit<Cell, 'state'> {
		const known = resolved.get(name);
		if (known) return known;

		const raw = written.get(name);
		if (!raw) throw new Refusal(`${where}: there is no shared cell "${cleanText(name)}".`);
		if (depth > MAX_DEPTH) throw new Refusal(`${where}: the shared cells use each other in a circle, or in a chain of more than ${MAX_DEPTH}.`);

		const label = `The shared cell "${cleanText(name)}"`;
		const from = raw['use'] === undefined || raw['use'] === null ? null : useOf(raw, label);
		const cell = readFields(raw, from === null ? blank : shared(from, label, depth + 1), label);

		let kept = from !== null && reserved.get(from) === true;
		if (raw['reserved'] === null) kept = false;
		else if (raw['reserved'] !== undefined) {
			if (typeof raw['reserved'] !== 'boolean') throw new Refusal(`${label}: "reserved" must be true or false.`);
			kept = raw['reserved'];
		}

		resolved.set(name, cell);
		reserved.set(name, kept);
		return cell;
	}

	function useOf(raw: Record<string, unknown>, where: string): string {
		if (typeof raw['use'] !== 'string') throw new Refusal(`${where}: "use" must be the name of a shared cell.`);
		return raw['use'];
	}

	const states: State[] = [];
	for (const name of written.keys()) {
		const cell = shared(name, `The shared cell "${cleanText(name)}"`, 0);
		states.push({ name, fill: cell.fill, tip: cell.tip, scale: cell.scale, reserved: reserved.get(name) === true });
	}

	let choices = states.map((state) => state.name);
	if (data['choices'] !== undefined && data['choices'] !== null) {
		if (!Array.isArray(data['choices'])) throw new Refusal('"choices" must be a list of names of shared cells.');

		choices = data['choices'].map((name) => {
			if (typeof name !== 'string' || !written.has(name)) throw new Refusal(`"choices": there is no shared cell "${cleanText(String(name))}".`);
			return name;
		});
	}

	// A reserved state is no choice, whoever names it.
	choices = choices.filter((name) => reserved.get(name) !== true);

	let columns: number | null = null;
	if (data['columns'] !== undefined && data['columns'] !== null) {
		const wanted = data['columns'];
		if (typeof wanted !== 'number' || !Number.isInteger(wanted) || wanted < 1 || wanted > MAX_COLUMNS) {
			throw new Refusal(`"columns" must be a whole number from 1 to ${MAX_COLUMNS}.`);
		}
		columns = wanted;
	}

	if (value === null || value === undefined) {
		const first = states[0]?.name;
		if (count < 1 || first === undefined) return null;

		const cell: Cell = { ...settled(shared(first, 'The first state', 0)), state: first };
		return { cells: Array.from({ length: Math.min(count, MAX_CELLS) }, () => cell), columns, states, choices };
	}

	if (!Array.isArray(data['cells'])) throw new Refusal('"cells" must be a list.');
	if (data['cells'].length > MAX_CELLS) throw new Refusal(`There can be ${MAX_CELLS.toLocaleString('en-US')} cells at most.`);

	// A cell which is only the name of a shared cell is that cell as it is drawn: one for all which name it.
	const plain = new Map<string, Cell>();

	function named(name: string, where: string): Cell {
		let cell = plain.get(name);

		if (!cell) {
			cell = { ...settled(shared(name, where, 0)), state: name };
			plain.set(name, cell);
		}

		return cell;
	}

	const cells = data['cells'].map((raw: unknown, index): Cell | null => {
		const where = `Cell ${index + 1}`;

		if (raw === null) return null;
		if (typeof raw === 'string') return named(raw, where);
		if (!isRecord(raw)) throw new Refusal(`${where} must be the name of a shared cell, an object or null.`);

		if (raw['use'] === undefined || raw['use'] === null) return { ...settled(readFields(raw, blank, where)), state: null };

		const name = useOf(raw, where);
		return { ...settled(readFields(raw, shared(name, where, 0), where)), state: name };
	});

	return { cells, columns, states, choices };
}

/**
 * The value as a list of cells which one of them can be replaced in, or `null` where there is none to write to. A
 * field which held nothing gets a value of all its cells, each by the name of its state.
 */
function writable(input: unknown, grid: StatusGrid): { value: Record<string, unknown>; data: Record<string, unknown>; cells: unknown[] } | null {
	let value: unknown;
	try {
		value = unwrap(input);
	} catch {
		return null;
	}

	if (value === null || value === undefined) {
		const cells: unknown[] = grid.cells.map((entry) => entry?.state ?? null);
		return { value: { version: VERSION }, data: {}, cells };
	}

	if (!isRecord(value) || !isRecord(value['data']) || !Array.isArray(value['data']['cells'])) return null;

	return { value, data: value['data'], cells: [...value['data']['cells']] };
}

/**
 * What the field stores once the cell at `index` is in the state `name`, or `null` when that changes nothing. It
 * is what the brush writes, with a click and with a drag.
 *
 * - Only a cell which names a shared cell has a state to change. A cell which is written out, one whose state is
 *   locked (`lockState`) and an empty place stay as they are.
 * - Only one of the choices can be given: what the selection wheel does not offer, nothing else gives either. A
 *   reserved state is none of them, but a cell which is in one can be painted over.
 * - Everything else in the value is kept as it was written: the other cells, the value's own shared cells, and
 *   whatever a writer keeps beside them. A cell which is an object keeps its other fields, its scale among them.
 * - A field which held nothing gets a value of all its cells, each by the name of its state.
 *
 * `grid` says which cells can change, and may be older than `input`: while a drag paints, every cell is written
 * onto the value the one before left, and whether a cell can change does not depend on its state.
 */
export function assigned(input: unknown, grid: StatusGrid, index: number, name: string): unknown {
	const cell = grid.cells[index];
	if (!cell || cell.lockState || cell.state === null || !grid.choices.includes(name)) return null;

	const target = writable(input, grid);
	if (!target) return null;

	const raw: unknown = target.cells[index];
	if ((isRecord(raw) ? raw['use'] : raw) === name) return null;

	target.cells[index] = isRecord(raw) ? { ...raw, use: name } : name;

	return { ...target.value, data: { ...target.data, cells: target.cells } };
}

/** How many pixels a drag covers, at a sensitivity of 1, to take a cell from nothing to its full size. */
export const DRAG_LENGTH = 100;
export const DEFAULT_SENSITIVITY = 1;
/** How much finer a drag is while Shift is held. */
const FINE = 0.1;
/** How much a key changes the scale of a cell. */
export const SCALE_STEP = 0.1;

/**
 * The scale of a cell after the pointer has moved by `movement` pixels up or to the right (negative: down or to
 * the left). It stays within the limits of the cell, which are 0 and 1 unless they are given. It is kept from one movement to the next as it is, not as it was written, so a
 * slow movement of less than a hundredth at a time still adds up.
 */
export function dragged(scale: number, movement: number, sensitivity: number, fine = false, least = 0, most = 1): number {
	const within = (value: number) => Math.min(most, Math.max(least, value));
	const from = Number.isFinite(scale) ? within(scale) : most;
	const moved = from + (movement / DRAG_LENGTH) * sensitivity * (fine ? FINE : 1);

	return Number.isFinite(moved) ? within(moved) : from;
}

/**
 * What the field stores once the cell at `index` is drawn at `scale`, or `null` when that changes nothing. It is
 * what a drag on a cell writes where the cells can be resized, and the plus and the minus key.
 *
 * - Any cell can be resized but one whose size is locked (`lockScale`) and an empty place: a cell which is
 *   written out has no state, but it has a size.
 * - The scale is written in hundredths, from 0 to 1, and within the limits of the cell (`minScale`, `maxScale`).
 * - A cell which was only a name becomes an object which uses that name. A cell whose scale is what it would be
 *   without one of its own (that of its state, or 1) does not keep one, and goes back to being a name where
 *   nothing else is left in it.
 * - Everything else in the value is kept as it was written, as `assigned` keeps it, and `grid` may be older than
 *   `input` in the same way.
 */
export function scaled(input: unknown, grid: StatusGrid, index: number, scale: number): unknown {
	const cell = grid.cells[index];
	if (!cell || cell.lockScale || !Number.isFinite(scale)) return null;

	const target = writable(input, grid);
	if (!target) return null;

	const raw: unknown = target.cells[index];
	const name = isRecord(raw) ? raw['use'] : raw;
	const own = isRecord(raw) && typeof raw['scale'] === 'number' ? raw['scale'] : null;
	// The limits of the cell hold for what it has, for what it would have without a scale of its own, and for
	// what it is given. A limit may be finer than a hundredth, so the rounded scale is held to it once more.
	const within = (value: number) => Math.min(cell.maxScale, Math.max(cell.minScale, value));
	const inherited = within(typeof name === 'string' ? (grid.states.find((state) => state.name === name)?.scale ?? 1) : 1);
	const next = within(Math.round(within(scale) * 100) / 100);

	if (next === (own === null ? inherited : within(own))) return null;
	if (!isRecord(raw) && typeof raw !== 'string') return null;

	if (next !== inherited) {
		target.cells[index] = isRecord(raw) ? { ...raw, scale: next } : { use: raw, scale: next };
	} else if (isRecord(raw)) {
		const { scale: _dropped, ...rest } = raw;
		const keys = Object.keys(rest);
		target.cells[index] = keys.length === 1 && keys[0] === 'use' && typeof rest['use'] === 'string' ? rest['use'] : rest;
	}

	return { ...target.value, data: { ...target.data, cells: target.cells } };
}

/** What the tooltip says for a cell at nothing and at its full size, where the options name no other numbers. */
export const DEFAULT_SIZE_MIN = 0;
export const DEFAULT_SIZE_MAX = 100;

/** What follows the size of a cell where the options name nothing else, and the size is a percentage. */
export const DEFAULT_SUFFIX = '%';

/** The most decimals a size is written with. */
export const MAX_DECIMALS = 6;

/**
 * The size of a cell as text: its scale as a number between `min`, which a cell at nothing has, and `max`, which
 * one at its full size has, with so many decimals, between the two texts of the options, which are joined on as
 * they were typed. From 0 to 100 that number is a percentage.
 */
export function sizeText(scale: number, prefix = '', suffix = DEFAULT_SUFFIX, min = DEFAULT_SIZE_MIN, max = DEFAULT_SIZE_MAX, decimals = 0): string {
	const part = Number.isFinite(scale) ? Math.min(1, Math.max(0, scale)) : 1;
	const places = Number.isFinite(decimals) ? Math.min(MAX_DECIMALS, Math.max(0, Math.round(decimals))) : 0;
	const number = (min + part * (max - min)).toFixed(places);

	// A number which rounds to nothing is written without a sign.
	return `${prefix}${Number(number) === 0 ? number.replace('-', '') : number}${suffix}`;
}

/** How many cells are in each state, by name. */
export function tally(grid: StatusGrid): Map<string, number> {
	const counts = new Map<string, number>();

	for (const cell of grid.cells) {
		if (cell && cell.state !== null) counts.set(cell.state, (counts.get(cell.state) ?? 0) + 1);
	}

	return counts;
}
