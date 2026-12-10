import { describe, expect, it } from 'vitest';
import { isApple, opens, shortcut, type Pressed } from '../src/core/keys';

const press = (keys: Partial<Pressed>): Pressed => ({ key: 'k', code: 'KeyK', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...keys });

describe('isApple', () => {
	it.each([
		['MacIntel', true],
		['macOS', true],
		['iPhone', true],
		['iPad', true],
		['Win32', false],
		['Linux x86_64', false],
		['', false],
	])('%s', (platform, expected) => {
		expect(isApple(platform)).toBe(expected);
	});
});

describe('opens', () => {
	it('is Command+K on an Apple platform, and Control+K is left alone there', () => {
		expect(opens(press({ metaKey: true }), true)).toBe(true);
		expect(opens(press({ ctrlKey: true }), true)).toBe(false);
		expect(opens(press({ metaKey: true, ctrlKey: true }), true)).toBe(false);
	});

	it('is Control+K anywhere else, and the Windows key is left alone there', () => {
		expect(opens(press({ ctrlKey: true }), false)).toBe(true);
		expect(opens(press({ metaKey: true }), false)).toBe(false);
		expect(opens(press({ metaKey: true, ctrlKey: true }), false)).toBe(false);
	});

	it('needs the modifier, and no other one', () => {
		expect(opens(press({}), true)).toBe(false);
		expect(opens(press({}), false)).toBe(false);
		expect(opens(press({ metaKey: true, shiftKey: true }), true)).toBe(false);
		expect(opens(press({ metaKey: true, altKey: true }), true)).toBe(false);
		expect(opens(press({ ctrlKey: true, shiftKey: true }), false)).toBe(false);
		expect(opens(press({ ctrlKey: true, altKey: true }), false)).toBe(false);
	});

	it('takes the letter in either case, and no other letter', () => {
		expect(opens(press({ key: 'K', metaKey: true }), true)).toBe(true);
		expect(opens(press({ key: 'j', code: 'KeyJ', metaKey: true }), true)).toBe(false);
		// A layout which has the letter on another key: the letter decides, not the place.
		expect(opens(press({ key: 'k', code: 'KeyV', ctrlKey: true }), false)).toBe(true);
		expect(opens(press({ key: 'e', code: 'KeyK', ctrlKey: true }), false)).toBe(false);
	});

	it('goes by the place of the key on a layout without Latin letters', () => {
		expect(opens(press({ key: 'л', code: 'KeyK', ctrlKey: true }), false)).toBe(true);
		expect(opens(press({ key: 'κ', code: 'KeyK', metaKey: true }), true)).toBe(true);
		expect(opens(press({ key: 'л', code: 'KeyL', ctrlKey: true }), false)).toBe(false);
		expect(opens(press({ key: 'Process', code: '', ctrlKey: true }), false)).toBe(false);
	});
});

describe('shortcut', () => {
	it('writes the key for the platform', () => {
		expect(shortcut(true)).toBe('⌘K');
		expect(shortcut(false)).toBe('Ctrl+K');
	});
});
