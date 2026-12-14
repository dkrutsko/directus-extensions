// The arithmetic of a number field which is dragged, typed into and stepped. No Vue, no DOM library and no
// Directus, so the unit tests run this in Node.
import { clamp } from './color';

/** How far the pointer travels before a press counts as a drag instead of a click. */
export const SLACK = 3;

/**
 * How the pointer changes a number. `drag`: the number moves by as much as the pointer moves, from wherever it is
 * pressed. `relative`: the same, with the pointer locked in its place for the drag where the browser allows it, so
 * that the movement has no edge of the screen to run into. `position`: the number is where the pointer is along
 * its field, as on a slider.
 */
export const INPUTS = ['drag', 'relative', 'position'] as const;
export type Input = (typeof INPUTS)[number];

export const DEFAULT_INPUT: Input = 'drag';

export function isInput(value: unknown): value is Input {
	return INPUTS.includes(value as Input);
}

/** How much finer a drag is while Shift is held. */
export const FINE = 0.1;

/**
 * A drag as it goes on: `raw` is the value before it is made whole, after the pointer has moved by `movement`
 * pixels. `sensitivity` is how much one pixel is worth, a tenth of it while `fine` (Shift) is held. It stays
 * within the range, and is kept from one movement to the next as it is, so a slow movement of less than a step
 * at a time still adds up.
 */
export function nudged(raw: number, movement: number, sensitivity: number, min: number, max: number, fine = false): number {
	const from = clamp(raw, min, max);
	if (!Number.isFinite(movement) || !Number.isFinite(from)) return Number.isFinite(from) ? from : min;

	return clamp(from + movement * sensitivity * (fine ? FINE : 1), min, max);
}

/**
 * The value of a drag which started at `start` and has come to `raw`. The part of a step is dropped, so the value
 * waits until the pointer has gone a whole step, in either direction.
 */
export function dragged(start: number, raw: number, min: number, max: number): number {
	return clamp(start + Math.trunc(raw - start), min, max);
}

/** The value at a place along the field, given as the part of its width from the start (0 to 1). */
export function placed(share: number, min: number, max: number): number {
	return Number.isFinite(share) ? Math.round(min + clamp(share, 0, 1) * (max - min)) : min;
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

/** How much of the field the line under the number fills, in percent. */
export function filled(value: number, min: number, max: number): number {
	return max > min ? clamp(((value - min) / (max - min)) * 100, 0, 100) : 0;
}
