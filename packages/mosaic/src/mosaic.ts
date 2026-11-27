// The value of a mosaic: what a field stores, how it is read, and what a click writes back. No Vue, DOM or
// Directus, so the unit tests run it in Node. docs/format.md describes the format for whoever writes a value.

export const VERSION = 1;

export const PATTERNS = ['solid', 'split', 'dot', 'stripes', 'hollow'] as const;
export type Pattern = (typeof PATTERNS)[number];

/** The patterns which draw a second colour. */
const TWO_COLORS: readonly Pattern[] = ['split', 'dot', 'stripes'];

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
	/** The second colour, for the patterns which have one. */
	accent: string | null;
}

export interface Cell {
	fill: Fill;
	tip: string | null;
	/** The name of the shared cell this one names, which is its state. `null` for a cell which is written out. */
	state: string | null;
	locked: boolean;
}

export interface State {
	name: string;
	fill: Fill;
	tip: string | null;
}

export interface Mosaic {
	/** One entry per place, in reading order. `null` is a place which is left empty. */
	cells: (Cell | null)[];
	/** The cells of one row, where the value says so. */
	columns: number | null;
	/** Every shared cell: those of the field's options first, then those the value adds. */
	states: State[];
	/** The names a click steps through, in order. */
	cycle: string[];
}

export type Reading = { ok: true; mosaic: Mosaic | null } | { ok: false; message: string };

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
		return { pattern: 'solid', color: value, accent: null };
	}

	if (!isRecord(value)) throw new Refusal(`${where}: "color" must be a color or an object with "type" and "colors".`);

	const pattern = value['type'];
	if (typeof pattern !== 'string' || !(PATTERNS as readonly string[]).includes(pattern)) {
		throw new Refusal(`${where}: the "type" of a color must be one of ${PATTERNS.join(', ')}.`);
	}

	const colors = value['colors'];
	const wanted = TWO_COLORS.includes(pattern as Pattern) ? 2 : 1;
	if (!Array.isArray(colors) || colors.length < wanted || colors.length > 2) {
		throw new Refusal(`${where}: "${pattern}" needs ${wanted === 2 ? 'two colors' : 'one color'} in "colors".`);
	}

	for (const color of colors) {
		if (!isColor(color)) throw new Refusal(`${where}: "${cleanText(String(color))}" is not a hex color or a theme variable.`);
	}

	return { pattern: pattern as Pattern, color: colors[0], accent: wanted === 2 ? colors[1] : null };
}

/**
 * Reads the fields of one cell on top of what it starts from. A field which is `null` takes away what was
 * inherited; one which is missing keeps it; one the format does not know is ignored.
 */
function readFields(raw: Record<string, unknown>, base: Omit<Cell, 'state'>, where: string): Omit<Cell, 'state'> {
	const cell = { ...base };

	if (raw['color'] === null) cell.fill = { pattern: 'solid', color: NEUTRAL, accent: null };
	else if (raw['color'] !== undefined) cell.fill = readFill(raw['color'], where);

	if (raw['tip'] === null) cell.tip = null;
	else if (raw['tip'] !== undefined) {
		if (typeof raw['tip'] !== 'string') throw new Refusal(`${where}: "tip" must be text.`);
		cell.tip = cleanText(raw['tip']) || null;
	}

	if (raw['locked'] === null) cell.locked = false;
	else if (raw['locked'] !== undefined) {
		if (typeof raw['locked'] !== 'boolean') throw new Refusal(`${where}: "locked" must be true or false.`);
		cell.locked = raw['locked'];
	}

	return cell;
}

const BLANK: Omit<Cell, 'state'> = { fill: { pattern: 'solid', color: NEUTRAL, accent: null }, tip: null, locked: false };

/**
 * Reads what a field holds into what is drawn.
 *
 * - `presets` are the shared cells of the field's options. The value's own `shared` is laid over them by name, so
 *   an item can change one, add one, or bring all of its own.
 * - A field which holds nothing draws `count` cells in the first state of the cycle, where the options give it
 *   both; without them there is nothing to draw, which is `mosaic: null`.
 * - A value which does not follow the format is refused as a whole, with a message which names the place.
 */
export function read(value: unknown, presets: Preset[] = [], count = 0): Reading {
	try {
		return { ok: true, mosaic: parse(value, presets, count) };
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

function parse(input: unknown, presets: Preset[], count: number): Mosaic | null {
	const value = unwrap(input);

	let data: Record<string, unknown>;

	if (value === null || value === undefined) {
		data = {};
	} else {
		if (!isRecord(value) || value['version'] !== VERSION) throw new Refusal(`The value is not a mosaic of version ${VERSION}.`);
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

	function shared(name: string, where: string, depth: number): Omit<Cell, 'state'> {
		const known = resolved.get(name);
		if (known) return known;

		const raw = written.get(name);
		if (!raw) throw new Refusal(`${where}: there is no shared cell "${cleanText(name)}".`);
		if (depth > MAX_DEPTH) throw new Refusal(`${where}: the shared cells use each other in a circle, or in a chain of more than ${MAX_DEPTH}.`);

		const label = `The shared cell "${cleanText(name)}"`;
		const base = raw['use'] === undefined || raw['use'] === null ? BLANK : shared(useOf(raw, label), label, depth + 1);
		const cell = readFields(raw, base, label);

		resolved.set(name, cell);
		return cell;
	}

	function useOf(raw: Record<string, unknown>, where: string): string {
		if (typeof raw['use'] !== 'string') throw new Refusal(`${where}: "use" must be the name of a shared cell.`);
		return raw['use'];
	}

	const states: State[] = [];
	for (const name of written.keys()) {
		const cell = shared(name, `The shared cell "${cleanText(name)}"`, 0);
		states.push({ name, fill: cell.fill, tip: cell.tip });
	}

	let cycle = states.map((state) => state.name);
	if (data['cycle'] !== undefined && data['cycle'] !== null) {
		if (!Array.isArray(data['cycle'])) throw new Refusal('"cycle" must be a list of names of shared cells.');

		cycle = data['cycle'].map((name) => {
			if (typeof name !== 'string' || !written.has(name)) throw new Refusal(`"cycle": there is no shared cell "${cleanText(String(name))}".`);
			return name;
		});
	}

	let columns: number | null = null;
	if (data['columns'] !== undefined && data['columns'] !== null) {
		const wanted = data['columns'];
		if (typeof wanted !== 'number' || !Number.isInteger(wanted) || wanted < 1 || wanted > MAX_COLUMNS) {
			throw new Refusal(`"columns" must be a whole number from 1 to ${MAX_COLUMNS}.`);
		}
		columns = wanted;
	}

	if (value === null || value === undefined) {
		const first = cycle[0];
		if (count < 1 || first === undefined) return null;

		const cell: Cell = { ...shared(first, 'The first state', 0), state: first };
		return { cells: Array.from({ length: Math.min(count, MAX_CELLS) }, () => cell), columns, states, cycle };
	}

	if (!Array.isArray(data['cells'])) throw new Refusal('"cells" must be a list.');
	if (data['cells'].length > MAX_CELLS) throw new Refusal(`There can be ${MAX_CELLS.toLocaleString('en-US')} cells at most.`);

	const cells = data['cells'].map((raw: unknown, index): Cell | null => {
		const where = `Cell ${index + 1}`;

		if (raw === null) return null;
		if (typeof raw === 'string') return { ...shared(raw, where, 0), state: raw };
		if (!isRecord(raw)) throw new Refusal(`${where} must be the name of a shared cell, an object or null.`);

		if (raw['use'] === undefined || raw['use'] === null) return { ...readFields(raw, BLANK, where), state: null };

		const name = useOf(raw, where);
		return { ...readFields(raw, shared(name, where, 0), where), state: name };
	});

	return { cells, columns, states, cycle };
}

/**
 * What the field stores once the cell at `index` is in the state `name`, or `null` when that changes nothing. It
 * is what the selection wheel and the paintbrush write, and what a click writes through `cycled`.
 *
 * - Only a cell which names a shared cell has a state to change. A cell which is written out, a locked one and an
 *   empty place stay as they are.
 * - Only a state of the cycle can be given: what a click cannot reach, nothing else reaches either.
 * - Everything else in the value is kept as it was written: the other cells, the value's own shared cells, and
 *   whatever a writer keeps beside them. A cell which is an object keeps its other fields.
 * - A field which held nothing gets a value of all its cells, each by the name of its state.
 *
 * `mosaic` says which cells can change, and may be older than `input`: while a drag paints, every cell is written
 * onto the value the one before left, and whether a cell can change does not depend on its state.
 */
export function assigned(input: unknown, mosaic: Mosaic, index: number, name: string): unknown {
	const cell = mosaic.cells[index];
	if (!cell || cell.locked || cell.state === null || !mosaic.cycle.includes(name)) return null;

	let value: unknown;
	try {
		value = unwrap(input);
	} catch {
		return null;
	}

	if (value === null || value === undefined) {
		if (cell.state === name) return null;

		const cells: unknown[] = mosaic.cells.map((entry) => entry?.state ?? null);
		cells[index] = name;
		return { version: VERSION, data: { cells } };
	}

	if (!isRecord(value) || !isRecord(value['data']) || !Array.isArray(value['data']['cells'])) return null;

	const cells = [...value['data']['cells']];
	const raw: unknown = cells[index];
	if ((isRecord(raw) ? raw['use'] : raw) === name) return null;

	cells[index] = isRecord(raw) ? { ...raw, use: name } : name;

	return { ...value, data: { ...value['data'], cells } };
}

/**
 * What the field stores after a click on the cell at `index`: the value with that cell in the next state of the
 * cycle (`step` 1) or the one before (`step` -1), or `null` when the click changes nothing. A cell whose state is
 * not in the cycle goes to the first state of it, or the last when stepping back.
 */
export function cycled(input: unknown, mosaic: Mosaic, index: number, step: 1 | -1): unknown {
	const cell = mosaic.cells[index];
	if (!cell || cell.state === null || mosaic.cycle.length === 0) return null;

	const at = mosaic.cycle.indexOf(cell.state);
	const size = mosaic.cycle.length;
	const next = mosaic.cycle[at === -1 ? (step === 1 ? 0 : size - 1) : (at + step + size) % size] as string;

	return assigned(input, mosaic, index, next);
}

/** How many cells are in each state, by name. */
export function tally(mosaic: Mosaic): Map<string, number> {
	const counts = new Map<string, number>();

	for (const cell of mosaic.cells) {
		if (cell && cell.state !== null) counts.set(cell.state, (counts.get(cell.state) ?? 0) + 1);
	}

	return counts;
}
