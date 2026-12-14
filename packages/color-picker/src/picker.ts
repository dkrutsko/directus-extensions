// The state of the picker: the colour being picked, where it sits on the plane and the slider, and what each
// control does to it. No Vue, no DOM library and no Directus, so the unit tests run this in Node.
import { bytes, clamp, contrast, ENOUGH, hsvToRgb, levelOf, over, parseHex, rgbToHsv, stored, toCss, type Level, type Rgb, type Rgba } from './color';

/**
 * The component which the slider holds. The plane shows the other two of its family: with `hue` on the slider the
 * plane is saturation by brightness, with `red` it is blue by green.
 */
export const MODES = ['hue', 'saturation', 'brightness', 'red', 'green', 'blue'] as const;
export type Mode = (typeof MODES)[number];

/** The component the slider holds in a field which does not say. */
export const DEFAULT_MODE: Mode = 'hue';

export function isMode(value: unknown): value is Mode {
	return typeof value === 'string' && (MODES as readonly string[]).includes(value);
}

/**
 * The colour being picked. It is kept as hue, saturation and brightness, because those say more than red, green and
 * blue do: black has every hue and every saturation, and a grey every hue. Kept this way, the cursor of the plane
 * stays where it was put while the colour passes through black or grey.
 */
export interface Picked {
	/** Degrees from 0 to 360. Both ends are red: the top and the bottom of the hue slider. */
	h: number;
	/** Saturation from 0 to 1. */
	s: number;
	/** Brightness from 0 to 1. */
	v: number;
	/** Opacity from 0 to 1. */
	a: number;
}

export const BLACK: Picked = Object.freeze({ h: 0, s: 0, v: 0, a: 1 });

/** Red, green and blue of a picked colour, from 0 to 255, not rounded. */
export function rgbOf(picked: Picked, out?: Rgb): Rgb {
	return hsvToRgb(picked.h, picked.s, picked.v, out);
}

/** Red, green and blue of a picked colour in whole numbers. */
export function bytesOf(picked: Picked): Rgb {
	return bytes(rgbOf(picked));
}

const sameBytes = (a: Rgb, b: Rgb) => a.r === b.r && a.g === b.g && a.b === b.b;

/**
 * The picked colour for red, green and blue. What those leave open is taken from `previous`: the hue of a grey, the
 * saturation of black, and all of it when the colour is the one `previous` already shows, so that typing a value
 * which changes nothing moves no cursor.
 */
export function pick(color: Rgb, alpha: number, previous: Picked = BLACK): Picked {
	const a = clamp(alpha, 0, 1);

	if (sameBytes(bytes(color), bytesOf(previous)) && sameBytes(bytes(color), color)) return { ...previous, a };

	const { h, s, v } = rgbToHsv(clamp(color.r, 0, 255), clamp(color.g, 0, 255), clamp(color.b, 0, 255));

	return {
		// 0 and 360 are the same red; the slider keeps the end it was at.
		h: h === null || (h === 0 && previous.h === 360) ? previous.h : h,
		s: s === null ? previous.s : s,
		v,
		a,
	};
}

/**
 * A picked colour as it shows on another one: one which is not solid lets the other through. Its opacity is the
 * one a hex colour holds, a byte, and not the finer one behind it: what is measured here is what a field stores,
 * so a contrast which is enough is still enough when the field is opened again.
 */
function shownOn(picked: Picked, other: Rgb): Rgb {
	return bytes(over({ ...bytesOf(picked), a: alphaByte(picked) / 255 }, other));
}

/** The contrast of a picked colour with another one as the picker shows it. */
function contrastWith(picked: Picked, other: Rgb): number {
	return contrast(shownOn(picked, other), other);
}

/** One contrast of the picker: the colour as it shows on the other one, the ratio, what it is enough for, and whether `legible` has a colour which is enough for text where this one is not. */
export interface Versus {
	shown: Rgb;
	ratio: number;
	level: Level;
	fix: boolean;
}

/**
 * The contrast of a picked colour with another one, as the picker shows and measures it. It is the one measure
 * of the line and of `legible`, so what a click on a contrast picks is enough in the line too.
 */
export function versusOf(picked: Picked, other: Rgb): Versus {
	const shown = shownOn(picked, other);
	const ratio = contrast(shown, other);

	return { shown, ratio, level: levelOf(ratio), fix: ratio < ENOUGH && reachable(picked, other, ENOUGH) };
}

/**
 * Whether a colour of the opacity of `picked` can have a contrast of `least` with `other` at all: black has it or
 * white has it, which are the two ends of what `legible` looks through. A solid colour always gets to 4.5, since
 * there is no colour which neither black nor white reads on; one which lets the other colour through may not.
 */
export function reachable(picked: Picked, other: Rgb, least: number): boolean {
	return contrastWith({ ...picked, v: 0 }, other) >= least || contrastWith({ ...picked, s: 0, v: 1 }, other) >= least;
}

/** How fine `legible` looks: a step is about one of the 255 a channel has. */
const STEPS = 256;

/**
 * The nearest colour to `picked` which has a contrast of `least` with `other`, of the same hue and opacity. It is
 * looked for in the two directions a colour of one hue can go. Darker: less brightness, down to black. Lighter:
 * more brightness and then, at full brightness, less saturation, up to white. Each step in a direction reads
 * better than the one before, so the first which is enough is the nearest in that direction, and of the two the
 * one which is nearer in red, green and blue is taken. `null` where the contrast is enough already, and where
 * neither direction gets there (`reachable`).
 */
export function legible(picked: Picked, other: Rgb, least: number): Picked | null {
	if (contrastWith(picked, other) >= least) return null;

	const enough = (candidate: Picked) => (contrastWith(candidate, other) >= least ? candidate : null);

	let darker: Picked | null = null;
	for (let step = 1; !darker && picked.v - step / STEPS > 0; step++) darker = enough({ ...picked, v: picked.v - step / STEPS });
	darker ??= enough({ ...picked, v: 0 });

	let lighter: Picked | null = null;
	for (let step = 1; !lighter && picked.v + step / STEPS < 1; step++) lighter = enough({ ...picked, v: picked.v + step / STEPS });
	for (let step = 0; !lighter && picked.s - step / STEPS > 0; step++) lighter = enough({ ...picked, s: picked.s - step / STEPS, v: 1 });
	lighter ??= enough({ ...picked, s: 0, v: 1 });

	if (!darker || !lighter) return darker ?? lighter;

	const from = bytesOf(picked);
	const far = (to: Rgb) => (to.r - from.r) ** 2 + (to.g - from.g) ** 2 + (to.b - from.b) ** 2;

	return far(bytesOf(darker)) <= far(bytesOf(lighter)) ? darker : lighter;
}

/** A place on the plane (`x` to the right, `y` upwards) and on the slider (`z` upwards), each from 0 to 1. */
export interface Position {
	x: number;
	y: number;
	z: number;
}

/** Where a picked colour sits in a mode. */
export function positionOf(picked: Picked, mode: Mode): Position {
	switch (mode) {
		case 'hue':
			return { x: picked.s, y: picked.v, z: picked.h / 360 };
		case 'saturation':
			return { x: picked.h / 360, y: picked.v, z: picked.s };
		case 'brightness':
			return { x: picked.h / 360, y: picked.s, z: picked.v };
	}

	const { r, g, b } = rgbOf(picked);

	switch (mode) {
		case 'red':
			return { x: b / 255, y: g / 255, z: r / 255 };
		case 'green':
			return { x: b / 255, y: r / 255, z: g / 255 };
		default:
			return { x: r / 255, y: g / 255, z: b / 255 };
	}
}

/** The colour at a place in a mode: what the plane paints there, and what a click there picks. */
export function colorAt(mode: Mode, x: number, y: number, z: number, out: Rgb = { r: 0, g: 0, b: 0 }): Rgb {
	switch (mode) {
		case 'hue':
			return hsvToRgb(z * 360, x, y, out);
		case 'saturation':
			return hsvToRgb(x * 360, z, y, out);
		case 'brightness':
			return hsvToRgb(x * 360, y, z, out);
		case 'red':
			out.r = z * 255;
			out.g = y * 255;
			out.b = x * 255;
			return out;
		case 'green':
			out.r = y * 255;
			out.g = z * 255;
			out.b = x * 255;
			return out;
		default:
			out.r = x * 255;
			out.g = y * 255;
			out.b = z * 255;
			return out;
	}
}

/**
 * What the slider paints at a height. Mostly the colour which a click there picks. Two modes show more than that:
 * the hue slider is the whole rainbow at full strength whatever the plane says, and the saturation slider is never
 * darker than a quarter, or a dark colour would leave it black from top to bottom.
 */
export function sliderColorAt(mode: Mode, x: number, y: number, z: number, out: Rgb = { r: 0, g: 0, b: 0 }): Rgb {
	if (mode === 'hue') return hsvToRgb(z * 360, 1, 1, out);
	if (mode === 'saturation') return hsvToRgb(x * 360, z, Math.max(y, 0.25), out);
	return colorAt(mode, x, y, z, out);
}

/** The picked colour moved to a place on the plane and the slider. */
export function moved(picked: Picked, mode: Mode, to: Position): Picked {
	const x = clamp(to.x, 0, 1);
	const y = clamp(to.y, 0, 1);
	const z = clamp(to.z, 0, 1);

	switch (mode) {
		case 'hue':
			return { h: z * 360, s: x, v: y, a: picked.a };
		case 'saturation':
			return { h: x * 360, s: z, v: y, a: picked.a };
		case 'brightness':
			return { h: x * 360, s: y, v: z, a: picked.a };
		default:
			return pick(colorAt(mode, x, y, z), picked.a, picked);
	}
}

/** The opacity as the byte a hex colour holds. */
const alphaByte = (picked: Picked) => Math.round(clamp(picked.a, 0, 1) * 255);

/** The numbers of the picker, in the order the panel shows them. */
export const FIELDS = ['red', 'green', 'blue', 'alpha', 'hue', 'saturation', 'brightness'] as const;
export type Field = (typeof FIELDS)[number];

/** The largest value of each number; the smallest is 0. */
export const LIMITS: Record<Field, number> = { red: 255, green: 255, blue: 255, alpha: 100, hue: 360, saturation: 100, brightness: 100 };

/** What stands after each number. */
export const SUFFIXES: Record<Field, string> = { red: '', green: '', blue: '', alpha: '%', hue: '°', saturation: '%', brightness: '%' };

/** The numbers which the plane and the slider show in each mode: `x` from left to right, `y` and `z` upwards. */
export const AXES: Record<Mode, { x: Field; y: Field; z: Field }> = {
	hue: { x: 'saturation', y: 'brightness', z: 'hue' },
	saturation: { x: 'hue', y: 'brightness', z: 'saturation' },
	brightness: { x: 'hue', y: 'saturation', z: 'brightness' },
	red: { x: 'blue', y: 'green', z: 'red' },
	green: { x: 'blue', y: 'red', z: 'green' },
	blue: { x: 'red', y: 'green', z: 'blue' },
};

/**
 * The opacity as the whole number its field shows. Only a solid colour shows 100 and only a clear one 0, as the
 * byte of a hex colour has them: one a hair from solid shows 99, so that 100 can be typed to make it solid.
 */
function alphaOf(picked: Picked): number {
	const byte = alphaByte(picked);
	return byte >= 255 ? 100 : byte <= 0 ? 0 : clamp(Math.round(picked.a * 100), 1, 99);
}

/** The picked colour as the whole numbers the fields show. */
export function numbersOf(picked: Picked): Record<Field, number> {
	const { r, g, b } = bytesOf(picked);

	return {
		red: r,
		green: g,
		blue: b,
		alpha: alphaOf(picked),
		hue: Math.round(picked.h),
		saturation: Math.round(picked.s * 100),
		brightness: Math.round(picked.v * 100),
	};
}

/**
 * The picked colour with one of its numbers set. A number which already shows that value changes nothing, so the
 * fractions behind it stay.
 */
export function withNumber(picked: Picked, field: Field, value: number): Picked {
	const next = clamp(Math.round(value), 0, LIMITS[field]);
	if (!Number.isFinite(next) || numbersOf(picked)[field] === next) return picked;

	switch (field) {
		case 'hue':
			return { ...picked, h: next };
		case 'saturation':
			return { ...picked, s: next / 100 };
		case 'brightness':
			return { ...picked, v: next / 100 };
		case 'alpha':
			return { ...picked, a: next / 100 };
	}

	const color = bytesOf(picked);
	if (field === 'red') color.r = next;
	else if (field === 'green') color.g = next;
	else color.b = next;

	return pick(color, picked.a, picked);
}

/**
 * What the field stores for a picked colour: `#RRGGBB`, or `#RRGGBBAA` when the field takes an opacity and the
 * colour is not solid. That is the form the stock Color interface stores.
 */
export function hexOf(picked: Picked, opacity: boolean): string {
	return stored({ ...bytesOf(picked), a: picked.a }, opacity);
}

/**
 * A picked colour as CSS takes it, with its opacity, for the background of a swatch. Nothing for no colour, which
 * leaves the swatch as its style has it.
 */
export function cssOf(picked: Picked | null): string | undefined {
	return picked ? toCss(bytesOf(picked), picked.a) : undefined;
}

/** The picked colour for a colour read from text. Without `opacity` it is solid whatever the text says. */
export function picking(color: Rgba, opacity: boolean, previous: Picked = BLACK): Picked {
	return pick(color, opacity ? color.a : 1, previous);
}

/** The picked colour for a hex colour as typed, or `null` when it is none. */
export function fromHex(text: unknown, opacity: boolean, previous: Picked = BLACK): Picked | null {
	const color = parseHex(text);
	return color ? picking(color, opacity, previous) : null;
}

/** The hex digits a field may hold while a colour is typed: no `#`, capitals, six of them or eight with an opacity. */
export function hexDigits(text: string, opacity: boolean): string {
	return text
		.replace(/[^0-9a-f]/gi, '')
		.toUpperCase()
		.slice(0, opacity ? 8 : 6);
}

/** Whether typed digits are a whole colour: three or six, and four or eight where an opacity is taken. */
export function isWholeHex(digits: string, opacity: boolean): boolean {
	return digits.length === 3 || digits.length === 6 || (opacity && (digits.length === 4 || digits.length === 8));
}

/**
 * Which swatch of a set gets the focus when a key is pressed on one of them, as its place in `places`, which are
 * the places of the swatches on the page. The arrows to the sides go to the neighbour in reading order, and on
 * past the end of a line; the arrows up and down go to the nearest swatch of the line above or below; Home and
 * End go to the first and the last. `null` for a key which moves nothing, and at the ends the focus stays.
 */
export function nextSwatch(places: readonly { x: number; y: number }[], from: number, key: string, rtl = false): number | null {
	const last = places.length - 1;
	const here = places[from];
	if (!here) return null;

	switch (key) {
		case 'Home':
			return 0;
		case 'End':
			return last;
		case 'ArrowRight':
		case 'ArrowLeft':
			return clamp(from + ((key === 'ArrowRight') === rtl ? -1 : 1), 0, last);
		case 'ArrowUp':
		case 'ArrowDown': {
			const down = key === 'ArrowDown';

			// The line next to this one: of the lines beyond it, the nearest.
			const lines = places.map((place) => place.y).filter((y) => (down ? y > here.y + 1 : y < here.y - 1));
			if (lines.length === 0) return from;

			const line = down ? Math.min(...lines) : Math.max(...lines);
			let best = from;

			places.forEach((place, index) => {
				if (Math.abs(place.y - line) > 1) return;
				if (best === from || Math.abs(place.x - here.x) < Math.abs(places[best]!.x - here.x)) best = index;
			});

			return best;
		}
		default:
			return null;
	}
}
