// The value of a status grid: what a field stores, how it is read, and what the brush and a drag write back. No
// Vue, DOM or Directus, so the unit tests run it in Node. docs/format.md describes the format for whoever writes a value.

export const PATTERNS = ['solid', 'split', 'dot', 'stripes', 'checker', 'hollow'] as const;
export type Pattern = (typeof PATTERNS)[number];

/** The patterns which have a direction, and so take an angle. */
export const TURNABLE: readonly Pattern[] = ['split', 'stripes'];

export const MAX_CELLS = 10_000;
export const MAX_COLUMNS = 1_000;
export const MAX_SHARED = 500;
/** How long the text of a tooltip can be. A longer one is cut. */
export const MAX_TEXT_LENGTH = 200;
/** How many shared cells may each start from the next. */
export const MAX_SHARED_DEPTH = 32;
/** How long the address of a link can be. */
export const MAX_LINK_LENGTH = 2_000;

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

/**
 * Where a click on a cell leads. An object names an item, which opens in a drawer over the form; text is an
 * address, which the browser opens in a new tab or hands to the app its scheme belongs to.
 */
export type Link = { collection: string; id: string } | string;

export interface Cell {
	fill: Fill;
	tip: string | null;
	/** Where a click on the cell leads. `null`: nowhere. */
	link: Link | null;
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
	 * The number of the cell, which is its size: in the numbers of the field, from the field's minimum, which is
	 * drawn as nothing, to its maximum, which is drawn as all of the place. It is within the two limits below,
	 * whatever the value says.
	 */
	scale: number;
	/** How large the cell is drawn within its place: the share of the field's range its scale stands for, from 0 to 1. */
	share: number;
	/**
	 * The least and the most the scale of the cell can be: what it is drawn within, and where a drag stops. They
	 * are within the range of the field, which they are unless a state or the cell narrows them.
	 */
	minScale: number;
	maxScale: number;
}

/** What the field's options say about every cell: its background, and the range its scale is in. */
export interface Defaults {
	background?: string | null;
	min?: number | null;
	max?: number | null;
}

/** The range of a scale where the options name none: a percentage. */
export const DEFAULT_MIN = 0;
export const DEFAULT_MAX = 100;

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
	/** The range of the field, which the scale of every cell is in. */
	min: number;
	max: number;
}

export type Reading = { ok: true; grid: StatusGrid | null } | { ok: false; message: string };

/** A shared cell as the options of a field give it, already in the form the value uses. */
export interface Preset {
	name: string;
	cell: Record<string, unknown>;
}

class Refusal extends Error {}

// A colour is a hex colour or one of the app's theme variables, and nothing else, so it can be handed to CSS as it
// is. That leaves no room for a second declaration, a url() or a var() with a fallback. The Meter of this
// repository has the same rule.
const MAX_COLOR_LENGTH = 80;
const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const THEME_COLOR = /^var\(--theme--[a-z0-9]+(?:--?[a-z0-9]+)*\)$/;

/** Whether a colour may reach CSS as it is. */
export function isColor(value: unknown): value is string {
	return typeof value === 'string' && value.length <= MAX_COLOR_LENGTH && (HEX_COLOR.test(value) || THEME_COLOR.test(value));
}

// A number as the API writes it: digits with an optional sign, fraction and exponent. Not hexadecimal, not
// "Infinity", not an empty text, each of which `Number()` would take.
const NUMERIC = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

/**
 * The number a value stands for, or `null`: a number, or the text of a plain decimal one, as the form of another
 * interface or a schema written by hand may have stored an option. Anything which is not finite does not count.
 */
export function numberOf(value: unknown): number | null {
	const number = typeof value === 'number' ? value : typeof value === 'string' && NUMERIC.test(value.trim()) ? Number(value) : Number.NaN;

	// Adding zero turns `-0` into `0`.
	return Number.isFinite(number) ? number + 0 : null;
}

/** Whether an option holds nothing: `null`, no value at all, or text without a character in it. */
export function isEmpty(value: unknown): boolean {
	return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

/** A number held between two others. */
function within(value: number, least: number, most: number): number {
	return Math.min(most, Math.max(least, value));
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

/** Text as it may be shown, at any length: without control characters and the marks which turn its direction around. */
function plain(value: string): string {
	return value
		.replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
		.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
		.trim();
}

/**
 * Text for a tooltip: control characters become spaces, the marks which turn the direction of the text around are
 * taken out, since they would reach past the text into what follows it, and a long text is cut, between two
 * characters and never in the middle of one.
 */
export function cleanText(value: string): string {
	const text = plain(value);

	if (text.length <= MAX_TEXT_LENGTH) return text;

	// Half of a character which takes two units is left where the cut falls between them: it is taken off.
	return `${text.slice(0, MAX_TEXT_LENGTH - 3).replace(/[\ud800-\udbff]$/, '')}...`;
}

// The schemes of an address which run what they hold as a script of the page it is opened from, or as a page of its
// own making. A link is written by one person and clicked by another: such a one would act as whoever clicks.
const UNSAFE_SCHEMES = ['javascript:', 'data:', 'vbscript:'];

// What an address without a scheme is read against, to tell that it has none. The browser reads it against the page,
// which is served by one of two schemes.
const NOWHERE = 'https://nowhere.invalid/';
const NOWHERE_PLAIN = 'http://nowhere.invalid/';

/**
 * The scheme of an address, such as `https:` or `slack:`, or `null` where it is no address. One without a scheme has
 * `https:`.
 *
 * **It is an address only where a page of either scheme can open it.** One which names `http:` or `https:` and
 * nothing after it (`https:`, `https:/`) is the page itself where the page has that scheme, and nothing a browser
 * can read where it has the other one: there `window.open` throws. A value is not good on one site and bad on
 * another, so such an address is none on both.
 */
function schemeOf(address: string): string | null {
	try {
		new URL(address, NOWHERE_PLAIN);

		return new URL(address, NOWHERE).protocol;
	} catch {
		return null;
	}
}

/**
 * Reads a link. An object names an item, with a collection and an id which are both text, as the JSON Table of this
 * repository has it. Text is an address of any scheme, so that an app can be reached as well as a page
 * (`slack://...`, `mailto:...`), but for the schemes which run a script.
 */
function readLink(value: unknown, where: string): Link {
	if (typeof value === 'string') {
		const address = value.trim();

		if (address === '') throw new Refusal(`${where}: "link" must be an address, or an object with "collection" and "id".`);
		if (address.length > MAX_LINK_LENGTH) throw new Refusal(`${where}: a link can be ${MAX_LINK_LENGTH.toLocaleString('en-US')} characters at most.`);

		const scheme = schemeOf(address);
		if (scheme === null) throw new Refusal(`${where}: "${cleanText(address)}" is not an address a link can open.`);
		if (UNSAFE_SCHEMES.includes(scheme)) throw new Refusal(`${where}: a link cannot be a "${scheme}" address.`);

		return address;
	}

	if (!isRecord(value)) throw new Refusal(`${where}: "link" must be an address, or an object with "collection" and "id".`);

	const { collection, id } = value;

	if (typeof collection !== 'string' || collection === '' || typeof id !== 'string' || id === '') {
		throw new Refusal(`${where}: the "collection" and the "id" of a link must each be text which is not empty.`);
	}

	return { collection, id };
}

/** A link as `readLink` reads it, or `null` where it is none: for whoever must not refuse what it was handed. */
export function linkOf(value: unknown): Link | null {
	try {
		return readLink(value, '');
	} catch {
		return null;
	}
}

// What the id of an item of a system collection must not hold: whatever ends a part of a path or begins another
// one (`/`, and `\`, which a browser reads as one), whatever ends the path (`?`, `#`), the sign which writes any of
// these in another way (`%`), and the spaces and control characters which a browser takes out of an address before
// it reads it, so that a dot, a tab and a dot are two dots.
const UNSAFE_ID = /[/\\?#%\s\u0000-\u001f\u007f-\u009f]/;

/**
 * Whether a link is offered: an address always, and an item where its collection can be read by the user
 * (`readable`) and its id can name an item. The drawer takes "+" for a new item
 * (app/src/views/private/components/overlay-item.vue:138,175 in Directus 11.17.4), and dot segments are resolved
 * away when the item is asked for.
 *
 * **The id of an item of a system collection is held to what can only be a key.** The drawer asks for an item of a
 * collection of the project by its id as one part of a path, whatever the id holds, and for one of a system
 * collection (`directus_users`, `directus_files`) by its id as it is (overlay-item.vue:359-363). There an id such
 * as `../flows/trigger/1?x=1` would be a request to another place of the API, sent as whoever clicks the cell. A
 * link is written by one person and clicked by another, so such an id is never offered. The keys of the system
 * collections hold none of these characters.
 */
export function opens(link: Link, readable: (collection: string) => boolean): boolean {
	if (typeof link === 'string') return true;
	if (link.id === '+' || link.id === '.' || link.id === '..') return false;
	if (link.collection.startsWith('directus_') && UNSAFE_ID.test(link.id)) return false;

	return readable(link.collection);
}

/** How long what the tooltip says of an address can be, and how long the scheme of an app may be in it. */
const MAX_DESTINATION = 60;
const MAX_SCHEME = 30;

/** What stands where a text was cut, as at the end of a tooltip which is too long. */
const CUT = '...';

/**
 * The start of a text, where the text is long: for a path and for a scheme, which say most at their start. It is
 * cut between two characters, never in the middle of one.
 */
function startOf(text: string, most: number): string {
	const clean = plain(text);
	if (clean.length <= most) return clean;

	return `${clean.slice(0, most - CUT.length).replace(/[\ud800-\udbff]$/, '')}${CUT}`;
}

/**
 * The end of a host, where the host is long. **A host is cut at its start, never at its end:** who owns it is said
 * by its last parts, so the start of `accounts.example.com.padding.elsewhere.test` reads like a site the link does
 * not lead to. A value is written by one person and clicked by another, and the tooltip is the one place which
 * says where a cell leads.
 */
function endOf(host: string, most: number): string {
	const clean = plain(host);

	return clean.length <= most ? clean : `${CUT}${clean.slice(CUT.length - most)}`;
}

/**
 * Where an address leads, in a few words, for the tooltip: the host of a page, the path of a page of the Data
 * Studio itself, and the scheme of anything else, with its host where it has one and with what follows the scheme
 * where it has none: whom a letter or a call goes to (`mailto:oncall@example.com`, `tel:+15550100`), without what
 * follows a question mark. Nobody sees the address of a cell before clicking it otherwise. Whatever it says is
 * short, since a host and a scheme can be as long as an address can, and says with three dots where it was cut: a
 * path and a scheme at their end, a host at its start.
 *
 * `protocol` is that of the page the cell is on, `http:` or `https:`. A browser reads an address which names that
 * scheme and no host after two slashes (`https:reports/4`) as one of the page it is on, and with the other scheme
 * as a host: so what the tooltip says has to be read the same way, or it would name a place the click does not
 * lead to.
 */
export function destination(address: string, protocol = 'https:'): string {
	const base = protocol === 'http:' ? NOWHERE_PLAIN : NOWHERE;

	try {
		const url = new URL(address, base);

		if (url.protocol === 'http:' || url.protocol === 'https:') {
			return url.href.startsWith(base) ? startOf(address, MAX_DESTINATION) : endOf(url.host, MAX_DESTINATION);
		}

		const scheme = startOf(url.protocol, MAX_SCHEME);

		if (url.host !== '') return `${scheme}//${endOf(url.host, MAX_DESTINATION - scheme.length - 2)}`;

		// A scheme which was cut says nothing more: what would follow its three dots reads as if it were part of it.
		if (scheme !== url.protocol) return scheme;

		const slashes = url.href.startsWith(`${url.protocol}//`) ? '//' : '';

		return startOf(`${scheme}${slashes}${written(url.pathname)}`, MAX_DESTINATION);
	} catch {
		return '';
	}
}

/** A path as it was written, where the browser has put a letter which is not Latin into percent signs. */
function written(path: string): string {
	try {
		return decodeURI(path);
	} catch {
		return path;
	}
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
		if (typeof color !== 'string') throw new Refusal(`${where}: "colors" must hold hex colors or theme variables.`);
		if (!isColor(color)) throw new Refusal(`${where}: "${cleanText(color)}" is not a hex color or a theme variable.`);
	}

	// The angle counts only where the pattern has a direction. A line at 200 degrees is the line at 20.
	let angle: number | null = null;
	if (TURNABLE.includes(pattern as Pattern) && value['angle'] !== undefined && value['angle'] !== null) {
		if (typeof value['angle'] !== 'number' || !Number.isFinite(value['angle'])) throw new Refusal(`${where}: "angle" must be a number of degrees.`);
		// Turned into the half circle first, and rounded then: a number too large to be multiplied is still a line.
		angle = (Math.round((((value['angle'] % 180) + 180) % 180) * 100) / 100) % 180;
	}

	// A solid cell draws its first colour and nothing else: a second one is taken and not used.
	const accent = pattern !== 'solid' && colors.length === 2 ? (colors[1] as string) : null;

	return { pattern: pattern as Pattern, color: colors[0] as string, accent, angle };
}

/**
 * Reads the fields of one cell on top of what it starts from. A field which is `null` takes away what was
 * inherited; one which is missing keeps it; one the format does not know is ignored.
 */
function readFields(raw: Record<string, unknown>, base: Omit<Cell, 'state'>, where: string, blank: Omit<Cell, 'state'>): Omit<Cell, 'state'> {
	const cell = { ...base };

	if (raw['color'] === null) cell.fill = { pattern: 'solid', color: NEUTRAL, accent: null, angle: null };
	else if (raw['color'] !== undefined) cell.fill = readFill(raw['color'], where);

	if (raw['background'] === null) cell.background = null;
	else if (raw['background'] !== undefined) {
		if (!isColor(raw['background'])) throw new Refusal(`${where}: "background" must be a hex color or a theme variable.`);
		cell.background = raw['background'];
	}

	if (raw['link'] === null) cell.link = null;
	else if (raw['link'] !== undefined) cell.link = readLink(raw['link'], where);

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

	// The scale and its two limits are numbers of the field. `null` takes away what was handed down: the scale is
	// then the field's maximum, which is the full size, and a limit is the end of the field's range.
	for (const key of ['scale', 'minScale', 'maxScale'] as const) {
		if (raw[key] === null) cell[key] = blank[key];
		else if (raw[key] !== undefined) {
			const value = raw[key];
			if (typeof value !== 'number' || !Number.isFinite(value)) throw new Refusal(`${where}: "${key}" must be a number.`);
			cell[key] = value;
		}
	}

	return cell;
}

/**
 * A cell as it is drawn: its limits within the range of the field, its scale within its limits, and the share of
 * the range that scale stands for. The limits are handed down like every other field, each on its own, so the
 * least may come out above the most: the most then counts for both.
 */
function settled<T extends Omit<Cell, 'state'>>(cell: T, min: number, max: number): T {
	const maxScale = within(cell.maxScale, min, max);
	const minScale = Math.min(within(cell.minScale, min, max), maxScale);
	const scale = within(cell.scale, minScale, maxScale);

	// A range of one number has no shares: a cell is nothing below that number and all of its place from it on.
	const share = max > min ? (scale - min) / (max - min) : scale >= max ? 1 : 0;

	return { ...cell, minScale, maxScale, scale, share };
}

const BLANK: Omit<Cell, 'state'> = {
	fill: { pattern: 'solid', color: NEUTRAL, accent: null, angle: null },
	background: null,
	tip: null,
	link: null,
	lockState: false,
	lockScale: false,
	scale: DEFAULT_MAX,
	share: 1,
	minScale: DEFAULT_MIN,
	maxScale: DEFAULT_MAX,
};

/**
 * Reads what a field holds into what is drawn.
 *
 * - `presets` are the shared cells of the field's options. The value's own `shared` is laid over them by name,
 *   field by field, so an item can change one thing of a state and keep the rest, add a state, or bring all of
 *   its own.
 * - A field which holds nothing draws `count` cells in the first of the states, where the options give it
 *   both; without them there is nothing to draw, which is `grid: null`.
 * - A value which does not follow the format is refused as a whole, with a message which names the place. Nothing
 *   is thrown, whatever the value holds.
 * - `defaults` are the background of the field's options, which every cell has until a shared cell or the cell
 *   itself says otherwise, and the range the scale of every cell is in. One which is not what it should be counts
 *   as not set, and a minimum above the maximum as the two swapped.
 */
export function read(value: unknown, presets: Preset[] = [], count = 0, defaults: Defaults = {}): Reading {
	try {
		return { ok: true, grid: parse(value, presets, count, defaults) };
	} catch (error) {
		if (error instanceof Refusal) return { ok: false, message: error.message };

		// Nothing else is expected. Should it happen all the same, the field says so and its form stays whole.
		return { ok: false, message: 'The value could not be read.' };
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

	// The range of the field, and what a cell is before it says anything: at the maximum, which is its full size,
	// with the range for its limits and the background of the field.
	const low = numberOf(defaults.min) ?? DEFAULT_MIN;
	const high = numberOf(defaults.max) ?? DEFAULT_MAX;
	const min = Math.min(low, high);
	const max = Math.max(low, high);
	const blank: Omit<Cell, 'state'> = {
		...BLANK,
		background: isColor(defaults.background) ? defaults.background : null,
		scale: max,
		minScale: min,
		maxScale: max,
	};

	let data: Record<string, unknown>;

	if (value === null || value === undefined) {
		data = {};
	} else {
		if (!isRecord(value)) throw new Refusal('The value must be an object which holds "cells".');

		data = value;
	}

	// The shared cells as they were written, by name: those of the field's options, and those of the value.
	const ofField = new Map<string, Record<string, unknown>>();
	for (const preset of presets) ofField.set(preset.name, preset.cell);

	const ofValue = new Map<string, Record<string, unknown>>();

	if (data['shared'] !== undefined && data['shared'] !== null) {
		if (!isRecord(data['shared'])) throw new Refusal('"shared" must be an object of cells by name.');

		for (const [name, cell] of Object.entries(data['shared'])) {
			if (!isRecord(cell)) throw new Refusal(`The shared cell "${cleanText(name)}" must be an object.`);
			ofValue.set(name, cell);
		}
	}

	// Every name once, in the order which becomes the order of the states: the field's first, then what the value adds.
	const names = [...new Set([...ofField.keys(), ...ofValue.keys()])];
	if (names.length > MAX_SHARED) throw new Refusal(`There can be ${MAX_SHARED.toLocaleString('en-US')} shared cells at most.`);

	const resolved = new Map<string, Omit<Cell, 'state'>>();
	// How many shared cells each one starts from, one after the other: the length of its chain.
	const links = new Map<string, number>();
	// Which shared cells are reserved. It is a field of a shared cell alone: a cell which uses one does not read it.
	const reserved = new Map<string, boolean>();

	/**
	 * A shared cell as it is drawn. A name which both the field and the value have is one cell in two layers: the
	 * value's is laid over the field's, field by field, so a value changes what it names and keeps the rest, and
	 * takes a field away with `null`. Each layer can `use` another shared cell, and then starts from that one
	 * instead of from what is under it.
	 */
	function shared(name: string, where: string, depth: number): Omit<Cell, 'state'> {
		const known = resolved.get(name);
		if (known) return known;

		const ofRow = ofField.get(name);
		const own = ofValue.get(name);
		if (ofRow === undefined && own === undefined) throw new Refusal(`${where}: there is no shared cell "${cleanText(name)}".`);

		// A value's shared cell which starts from another one is that one, and nothing of the field's row is kept: the
		// row is not read at all then, not for what it starts from either. So a value can always put right a state
		// of the field, and how long a chain is does not depend on a row which does not count.
		const restarts = own !== undefined && own['use'] !== undefined && own['use'] !== null;
		const layers = (restarts ? [own] : [ofRow, own]).filter((layer) => layer !== undefined);

		const circle = `${where}: the shared cells use each other in a circle, or in a chain of more than ${MAX_SHARED_DEPTH}.`;
		if (depth > MAX_SHARED_DEPTH) throw new Refusal(circle);

		const label = `The shared cell "${cleanText(name)}"`;
		let cell = blank;
		let kept = false;
		let chain = 0;

		for (const raw of layers) {
			const from = raw['use'] === undefined || raw['use'] === null ? null : useOf(raw, label);

			if (from !== null) {
				cell = shared(from, label, depth + 1);
				kept = reserved.get(from) === true;

				// The depth above stops a circle. The chain is counted as well, since a cell which was read before is
				// not read again: without the count, a long chain would pass where its first link happens to be
				// written first.
				chain = (links.get(from) ?? 0) + 1;
				if (chain > MAX_SHARED_DEPTH) throw new Refusal(circle);
			}

			cell = readFields(raw, cell, label, blank);

			if (raw['reserved'] === null) kept = false;
			else if (raw['reserved'] !== undefined) {
				if (typeof raw['reserved'] !== 'boolean') throw new Refusal(`${label}: "reserved" must be true or false.`);
				kept = raw['reserved'];
			}
		}

		links.set(name, chain);
		resolved.set(name, cell);
		reserved.set(name, kept);
		return cell;
	}

	function useOf(raw: Record<string, unknown>, where: string): string {
		if (typeof raw['use'] !== 'string') throw new Refusal(`${where}: "use" must be the name of a shared cell.`);
		return raw['use'];
	}

	const states: State[] = [];
	for (const name of names) {
		const cell = shared(name, `The shared cell "${cleanText(name)}"`, 0);
		states.push({ name, fill: cell.fill, tip: cell.tip, scale: cell.scale, reserved: reserved.get(name) === true });
	}

	let choices = states.map((state) => state.name);
	if (data['choices'] !== undefined && data['choices'] !== null) {
		if (!Array.isArray(data['choices'])) throw new Refusal('"choices" must be a list of names of shared cells.');

		// The list has no limit of its own, so a name is looked up, not searched for: a list of a hundred thousand
		// names is read as fast as it is walked.
		const known = new Set(names);

		choices = data['choices'].map((name: unknown) => {
			if (typeof name !== 'string') throw new Refusal('"choices" must be a list of names of shared cells.');
			if (!known.has(name)) throw new Refusal(`"choices": there is no shared cell "${cleanText(name)}".`);
			return name;
		});
	}

	// A reserved state is no choice, whoever names it, and a name which is listed twice is one choice.
	choices = [...new Set(choices)].filter((name) => reserved.get(name) !== true);

	let columns: number | null = null;
	if (data['columns'] !== undefined && data['columns'] !== null) {
		const wanted = data['columns'];
		if (typeof wanted !== 'number' || !Number.isInteger(wanted) || wanted < 1 || wanted > MAX_COLUMNS) {
			throw new Refusal(`"columns" must be a whole number from 1 to ${MAX_COLUMNS.toLocaleString('en-US')}.`);
		}
		columns = wanted;
	}

	if (value === null || value === undefined) {
		const first = states[0]?.name;
		if (count < 1 || first === undefined) return null;

		const cell: Cell = { ...settled(shared(first, 'The first state', 0), min, max), state: first };
		return { cells: Array.from({ length: Math.min(count, MAX_CELLS) }, () => cell), columns, states, choices, min, max };
	}

	if (!Array.isArray(data['cells'])) throw new Refusal('"cells" must be a list.');
	if (data['cells'].length > MAX_CELLS) throw new Refusal(`There can be ${MAX_CELLS.toLocaleString('en-US')} cells at most.`);

	// A cell which is only the name of a shared cell is that cell as it is drawn: one for all which name it.
	const drawnOnce = new Map<string, Cell>();

	function named(name: string, where: string): Cell {
		let cell = drawnOnce.get(name);

		if (!cell) {
			cell = { ...settled(shared(name, where, 0), min, max), state: name };
			drawnOnce.set(name, cell);
		}

		return cell;
	}

	const cells = data['cells'].map((raw: unknown, index): Cell | null => {
		const where = `Cell ${index + 1}`;

		if (raw === null) return null;
		if (typeof raw === 'string') return named(raw, where);
		if (!isRecord(raw)) throw new Refusal(`${where} must be the name of a shared cell, an object or null.`);

		if (raw['use'] === undefined || raw['use'] === null) return { ...settled(readFields(raw, blank, where, blank), min, max), state: null };

		const name = useOf(raw, where);
		return { ...settled(readFields(raw, shared(name, where, 0), where, blank), min, max), state: name };
	});

	return { cells, columns, states, choices, min, max };
}

/** Whether the brush can change the state of a cell: it has one, and that one is not locked. */
export function paintable(cell: Cell): boolean {
	return cell.state !== null && !cell.lockState;
}

/** Whether the size of a cell can change: it is not locked, and the limits of the cell leave it room. */
export function resizable(cell: Cell): boolean {
	return !cell.lockScale && cell.maxScale > cell.minScale;
}

/**
 * The value as a list of cells which one of them can be replaced in, or `null` where there is none to write to. A
 * field which held nothing gets a value of all its cells, each by the name of its state.
 */
function writable(input: unknown, grid: StatusGrid): { data: Record<string, unknown>; cells: unknown[] } | null {
	let value: unknown;
	try {
		value = unwrap(input);
	} catch {
		return null;
	}

	if (value === null || value === undefined) {
		const cells: unknown[] = grid.cells.map((entry) => entry?.state ?? null);
		return { data: {}, cells };
	}

	if (!isRecord(value) || !Array.isArray(value['cells'])) return null;

	return { data: value, cells: [...value['cells']] };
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
 * onto the value the one before left, and whether a cell can change does not depend on its state. A cell which
 * `input` does not list is not written: a list is never made longer.
 */
export function assigned(input: unknown, grid: StatusGrid, index: number, name: string): unknown {
	const cell = grid.cells[index];
	if (!cell || !paintable(cell) || !grid.choices.includes(name)) return null;

	const target = writable(input, grid);
	if (!target) return null;

	if (index >= target.cells.length) return null;

	const raw: unknown = target.cells[index];
	if ((isRecord(raw) ? raw['use'] : raw) === name) return null;

	target.cells[index] = isRecord(raw) ? { ...raw, use: name } : name;

	return { ...target.data, cells: target.cells };
}

/** How many pixels a drag covers, at a sensitivity of 1, to take a cell from nothing to its full size. */
export const DRAG_LENGTH = 100;
export const DEFAULT_SENSITIVITY = 1;
/** The step where one is set which is none, and of a range of one number. */
export const DEFAULT_STEP = 1;
/** How much finer a drag is while Shift is held. */
const FINE = 0.1;
/** How many steps the Page Up and the Page Down key move. */
export const PAGE_STEPS = 10;

/** How many decimals a number is written with, at most 15: 0.25 has two, 1e-7 has seven. */
function decimalsOf(number: number): number {
	if (!Number.isFinite(number)) return 0;

	const [digits = '', exponent = '0'] = String(Math.abs(number)).toLowerCase().split('e');
	const written = digits.includes('.') ? digits.length - digits.indexOf('.') - 1 : 0;

	return Math.min(15, Math.max(0, written - Number(exponent)));
}

/**
 * The distance between two scales which can be set by hand, counted from the minimum of the field.
 *
 * - `given` where it is a number above 0, or the text of one. Where it is set and is none, the step is 1. Not
 *   set is `null`, nothing at all, and text without a character in it.
 * - Where it is not set: the largest power of ten which gives the range at least a hundred steps, and at most 1.
 *   That is 0.01 from 0 to 1, 0.1 from 0 to 10, and 1 from a range of 100 on. A range of one number has 1.
 *
 * These are the rules of the Meter of this repository for a field which holds decimals, so that the two set
 * their numbers alike. A value has no type of its own to make the step whole, as the Meter's field has.
 */
export function stepOf(min: number, max: number, given?: unknown): number {
	if (!isEmpty(given)) {
		const number = numberOf(given);
		return number !== null && number > 0 ? number : DEFAULT_STEP;
	}

	const range = Math.abs(max - min);
	if (!(range > 0) || !Number.isFinite(range)) return DEFAULT_STEP;

	return Number(`1e${Math.min(0, Math.max(-15, Math.floor(Math.log10(range / 100) + 1e-9)))}`);
}

/**
 * The scale of a cell after the pointer has moved by `movement` pixels up or to the right (negative: down or to
 * the left): at a sensitivity of 1, `DRAG_LENGTH` pixels are the whole `span` of the field's range, and Shift
 * makes it ten times finer. It stays within the limits of the cell. It is kept from one movement to the next as
 * it is, not as it was written, so a slow movement of less than a step at a time still adds up.
 */
export function dragged(
	scale: number,
	movement: number,
	sensitivity: number,
	fine = false,
	least = DEFAULT_MIN,
	most = DEFAULT_MAX,
	span = most - least,
): number {
	const from = Number.isFinite(scale) ? within(scale, least, most) : most;
	const moved = from + (movement / DRAG_LENGTH) * sensitivity * (fine ? FINE : 1) * span;

	return Number.isFinite(moved) ? within(moved, least, most) : from;
}

/**
 * The number which is written for a step, counted from the minimum of the field: with no more decimals than the
 * step and the minimum have between them. `onStep` writes it and `stepped` knows a scale by it, so the two agree
 * on which numbers are on a step.
 */
function stepAt(index: number, min: number, step: number): number {
	return Number((min + index * step).toFixed(Math.max(decimalsOf(step), decimalsOf(min))));
}

/**
 * The scale `count` steps up from `scale`, or down for a negative count, before it is held to any limit. A key
 * counts from the step the scale is on, and a scale between two steps goes to the next one, not past it.
 *
 * A scale is on a step where it is the number which is written for that step (`onStep`), or within a billionth of
 * a step of it. The first is what counts far from 0: at a minimum of a million and a step of a hundredth, a number
 * is off its step by more than a billionth of the step just by being held as a number, and counted as between two
 * steps it went to the step it was on, so the key did nothing.
 */
export function stepped(scale: number, count: number, min: number, step: number): number {
	const at = (scale - min) / step;
	const near = Math.round(at);
	const written = stepAt(near, min, step);

	// A limit is written as it is, with the dust a sum has left in it: one which is the sum the step is rounded
	// from, or anything between the two, is on that step as well.
	const on = Math.abs(scale - written) <= Math.abs(min + near * step - written) || Math.abs(at - near) <= 1e-9;

	let from = near;

	// Between two steps: from the one behind it for a count up, and from the one ahead of it for a count down.
	if (!on) {
		if (count > 0) from = scale > written ? near : near - 1;
		else from = scale > written ? near + 1 : near;
	}

	return min + (from + count) * step;
}

/**
 * The scale which is written for one which is asked for: the nearest of those which can be set. They are the
 * steps, counted from the minimum of the field, which lie within the limits of the cell, and those two limits
 * themselves, also where the steps miss them. Half way between two it is the upper one. A step has no more
 * decimals than the step and the minimum have between them, so a step of 0.1 gives 0.3 and not
 * 0.30000000000000004; a limit is the number it is, and its decimals are its own: counted in, a limit which a sum
 * has left dust in (a third of the range) would leave the same dust in every step.
 */
function onStep(scale: number, min: number, step: number, least: number, most: number): number {
	const asked = within(scale, least, most);
	const index = Math.round((asked - min) / step);
	const snapped = min + index * step;

	let nearest = snapped >= least && snapped <= most ? snapped : snapped < least ? least : most;
	if (Math.abs(asked - least) < Math.abs(asked - nearest)) nearest = least;
	if (Math.abs(asked - most) <= Math.abs(asked - nearest)) nearest = most;

	// A limit is written as it is. Rounded, one with more decimals than can be counted (a third) would come out
	// beside itself, and so outside the limits it is one of.
	if (nearest === least || nearest === most) return nearest;

	return within(stepAt(index, min, step), least, most);
}

/**
 * What the field stores once the cell at `index` has the scale `scale`, or `null` when that changes nothing. It
 * is what a drag on a cell writes where the cells can be resized, and the keys which resize.
 *
 * - Any cell can be resized but one whose size is locked (`lockScale`) and an empty place: a cell which is
 *   written out has no state, but it has a size.
 * - The scale is written on the steps of the field and within the limits of the cell (`onStep`). `step` is the
 *   step of the field's options; without one it is the step which suits the range.
 * - A cell which was only a name becomes an object which uses that name. A cell whose scale is what it would be
 *   without one of its own (that of its state, or the maximum) does not keep one, and goes back to being a name
 *   where nothing else is left in it.
 * - Everything else in the value is kept as it was written, as `assigned` keeps it, and `grid` may be older than
 *   `input` in the same way.
 */
export function scaled(input: unknown, grid: StatusGrid, index: number, scale: number, step = stepOf(grid.min, grid.max)): unknown {
	const cell = grid.cells[index];
	if (!cell || !resizable(cell) || !Number.isFinite(scale)) return null;

	const target = writable(input, grid);
	if (!target) return null;

	if (index >= target.cells.length) return null;

	const raw: unknown = target.cells[index];
	const name = isRecord(raw) ? raw['use'] : raw;
	const own = isRecord(raw) && typeof raw['scale'] === 'number' ? raw['scale'] : null;
	// `null` takes away the scale which was handed down: such a cell is at the maximum of the field.
	const cleared = isRecord(raw) && raw['scale'] === null;

	// The limits of the cell hold for what it has and for what it would have without a scale of its own.
	const limited = (value: number) => within(value, cell.minScale, cell.maxScale);
	const inherited = limited(typeof name === 'string' ? (grid.states.find((state) => state.name === name)?.scale ?? grid.max) : grid.max);
	const next = onStep(scale, grid.min, step, cell.minScale, cell.maxScale);

	if (next === (cleared ? limited(grid.max) : own === null ? inherited : limited(own))) return null;
	if (!isRecord(raw) && typeof raw !== 'string') return null;

	if (next !== inherited) {
		target.cells[index] = isRecord(raw) ? { ...raw, scale: next } : { use: raw, scale: next };
	} else if (isRecord(raw)) {
		const { scale: _dropped, ...rest } = raw;
		const keys = Object.keys(rest);
		target.cells[index] = keys.length === 1 && keys[0] === 'use' && typeof rest['use'] === 'string' ? rest['use'] : rest;
	}

	return { ...target.data, cells: target.cells };
}

/**
 * What the field stores once the cell at `index` has the scale again which `before` wrote for it, or `null` when
 * that changes nothing. It is what Escape writes for a drag which has resized a cell, where the value has changed
 * under the drag and so cannot be given back as a whole.
 *
 * The scale is put back exactly as it was written, also one which is on no step of the field and one which was
 * `null`: `scaled` would set it on a step. A cell which had no scale of its own has none again. Everything else
 * in `input` is kept, the state of the cell too, which someone else may have changed.
 */
export function restored(input: unknown, before: unknown, index: number): unknown {
	const listed = (value: unknown): { data: Record<string, unknown>; cells: unknown[] } | null => {
		try {
			const raw = unwrap(value);
			return isRecord(raw) && Array.isArray(raw['cells']) ? { data: raw, cells: raw['cells'] } : null;
		} catch {
			return null;
		}
	};

	const now = listed(input);
	if (!now || index < 0 || index >= now.cells.length) return null;

	const raw: unknown = now.cells[index];
	const old: unknown = listed(before)?.cells[index];
	const had = isRecord(old) && old['scale'] !== undefined;

	let next: unknown;

	if (had) {
		if (isRecord(raw)) next = { ...raw, scale: old['scale'] };
		else if (typeof raw === 'string') next = { use: raw, scale: old['scale'] };
		else return null;

		if (isRecord(raw) && raw['scale'] === old['scale']) return null;
	} else {
		if (!isRecord(raw) || raw['scale'] === undefined) return null;

		const { scale: _dropped, ...rest } = raw;
		const keys = Object.keys(rest);
		next = keys.length === 1 && keys[0] === 'use' && typeof rest['use'] === 'string' ? rest['use'] : rest;
	}

	const cells = [...now.cells];
	cells[index] = next;

	return { ...now.data, cells };
}

/** What follows the size of a cell where the options name nothing else, and the range is a percentage. */
export const DEFAULT_SUFFIX = '%';

/**
 * The size of a cell as text: its scale, as the number it is, between the two texts of the options, which are
 * joined on as they were typed. The number is written plainly, without the dust a sum can leave at its end.
 */
export function sizeText(scale: number, prefix = '', suffix = DEFAULT_SUFFIX): string {
	const number = Number.isFinite(scale) ? Number(scale.toPrecision(12)) : 0;

	// Nothing is written without a sign.
	return `${prefix}${number === 0 ? '0' : String(number)}${suffix}`;
}

/** How many cells are in each state, by name. */
export function tally(grid: StatusGrid): Map<string, number> {
	const counts = new Map<string, number>();

	for (const cell of grid.cells) {
		if (cell && cell.state !== null) counts.set(cell.state, (counts.get(cell.state) ?? 0) + 1);
	}

	return counts;
}
