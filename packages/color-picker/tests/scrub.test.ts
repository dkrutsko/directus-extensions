import { describe, expect, it } from 'vitest';
import { digitsOf, dragged, filled, SLACK, stepped, typed } from '../src/scrub';

describe('dragged', () => {
	it('adds what the pixels are worth, in whole steps', () => {
		expect(dragged(100, 100, 0.3, 0, 255)).toBe(130);
		expect(dragged(100, -100, 0.3, 0, 255)).toBe(70);
		expect(dragged(50, 10, 0.1, 0, 100)).toBe(51);
	});

	it('waits for a whole step in either direction', () => {
		expect(dragged(50, 9, 0.1, 0, 100)).toBe(50);
		expect(dragged(50, -9, 0.1, 0, 100)).toBe(50);
		expect(dragged(50, -10, 0.1, 0, 100)).toBe(49);
	});

	it('stops at the ends of the range', () => {
		expect(dragged(250, 1000, 0.3, 0, 255)).toBe(255);
		expect(dragged(5, -1000, 0.3, 0, 255)).toBe(0);
	});

	it('takes a few pixels for a click', () => {
		expect(SLACK).toBeGreaterThan(1);
		expect(SLACK).toBeLessThan(10);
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
