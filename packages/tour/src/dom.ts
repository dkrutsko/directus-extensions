// What the tour reads from the page: where a step's target is, what clips
// and what scrolls it, what can take the focus, and where the tour's own
// layer has to live. The only thing it changes on the page is how far a part
// of it is scrolled. It needs a browser, so it is covered by the browser
// tests, not by the unit tests.
import { intersect, scrollFor, together } from './placement';
import type { Point, Rect, Size } from './placement';
import type { SeenStore, Target } from './tour';

export const rectOf = (element: Element): Rect => {
	const { x, y, width, height } = element.getBoundingClientRect();
	return { x, y, width, height };
};

/** A target counts only while it is in the page and takes up room there. */
export function isThere(element: Element | null): element is HTMLElement {
	if (!(element instanceof HTMLElement) || !element.isConnected) return false;
	const { width, height } = element.getBoundingClientRect();
	return width > 0 && height > 0;
}

/**
 * The wrapper of a field in the form which holds `origin`.
 *
 * The form marks the wrapper of every field with its key and its collection
 * (app/src/components/v-form/components/form-field.vue:200-204 in Directus
 * 11.17.4), and its own root with the class `v-form`
 * (app/src/components/v-form/v-form.vue:451). A group draws its fields with
 * a form of its own inside the form it is in, so the search starts at the
 * innermost form around `origin` and goes outwards to the outermost. It
 * never leaves that form: a drawer is drawn in another part of the document
 * (app/src/components/v-dialog.vue:113), so the fields of a related item in
 * a drawer and the fields of the page are never mixed up, whatever their
 * keys. The collection tells a field from one of the same key in a form of
 * another collection which is drawn inside this one, such as a translation;
 * a form which belongs to no collection has none to compare.
 */
export function findField(origin: Element, collection: string | undefined, key: string): HTMLElement | null {
	for (let form = origin.closest('.v-form'); form; form = form.parentElement?.closest('.v-form') ?? null) {
		for (const wrapper of form.querySelectorAll('[data-field]')) {
			if (wrapper.getAttribute('data-field') !== key) continue;
			if (collection !== undefined && wrapper.getAttribute('data-collection') !== collection) continue;
			if (isThere(wrapper)) return wrapper;
		}
	}

	return null;
}

/** The first element of the document which a selector matches and which is there. A selector which is no CSS matches nothing. */
export function findSelector(selector: string): HTMLElement | null {
	try {
		for (const element of document.querySelectorAll(selector)) if (isThere(element)) return element;
	} catch {
		// Not a selector: the same as one which matches nothing.
	}

	return null;
}

/**
 * What a step highlights: the `elements`, and for a step which names
 * several fields what the shape of their cut-out depends on. `others` are
 * the fields around them which are not highlighted, and `there` is how many
 * of the fields the step names are on the page, highlighted or not.
 */
export type Found = { elements: HTMLElement[]; others: HTMLElement[]; there: number };

/**
 * The fields a step names, as far as they are highlighted together: those
 * which are on the page and next to each other (see `together`).
 *
 * What counts as a field in between is every field of the outermost form
 * around `origin`, of whatever collection: what a group, a translation or a
 * list draws inside that form is a field of the page like any other. A
 * field which holds one of the named ones, such as its group, is not in
 * between, and neither is one which a named one holds.
 */
export function findFields(origin: Element, collection: string | undefined, keys: readonly string[]): Found | null {
	const named = [...new Set(keys.map((key) => findField(origin, collection, key)).filter((field) => field !== null))];

	if (named.length === 0) return null;
	if (named.length === 1) return { elements: named, others: [], there: 1 };

	let form = origin.closest('.v-form');
	for (let outer = form; outer; outer = outer.parentElement?.closest('.v-form') ?? null) form = outer;

	const around = [...(form?.querySelectorAll<HTMLElement>('[data-field]') ?? [])].filter(
		(field) => isThere(field) && !named.some((one) => one.contains(field) || field.contains(one)),
	);

	const elements = together(named.map(rectOf), around.map(rectOf)).map((at) => named[at]!);

	return { elements, others: [...around, ...named.filter((field) => !elements.includes(field))], there: named.length };
}

export function findTarget(origin: Element, collection: string | undefined, target: Target): Found | null {
	if (target === null) return null;
	if (target.kind === 'fields') return findFields(origin, collection, target.keys);

	const element = findSelector(target.selector);
	return element && { elements: [element], others: [], there: 1 };
}

const scrolls = (overflow: string) => overflow === 'auto' || overflow === 'scroll';

/**
 * What lies around the elements of a target. `clippers` are the ancestors
 * which cut them off where they leave them, those which scroll or hide what
 * overflows, the innermost first. `root` is what scrolls the document, when
 * that moves the target too: the walk ends at an ancestor which is fixed to
 * the window, since nothing above it scrolls it away.
 */
export type Frame = { clippers: Element[]; root: Element | null };

export function frameOf(elements: readonly Element[]): Frame {
	const clippers: Element[] = [];

	let current: Element | null = elements[0] ?? null;
	while (current && !elements.every((element) => current!.contains(element))) current = current.parentElement;

	for (; current && current !== document.body; current = current.parentElement) {
		const style = getComputedStyle(current);
		const clips = style.overflowX !== 'visible' || style.overflowY !== 'visible';

		if (!elements.includes(current) && clips) clippers.push(current);
		if (style.position === 'fixed') return { clippers, root: null };
	}

	return { clippers, root: document.scrollingElement };
}

/** The parts of a frame which a user can scroll, the innermost first, each with the part of the window it shows its content in. */
function scrollersOf(frame: Frame, viewport: Size): { element: Element; view: Rect; x: boolean; y: boolean }[] {
	const whole = { x: 0, y: 0, ...viewport };
	const found: { element: Element; view: Rect; x: boolean; y: boolean }[] = [];

	for (const element of frame.clippers) {
		const style = getComputedStyle(element);
		const box = rectOf(element);
		const inner = { x: box.x + element.clientLeft, y: box.y + element.clientTop, width: element.clientWidth, height: element.clientHeight };
		const view = intersect(inner, whole);
		const x = scrolls(style.overflowX) && element.scrollWidth > element.clientWidth;
		const y = scrolls(style.overflowY) && element.scrollHeight > element.clientHeight;

		if (view && (x || y)) found.push({ element, view, x, y });
	}

	if (frame.root) {
		// The window takes how it scrolls from the root element, or from `body` when the root says nothing.
		const root = getComputedStyle(document.documentElement);
		const body = getComputedStyle(document.body);
		const free = (overflow: string) => overflow !== 'hidden' && overflow !== 'clip';

		const x = free(root.overflowX === 'visible' ? body.overflowX : root.overflowX);
		const y = free(root.overflowY === 'visible' ? body.overflowY : root.overflowY);

		if (x || y) found.push({ element: frame.root, view: whole, x, y });
	}

	return found;
}

/** A part of the page which scrolls, from where it is to where it shows the target. */
export type Move = { element: Element; from: Point; to: Point };

/**
 * What has to scroll, and how far, so that a target shows: each part of the
 * page around it which a user could scroll too, from the innermost
 * outwards, as far as `scrollFor` asks and the part can go. A part which
 * only hides what overflows it is left alone, since nobody could scroll it
 * back. Nothing is moved here.
 */
export function movesToShow(target: Rect, frame: Frame, viewport: Size): Move[] {
	const moves: Move[] = [];
	let rect = target;

	for (const { element, view, x, y } of scrollersOf(frame, viewport)) {
		const want = scrollFor(rect, view);
		const from = { x: element.scrollLeft, y: element.scrollTop };

		// Right to left a part scrolls from 0 down to a negative number.
		const widest = element.scrollWidth - element.clientWidth;
		const [least, most] = getComputedStyle(element).direction === 'rtl' ? [-widest, 0] : [0, widest];

		const to = {
			x: x ? Math.max(least, Math.min(from.x + want.x, most)) : from.x,
			y: y ? Math.max(0, Math.min(from.y + want.y, element.scrollHeight - element.clientHeight)) : from.y,
		};

		if (to.x === from.x && to.y === from.y) continue;

		moves.push({ element, from, to });
		rect = { ...rect, x: rect.x - (to.x - from.x), y: rect.y - (to.y - from.y) };
	}

	return moves;
}

/** Puts a part of the page a part of the way of its move: 0 is where it was, 1 where it shows the target. */
export function scrollAlong(move: Move, part: number): void {
	move.element.scrollTo({
		left: move.from.x + (move.to.x - move.from.x) * part,
		top: move.from.y + (move.to.y - move.from.y) * part,
		behavior: 'instant',
	});
}

/**
 * Scrolls the page around a target by a distance, as a wheel or a finger
 * over it would: the innermost part which can still go that way takes it.
 */
export function scrollAround(frame: Frame, viewport: Size, by: Point): void {
	for (const { element, x, y } of scrollersOf(frame, viewport)) {
		const before = { x: element.scrollLeft, y: element.scrollTop };

		element.scrollBy({ left: x ? by.x : 0, top: y ? by.y : 0, behavior: 'instant' });
		if (element.scrollLeft !== before.x || element.scrollTop !== before.y) return;
	}
}

const FOCUSABLE = [
	'a[href]',
	'button:not([disabled])',
	'input:not([disabled]):not([type="hidden"])',
	'select:not([disabled])',
	'textarea:not([disabled])',
	'[contenteditable]:not([contenteditable="false"])',
	'[tabindex]',
].join(',');

/** What the Tab key can reach inside an element, the element itself included, in the order of the document. */
export function focusablesIn(root: Element | null): HTMLElement[] {
	if (!root) return [];

	const all = [...(root.matches(FOCUSABLE) ? [root] : []), ...root.querySelectorAll(FOCUSABLE)];

	return all.filter((element): element is HTMLElement => {
		if (!(element instanceof HTMLElement) || element.tabIndex < 0) return false;
		return element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';
	});
}

/**
 * The dialogs and drawers of the app which are open, the topmost last.
 *
 * The app draws each of them into `#dialog-outlet`, as a container of its
 * own (app/src/components/v-dialog.vue:113-125). One which is on its way
 * out (the class of the leave transition,
 * app/src/components/transition/dialog.vue:10-11) no longer holds the focus
 * and does not count; one which is kept in the page while it is closed has
 * no box and does not count either. A dialog opened later is drawn later,
 * and a centred dialog lies above a drawer (z-index 600 against 500,
 * v-dialog.vue:140-166).
 */
export function openDialogs(): HTMLElement[] {
	const open: { dialog: HTMLElement; level: number }[] = [];

	for (const dialog of document.getElementById('dialog-outlet')?.children ?? []) {
		if (!(dialog instanceof HTMLElement) || dialog.classList.contains('dialog-leave-active')) continue;
		if (dialog.getClientRects().length === 0) continue;

		open.push({ dialog, level: Number(getComputedStyle(dialog).zIndex) || 0 });
	}

	// The sort is stable, so dialogs of one level keep the order of the page.
	return open.sort((one, other) => one.level - other.level).map(({ dialog }) => dialog);
}

/**
 * Whether a dialog is still coming in. For that long the app fades its
 * container in from nothing and moves everything in it but its own overlay
 * sideways (transition/dialog.vue:10-55, which is not scoped), so anything
 * put into the container then fades and slides with it.
 */
export const isEntering = (dialog: Element): boolean =>
	dialog.classList.contains('dialog-enter-active') || dialog.classList.contains('dialog-enter-from');

/**
 * Whether a dialog of the app is on its way in or out. One which closes
 * hands the focus back to where it was before it opened, a moment after it
 * began to close, so the focus is not safely given to anything else until
 * the dialog is gone.
 */
export function dialogsInMotion(): boolean {
	for (const dialog of document.getElementById('dialog-outlet')?.children ?? []) {
		if (isEntering(dialog) || dialog.classList.contains('dialog-leave-active')) return true;
	}

	return false;
}

/**
 * Where the tour's layer has to be drawn: in the topmost open dialog or
 * drawer when there is one, else at the end of the document.
 *
 * The app traps the focus inside the dialog which is open
 * (v-dialog.vue:85-106): a click outside it is swallowed and the focus is
 * taken back. A box which is drawn anywhere else can then neither be clicked
 * nor focused, so the layer lives in the open dialog, as its last child,
 * above what the dialog shows. While that dialog is still coming in, the
 * layer stays at the end of the document, where it lies over a drawer and is
 * out of reach of the transition; it moves in when the dialog has arrived.
 */
export function hostOf(dialogs: readonly HTMLElement[]): HTMLElement {
	const top = dialogs.at(-1);
	return top && !isEntering(top) ? top : document.body;
}

/** The radius of the theme in pixels, read from an element whose own radius is set to it. */
export function radiusOf(element: Element): number {
	return Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;
}

/** The browser's local storage, or `null` where it may not be used: asking for it can throw. */
export function localStore(): SeenStore | null {
	try {
		return window.localStorage;
	} catch {
		return null;
	}
}

export const prefersReducedMotion = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
