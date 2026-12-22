import { computed, onBeforeUnmount, ref, watch, type ComputedRef, type Ref } from 'vue';
import { scrollerOf } from './dom';
import { landing, scrollSpeed, shifts, slot, type Box } from './drag';

/** The row which is being dragged: where it came from, where it would land, and where every row was when the drag started. */
export type Dragged = { key: string; from: number; to: number; boxes: Box[]; gap: number };

export type Drag = {
	drag: Ref<Dragged | null>;
	/** How far each row is pushed aside for the dragged one. */
	pushed: ComputedRef<number[]>;
	/** The box of the place the dragged row would land at. */
	gapBox: ComputedRef<Box | null>;
	/** Starts a drag of the row `key`, from a `pointerdown` on its handle. */
	grab: (key: string, event: PointerEvent) => void;
	/** Ends the drag without a drop: the row goes back. */
	cancel: () => void;
};

/**
 * Dragging a row by its handle to another place in the list.
 *
 * Pointer events cover the mouse, a pen and a finger alike. The handle
 * captures the pointer, so the drag goes on outside the list and the window.
 * The boxes of the rows are measured once, when the drag starts; from then on
 * the dragged row follows the pointer by a transform set on its element, and
 * everything else is arithmetic (drag.ts). Nothing is written until the row
 * is dropped: `drop` is then told the key of the row, the place it was taken
 * from and the place it was dropped at, both as the rows were shown when the
 * drag started.
 *
 * `list` is the element whose children are the rows (`.ir-row`), and `movable`
 * whether rows can be moved at all.
 */
export function useDrag(list: Ref<HTMLElement | null>, movable: Ref<boolean>, drop: (key: string, from: number, to: number) => void): Drag {
	const drag = ref<Dragged | null>(null);

	// What the drag needs and the page does not draw.
	let grip: {
		handle: HTMLElement;
		row: HTMLElement;
		pointer: number;
		y: number;
		offset: number;
		scroller: Element | null;
		frame: number;
	} | null = null;

	const pushed = computed(() => (drag.value ? shifts(drag.value.boxes, drag.value.from, drag.value.to, drag.value.gap) : []));
	const gapBox = computed(() => (drag.value ? slot(drag.value.boxes, drag.value.from, drag.value.to) : null));

	function grab(key: string, event: PointerEvent) {
		if (!movable.value || drag.value || !list.value) return;
		if (event.pointerType === 'mouse' && event.button !== 0) return;

		const handle = event.currentTarget as HTMLElement;
		const dragged = handle.closest<HTMLElement>('.ir-row');
		if (!dragged) return;

		// No text is selected and the focus stays where it is.
		event.preventDefault();

		const origin = list.value.getBoundingClientRect().top;
		const elements = [...list.value.querySelectorAll<HTMLElement>(':scope > .ir-row')];

		const boxes = elements.map((element) => {
			const box = element.getBoundingClientRect();
			return { start: box.top - origin, size: box.height };
		});

		const from = elements.indexOf(dragged);
		if (from === -1) return;

		// A pointer which cannot be captured, because it is gone already, starts no drag.
		try {
			handle.setPointerCapture(event.pointerId);
		} catch {
			return;
		}

		const gap = boxes[1] ? boxes[1].start - (boxes[0]!.start + boxes[0]!.size) : 0;

		grip = {
			handle,
			row: dragged,
			pointer: event.pointerId,
			y: event.clientY,
			offset: event.clientY - origin - boxes[from]!.start,
			scroller: scrollerOf(list.value),
			frame: 0,
		};

		drag.value = { key, from, to: from, boxes, gap };

		handle.addEventListener('pointermove', onMove);
		handle.addEventListener('pointerup', onUp);
		handle.addEventListener('pointercancel', onCancel);
		handle.addEventListener('lostpointercapture', onCancel);
		window.addEventListener('keydown', onKey, true);

		grip.frame = requestAnimationFrame(onFrame);
	}

	/** Puts the dragged row under the pointer, and works out where it would land. */
	function follow() {
		if (!grip || !drag.value || !list.value) return;

		const { boxes, from } = drag.value;
		const box = boxes[from]!;
		const end = boxes[boxes.length - 1]!;
		const pointer = grip.y - list.value.getBoundingClientRect().top;

		// The row stays within the list.
		const start = Math.max(0, Math.min(pointer - grip.offset, end.start + end.size - box.size));
		grip.row.style.transform = `translateY(${start - box.start}px)`;

		const to = landing(Math.max(0, Math.min(pointer, end.start + end.size)), boxes, from);
		if (to !== drag.value.to) drag.value = { ...drag.value, to };
	}

	/** Scrolls while the pointer is near an edge of the scrolling area, on every frame of the drag. */
	function onFrame() {
		if (!grip) return;

		if (grip.scroller) {
			const box = grip.scroller.getBoundingClientRect();
			const speed = scrollSpeed(grip.y, Math.max(0, box.top), Math.min(window.innerHeight, box.bottom));

			if (speed !== 0) {
				grip.scroller.scrollBy(0, speed);
				follow();
			}
		}

		grip.frame = requestAnimationFrame(onFrame);
	}

	function onMove(event: PointerEvent) {
		if (!grip || event.pointerId !== grip.pointer) return;
		grip.y = event.clientY;
		follow();
	}

	function onUp(event: PointerEvent) {
		if (grip && event.pointerId === grip.pointer) end(true);
	}

	function onCancel() {
		end(false);
	}

	// Escape puts the row back. The key is taken before the app sees it, or it
	// would also close the drawer the field may be in.
	function onKey(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		event.preventDefault();
		event.stopPropagation();
		end(false);
	}

	function end(dropped: boolean) {
		const state = drag.value;
		const held = grip;
		if (!state || !held) return;

		drag.value = null;
		grip = null;

		cancelAnimationFrame(held.frame);
		held.handle.removeEventListener('pointermove', onMove);
		held.handle.removeEventListener('pointerup', onUp);
		held.handle.removeEventListener('pointercancel', onCancel);
		held.handle.removeEventListener('lostpointercapture', onCancel);
		window.removeEventListener('keydown', onKey, true);
		if (held.handle.hasPointerCapture(held.pointer)) held.handle.releasePointerCapture(held.pointer);
		held.row.style.transform = '';

		if (dropped && state.to !== state.from) drop(state.key, state.from, state.to);
	}

	// A field which can no longer be changed, by a lock of another user for one, takes the handle out from under
	// the pointer: the browser then says nothing more about it, and the row is put back here.
	watch(movable, (still) => {
		if (!still) end(false);
	});

	onBeforeUnmount(() => end(false));

	return { drag, pushed, gapBox, grab, cancel: () => end(false) };
}
