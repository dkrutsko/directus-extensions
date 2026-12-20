/**
 * The nearest element around `start` which scrolls: the content of the page,
 * or that of a drawer. Without one, the page itself.
 */
export function scrollerOf(start: Element): Element | null {
	for (let parent = start.parentElement; parent; parent = parent.parentElement) {
		const overflow = getComputedStyle(parent).overflowY;
		if ((overflow === 'auto' || overflow === 'scroll') && parent.scrollHeight > parent.clientHeight) return parent;
	}

	return start.ownerDocument.scrollingElement;
}

/**
 * Whether the focus, now on `next`, has left the field `root` for another
 * one, and is not in something which belongs to `root`.
 *
 * A menu or a dialog of the app is drawn elsewhere in the page (`#menu-outlet`
 * and `#dialog-outlet`), and the focus going there has not left: it belongs
 * to whatever opened it. A drawer is such a dialog too
 * (app/src/components/v-drawer.vue:66 and app/src/components/v-dialog.vue:113
 * in Directus 11.17.4), so for a field inside a drawer every other field of
 * that drawer is in the outlet as well. What tells them apart is the dialog:
 * the focus has left when it stays in the dialog `root` is in, and has not
 * when it goes to another dialog, which was opened over the field.
 */
export function leftFor(root: Element, next: Element): boolean {
	if (root.contains(next) || next.closest('#menu-outlet')) return false;

	const outlet = next.closest('#dialog-outlet');
	if (!outlet) return true;

	const dialogOf = (element: Element): Element | null => {
		let node: Element | null = element;
		while (node && node.parentElement !== outlet) node = node.parentElement;
		return node;
	};

	return dialogOf(next) === dialogOf(root);
}
