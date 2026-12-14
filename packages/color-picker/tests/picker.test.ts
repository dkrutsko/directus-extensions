import { describe, expect, test } from 'vitest';
import { bytes, contrast, over, parseHex, type Rgb } from '../src/color';
import {
	AXES,
	BLACK,
	bytesOf,
	colorAt,
	cssOf,
	FIELDS,
	fromHex,
	hexDigits,
	hexOf,
	isMode,
	isWholeHex,
	legible,
	LIMITS,
	MODES,
	moved,
	numbersOf,
	pick,
	picking,
	positionOf,
	reachable,
	rgbOf,
	SUFFIXES,
	versusOf,
	sliderColorAt,
	nextSwatch,
	withNumber,
	type Picked,
} from '../src/picker';

const BLUE: Picked = { h: 216, s: 0.5, v: 0.8, a: 1 };

const close = (value: number, to: number) => expect(value).toBeCloseTo(to, 9);

describe('pick', () => {
	test('reads a colour into hue, saturation and brightness', () => {
		expect(pick({ r: 255, g: 0, b: 0 }, 1)).toEqual({ h: 0, s: 1, v: 1, a: 1 });
		expect(pick({ r: 0, g: 0, b: 255 }, 0.5)).toEqual({ h: 240, s: 1, v: 1, a: 0.5 });
	});

	test('keeps the hue of the colour before for a grey', () => {
		const grey = pick({ r: 128, g: 128, b: 128 }, 1, BLUE);
		expect(grey.h).toBe(216);
		expect(grey.s).toBe(0);
		expect(bytesOf(grey)).toEqual({ r: 128, g: 128, b: 128 });
	});

	test('keeps the hue and the saturation of the colour before for black', () => {
		const black = pick({ r: 0, g: 0, b: 0 }, 1, BLUE);
		expect(black).toEqual({ h: 216, s: 0.5, v: 0, a: 1 });
	});

	test('keeps all of the colour before when the colour is the one it shows', () => {
		const fine: Picked = { h: 216.4, s: 0.503, v: 0.801, a: 1 };
		expect(pick(bytesOf(fine), 0.25, fine)).toEqual({ ...fine, a: 0.25 });
	});

	test('moves for a colour between two whole ones, even where both round to the same', () => {
		const before = pick({ r: 100, g: 50, b: 20 }, 1);
		const after = pick({ r: 100.4, g: 50, b: 20 }, 1, before);
		expect(after.v).toBeGreaterThan(before.v);
	});

	test('keeps the top of the hue slider where red is at both ends', () => {
		const top: Picked = { h: 360, s: 1, v: 1, a: 1 };
		expect(pick({ r: 200, g: 0, b: 0 }, 1, top).h).toBe(360);
		expect(pick({ r: 200, g: 0, b: 0 }, 1, BLUE).h).toBe(0);
	});

	test('keeps colour and opacity inside their ranges', () => {
		expect(bytesOf(pick({ r: 400, g: -5, b: 0 }, 3))).toEqual({ r: 255, g: 0, b: 0 });
		expect(pick({ r: 1, g: 2, b: 3 }, 3).a).toBe(1);
		expect(pick({ r: 1, g: 2, b: 3 }, -1).a).toBe(0);
	});
});

describe('positionOf and moved', () => {
	test('puts each component where its mode shows it', () => {
		expect(positionOf(BLUE, 'hue')).toEqual({ x: 0.5, y: 0.8, z: 0.6 });
		expect(positionOf(BLUE, 'saturation')).toEqual({ x: 0.6, y: 0.8, z: 0.5 });
		expect(positionOf(BLUE, 'brightness')).toEqual({ x: 0.6, y: 0.5, z: 0.8 });

		const color: Picked = pick({ r: 51, g: 102, b: 204 }, 1);
		const red = positionOf(color, 'red');
		close(red.x, 204 / 255);
		close(red.y, 102 / 255);
		close(red.z, 51 / 255);

		const green = positionOf(color, 'green');
		close(green.x, 204 / 255);
		close(green.y, 51 / 255);
		close(green.z, 102 / 255);

		const blue = positionOf(color, 'blue');
		close(blue.x, 51 / 255);
		close(blue.y, 102 / 255);
		close(blue.z, 204 / 255);
	});

	test('moves to a place and is found there again, in every mode', () => {
		const to = { x: 0.3, y: 0.7, z: 0.45 };

		for (const mode of MODES) {
			const position = positionOf(moved(BLUE, mode, to), mode);
			close(position.x, to.x);
			close(position.y, to.y);
			close(position.z, to.z);
		}
	});

	test('picks the colour which is painted at the place', () => {
		for (const mode of MODES) {
			for (const [x, y, z] of [
				[0, 0, 0],
				[1, 1, 1],
				[0.25, 0.5, 0.75],
				[0.9, 0.1, 0.4],
			] as const) {
				expect(bytesOf(moved(BLUE, mode, { x, y, z })), `${mode} ${x} ${y} ${z}`).toEqual(bytes(colorAt(mode, x, y, z)));
			}
		}
	});

	test('stays inside the plane and the slider', () => {
		expect(moved(BLUE, 'hue', { x: -1, y: 2, z: 5 })).toEqual({ h: 360, s: 0, v: 1, a: 1 });
		expect(bytesOf(moved(BLUE, 'blue', { x: 2, y: -1, z: 0.5 }))).toEqual({ r: 255, g: 0, b: 128 });
	});

	test('keeps the opacity', () => {
		for (const mode of MODES) expect(moved({ ...BLUE, a: 0.3 }, mode, { x: 0.1, y: 0.2, z: 0.3 }).a).toBe(0.3);
	});

	test('keeps the cursor of the hue plane where it is along the bottom, where every colour is black', () => {
		const black = moved(BLUE, 'hue', { x: 0.7, y: 0, z: 0.6 });
		expect(bytesOf(black)).toEqual({ r: 0, g: 0, b: 0 });
		expect(positionOf(black, 'hue')).toEqual({ x: 0.7, y: 0, z: 0.6 });
	});

	test('keeps the hue while a drag in a red, green or blue mode passes through grey', () => {
		const start = pick({ r: 200, g: 100, b: 100 }, 1);
		const grey = moved(start, 'red', { x: 100 / 255, y: 100 / 255, z: 100 / 255 });
		expect(bytesOf(grey)).toEqual({ r: 100, g: 100, b: 100 });
		expect(grey.h).toBe(start.h);
	});
});

describe('colorAt', () => {
	test('is the two components of the plane and the one of the slider', () => {
		expect(colorAt('hue', 1, 1, 0)).toEqual({ r: 255, g: 0, b: 0 });
		expect(colorAt('hue', 0, 1, 0.5)).toEqual({ r: 255, g: 255, b: 255 });
		expect(colorAt('saturation', 1 / 3, 1, 1)).toEqual({ r: 0, g: 255, b: 0 });
		expect(colorAt('brightness', 2 / 3, 1, 1)).toEqual({ r: 0, g: 0, b: 255 });
		expect(colorAt('red', 0.2, 0.4, 1)).toEqual({ r: 255, g: 102, b: 51 });
		expect(colorAt('green', 0.2, 0.4, 1)).toEqual({ r: 102, g: 255, b: 51 });
		expect(colorAt('blue', 0.2, 0.4, 1)).toEqual({ r: 51, g: 102, b: 255 });
	});

	test('fills the object it is given', () => {
		const out = { r: 9, g: 9, b: 9 };
		for (const mode of MODES) expect(colorAt(mode, 0.5, 0.5, 0.5, out)).toBe(out);
	});
});

describe('sliderColorAt', () => {
	test('shows the whole rainbow at full strength on the hue slider, whatever the plane says', () => {
		expect(sliderColorAt('hue', 0, 0, 0)).toEqual({ r: 255, g: 0, b: 0 });
		expect(sliderColorAt('hue', 0.1, 0.1, 1 / 3)).toEqual({ r: 0, g: 255, b: 0 });
		expect(sliderColorAt('hue', 0.9, 0.2, 1)).toEqual({ r: 255, g: 0, b: 0 });
	});

	test('never paints the saturation slider darker than a quarter', () => {
		expect(sliderColorAt('saturation', 0, 0, 1)).toEqual({ r: 63.75, g: 0, b: 0 });
		expect(sliderColorAt('saturation', 0, 0.1, 0)).toEqual({ r: 63.75, g: 63.75, b: 63.75 });
		expect(sliderColorAt('saturation', 0, 0.8, 1)).toEqual({ r: 204, g: 0, b: 0 });
	});

	test('paints the colour a click picks in the other modes', () => {
		for (const mode of ['brightness', 'red', 'green', 'blue'] as const) {
			expect(sliderColorAt(mode, 0.3, 0.6, 0.9)).toEqual(colorAt(mode, 0.3, 0.6, 0.9));
		}
	});
});

describe('numbersOf and withNumber', () => {
	test('shows the colour in whole numbers', () => {
		expect(numbersOf({ h: 216.4, s: 0.866, v: 0.9216, a: 0.5 })).toEqual({
			red: 31,
			green: 112,
			blue: 235,
			alpha: 50,
			hue: 216,
			saturation: 87,
			brightness: 92,
		});
	});

	test('has a limit for every number', () => {
		expect(Object.keys(LIMITS).sort()).toEqual([...FIELDS].sort());
		expect(LIMITS).toEqual({ red: 255, green: 255, blue: 255, alpha: 100, hue: 360, saturation: 100, brightness: 100 });
	});

	test('sets one number and leaves the ones of its family', () => {
		expect(numbersOf(withNumber(BLUE, 'hue', 90))).toMatchObject({ hue: 90, saturation: 50, brightness: 80 });
		expect(numbersOf(withNumber(BLUE, 'saturation', 10))).toMatchObject({ hue: 216, saturation: 10, brightness: 80 });
		expect(numbersOf(withNumber(BLUE, 'brightness', 100))).toMatchObject({ hue: 216, saturation: 50, brightness: 100 });
		expect(withNumber(BLUE, 'alpha', 40)).toEqual({ ...BLUE, a: 0.4 });

		const before = numbersOf(BLUE);
		expect(numbersOf(withNumber(BLUE, 'red', 7))).toMatchObject({ red: 7, green: before.green, blue: before.blue });
		expect(numbersOf(withNumber(BLUE, 'green', 7))).toMatchObject({ red: before.red, green: 7, blue: before.blue });
		expect(numbersOf(withNumber(BLUE, 'blue', 7))).toMatchObject({ red: before.red, green: before.green, blue: 7 });
	});

	test('changes nothing for the number which already shows', () => {
		const fine: Picked = { h: 216.4, s: 0.503, v: 0.801, a: 0.337 };
		for (const field of FIELDS) expect(withNumber(fine, field, numbersOf(fine)[field])).toBe(fine);
	});

	test('keeps a number inside its range, and rounds it', () => {
		expect(withNumber(BLUE, 'hue', 999).h).toBe(360);
		expect(withNumber(BLUE, 'hue', -5).h).toBe(0);
		expect(withNumber(BLUE, 'saturation', 150).s).toBe(1);
		expect(withNumber(BLUE, 'alpha', 33.4).a).toBe(0.33);
		expect(numbersOf(withNumber(BLUE, 'red', 300)).red).toBe(255);
		expect(withNumber(BLUE, 'red', Number.NaN)).toBe(BLUE);
	});

	test('reaches every value of red, green and blue exactly', () => {
		let picked = BLUE;

		for (let value = 0; value <= 255; value += 5) {
			picked = withNumber(picked, 'red', value);
			picked = withNumber(picked, 'green', 255 - value);
			picked = withNumber(picked, 'blue', (value * 7) % 256);
			expect(bytesOf(picked)).toEqual({ r: value, g: 255 - value, b: (value * 7) % 256 });
		}
	});

	test('keeps the hue while red, green and blue are typed through a grey', () => {
		let picked = pick({ r: 200, g: 100, b: 100 }, 1);
		const hue = picked.h;

		picked = withNumber(picked, 'red', 100);
		expect(picked.h).toBe(hue);
		expect(numbersOf(picked).saturation).toBe(0);
	});
});

describe('hexOf and fromHex', () => {
	test('stores six digits for a field without an opacity, whatever the opacity is', () => {
		expect(hexOf(BLUE, false)).toBe('#668FCC');
		expect(hexOf({ ...BLUE, a: 0.2 }, false)).toBe('#668FCC');
	});

	test('stores eight digits only for a colour which is not solid', () => {
		expect(hexOf({ ...BLUE, a: 1 }, true)).toBe('#668FCC');
		expect(hexOf({ ...BLUE, a: 0.999 }, true)).toBe('#668FCC');
		expect(hexOf({ ...BLUE, a: 0.5 }, true)).toBe('#668FCC80');
		expect(hexOf({ ...BLUE, a: 0 }, true)).toBe('#668FCC00');
	});

	test('reads back what it stored', () => {
		for (const text of ['#1F6FEB', '#000000', '#FFFFFF', '#BC4C0099', '#12345601']) {
			expect(hexOf(fromHex(text, true)!, true)).toBe(text);
		}
	});

	test('drops the opacity of a colour where the field takes none', () => {
		expect(fromHex('#BC4C0099', false)?.a).toBe(1);
		expect(fromHex('#BC4C0099', true)?.a).toBeCloseTo(0.6, 9);
		expect(picking({ r: 1, g: 2, b: 3, a: 0.5 }, false).a).toBe(1);
	});

	test('is null for what is no hex colour', () => {
		expect(fromHex('red', true)).toBeNull();
		expect(fromHex(null, true)).toBeNull();
		expect(fromHex('#12', false)).toBeNull();
	});

	test('keeps what the colour before knows', () => {
		expect(fromHex('#808080', false, BLUE)?.h).toBe(216);
	});
});

describe('hexDigits and isWholeHex', () => {
	test('keeps hex digits only, in capitals, as many as the field holds', () => {
		expect(hexDigits('#1f6feb', false)).toBe('1F6FEB');
		expect(hexDigits('  12 zz 34 ', false)).toBe('1234');
		expect(hexDigits('1234567890', false)).toBe('123456');
		expect(hexDigits('1234567890', true)).toBe('12345678');
		expect(hexDigits('', true)).toBe('');
	});

	test('takes three or six digits, and four or eight with an opacity', () => {
		expect(['', '1', '12', '123', '1234', '12345', '123456', '1234567', '12345678'].map((digits) => isWholeHex(digits, false))).toEqual([
			false,
			false,
			false,
			true,
			false,
			false,
			true,
			false,
			false,
		]);
		expect(['123', '1234', '12345', '123456', '1234567', '12345678'].map((digits) => isWholeHex(digits, true))).toEqual([
			true,
			true,
			false,
			true,
			false,
			true,
		]);
	});
});

describe('the opacity as a number', () => {
	test('is 100 only for a solid colour and 0 only for a clear one, as the hex colour has them', () => {
		const alpha = (a: number) => numbersOf({ h: 0, s: 0, v: 0, a }).alpha;

		expect(alpha(1)).toBe(100);
		expect(alpha(254 / 255)).toBe(99);
		expect(alpha(0.999)).toBe(100);
		expect(alpha(0.5)).toBe(50);
		expect(alpha(1 / 255)).toBe(1);
		expect(alpha(0.001)).toBe(0);
		expect(alpha(0)).toBe(0);
	});

	test('so a colour a hair from solid is made solid by its number', () => {
		const nearly = fromHex('#336699FE', true)!;

		expect(numbersOf(nearly).alpha).toBe(99);
		expect(hexOf(withNumber(nearly, 'alpha', 100), true)).toBe('#336699');
		expect(hexOf(withNumber(fromHex('#33669901', true)!, 'alpha', 0), true)).toBe('#33669900');
	});
});

describe('the numbers of the plane and the slider', () => {
	test('are the ones a place stands for in every mode', () => {
		const picked = picking({ r: 51, g: 102, b: 153, a: 1 }, false);
		const numbers = numbersOf(picked);

		for (const mode of MODES) {
			const place = positionOf(picked, mode);
			const { x, y, z } = AXES[mode];

			expect(Math.round(place.x * LIMITS[x]), `${mode} x`).toBe(numbers[x]);
			expect(Math.round(place.y * LIMITS[y]), `${mode} y`).toBe(numbers[y]);
			expect(Math.round(place.z * LIMITS[z]), `${mode} z`).toBe(numbers[z]);
			expect(z, mode).toBe(mode);
		}
	});

	test('have a sign after them where they are a share or an angle', () => {
		expect(Object.keys(SUFFIXES).sort()).toEqual([...FIELDS].sort());
		expect(SUFFIXES).toMatchObject({ red: '', alpha: '%', hue: '°', saturation: '%', brightness: '%' });
	});
});

describe('versusOf', () => {
	const hex = (text: string) => parseHex(text)!;
	const on = (text: string) => picking(hex(text), true);

	test('says the ratio, what it is enough for, and whether a click can make it enough', () => {
		expect(versusOf(on('#336699'), hex('#FFFFFF'))).toEqual({ shown: { r: 51, g: 102, b: 153 }, ratio: 5.99, level: 'aa', fix: false });
		expect(versusOf(on('#336699'), hex('#000000'))).toMatchObject({ ratio: 3.5, level: 'large', fix: true });
		expect(versusOf(on('#FFFFFF'), hex('#FFFFFF'))).toMatchObject({ ratio: 1, level: 'low', fix: true });
		expect(versusOf(on('#000000'), hex('#FFFFFF'))).toMatchObject({ ratio: 21, level: 'aaa', fix: false });
	});

	test('measures a colour which is not solid as it shows on the other one, and has no fix where none is enough', () => {
		const veil = { ...on('#BC4C00'), a: 0.6 };

		expect(versusOf(veil, hex('#FFFFFF'))).toMatchObject({ shown: { r: 215, g: 148, b: 102 }, ratio: 2.52, fix: true });
		expect(versusOf({ ...veil, a: 0.1 }, hex('#FFFFFF'))).toMatchObject({ level: 'low', fix: false });
	});

	test('measures the opacity a field stores, which is a byte: what is enough is still enough when it is read back', () => {
		// 73 of a hundred is between two bytes; the hex colour holds the lower one, `BA`.
		const typed = withNumber({ ...on('#FFFF00'), a: 1 }, 'alpha', 73);
		const back = fromHex(hexOf(typed, true), true)!;
		const other = hex('#631FCA');

		expect(hexOf(typed, true)).toBe('#FFFF00BA');
		expect(typed.a).not.toBe(back.a);

		// Measured with the 73 it would be 4.53 and enough. What the field stores is not, and that is what is said.
		expect(contrast(bytes(over({ ...bytesOf(typed), a: typed.a }, other)), other)).toBe(4.53);
		expect(versusOf(typed, other)).toMatchObject({ ratio: 4.49, level: 'large', fix: true });
		expect(versusOf(typed, other)).toEqual(versusOf(back, other));

		// And so for every opacity which can be typed, on a colour which a click has made enough.
		for (let alpha = 30; alpha <= 99; alpha++) {
			const found = legible({ ...on('#8AB4F8'), a: alpha / 100 }, hex('#FFFFFF'), 4.5);
			if (!found) continue;

			const stored = fromHex(hexOf(found, true), true)!;
			expect(versusOf(stored, hex('#FFFFFF')).ratio, `${alpha}%`).toBeGreaterThanOrEqual(4.5);
		}
	});

	test('agrees with what a click picks', () => {
		const other = hex('#000000');
		const found = legible(on('#336699'), other, 4.5)!;

		expect(versusOf(found, other)).toMatchObject({ ratio: 4.53, level: 'aa', fix: false });
	});
});

describe('cssOf', () => {
	test('writes a picked colour for a style, with its opacity, and nothing for no colour', () => {
		expect(cssOf(fromHex('#336699', false))).toBe('rgb(51, 102, 153)');
		expect(cssOf(fromHex('#33669980', true))).toBe('rgba(51, 102, 153, 0.502)');
		expect(cssOf(null)).toBeUndefined();
	});
});

describe('the modes', () => {
	test('are six, and nothing else is one', () => {
		expect(MODES).toEqual(['hue', 'saturation', 'brightness', 'red', 'green', 'blue']);
		for (const mode of MODES) expect(isMode(mode)).toBe(true);
		for (const value of ['', 'Hue', 'alpha', 'lightness', null, undefined, 0, {}]) expect(isMode(value)).toBe(false);
	});

	test('start from black, which cannot be changed by accident', () => {
		expect(bytesOf(BLACK)).toEqual({ r: 0, g: 0, b: 0 });
		expect(BLACK.a).toBe(1);
		expect(Object.isFrozen(BLACK)).toBe(true);
		expect(rgbOf(BLACK)).toEqual({ r: 0, g: 0, b: 0 });
	});
});

describe('nextSwatch', () => {
	// Two lines of four and one of two, as the page lays them out.
	const places = [...[0, 28, 56, 84].map((x) => ({ x, y: 0 })), ...[0, 28, 56, 84].map((x) => ({ x, y: 28 })), ...[0, 28].map((x) => ({ x, y: 56 }))];

	test('goes to the neighbour with the arrows to the sides, on past the end of a line', () => {
		expect(nextSwatch(places, 1, 'ArrowRight')).toBe(2);
		expect(nextSwatch(places, 1, 'ArrowLeft')).toBe(0);
		expect(nextSwatch(places, 3, 'ArrowRight')).toBe(4);
		expect(nextSwatch(places, 4, 'ArrowLeft')).toBe(3);
	});

	test('stays at the two ends', () => {
		expect(nextSwatch(places, 0, 'ArrowLeft')).toBe(0);
		expect(nextSwatch(places, 9, 'ArrowRight')).toBe(9);
	});

	test('turns the arrows to the sides around where the text runs from right to left', () => {
		expect(nextSwatch(places, 1, 'ArrowRight', true)).toBe(0);
		expect(nextSwatch(places, 1, 'ArrowLeft', true)).toBe(2);
	});

	test('goes to the swatch above or below, and to the nearest where there is none straight above or below', () => {
		expect(nextSwatch(places, 1, 'ArrowDown')).toBe(5);
		expect(nextSwatch(places, 5, 'ArrowUp')).toBe(1);
		expect(nextSwatch(places, 5, 'ArrowDown')).toBe(9);
		expect(nextSwatch(places, 7, 'ArrowDown')).toBe(9);
		expect(nextSwatch(places, 9, 'ArrowUp')).toBe(5);
	});

	test('stays on the first and the last line', () => {
		expect(nextSwatch(places, 2, 'ArrowUp')).toBe(2);
		expect(nextSwatch(places, 8, 'ArrowDown')).toBe(8);
		expect(nextSwatch([{ x: 0, y: 0 }], 0, 'ArrowDown')).toBe(0);
	});

	test('goes to the first and the last with Home and End', () => {
		expect(nextSwatch(places, 5, 'Home')).toBe(0);
		expect(nextSwatch(places, 5, 'End')).toBe(9);
	});

	test('moves nothing for another key, or from a place which is not there', () => {
		expect(nextSwatch(places, 5, 'Enter')).toBeNull();
		expect(nextSwatch(places, 5, 'a')).toBeNull();
		expect(nextSwatch(places, 12, 'ArrowRight')).toBeNull();
		expect(nextSwatch([], 0, 'Home')).toBeNull();
	});
});

describe('legible', () => {
	const hex = (text: string) => parseHex(text)!;
	const on = (text: string) => picking(hex(text), true);

	/** The contrast as the picker measures it: a colour which is not solid over the other one, as clear as a field stores it. */
	const measured = (picked: Picked, other: Rgb) => versusOf(picked, other).ratio;

	test('leaves a colour which is enough as it is', () => {
		expect(legible(on('#000000'), hex('#FFFFFF'), 4.5)).toBeNull();
		expect(legible(on('#767676'), hex('#FFFFFF'), 4.5)).toBeNull();
	});

	test('darkens a colour which is too pale for a pale one, by no more than it takes, and keeps its hue and saturation', () => {
		const pale = on('#8AB4F8');
		const white = hex('#FFFFFF');
		const found = legible(pale, white, 4.5)!;

		expect(measured(found, white)).toBeGreaterThanOrEqual(4.5);
		expect(found.v).toBeLessThan(pale.v);
		expect(found).toMatchObject({ h: pale.h, s: pale.s, a: 1 });

		// One step less far is not enough.
		expect(measured({ ...found, v: found.v + 1 / 256 }, white)).toBeLessThan(4.5);
	});

	test('lightens a colour which is too dark for a dark one: more brightness first, and then less saturation', () => {
		const black = hex('#000000');

		// Brightness alone gets there.
		const dim = on('#2A4A2A');
		const brighter = legible(dim, black, 4.5)!;

		expect(measured(brighter, black)).toBeGreaterThanOrEqual(4.5);
		expect(brighter.v).toBeGreaterThan(dim.v);
		expect(brighter).toMatchObject({ h: dim.h, s: dim.s });

		// Blue at its brightest is not enough on black: it gives up some of its saturation, and none of its hue.
		const blue = on('#0000FF');
		const paler = legible(blue, black, 4.5)!;

		expect(measured(blue, black)).toBeLessThan(4.5);
		expect(measured(paler, black)).toBeGreaterThanOrEqual(4.5);
		expect(paler).toMatchObject({ h: 240, v: 1 });
		expect(paler.s).toBeLessThan(1);
		expect(measured({ ...paler, s: paler.s + 1 / 256 }, black)).toBeLessThan(4.5);
	});

	test('goes the way which changes the colour less, where both ways get there', () => {
		// A grey which both black and white read on, barely.
		const grey = hex('#757575');

		expect(measured(on('#000000'), grey)).toBeGreaterThanOrEqual(4.5);
		expect(measured(on('#FFFFFF'), grey)).toBeGreaterThanOrEqual(4.5);

		expect(legible(on('#C0C0C0'), grey, 4.5)!.v).toBeGreaterThan(0.9);
		expect(legible(on('#303030'), grey, 4.5)!.v).toBeLessThan(0.1);
	});

	test('gets there for every solid colour, on any colour, and keeps the hue', () => {
		for (let step = 0; step <= 255; step += 5) {
			const other = { r: step, g: (step * 7) % 256, b: 255 - step };

			for (const text of ['#000000', '#FFFFFF', '#808080', '#FF0000', '#00FF00', '#0000FF', '#D4A72C', '#57606A']) {
				const picked = on(text);
				const found = legible(picked, other, 4.5);

				expect(reachable(picked, other, 4.5), `${text} on ${step}`).toBe(true);
				if (found === null) expect(measured(picked, other), `${text} on ${step}`).toBeGreaterThanOrEqual(4.5);
				else expect(measured(found, other), `${text} on ${step}`).toBeGreaterThanOrEqual(4.5);
				if (found) expect(found.h).toBe(picked.h);
			}
		}
	});

	test('measures a colour which is not solid over the other one, keeps its opacity, and finds none where none is enough', () => {
		const white = hex('#FFFFFF');
		const veil = { ...on('#8AB4F8'), a: 0.9 };
		const found = legible(veil, white, 4.5)!;

		expect(found.a).toBe(0.9);
		expect(measured(found, white)).toBeGreaterThanOrEqual(4.5);

		// At a fifth of its opacity even black is not enough on white.
		const faint = { ...on('#8AB4F8'), a: 0.2 };

		expect(reachable(faint, white, 4.5)).toBe(false);
		expect(legible(faint, white, 4.5)).toBeNull();
	});
});
