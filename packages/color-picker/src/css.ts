// What the browser makes of a colour written as CSS. It needs a page, so it is not one of the files the unit tests
// run; what it calls to read the answer is.
import { isWideWord, parseHex, parseRgbFunction, type Rgba } from './color';

/** Two colours for the text around the probe. Any two do: only whether the answer changes with them is asked. */
const AROUND = ['rgb(1, 2, 3)', 'rgb(3, 2, 1)'];

/**
 * The colour of a text. A hex colour is read as it is. Anything else is put to the browser as the `color` of an
 * element which is in the page for the length of the call and takes nothing but a colour: the browser knows the
 * names and the functions of CSS, and what a variable of the theme stands for at `host`. `null` for what the
 * browser does not take as a colour, and for a colour it does not answer in red, green and blue.
 *
 * `null` also for what is no colour of its own: the browser answers `inherit`, `currentcolor` and a variable
 * which is not defined with the colour of the text around the element, which is no colour anybody chose. So the
 * element is asked twice, inside two colours, and an answer which changes with them is none. `initial` is always
 * the same black, and is left out by its name with the other words of its kind.
 */
export function cssColor(value: unknown, host: Element | null): Rgba | null {
	const hex = parseHex(value);
	if (hex) return hex;

	if (typeof value !== 'string' || value.trim() === '' || value.length > 200 || isWideWord(value) || !host) return null;

	const probe = document.createElement('span');
	probe.style.color = value;
	if (probe.style.color === '') return null;

	const around = document.createElement('span');
	around.hidden = true;
	around.appendChild(probe);
	host.appendChild(around);

	const [one, other] = AROUND.map((color) => {
		around.style.color = color;
		return getComputedStyle(probe).color;
	});

	around.remove();

	return one === other ? parseRgbFunction(one) : null;
}
