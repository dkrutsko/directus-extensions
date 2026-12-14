// Colours as numbers and as text. No Vue, no DOM library and no Directus, so the unit tests run this in Node.

/** Red, green and blue from 0 to 255. Fractions are allowed: `bytes` rounds them. */
export interface Rgb {
	r: number;
	g: number;
	b: number;
}

/** A colour with its opacity, from 0 (clear) to 1 (solid). */
export interface Rgba extends Rgb {
	a: number;
}

/**
 * What a colour says about hue, saturation and brightness. A grey has no hue and black has no saturation: those are
 * `null`, so the caller can keep the ones it had.
 */
export interface Hsv {
	/** Degrees, from 0 up to but not including 360. */
	h: number | null;
	/** From 0 to 1. */
	s: number | null;
	/** From 0 to 1. */
	v: number;
}

export function clamp(value: number, min: number, max: number): number {
	return value < min ? min : value > max ? max : value;
}

/**
 * The colour of a hue (degrees; 360 is 0 again), a saturation and a brightness (0 to 1 each). `out` is filled and
 * returned, so that painting a plane makes no object per pixel.
 */
export function hsvToRgb(h: number, s: number, v: number, out: Rgb = { r: 0, g: 0, b: 0 }): Rgb {
	const sector = (((h % 360) + 360) % 360) / 60;
	const index = Math.floor(sector);
	const part = sector - index;

	const top = v * 255;
	const low = top * (1 - s);
	const falling = top * (1 - s * part);
	const rising = top * (1 - s * (1 - part));

	switch (index) {
		case 0:
			out.r = top;
			out.g = rising;
			out.b = low;
			break;
		case 1:
			out.r = falling;
			out.g = top;
			out.b = low;
			break;
		case 2:
			out.r = low;
			out.g = top;
			out.b = rising;
			break;
		case 3:
			out.r = low;
			out.g = falling;
			out.b = top;
			break;
		case 4:
			out.r = rising;
			out.g = low;
			out.b = top;
			break;
		default:
			out.r = top;
			out.g = low;
			out.b = falling;
	}

	return out;
}

export function rgbToHsv(r: number, g: number, b: number): Hsv {
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const spread = max - min;

	if (max <= 0) return { h: null, s: null, v: 0 };
	if (spread <= 0) return { h: null, s: 0, v: max / 255 };

	let h: number;
	if (max === r) h = ((g - b) / spread) % 6;
	else if (max === g) h = (b - r) / spread + 2;
	else h = (r - g) / spread + 4;

	h *= 60;
	if (h < 0) h += 360;

	return { h, s: spread / max, v: max / 255 };
}

/** The colour in whole numbers from 0 to 255. */
export function bytes(color: Rgb): Rgb {
	return {
		r: clamp(Math.round(color.r), 0, 255),
		g: clamp(Math.round(color.g), 0, 255),
		b: clamp(Math.round(color.b), 0, 255),
	};
}

/** How light a colour looks, from 0 to 255: green counts most and blue least. */
export function lightness(color: Rgb): number {
	return (color.r * 11 + color.g * 16 + color.b * 5) / 32;
}

/** A colour as it shows on a solid ground: one which is not solid lets the ground through. */
export function over(color: Rgba, ground: Rgb): Rgb {
	const a = clamp(color.a, 0, 1);

	return {
		r: color.r * a + ground.r * (1 - a),
		g: color.g * a + ground.g * (1 - a),
		b: color.b * a + ground.b * (1 - a),
	};
}

/** No part of a colour is further than this from the ground it is hard to tell from. */
const FAINT = 32;

/**
 * Whether a colour is hard to tell from the ground it is shown on, such as white on a white card. A swatch of
 * such a colour needs a border to be seen.
 */
export function faintOn(color: Rgba, ground: Rgb): boolean {
	const shown = over(color, ground);

	return Math.max(Math.abs(shown.r - ground.r), Math.abs(shown.g - ground.g), Math.abs(shown.b - ground.b)) < FAINT;
}

/**
 * Whether a swatch needs a border to be seen: it has no colour, the ground it is on is not known, or its colour
 * is hard to tell from that ground.
 */
export function needsBorder(color: Rgba | null, ground: Rgb | null): boolean {
	return !color || !ground || faintOn(color, ground);
}

const HEX = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/**
 * Reads a hex colour: three, four, six or eight digits, with or without the `#`. The fourth digit or pair is the
 * opacity, as CSS writes it. Anything else is `null`.
 */
export function parseHex(text: unknown): Rgba | null {
	if (typeof text !== 'string') return null;

	const digits = HEX.exec(text.trim())?.[1];
	if (!digits) return null;

	const short = digits.length < 6;
	const at = (index: number) => (short ? parseInt(digits[index]! + digits[index]!, 16) : parseInt(digits.slice(index * 2, index * 2 + 2), 16));
	const hasAlpha = digits.length === 4 || digits.length === 8;

	return { r: at(0), g: at(1), b: at(2), a: hasAlpha ? at(3) / 255 : 1 };
}

const pair = (value: number) => clamp(Math.round(value), 0, 255).toString(16).toUpperCase().padStart(2, '0');

/** `#RRGGBB` in capitals, or `#RRGGBBAA` when an opacity (0 to 1) is given. */
export function toHex(color: Rgb, alpha?: number): string {
	return `#${pair(color.r)}${pair(color.g)}${pair(color.b)}${alpha === undefined ? '' : pair(alpha * 255)}`;
}

/**
 * A colour as a field stores it: `#RRGGBB`, or `#RRGGBBAA` where the field takes an opacity and the colour is not
 * solid. One whose opacity comes to the byte of a solid colour is solid.
 */
export function stored(color: Rgba, opacity: boolean): string {
	return toHex(color, opacity && Math.round(clamp(color.a, 0, 1) * 255) < 255 ? color.a : undefined);
}

// What a browser answers when asked for a computed colour: `rgb(1, 2, 3)`, `rgba(1, 2, 3, 0.5)`, and in the newer
// syntax `rgb(1 2 3 / 0.5)` or `rgb(1 2 3 / 50%)`. A colour which was mixed, `color-mix(in srgb, …)`, is answered
// as `color(srgb 0.5 0 0.5)` or `color(srgb 0.5 0 0.5 / 0.5)`, with red, green and blue from 0 to 1.
const NUMBER = '(-?\\d*\\.?\\d+(?:e[+-]?\\d+)?)';
const FUNCTION = new RegExp(`^rgba?\\(\\s*${NUMBER}[\\s,]+${NUMBER}[\\s,]+${NUMBER}(?:\\s*[,/]\\s*${NUMBER}(%?))?\\s*\\)$`, 'i');
const MIXED = new RegExp(`^color\\(\\s*srgb\\s+${NUMBER}\\s+${NUMBER}\\s+${NUMBER}(?:\\s*/\\s*${NUMBER}(%?))?\\s*\\)$`, 'i');

/**
 * Reads `rgb(...)`, `rgba(...)` or `color(srgb ...)` as a browser writes a computed colour. Anything else is
 * `null`: a colour in another space, such as `oklch(...)` or `color(display-p3 ...)`, is answered as it was written.
 */
export function parseRgbFunction(text: unknown): Rgba | null {
	if (typeof text !== 'string' || text.length > 100) return null;

	const bytes = FUNCTION.exec(text.trim());
	const match = bytes ?? MIXED.exec(text.trim());
	if (!match) return null;

	const scale = bytes ? 1 : 255;
	const alpha = match[4] === undefined ? 1 : Number(match[4]) / (match[5] ? 100 : 1);

	return {
		r: clamp(Number(match[1]) * scale, 0, 255),
		g: clamp(Number(match[2]) * scale, 0, 255),
		b: clamp(Number(match[3]) * scale, 0, 255),
		a: clamp(alpha, 0, 1),
	};
}

/** An opacity as CSS takes it, to three decimals: every pair of hex digits comes back as it was. */
const share = (alpha: number) => Math.round(clamp(alpha, 0, 1) * 1000) / 1000;

/** The colour as CSS takes it. Only numbers reach the text, so it is safe in a style. */
export function toCss(color: Rgb, alpha = 1): string {
	const { r, g, b } = bytes(color);
	return alpha >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${share(alpha)})`;
}

/**
 * The colour as `hsl(…)`, or `hsla(…)` where it is not solid: the hue in degrees and the other two in per cent, all
 * whole numbers. Whole numbers cannot say every colour, so one which is read back may be a step off.
 */
export function toHslCss(color: Rgb, alpha = 1): string {
	const { r, g, b } = bytes(color);
	const max = Math.max(r, g, b) / 255;
	const min = Math.min(r, g, b) / 255;
	const light = (max + min) / 2;
	const spread = max - min;

	const h = Math.round(rgbToHsv(r, g, b).h ?? 0) % 360;
	const s = Math.round((spread <= 0 ? 0 : spread / (1 - Math.abs(2 * light - 1))) * 100);
	const l = Math.round(light * 100);

	return alpha >= 1 ? `hsl(${h}, ${s}%, ${l}%)` : `hsla(${h}, ${s}%, ${l}%, ${share(alpha)})`;
}

/** How much light a solid colour gives, from 0 (black) to 1 (white): the relative luminance of WCAG 2. */
export function luminance(color: Rgb): number {
	const part = (value: number) => {
		const of = clamp(value, 0, 255) / 255;
		return of <= 0.04045 ? of / 12.92 : ((of + 0.055) / 1.055) ** 2.4;
	};

	return 0.2126 * part(color.r) + 0.7152 * part(color.g) + 0.0722 * part(color.b);
}

/**
 * The contrast ratio of WCAG 2 between two solid colours, from 1 (the same) to 21 (black and white). It is cut to
 * two decimals and not rounded: what is shown never says that a threshold is met which is not.
 */
export function contrast(one: Rgb, other: Rgb): number {
	const a = luminance(one);
	const b = luminance(other);

	return Math.floor(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100 + 1e-9) / 100;
}

/** What a contrast is enough for. */
export type Level = 'aaa' | 'aa' | 'large' | 'low';

/** The contrast ratio which is enough for text of any size: level AA of WCAG 2. */
export const ENOUGH = 4.5;

/**
 * What a contrast ratio is enough for by the thresholds of WCAG 2: 7 for any text at level AAA, 4.5 for any text at
 * level AA, 3 for large text at level AA, and under that for no text.
 */
export function levelOf(ratio: number): Level {
	return ratio >= 7 ? 'aaa' : ratio >= ENOUGH ? 'aa' : ratio >= 3 ? 'large' : 'low';
}

/** The colours CSS names after the system, which are what the theme of the browser or of the device makes them. */
const SYSTEM =
	/\b(?:accentcolor|accentcolortext|activetext|buttonborder|buttonface|buttontext|canvas|canvastext|field|fieldtext|graytext|highlight|highlighttext|linktext|mark|marktext|selecteditem|selecteditemtext|visitedtext)\b/;

/** Whether a text is one of the words CSS has for "whatever it would be", which name no colour. */
export function isWideWord(text: string): boolean {
	return /^(?:inherit|initial|unset|revert|revert-layer)$/i.test(text.trim());
}

/**
 * Whether a text may be read as a colour by itself: `rgb(…)`, `hsl(…)`, a name, a mix of such. What stands for a
 * colour which depends on where it is used does not count: a variable, the colour of the text around it, also
 * inside a mix, a colour made from another one, one of the light and the dark theme, a colour of the system,
 * and the words CSS has for "whatever it would be". A field keeps such a value as it is; it is never turned into
 * a hex colour.
 */
export function isPlainColorText(text: unknown): text is string {
	if (typeof text !== 'string') return false;

	const value = text.trim().toLowerCase();
	if (value === '' || value.length > 200) return false;
	if (/\b(?:var|env|attr|calc|light-dark)\s*\(/.test(value) || /[;{}<>]|!important|url\(/.test(value)) return false;
	if (/\bcurrentcolor\b|\(\s*from\s/.test(value) || SYSTEM.test(value)) return false;

	return !isWideWord(value);
}
