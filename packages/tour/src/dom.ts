// What the tour reads from the page: where a step's target is, what clips
// it, what can take the focus, and where the tour's own layer has to live.
// Nothing here changes the page. It needs a browser, so it is covered by the
// browser tests, not by the unit tests.
import type { Rect } from './placement';
import type { Focused, SeenStore, Target } from './tour';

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

export function findTarget(origin: Element, collection: string | undefined, target: Target): HTMLElement | null {
	if (target === null) return null;
	return target.kind === 'field' ? findField(origin, collection, target.key) : findSelector(target.selector);
}

/**
 * The ancestors which cut an element off where it leaves them: those which
 * scroll or hide what overflows. The walk ends at an ancestor which is fixed
 * to the window, since nothing above it scrolls it away.
 */
export function clippersOf(element: Element): Element[] {
	const clippers: Element[] = [];

	for (let current: Element | null = element; current && current !== document.body; current = current.parentElement) {
		const style = getComputedStyle(current);
		const clips = style.overflowX !== 'visible' || style.overflowY !== 'visible';

		if (current !== element && clips) clippers.push(current);
		if (style.position === 'fixed') break;
	}

	return clippers;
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

/** What `usesArrows` wants to know about an element. */
export function describe(element: Element): Focused {
	return {
		tag: element.tagName,
		type: element.getAttribute('type'),
		role: element.getAttribute('role'),
		editable: element instanceof HTMLElement && element.isContentEditable,
	};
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

/**
 * Whether one of the app's menus is open: a dropdown, a date picker, the
 * menu of a field's label. While a tour runs only the target and the box
 * can be reached, so it was opened from one of them, and the keys are the
 * menu's until it closes. A menu is in the page only while it is open
 * (app/src/components/v-menu.vue:478-490).
 */
export const menuIsOpen = (): boolean => document.querySelector('#menu-outlet .v-menu-popper') !== null;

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
