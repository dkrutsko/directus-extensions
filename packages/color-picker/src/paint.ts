// The pixels of the plane and of the slider. They are written into a plain array of bytes (red, green, blue and
// opacity for each pixel, as a canvas takes them), so the unit tests run this in Node.
import { colorAt, sliderColorAt, type Mode } from './picker';

/** The side of the plane and the length of the slider, in pixels of the canvas. The page scales them. */
export const SIZE = 256;

/**
 * Paints the plane of a mode for one place of the slider: `size` rows of `size` pixels. The first row is the top
 * (`y` = 1), the first pixel of a row the left (`x` = 0), and the last ones reach the other end exactly.
 */
export function paintPlane(pixels: Uint8ClampedArray, size: number, mode: Mode, z: number): void {
	const color = { r: 0, g: 0, b: 0 };
	const last = Math.max(size - 1, 1);
	let offset = 0;

	for (let row = 0; row < size; row++) {
		const y = 1 - row / last;

		for (let column = 0; column < size; column++) {
			colorAt(mode, column / last, y, z, color);

			// Rounded as a picked colour is: the array itself would round a half to the even number.
			pixels[offset++] = Math.round(color.r);
			pixels[offset++] = Math.round(color.g);
			pixels[offset++] = Math.round(color.b);
			pixels[offset++] = 255;
		}
	}
}

/** Paints the slider of a mode for one place of the plane: `length` pixels, the first of which is the top (`z` = 1). */
export function paintSlider(pixels: Uint8ClampedArray, length: number, mode: Mode, x: number, y: number): void {
	const color = { r: 0, g: 0, b: 0 };
	const last = Math.max(length - 1, 1);
	let offset = 0;

	for (let row = 0; row < length; row++) {
		sliderColorAt(mode, x, y, 1 - row / last, color);

		pixels[offset++] = Math.round(color.r);
		pixels[offset++] = Math.round(color.g);
		pixels[offset++] = Math.round(color.b);
		pixels[offset++] = 255;
	}
}
