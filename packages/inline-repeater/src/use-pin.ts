import { nextTick, onBeforeUnmount, type Ref } from 'vue';
import { inPage, panelId, scrollerOf, toggleId } from './dom';

// A pin lasts while a panel of the field opens or closes: at least until the
// page has drawn the start of that, and never longer than a second.
const PIN_LEAST = 100;
const PIN_MOST = 1000;

export type Pin = {
	/** Keeps the header of the row `key` where it is while the panels of the field move. */
	pin: (key: string) => void;
	/** Whether the row is pinned now. Whoever puts the focus into it then must not scroll to it: the pin does, once the rows have stopped moving. */
	isPinned: (key: string) => boolean;
};

/**
 * Keeping the header of a row where it is in the window.
 *
 * Where one row is open at a time, opening a row closes another. One which
 * closes above takes its height away, and the row which was just opened would
 * slide up from under the pointer, or out of the window. So while the panels
 * move, the nearest scrolling area is scrolled by as much as the header of
 * the opened row has moved, on every frame. At the top of that area there is
 * nothing left to scroll by, and the row moves after all. A turn of the wheel
 * or a finger on the page ends it: the user is scrolling then.
 *
 * `root` is the element of the field. A row is found by the ids its toggle
 * and its panel have (see dom.ts), and a panel which moves by the classes of
 * its transition.
 */
export function usePin(root: Ref<HTMLElement | null>): Pin {
	let pinned: { key: string; release: () => void } | null = null;

	function pin(key: string) {
		pinned?.release();

		const view = root.value?.ownerDocument.defaultView;
		if (!view) return;

		const started = view.performance.now();
		const header = () => inPage(root.value, toggleId(key));

		// Where the header is now. A row which is new has none yet: it is pinned where it first appears.
		let top = header()?.getBoundingClientRect().top ?? null;
		let scroller: Element | null | undefined;
		let frame = 0;
		let over = false;

		const release = () => {
			if (over) return;
			over = true;
			view.cancelAnimationFrame(frame);
			view.removeEventListener('wheel', release);
			view.removeEventListener('touchmove', release);
			if (pinned?.key === key) pinned = null;
		};

		const step = () => {
			if (over) return;

			const now = header()?.getBoundingClientRect().top;

			if (now !== undefined && top === null) {
				top = now;
			} else if (now !== undefined && top !== null && Math.abs(now - top) >= 0.5) {
				if (scroller === undefined) scroller = root.value ? scrollerOf(root.value) : null;
				scroller?.scrollBy({ top: now - top, behavior: 'instant' });
			}

			const age = view.performance.now() - started;
			const moving = root.value?.querySelector('.ir-expand-enter-active, .ir-expand-leave-active');

			if (age < PIN_MOST && (moving || age < PIN_LEAST)) {
				frame = view.requestAnimationFrame(step);
				return;
			}

			release();

			// The focus was put into the form of a new row without scrolling to it (see `isPinned`).
			const active = root.value?.ownerDocument.activeElement;
			if (active instanceof HTMLElement && inPage(root.value, panelId(key))?.contains(active)) active.scrollIntoView({ block: 'nearest' });
		};

		pinned = { key, release };
		view.addEventListener('wheel', release, { passive: true });
		view.addEventListener('touchmove', release, { passive: true });

		// Once as soon as the page is drawn again, before it is painted: rows which change places do so at once.
		nextTick(step);
	}

	onBeforeUnmount(() => pinned?.release());

	return { pin, isPinned: (key) => pinned?.key === key };
}
