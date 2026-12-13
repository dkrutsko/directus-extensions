// What the browser makes of a colour written as CSS. It needs a page, so it is not one of the files the unit tests
// run; what it calls to read the answer is.
import { parseHex, parseRgbFunction, type Rgba } from './color';

/**
 * The colour of a text. A hex colour is read as it is. Anything else is put to the browser as the `color` of an
 * element which is in the page for the length of the call and takes nothing but a colour: the browser knows the
 * names and the functions of CSS, and what a variable of the theme stands for at `host`. `null` for what the
 * browser does not take as a colour, and for a colour it does not answer in red, green and blue.
 */
export function cssColor(value: unknown, host: Element | null): Rgba | null {
	const hex = parseHex(value);
	if (hex) return hex;

	if (typeof value !== 'string' || value.trim() === '' || value.length > 200 || !host) return null;

	const probe = document.createElement('span');
	probe.style.color = value;
	if (probe.style.color === '') return null;

	probe.hidden = true;
	host.appendChild(probe);
	const computed = getComputedStyle(probe).color;
	probe.remove();

	return parseRgbFunction(computed);
}
