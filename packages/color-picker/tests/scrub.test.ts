import { describe, expect, it } from 'vitest';
import { DEFAULT_INPUT, digitsOf, dragged, filled, FINE, INPUTS, isInput, nudged, placed, SLACK, stepped, typed } from '../src/scrub';

/** The value of a drag from `start` which went `pixels` in one movement. */
const after = (start: number, pixels: number, sensitivity: number, max: number) => dragged(start, nudged(start, pixels, sensitivity, 0, max), 0, max);

describe('the input methods', () => {
	it('are three, and a drag is the one of a field which names none', () => {
		expect(INPUTS).toEqual(['drag', 'relative', 'position']);
		expect(DEFAULT_INPUT).toBe('drag');
	});

	it('are told from anything else', () => {
		for (const input of INPUTS) expect(isInput(input)).toBe(true);
		for (const value of ['', 'Drag', 'piece', 'none', null, undefined, 1, {}, ['drag']]) expect(isInput(value)).toBe(false);
	});
});

describe('nudged and dragged', () => {
	it('add what the pixels are worth, in whole steps', () => {
		expect(after(100, 100, 0.3, 255)).toBe(130);
		expect(after(100, -100, 0.3, 255)).toBe(70);
		expect(after(50, 10, 0.1, 100)).toBe(51);
	});

	it('wait for a whole step in either direction', () => {
		expect(after(50, 9, 0.1, 100)).toBe(50);
		expect(after(50, -9, 0.1, 100)).toBe(50);
		expect(after(50, -10, 0.1, 100)).toBe(49);
	});

	it('stop at the ends of the range', () => {
		expect(after(250, 1000, 0.3, 255)).toBe(255);
		expect(after(5, -1000, 0.3, 255)).toBe(0);
	});

	it('add up movements which are less than a step each', () => {
		let raw = 50;
		for (let move = 0; move < 9; move++) raw = nudged(raw, 1, 0.1, 0, 100);
		expect(dragged(50, raw, 0, 100)).toBe(50);

		// The parts are not whole in a computer, so the step is there for certain one movement later.
		for (let move = 0; move < 2; move++) raw = nudged(raw, 1, 0.1, 0, 100);
		expect(dragged(50, raw, 0, 100)).toBe(51);
	});

	it('are a tenth as fast while Shift is held', () => {
		expect(FINE).toBe(0.1);
		expect(nudged(100, 100, 0.3, 0, 255, true)).toBeCloseTo(103);
		expect(dragged(100, nudged(100, 100, 0.3, 0, 255, true), 0, 255)).toBe(103);
	});

	it('come back from an end at once, however far the pointer went past it', () => {
		const past = nudged(250, 1000, 0.3, 0, 255);
		expect(past).toBe(255);
		expect(dragged(250, nudged(past, -10, 0.3, 0, 255), 0, 255)).toBe(252);
	});

	it('leave the value alone for a movement which is no number', () => {
		expect(nudged(40, Number.NaN, 0.3, 0, 255)).toBe(40);
		expect(nudged(40, Number.POSITIVE_INFINITY, 0.3, 0, 255)).toBe(40);
		expect(nudged(Number.NaN, 5, 0.3, 0, 255)).toBe(0);
		expect(nudged(999, 0, 0.3, 0, 255)).toBe(255);
	});

	it('take a few pixels for a click', () => {
		expect(SLACK).toBeGreaterThan(1);
		expect(SLACK).toBeLessThan(10);
	});
});

describe('placed', () => {
	it('is the value at a part of the width of the field', () => {
		expect(placed(0, 0, 255)).toBe(0);
		expect(placed(1, 0, 255)).toBe(255);
		expect(placed(0.5, 0, 100)).toBe(50);
		expect(placed(0.25, 0, 360)).toBe(90);
		expect(placed(0.333, 0, 100)).toBe(33);
	});

	it('stops at the ends, and is the start for what is no number', () => {
		expect(placed(-0.4, 0, 255)).toBe(0);
		expect(placed(1.7, 0, 255)).toBe(255);
		expect(placed(Number.NaN, 0, 255)).toBe(0);
	});
});

describe('stepped', () => {
	it('goes a number of steps and stops at the ends', () => {
		expect(stepped(10, 1, 0, 100)).toBe(11);
		expect(stepped(10, -10, 0, 100)).toBe(0);
		expect(stepped(95, 10, 0, 100)).toBe(100);
		expect(stepped(3, -10, 0, 100)).toBe(0);
	});
});

describe('digitsOf', () => {
	it('keeps digits only, no more than the largest value has', () => {
		expect(digitsOf('12x3', 255)).toBe('123');
		expect(digitsOf('1234', 255)).toBe('123');
		expect(digitsOf('-5', 100)).toBe('5');
		expect(digitsOf('3.7', 100)).toBe('37');
		expect(digitsOf('abc', 100)).toBe('');
		expect(digitsOf('99', 9)).toBe('9');
	});
});

describe('typed', () => {
	it('reads the number and keeps it inside the range', () => {
		expect(typed('128', 0, 255)).toBe(128);
		expect(typed('999', 0, 255)).toBe(255);
		expect(typed('007', 0, 255)).toBe(7);
		expect(typed('36%', 0, 100)).toBe(36);
		expect(typed('216°', 0, 360)).toBe(216);
	});

	it('is null while nothing is typed', () => {
		expect(typed('', 0, 255)).toBeNull();
		expect(typed('abc', 0, 255)).toBeNull();
	});

	it('does not choke on a long run of digits', () => {
		expect(typed('9'.repeat(400), 0, 255)).toBe(255);
	});
});

describe('filled', () => {
	it('is the part of the range in percent', () => {
		expect(filled(0, 0, 255)).toBe(0);
		expect(filled(255, 0, 255)).toBe(100);
		expect(filled(90, 0, 360)).toBe(25);
		expect(filled(500, 0, 255)).toBe(100);
		expect(filled(-1, 0, 255)).toBe(0);
		expect(filled(1, 5, 5)).toBe(0);
	});
});
