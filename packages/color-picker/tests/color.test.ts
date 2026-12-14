import { describe, expect, test } from 'vitest';
import {
	bytes,
	clamp,
	contrast,
	faintOn,
	hsvToRgb,
	isPlainColorText,
	isWideWord,
	levelOf,
	lightness,
	luminance,
	needsBorder,
	over,
	parseHex,
	parseRgbFunction,
	rgbToHsv,
	stored,
	toCss,
	toHex,
	toHslCss,
} from '../src/color';

describe('hsvToRgb', () => {
	test('gives the six corners of the hue circle', () => {
		expect(hsvToRgb(0, 1, 1)).toEqual({ r: 255, g: 0, b: 0 });
		expect(hsvToRgb(60, 1, 1)).toEqual({ r: 255, g: 255, b: 0 });
		expect(hsvToRgb(120, 1, 1)).toEqual({ r: 0, g: 255, b: 0 });
		expect(hsvToRgb(180, 1, 1)).toEqual({ r: 0, g: 255, b: 255 });
		expect(hsvToRgb(240, 1, 1)).toEqual({ r: 0, g: 0, b: 255 });
		expect(hsvToRgb(300, 1, 1)).toEqual({ r: 255, g: 0, b: 255 });
	});

	test('treats 360 degrees as 0, and wraps what lies outside', () => {
		expect(hsvToRgb(360, 1, 1)).toEqual({ r: 255, g: 0, b: 0 });
		expect(hsvToRgb(480, 1, 1)).toEqual(hsvToRgb(120, 1, 1));
		expect(hsvToRgb(-120, 1, 1)).toEqual(hsvToRgb(240, 1, 1));
	});

	test('gives greys without saturation and black without brightness, whatever the hue', () => {
		expect(hsvToRgb(200, 0, 0.5)).toEqual({ r: 127.5, g: 127.5, b: 127.5 });
		expect(hsvToRgb(200, 0, 1)).toEqual({ r: 255, g: 255, b: 255 });
		expect(hsvToRgb(77, 0.4, 0)).toEqual({ r: 0, g: 0, b: 0 });
	});

	test('fills the object it is given instead of making one', () => {
		const out = { r: 1, g: 2, b: 3 };
		expect(hsvToRgb(120, 1, 1, out)).toBe(out);
		expect(out).toEqual({ r: 0, g: 255, b: 0 });
	});
});

describe('rgbToHsv', () => {
	test('reads hue, saturation and brightness', () => {
		expect(rgbToHsv(255, 0, 0)).toEqual({ h: 0, s: 1, v: 1 });
		expect(rgbToHsv(0, 255, 0)).toEqual({ h: 120, s: 1, v: 1 });
		expect(rgbToHsv(0, 0, 255)).toEqual({ h: 240, s: 1, v: 1 });
		expect(rgbToHsv(255, 0, 255)).toEqual({ h: 300, s: 1, v: 1 });
		expect(rgbToHsv(128, 64, 64)).toEqual({ h: 0, s: 0.5, v: 128 / 255 });
	});

	test('never gives a negative hue or 360', () => {
		const { h } = rgbToHsv(255, 0, 1);
		expect(h).toBeGreaterThan(359);
		expect(h).toBeLessThan(360);
	});

	test('says nothing about the hue of a grey, nor about the saturation of black', () => {
		expect(rgbToHsv(90, 90, 90)).toEqual({ h: null, s: 0, v: 90 / 255 });
		expect(rgbToHsv(255, 255, 255)).toEqual({ h: null, s: 0, v: 1 });
		expect(rgbToHsv(0, 0, 0)).toEqual({ h: null, s: null, v: 0 });
	});

	test('comes back to every colour it is given', () => {
		for (let r = 0; r <= 255; r += 17) {
			for (let g = 0; g <= 255; g += 51) {
				for (let b = 0; b <= 255; b += 15) {
					const { h, s, v } = rgbToHsv(r, g, b);
					expect(bytes(hsvToRgb(h ?? 0, s ?? 0, v))).toEqual({ r, g, b });
				}
			}
		}
	});
});

describe('bytes, clamp and lightness', () => {
	test('rounds to whole numbers inside the range', () => {
		expect(bytes({ r: 12.5, g: -3, b: 300 })).toEqual({ r: 13, g: 0, b: 255 });
		expect(clamp(5, 0, 3)).toBe(3);
		expect(clamp(-5, 0, 3)).toBe(0);
		expect(clamp(2, 0, 3)).toBe(2);
	});

	test('weighs green most and blue least', () => {
		expect(lightness({ r: 255, g: 255, b: 255 })).toBe(255);
		expect(lightness({ r: 0, g: 0, b: 0 })).toBe(0);
		expect(lightness({ r: 0, g: 255, b: 0 })).toBeGreaterThan(lightness({ r: 255, g: 0, b: 0 }));
		expect(lightness({ r: 255, g: 0, b: 0 })).toBeGreaterThan(lightness({ r: 0, g: 0, b: 255 }));
	});
});

describe('over and faintOn', () => {
	const WHITE = { r: 255, g: 255, b: 255 };
	const NIGHT = { r: 13, g: 17, b: 23 };

	test('lets the ground through a colour which is not solid', () => {
		expect(over({ r: 0, g: 0, b: 0, a: 1 }, WHITE)).toEqual({ r: 0, g: 0, b: 0 });
		expect(over({ r: 0, g: 0, b: 0, a: 0 }, WHITE)).toEqual(WHITE);
		expect(over({ r: 255, g: 0, b: 0, a: 0.5 }, { r: 0, g: 0, b: 255 })).toEqual({ r: 127.5, g: 0, b: 127.5 });
	});

	test('keeps an opacity inside its range', () => {
		expect(over({ r: 0, g: 0, b: 0, a: 3 }, WHITE)).toEqual({ r: 0, g: 0, b: 0 });
		expect(over({ r: 0, g: 0, b: 0, a: -1 }, WHITE)).toEqual(WHITE);
	});

	test('finds a colour faint on a ground it is close to', () => {
		expect(faintOn({ r: 255, g: 255, b: 255, a: 1 }, WHITE)).toBe(true);
		expect(faintOn({ r: 246, g: 248, b: 250, a: 1 }, WHITE)).toBe(true);
		expect(faintOn({ r: 0, g: 0, b: 0, a: 1 }, NIGHT)).toBe(true);
	});

	test('finds no colour faint which differs in one part or more', () => {
		expect(faintOn({ r: 255, g: 255, b: 0, a: 1 }, WHITE)).toBe(false);
		expect(faintOn({ r: 31, g: 111, b: 235, a: 1 }, WHITE)).toBe(false);
		expect(faintOn({ r: 255, g: 255, b: 255, a: 1 }, NIGHT)).toBe(false);
		expect(faintOn({ r: 223, g: 255, b: 255, a: 1 }, WHITE)).toBe(false);
		expect(faintOn({ r: 224, g: 255, b: 255, a: 1 }, WHITE)).toBe(true);
	});

	test('judges a colour which is not solid by what shows of it', () => {
		expect(faintOn({ r: 0, g: 0, b: 0, a: 0.1 }, WHITE)).toBe(true);
		expect(faintOn({ r: 0, g: 0, b: 0, a: 0.4 }, WHITE)).toBe(false);
		expect(faintOn({ r: 0, g: 0, b: 0, a: 0.4 }, NIGHT)).toBe(true);
		expect(faintOn({ r: 255, g: 0, b: 0, a: 0 }, NIGHT)).toBe(true);
	});
});

describe('needsBorder', () => {
	const card = { r: 255, g: 255, b: 255 };

	test('is for a swatch without a colour, on a ground which is not known, or hard to tell from its ground', () => {
		expect(needsBorder(null, card)).toBe(true);
		expect(needsBorder({ r: 0, g: 0, b: 0, a: 1 }, null)).toBe(true);
		expect(needsBorder({ r: 255, g: 255, b: 255, a: 1 }, card)).toBe(true);
		expect(needsBorder({ r: 0, g: 0, b: 0, a: 0.02 }, card)).toBe(true);
	});

	test('is not for a colour which stands out', () => {
		expect(needsBorder({ r: 0, g: 0, b: 0, a: 1 }, card)).toBe(false);
		expect(needsBorder({ r: 31, g: 111, b: 235, a: 0.5 }, card)).toBe(false);
	});
});

describe('parseHex', () => {
	test('reads six digits with or without the hash, in either case', () => {
		expect(parseHex('#1F6FEB')).toEqual({ r: 31, g: 111, b: 235, a: 1 });
		expect(parseHex('1f6feb')).toEqual({ r: 31, g: 111, b: 235, a: 1 });
		expect(parseHex('  #1f6FEb ')).toEqual({ r: 31, g: 111, b: 235, a: 1 });
	});

	test('reads three digits as CSS does', () => {
		expect(parseHex('#0f8')).toEqual({ r: 0, g: 255, b: 136, a: 1 });
		expect(parseHex('abc')).toEqual({ r: 170, g: 187, b: 204, a: 1 });
	});

	test('reads the opacity from the last digit or pair', () => {
		expect(parseHex('#FF000080')).toEqual({ r: 255, g: 0, b: 0, a: 128 / 255 });
		expect(parseHex('#F008')).toEqual({ r: 255, g: 0, b: 0, a: 136 / 255 });
		expect(parseHex('#00000000')?.a).toBe(0);
		expect(parseHex('#000000FF')?.a).toBe(1);
	});

	test('takes nothing else', () => {
		for (const text of ['', '#', '#12', '#12345', '#1234567', '#123456789', '#GGGGGG', 'red', 'rgb(1, 2, 3)', '# 123456', '#123 456', '##123456']) {
			expect(parseHex(text), text).toBeNull();
		}

		for (const value of [null, undefined, 0x123456, ['#123456'], { color: '#123456' }]) expect(parseHex(value)).toBeNull();
	});
});

describe('toHex', () => {
	test('writes capitals with every pair', () => {
		expect(toHex({ r: 31, g: 111, b: 235 })).toBe('#1F6FEB');
		expect(toHex({ r: 0, g: 0, b: 0 })).toBe('#000000');
		expect(toHex({ r: 1, g: 2, b: 3 })).toBe('#010203');
	});

	test('rounds, and stays inside the range', () => {
		expect(toHex({ r: 254.6, g: -4, b: 999 })).toBe('#FF00FF');
	});

	test('adds the opacity as a fourth pair when it is given', () => {
		expect(toHex({ r: 255, g: 0, b: 0 }, 0.5)).toBe('#FF000080');
		expect(toHex({ r: 255, g: 0, b: 0 }, 0)).toBe('#FF000000');
		expect(toHex({ r: 255, g: 0, b: 0 }, 1)).toBe('#FF0000FF');
	});

	test('is read back by parseHex', () => {
		for (const text of ['#1F6FEB', '#000000', '#FFFFFF', '#BC4C0099', '#00000001']) {
			const color = parseHex(text)!;
			expect(toHex(color, text.length === 9 ? color.a : undefined)).toBe(text);
		}
	});
});

describe('stored', () => {
	const ink = { r: 11, g: 31, b: 168 };

	test('writes a colour as a field stores it, with its opacity only where the field takes one', () => {
		expect(stored({ ...ink, a: 1 }, false)).toBe('#0B1FA8');
		expect(stored({ ...ink, a: 1 }, true)).toBe('#0B1FA8');
		expect(stored({ ...ink, a: 0.5 }, true)).toBe('#0B1FA880');
		expect(stored({ ...ink, a: 0.5 }, false)).toBe('#0B1FA8');
		expect(stored({ ...ink, a: 0 }, true)).toBe('#0B1FA800');
	});

	test('takes an opacity which comes to the byte of a solid colour as solid', () => {
		expect(stored({ ...ink, a: 0.999 }, true)).toBe('#0B1FA8');
		expect(stored({ ...ink, a: 254 / 255 }, true)).toBe('#0B1FA8FE');
		expect(stored({ ...ink, a: 7 }, true)).toBe('#0B1FA8');
	});
});

describe('parseRgbFunction', () => {
	test('reads what a browser answers for a computed colour', () => {
		expect(parseRgbFunction('rgb(102, 51, 153)')).toEqual({ r: 102, g: 51, b: 153, a: 1 });
		expect(parseRgbFunction('rgba(102, 51, 153, 0.5)')).toEqual({ r: 102, g: 51, b: 153, a: 0.5 });
		expect(parseRgbFunction('rgb(102 51 153)')).toEqual({ r: 102, g: 51, b: 153, a: 1 });
		expect(parseRgbFunction('rgb(102 51 153 / 0.25)')).toEqual({ r: 102, g: 51, b: 153, a: 0.25 });
		expect(parseRgbFunction('rgb(102 51 153 / 25%)')).toEqual({ r: 102, g: 51, b: 153, a: 0.25 });
		expect(parseRgbFunction('RGBA(0, 0, 0, 0)')).toEqual({ r: 0, g: 0, b: 0, a: 0 });
	});

	test('reads a colour which was mixed, which a browser answers from 0 to 1', () => {
		expect(parseRgbFunction('color(srgb 1 0 0)')).toEqual({ r: 255, g: 0, b: 0, a: 1 });
		expect(parseRgbFunction('color(srgb 0.5 0 0.5)')).toEqual({ r: 127.5, g: 0, b: 127.5, a: 1 });
		expect(parseRgbFunction('color(srgb 0.2 0.4 0.6 / 0.5)')).toEqual({ r: 51, g: 102, b: 153, a: 0.5 });
		expect(parseRgbFunction('COLOR( srgb 0.2 0.4 0.6 / 50% )')).toEqual({ r: 51, g: 102, b: 153, a: 0.5 });
		expect(parseRgbFunction('color(srgb 1.2 -0.1 0)')).toEqual({ r: 255, g: 0, b: 0, a: 1 });
	});

	test('keeps every number inside its range', () => {
		expect(parseRgbFunction('rgb(300, -20, 12.5)')).toEqual({ r: 255, g: 0, b: 12.5, a: 1 });
		expect(parseRgbFunction('rgba(1, 2, 3, 7)')).toEqual({ r: 1, g: 2, b: 3, a: 1 });
	});

	test('takes nothing else', () => {
		for (const text of [
			'',
			'red',
			'#123456',
			'rgb(1, 2)',
			'rgb(1, 2, 3, 4, 5)',
			'hsl(1, 2%, 3%)',
			'color(display-p3 1 0 0)',
			'color(srgb-linear 1 0 0)',
			'color(srgb 1 0)',
			'oklch(0.7 0.1 200)',
			'lab(50 40 30)',
			'rgb(a, b, c)',
			`rgb(${' '.repeat(200)}1, 2, 3)`,
		]) {
			expect(parseRgbFunction(text), text).toBeNull();
		}

		expect(parseRgbFunction(null)).toBeNull();
		expect(parseRgbFunction(123)).toBeNull();
	});
});

describe('toCss', () => {
	test('writes a solid colour and one with an opacity', () => {
		expect(toCss({ r: 31, g: 111, b: 235 })).toBe('rgb(31, 111, 235)');
		expect(toCss({ r: 31.4, g: 111.5, b: 235 }, 0.5)).toBe('rgba(31, 112, 235, 0.5)');
		expect(toCss({ r: 0, g: 0, b: 0 }, 1 / 3)).toBe('rgba(0, 0, 0, 0.333)');
		expect(toCss({ r: 0, g: 0, b: 0 }, -2)).toBe('rgba(0, 0, 0, 0)');
	});

	test('lets nothing but numbers into the text', () => {
		expect(toCss({ r: Number.NaN, g: 1, b: 2 })).toMatch(/^rgb\((?:NaN|\d+), 1, 2\)$/);
		expect(toCss({ r: 1, g: 2, b: 3 }, 0.5)).toMatch(/^rgba\(\d+, \d+, \d+, [\d.]+\)$/);
	});
});

describe('toHslCss', () => {
	const hsl = (hex: string, alpha?: number) => toHslCss(parseHex(hex)!, alpha);

	test('writes the hue in degrees and the other two in per cent, in whole numbers', () => {
		expect(hsl('#0B1FA8')).toBe('hsl(232, 88%, 35%)');
		expect(hsl('#8250DF')).toBe('hsl(261, 69%, 59%)');
		expect(hsl('#336699')).toBe('hsl(210, 50%, 40%)');
		expect(hsl('#FF0000')).toBe('hsl(0, 100%, 50%)');
	});

	test('gives a grey, black and white no hue and no saturation', () => {
		expect(hsl('#808080')).toBe('hsl(0, 0%, 50%)');
		expect(hsl('#000000')).toBe('hsl(0, 0%, 0%)');
		expect(hsl('#FFFFFF')).toBe('hsl(0, 0%, 100%)');
	});

	test('never writes a hue of 360', () => {
		expect(hsl('#FF0001')).toBe('hsl(0, 100%, 50%)');
	});

	test('writes a colour which is not solid with its opacity, as `toCss` does', () => {
		expect(hsl('#0B1FA8', 0.5)).toBe('hsla(232, 88%, 35%, 0.5)');
		expect(hsl('#0B1FA8', 128 / 255)).toBe('hsla(232, 88%, 35%, 0.502)');
		expect(hsl('#0B1FA8', 1)).toBe('hsl(232, 88%, 35%)');
		expect(hsl('#0B1FA8', -1)).toBe('hsla(232, 88%, 35%, 0)');
	});

	test('writes an opacity which gives every pair of hex digits back', () => {
		for (let value = 0; value < 255; value++) {
			const written = Number(/, ([\d.]+)\)$/.exec(toCss({ r: 0, g: 0, b: 0 }, value / 255))![1]);
			expect(Math.round(written * 255), String(value)).toBe(value);
		}
	});
});

describe('luminance', () => {
	test('is 0 for black and 1 for white, and counts green most and blue least', () => {
		expect(luminance({ r: 0, g: 0, b: 0 })).toBe(0);
		expect(luminance({ r: 255, g: 255, b: 255 })).toBeCloseTo(1, 10);
		expect(luminance({ r: 255, g: 0, b: 0 })).toBeCloseTo(0.2126, 10);
		expect(luminance({ r: 0, g: 255, b: 0 })).toBeCloseTo(0.7152, 10);
		expect(luminance({ r: 0, g: 0, b: 255 })).toBeCloseTo(0.0722, 10);
	});

	test('is not a straight line: the grey in the middle gives about a fifth of the light', () => {
		expect(luminance({ r: 128, g: 128, b: 128 })).toBeCloseTo(0.2158, 3);
	});
});

describe('contrast', () => {
	const between = (one: string, other: string) => contrast(parseHex(one)!, parseHex(other)!);

	test('is 21 between black and white and 1 between a colour and itself', () => {
		expect(between('#000000', '#FFFFFF')).toBe(21);
		expect(between('#0B1FA8', '#0B1FA8')).toBe(1);
	});

	test('is the same from either side', () => {
		expect(between('#0B1FA8', '#FFFFFF')).toBe(between('#FFFFFF', '#0B1FA8'));
	});

	test('gives the ratios which are known of the greys at the thresholds', () => {
		expect(between('#767676', '#FFFFFF')).toBe(4.54);
		expect(between('#595959', '#FFFFFF')).toBe(7);
		expect(between('#949494', '#FFFFFF')).toBe(3.03);
	});

	test('cuts to two decimals and does not round up', () => {
		// 4.478…, which rounds to 4.48.
		expect(between('#777777', '#FFFFFF')).toBe(4.47);
		expect(between('#959595', '#FFFFFF')).toBe(2.99);
		expect(between('#5A5A5A', '#FFFFFF')).toBe(6.89);
	});
});

describe('levelOf', () => {
	test('names what a ratio is enough for by the thresholds of WCAG', () => {
		expect(levelOf(21)).toBe('aaa');
		expect(levelOf(7)).toBe('aaa');
		expect(levelOf(6.99)).toBe('aa');
		expect(levelOf(4.5)).toBe('aa');
		expect(levelOf(4.49)).toBe('large');
		expect(levelOf(3)).toBe('large');
		expect(levelOf(2.99)).toBe('low');
		expect(levelOf(1)).toBe('low');
	});
});

describe('isWideWord', () => {
	test('knows the words CSS has for "whatever it would be", in any case and with room around them', () => {
		for (const text of ['inherit', 'initial', 'unset', 'revert', 'revert-layer', 'INHERIT', ' Initial ']) expect(isWideWord(text), text).toBe(true);
	});

	test('takes nothing else for one', () => {
		for (const text of ['', 'red', 'currentcolor', 'inherited', 'var(--inherit)', 'inherit inherit']) expect(isWideWord(text), text).toBe(false);
	});
});

describe('isPlainColorText', () => {
	test('takes what CSS reads as a colour by itself', () => {
		for (const text of [
			'red',
			'RebeccaPurple',
			'rgb(31, 111, 235)',
			'rgb(31 111 235 / 50%)',
			'hsl(216 84% 52%)',
			'hwb(216 12% 8%)',
			' transparent ',
			'#1F6FEB',
			'color-mix(in srgb, red, blue)',
			'markup',
		]) {
			expect(isPlainColorText(text), text).toBe(true);
		}
	});

	test('does not take what depends on where it is used', () => {
		for (const text of [
			'var(--theme--primary)',
			'VAR( --x )',
			'currentColor',
			'inherit',
			'initial',
			'unset',
			'revert',
			'revert-layer',
			'env(x)',
			'attr(color)',
			'rgb(calc(1 + 2) 0 0)',
		]) {
			expect(isPlainColorText(text), text).toBe(false);
		}
	});

	test('does not take a colour of the system, one of two themes, or one made from the colour around it', () => {
		for (const text of [
			'Canvas',
			'canvastext',
			'Highlight',
			'AccentColor',
			'ButtonFace',
			'field',
			'Mark',
			'light-dark(white, black)',
			'color-mix(in srgb, currentcolor, red)',
			'rgb(from currentcolor r g b)',
			'rgb( from red r g b)',
			'color-mix(in srgb, Canvas, red)',
		]) {
			expect(isPlainColorText(text), text).toBe(false);
		}
	});

	test('does not take what is more than a value, nothing, or something very long', () => {
		for (const text of ['red; background: url(x)', 'red !important', 'url(x)', 'red}', '<b>', '', '   ', 'a'.repeat(201)])
			expect(isPlainColorText(text), text).toBe(false);
		for (const value of [null, undefined, 12, {}, ['red']]) expect(isPlainColorText(value)).toBe(false);
	});
});
