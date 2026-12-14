import { describe, expect, it } from 'vitest';
import { bytes, contrast, over, parseHex, type Rgb } from '../src/color';
import {
	BLACK,
	bytesOf,
	colorAt,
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
	sliderColorAt,
	nextSwatch,
	withNumber,
	type Picked,
} from '../src/picker';

const BLUE: Picked = { h: 216, s: 0.5, v: 0.8, a: 1 };

const close = (value: number, to: number) => expect(value).toBeCloseTo(to, 9);

describe('pick', () => {
	it('reads a colour into hue, saturation and brightness', () => {
		expect(pick({ r: 255, g: 0, b: 0 }, 1)).toEqual({ h: 0, s: 1, v: 1, a: 1 });
		expect(pick({ r: 0, g: 0, b: 255 }, 0.5)).toEqual({ h: 240, s: 1, v: 1, a: 0.5 });
	});

	it('keeps the hue of the colour before for a grey', () => {
		const grey = pick({ r: 128, g: 128, b: 128 }, 1, BLUE);
		expect(grey.h).toBe(216);
		expect(grey.s).toBe(0);
		expect(bytesOf(grey)).toEqual({ r: 128, g: 128, b: 128 });
	});

	it('keeps the hue and the saturation of the colour before for black', () => {
		const black = pick({ r: 0, g: 0, b: 0 }, 1, BLUE);
		expect(black).toEqual({ h: 216, s: 0.5, v: 0, a: 1 });
	});

	it('keeps all of the colour before when the colour is the one it shows', () => {
		const fine: Picked = { h: 216.4, s: 0.503, v: 0.801, a: 1 };
		expect(pick(bytesOf(fine), 0.25, fine)).toEqual({ ...fine, a: 0.25 });
	});

	it('moves for a colour between two whole ones, even where both round to the same', () => {
		const before = pick({ r: 100, g: 50, b: 20 }, 1);
		const after = pick({ r: 100.4, g: 50, b: 20 }, 1, before);
		expect(after.v).toBeGreaterThan(before.v);
	});

	it('keeps the top of the hue slider where red is at both ends', () => {
		const top: Picked = { h: 360, s: 1, v: 1, a: 1 };
		expect(pick({ r: 200, g: 0, b: 0 }, 1, top).h).toBe(360);
		expect(pick({ r: 200, g: 0, b: 0 }, 1, BLUE).h).toBe(0);
	});

	it('keeps colour and opacity inside their ranges', () => {
		expect(bytesOf(pick({ r: 400, g: -5, b: 0 }, 3))).toEqual({ r: 255, g: 0, b: 0 });
		expect(pick({ r: 1, g: 2, b: 3 }, 3).a).toBe(1);
		expect(pick({ r: 1, g: 2, b: 3 }, -1).a).toBe(0);
	});
});

describe('positionOf and moved', () => {
	it('puts each component where its mode shows it', () => {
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

	it('moves to a place and is found there again, in every mode', () => {
		const to = { x: 0.3, y: 0.7, z: 0.45 };

		for (const mode of MODES) {
			const position = positionOf(moved(BLUE, mode, to), mode);
			close(position.x, to.x);
			close(position.y, to.y);
			close(position.z, to.z);
		}
	});

	it('picks the colour which is painted at the place', () => {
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

	it('stays inside the plane and the slider', () => {
		expect(moved(BLUE, 'hue', { x: -1, y: 2, z: 5 })).toEqual({ h: 360, s: 0, v: 1, a: 1 });
		expect(bytesOf(moved(BLUE, 'blue', { x: 2, y: -1, z: 0.5 }))).toEqual({ r: 255, g: 0, b: 128 });
	});

	it('keeps the opacity', () => {
		for (const mode of MODES) expect(moved({ ...BLUE, a: 0.3 }, mode, { x: 0.1, y: 0.2, z: 0.3 }).a).toBe(0.3);
	});

	it('keeps the cursor of the hue plane where it is along the bottom, where every colour is black', () => {
		const black = moved(BLUE, 'hue', { x: 0.7, y: 0, z: 0.6 });
		expect(bytesOf(black)).toEqual({ r: 0, g: 0, b: 0 });
		expect(positionOf(black, 'hue')).toEqual({ x: 0.7, y: 0, z: 0.6 });
	});

	it('keeps the hue while a drag in a red, green or blue mode passes through grey', () => {
		const start = pick({ r: 200, g: 100, b: 100 }, 1);
		const grey = moved(start, 'red', { x: 100 / 255, y: 100 / 255, z: 100 / 255 });
		expect(bytesOf(grey)).toEqual({ r: 100, g: 100, b: 100 });
		expect(grey.h).toBe(start.h);
	});
});

describe('colorAt', () => {
	it('is the two components of the plane and the one of the slider', () => {
		expect(colorAt('hue', 1, 1, 0)).toEqual({ r: 255, g: 0, b: 0 });
		expect(colorAt('hue', 0, 1, 0.5)).toEqual({ r: 255, g: 255, b: 255 });
		expect(colorAt('saturation', 1 / 3, 1, 1)).toEqual({ r: 0, g: 255, b: 0 });
		expect(colorAt('brightness', 2 / 3, 1, 1)).toEqual({ r: 0, g: 0, b: 255 });
		expect(colorAt('red', 0.2, 0.4, 1)).toEqual({ r: 255, g: 102, b: 51 });
		expect(colorAt('green', 0.2, 0.4, 1)).toEqual({ r: 102, g: 255, b: 51 });
		expect(colorAt('blue', 0.2, 0.4, 1)).toEqual({ r: 51, g: 102, b: 255 });
	});

	it('fills the object it is given', () => {
		const out = { r: 9, g: 9, b: 9 };
		for (const mode of MODES) expect(colorAt(mode, 0.5, 0.5, 0.5, out)).toBe(out);
	});
});

describe('sliderColorAt', () => {
	it('shows the whole rainbow at full strength on the hue slider, whatever the plane says', () => {
		expect(sliderColorAt('hue', 0, 0, 0)).toEqual({ r: 255, g: 0, b: 0 });
		expect(sliderColorAt('hue', 0.1, 0.1, 1 / 3)).toEqual({ r: 0, g: 255, b: 0 });
		expect(sliderColorAt('hue', 0.9, 0.2, 1)).toEqual({ r: 255, g: 0, b: 0 });
	});

	it('never paints the saturation slider darker than a quarter', () => {
		expect(sliderColorAt('saturation', 0, 0, 1)).toEqual({ r: 63.75, g: 0, b: 0 });
		expect(sliderColorAt('saturation', 0, 0.1, 0)).toEqual({ r: 63.75, g: 63.75, b: 63.75 });
		expect(sliderColorAt('saturation', 0, 0.8, 1)).toEqual({ r: 204, g: 0, b: 0 });
	});

	it('paints the colour a click picks in the other modes', () => {
		for (const mode of ['brightness', 'red', 'green', 'blue'] as const) {
			expect(sliderColorAt(mode, 0.3, 0.6, 0.9)).toEqual(colorAt(mode, 0.3, 0.6, 0.9));
		}
	});
});

describe('numbersOf and withNumber', () => {
	it('shows the colour in whole numbers', () => {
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

	it('has a limit for every number', () => {
		expect(Object.keys(LIMITS).sort()).toEqual([...FIELDS].sort());
		expect(LIMITS).toEqual({ red: 255, green: 255, blue: 255, alpha: 100, hue: 360, saturation: 100, brightness: 100 });
	});

	it('sets one number and leaves the ones of its family', () => {
		expect(numbersOf(withNumber(BLUE, 'hue', 90))).toMatchObject({ hue: 90, saturation: 50, brightness: 80 });
		expect(numbersOf(withNumber(BLUE, 'saturation', 10))).toMatchObject({ hue: 216, saturation: 10, brightness: 80 });
		expect(numbersOf(withNumber(BLUE, 'brightness', 100))).toMatchObject({ hue: 216, saturation: 50, brightness: 100 });
		expect(withNumber(BLUE, 'alpha', 40)).toEqual({ ...BLUE, a: 0.4 });

		const before = numbersOf(BLUE);
		expect(numbersOf(withNumber(BLUE, 'red', 7))).toMatchObject({ red: 7, green: before.green, blue: before.blue });
		expect(numbersOf(withNumber(BLUE, 'green', 7))).toMatchObject({ red: before.red, green: 7, blue: before.blue });
		expect(numbersOf(withNumber(BLUE, 'blue', 7))).toMatchObject({ red: before.red, green: before.green, blue: 7 });
	});

	it('changes nothing for the number which already shows', () => {
		const fine: Picked = { h: 216.4, s: 0.503, v: 0.801, a: 0.337 };
		for (const field of FIELDS) expect(withNumber(fine, field, numbersOf(fine)[field])).toBe(fine);
	});

	it('keeps a number inside its range, and rounds it', () => {
		expect(withNumber(BLUE, 'hue', 999).h).toBe(360);
		expect(withNumber(BLUE, 'hue', -5).h).toBe(0);
		expect(withNumber(BLUE, 'saturation', 150).s).toBe(1);
		expect(withNumber(BLUE, 'alpha', 33.4).a).toBe(0.33);
		expect(numbersOf(withNumber(BLUE, 'red', 300)).red).toBe(255);
		expect(withNumber(BLUE, 'red', Number.NaN)).toBe(BLUE);
	});

	it('reaches every value of red, green and blue exactly', () => {
		let picked = BLUE;

		for (let value = 0; value <= 255; value += 5) {
			picked = withNumber(picked, 'red', value);
			picked = withNumber(picked, 'green', 255 - value);
			picked = withNumber(picked, 'blue', (value * 7) % 256);
			expect(bytesOf(picked)).toEqual({ r: value, g: 255 - value, b: (value * 7) % 256 });
		}
	});

	it('keeps the hue while red, green and blue are typed through a grey', () => {
		let picked = pick({ r: 200, g: 100, b: 100 }, 1);
		const hue = picked.h;

		picked = withNumber(picked, 'red', 100);
		expect(picked.h).toBe(hue);
		expect(numbersOf(picked).saturation).toBe(0);
	});
});

describe('hexOf and fromHex', () => {
	it('stores six digits for a field without an opacity, whatever the opacity is', () => {
		expect(hexOf(BLUE, false)).toBe('#668FCC');
		expect(hexOf({ ...BLUE, a: 0.2 }, false)).toBe('#668FCC');
	});

	it('stores eight digits only for a colour which is not solid', () => {
		expect(hexOf({ ...BLUE, a: 1 }, true)).toBe('#668FCC');
		expect(hexOf({ ...BLUE, a: 0.999 }, true)).toBe('#668FCC');
		expect(hexOf({ ...BLUE, a: 0.5 }, true)).toBe('#668FCC80');
		expect(hexOf({ ...BLUE, a: 0 }, true)).toBe('#668FCC00');
	});

	it('reads back what it stored', () => {
		for (const text of ['#1F6FEB', '#000000', '#FFFFFF', '#BC4C0099', '#12345601']) {
			expect(hexOf(fromHex(text, true)!, true)).toBe(text);
		}
	});

	it('drops the opacity of a colour where the field takes none', () => {
		expect(fromHex('#BC4C0099', false)?.a).toBe(1);
		expect(fromHex('#BC4C0099', true)?.a).toBeCloseTo(0.6, 9);
		expect(picking({ r: 1, g: 2, b: 3, a: 0.5 }, false).a).toBe(1);
	});

	it('is null for what is no hex colour', () => {
		expect(fromHex('red', true)).toBeNull();
		expect(fromHex(null, true)).toBeNull();
		expect(fromHex('#12', false)).toBeNull();
	});

	it('keeps what the colour before knows', () => {
		expect(fromHex('#808080', false, BLUE)?.h).toBe(216);
	});
});

describe('hexDigits and isWholeHex', () => {
	it('keeps hex digits only, in capitals, as many as the field holds', () => {
		expect(hexDigits('#1f6feb', false)).toBe('1F6FEB');
		expect(hexDigits('  12 zz 34 ', false)).toBe('1234');
		expect(hexDigits('1234567890', false)).toBe('123456');
		expect(hexDigits('1234567890', true)).toBe('12345678');
		expect(hexDigits('', true)).toBe('');
	});

	it('takes three or six digits, and four or eight with an opacity', () => {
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

describe('the modes', () => {
	it('are six, and nothing else is one', () => {
		expect(MODES).toEqual(['hue', 'saturation', 'brightness', 'red', 'green', 'blue']);
		for (const mode of MODES) expect(isMode(mode)).toBe(true);
		for (const value of ['', 'Hue', 'alpha', 'lightness', null, undefined, 0, {}]) expect(isMode(value)).toBe(false);
	});

	it('start from black, which cannot be changed by accident', () => {
		expect(bytesOf(BLACK)).toEqual({ r: 0, g: 0, b: 0 });
		expect(BLACK.a).toBe(1);
		expect(Object.isFrozen(BLACK)).toBe(true);
		expect(rgbOf(BLACK)).toEqual({ r: 0, g: 0, b: 0 });
	});
});

describe('nextSwatch', () => {
	// Two lines of four and one of two, as the page lays them out.
	const places = [...[0, 28, 56, 84].map((x) => ({ x, y: 0 })), ...[0, 28, 56, 84].map((x) => ({ x, y: 28 })), ...[0, 28].map((x) => ({ x, y: 56 }))];

	it('goes to the neighbour with the arrows to the sides, on past the end of a line', () => {
		expect(nextSwatch(places, 1, 'ArrowRight')).toBe(2);
		expect(nextSwatch(places, 1, 'ArrowLeft')).toBe(0);
		expect(nextSwatch(places, 3, 'ArrowRight')).toBe(4);
		expect(nextSwatch(places, 4, 'ArrowLeft')).toBe(3);
	});

	it('stays at the two ends', () => {
		expect(nextSwatch(places, 0, 'ArrowLeft')).toBe(0);
		expect(nextSwatch(places, 9, 'ArrowRight')).toBe(9);
	});

	it('turns the arrows to the sides around where the text runs from right to left', () => {
		expect(nextSwatch(places, 1, 'ArrowRight', true)).toBe(0);
		expect(nextSwatch(places, 1, 'ArrowLeft', true)).toBe(2);
	});

	it('goes to the swatch above or below, and to the nearest where there is none straight above or below', () => {
		expect(nextSwatch(places, 1, 'ArrowDown')).toBe(5);
		expect(nextSwatch(places, 5, 'ArrowUp')).toBe(1);
		expect(nextSwatch(places, 5, 'ArrowDown')).toBe(9);
		expect(nextSwatch(places, 7, 'ArrowDown')).toBe(9);
		expect(nextSwatch(places, 9, 'ArrowUp')).toBe(5);
	});

	it('stays on the first and the last line', () => {
		expect(nextSwatch(places, 2, 'ArrowUp')).toBe(2);
		expect(nextSwatch(places, 8, 'ArrowDown')).toBe(8);
		expect(nextSwatch([{ x: 0, y: 0 }], 0, 'ArrowDown')).toBe(0);
	});

	it('goes to the first and the last with Home and End', () => {
		expect(nextSwatch(places, 5, 'Home')).toBe(0);
		expect(nextSwatch(places, 5, 'End')).toBe(9);
	});

	it('moves nothing for another key, or from a place which is not there', () => {
		expect(nextSwatch(places, 5, 'Enter')).toBeNull();
		expect(nextSwatch(places, 5, 'a')).toBeNull();
		expect(nextSwatch(places, 12, 'ArrowRight')).toBeNull();
		expect(nextSwatch([], 0, 'Home')).toBeNull();
	});
});

describe('legible', () => {
	const hex = (text: string) => parseHex(text)!;
	const on = (text: string) => picking(hex(text), true);

	/** The contrast as the picker measures it: a colour which is not solid over the other one. */
	const measured = (picked: Picked, other: Rgb) => contrast(bytes(over({ ...bytesOf(picked), a: picked.a }, other)), other);

	it('leaves a colour which is enough as it is', () => {
		expect(legible(on('#000000'), hex('#FFFFFF'), 4.5)).toBeNull();
		expect(legible(on('#767676'), hex('#FFFFFF'), 4.5)).toBeNull();
	});

	it('darkens a colour which is too pale for a pale one, by no more than it takes, and keeps its hue and saturation', () => {
		const pale = on('#8AB4F8');
		const white = hex('#FFFFFF');
		const found = legible(pale, white, 4.5)!;

		expect(measured(found, white)).toBeGreaterThanOrEqual(4.5);
		expect(found.v).toBeLessThan(pale.v);
		expect(found).toMatchObject({ h: pale.h, s: pale.s, a: 1 });

		// One step less far is not enough.
		expect(measured({ ...found, v: found.v + 1 / 256 }, white)).toBeLessThan(4.5);
	});

	it('lightens a colour which is too dark for a dark one: more brightness first, and then less saturation', () => {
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

	it('goes the way which changes the colour less, where both ways get there', () => {
		// A grey which both black and white read on, barely.
		const grey = hex('#757575');

		expect(measured(on('#000000'), grey)).toBeGreaterThanOrEqual(4.5);
		expect(measured(on('#FFFFFF'), grey)).toBeGreaterThanOrEqual(4.5);

		expect(legible(on('#C0C0C0'), grey, 4.5)!.v).toBeGreaterThan(0.9);
		expect(legible(on('#303030'), grey, 4.5)!.v).toBeLessThan(0.1);
	});

	it('gets there for every solid colour, on any colour, and keeps the hue', () => {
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

	it('measures a colour which is not solid over the other one, keeps its opacity, and finds none where none is enough', () => {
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
