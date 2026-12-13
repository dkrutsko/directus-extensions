// The arithmetic of a number field which is dragged, typed into and stepped. No Vue, no DOM library and no
// Directus, so the unit tests run this in Node.
import { clamp } from './color';

/** How far the pointer travels before a press counts as a drag instead of a click. */
export const SLACK = 3;

/**
 * The value after a drag which started at `start`. `sensitivity` is how much one pixel is worth; the part of a
 * step is dropped, so the value waits until the pointer has gone a whole step, in either direction.
 */
export function dragged(start: number, pixels: number, sensitivity: number, min: number, max: number): number {
	return clamp(start + Math.trunc(pixels * sensitivity), min, max);
}

/** The value one or more steps on. */
export function stepped(value: number, steps: number, min: number, max: number): number {
	return clamp(Math.round(value) + steps, min, max);
}

/** The digits a field may hold while a number is typed: no more of them than its largest value has. */
export function digitsOf(text: string, max: number): string {
	return text.replace(/\D/g, '').slice(0, String(max).length);
}

/** The value of what was typed, kept inside the range, or `null` while nothing is typed. */
export function typed(text: string, min: number, max: number): number | null {
	const digits = text.replace(/\D/g, '');
	return digits === '' ? null : clamp(parseInt(digits.slice(0, 9), 10), min, max);
}

/** How much of the field its bar fills, in percent. */
export function filled(value: number, min: number, max: number): number {
	return max > min ? clamp(((value - min) / (max - min)) * 100, 0, 100) : 0;
}
