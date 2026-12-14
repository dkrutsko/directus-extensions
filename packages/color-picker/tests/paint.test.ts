import { describe, expect, test } from 'vitest';
import { bytes } from '../src/color';
import { paintPlane, paintSlider, SIZE } from '../src/paint';
import { colorAt, MODES, sliderColorAt } from '../src/picker';

const pixel = (pixels: Uint8ClampedArray, width: number, column: number, row: number) => {
	const at = (row * width + column) * 4;
	return [pixels[at], pixels[at + 1], pixels[at + 2], pixels[at + 3]];
};

describe('paintPlane', () => {
	test('paints saturation across and brightness upwards for a hue', () => {
		const size = 5;
		const pixels = new Uint8ClampedArray(size * size * 4);
		paintPlane(pixels, size, 'hue', 0);

		expect(pixel(pixels, size, 0, 0)).toEqual([255, 255, 255, 255]);
		expect(pixel(pixels, size, 4, 0)).toEqual([255, 0, 0, 255]);
		expect(pixel(pixels, size, 0, 4)).toEqual([0, 0, 0, 255]);
		expect(pixel(pixels, size, 4, 4)).toEqual([0, 0, 0, 255]);
		expect(pixel(pixels, size, 2, 2)).toEqual([128, 64, 64, 255]);
	});

	test('paints blue across and green upwards for a red', () => {
		const size = 3;
		const pixels = new Uint8ClampedArray(size * size * 4);
		paintPlane(pixels, size, 'red', 1);

		expect(pixel(pixels, size, 0, 0)).toEqual([255, 255, 0, 255]);
		expect(pixel(pixels, size, 2, 0)).toEqual([255, 255, 255, 255]);
		expect(pixel(pixels, size, 0, 2)).toEqual([255, 0, 0, 255]);
		expect(pixel(pixels, size, 2, 2)).toEqual([255, 0, 255, 255]);
	});

	test('paints at every pixel the colour which a click there picks, in every mode', () => {
		const size = 9;
		const pixels = new Uint8ClampedArray(size * size * 4);

		for (const mode of MODES) {
			paintPlane(pixels, size, mode, 0.4);

			for (let row = 0; row < size; row++) {
				for (let column = 0; column < size; column++) {
					const { r, g, b } = bytes(colorAt(mode, column / (size - 1), 1 - row / (size - 1), 0.4));
					expect(pixel(pixels, size, column, row), `${mode} ${column} ${row}`).toEqual([r, g, b, 255]);
				}
			}
		}
	});

	test('fills a canvas of the size the component uses, and leaves no pixel clear', () => {
		const pixels = new Uint8ClampedArray(SIZE * SIZE * 4);
		paintPlane(pixels, SIZE, 'saturation', 1);

		for (let at = 3; at < pixels.length; at += 4) if (pixels[at] !== 255) throw new Error(`pixel ${at >> 2} is not solid`);
		expect(pixel(pixels, SIZE, 0, 0)).toEqual([255, 0, 0, 255]);
		expect(pixel(pixels, SIZE, SIZE - 1, SIZE - 1)).toEqual([0, 0, 0, 255]);
	});
});

describe('paintSlider', () => {
	test('paints the rainbow from red at the top to red at the bottom for hue', () => {
		const length = 7;
		const pixels = new Uint8ClampedArray(length * 4);
		paintSlider(pixels, length, 'hue', 0.2, 0.2);

		expect(pixel(pixels, 1, 0, 0)).toEqual([255, 0, 0, 255]);
		expect(pixel(pixels, 1, 0, 1)).toEqual([255, 0, 255, 255]);
		expect(pixel(pixels, 1, 0, 2)).toEqual([0, 0, 255, 255]);
		expect(pixel(pixels, 1, 0, 3)).toEqual([0, 255, 255, 255]);
		expect(pixel(pixels, 1, 0, 4)).toEqual([0, 255, 0, 255]);
		expect(pixel(pixels, 1, 0, 5)).toEqual([255, 255, 0, 255]);
		expect(pixel(pixels, 1, 0, 6)).toEqual([255, 0, 0, 255]);
	});

	test('paints the component from full at the top to none at the bottom', () => {
		const length = 3;
		const pixels = new Uint8ClampedArray(length * 4);

		paintSlider(pixels, length, 'blue', 1, 0);
		expect(pixel(pixels, 1, 0, 0)).toEqual([255, 0, 255, 255]);
		expect(pixel(pixels, 1, 0, 1)).toEqual([255, 0, 128, 255]);
		expect(pixel(pixels, 1, 0, 2)).toEqual([255, 0, 0, 255]);

		paintSlider(pixels, length, 'brightness', 0, 1);
		expect(pixel(pixels, 1, 0, 0)).toEqual([255, 0, 0, 255]);
		expect(pixel(pixels, 1, 0, 2)).toEqual([0, 0, 0, 255]);
	});

	test('paints what sliderColorAt says, in every mode', () => {
		const length = 11;
		const pixels = new Uint8ClampedArray(length * 4);

		for (const mode of MODES) {
			paintSlider(pixels, length, mode, 0.3, 0.6);

			for (let row = 0; row < length; row++) {
				const { r, g, b } = bytes(sliderColorAt(mode, 0.3, 0.6, 1 - row / (length - 1)));
				expect(pixel(pixels, 1, 0, row), `${mode} ${row}`).toEqual([r, g, b, 255]);
			}
		}
	});
});
