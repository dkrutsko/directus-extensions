// Moving a row among the rows beside it by dragging its handle, and keeping the focus on a handle which the arrow keys
// moved. The field does it with its entries and the options with the rows of the Collections tree, and both do it
// here. Pointer events and nothing else: the drag library which the app's own lists use is not registered for
// extensions.

import { nextTick, ref, type Ref, watch, type WatchSource } from 'vue';
import { type Box, landing, roomOf } from '../shared/paging';

/** A drag which is going on. */
export interface Drag {
	/** Which rows the dragged one moves among. The field has one list; in a tree it is the place above them. */
	group: string;
	from: number;
	to: number;
	/** How far the pointer has gone, in pixels. */
	shift: number;
	/** How far the rows it passes move to make room. */
	room: number;
}

export interface Reorder {
	drag: Ref<Drag | null>;
	/**
	 * True for a moment after a drop which moved a row. The rows are then drawn where they landed and have nowhere to
	 * glide from, so whoever draws them turns their transition off while this is set.
	 */
	settling: Ref<boolean>;
	/**
	 * Begins a drag, from the `pointerdown` on a handle. `boxes` are the rows of the group as they lie, from top to
	 * bottom, the one at `from` among them.
	 */
	start(event: PointerEvent, group: string, from: number, boxes: readonly Box[]): void;
	move(event: PointerEvent): void;
	/** Ends the drag. With `drop` the row lands where it is; without, it goes back. */
	end(drop: boolean): void;
	/** The style of the row at a place of a group while a drag goes on: the dragged one follows the pointer, those it passes make room. */
	styleOf(group: string, at: number): Record<string, string | number> | undefined;
	/** Whether the row at a place of a group is the one which is dragged. */
	lifted(group: string, at: number): boolean;
}

/** Call in `setup`. `moved` is told where a row was dropped, when that is another place than it came from. */
export function useReorder(moved: (group: string, from: number, to: number) => void): Reorder {
	const drag = ref<Drag | null>(null);
	const settling = ref(false);

	let boxes: readonly Box[] = [];
	let startedAt = 0;

	return {
		drag,
		settling,

		start(event, group, from, rows) {
			if (event.button !== 0 || !rows[from]) return;

			event.preventDefault();
			(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);

			boxes = rows;
			startedAt = event.clientY;
			drag.value = { group, from, to: from, shift: 0, room: roomOf(rows, from) };
		},

		move(event) {
			const current = drag.value;
			if (current === null) return;

			const shift = event.clientY - startedAt;
			drag.value = { ...current, shift, to: landing(boxes, current.from, shift) };
		},

		end(drop) {
			const current = drag.value;
			drag.value = null;

			if (!drop || current === null || current.to === current.from) return;

			settling.value = true;
			moved(current.group, current.from, current.to);
			// Two frames: the rows have to be drawn once without their transition before they get it back.
			requestAnimationFrame(() => requestAnimationFrame(() => (settling.value = false)));
		},

		styleOf(group, at) {
			const current = drag.value;
			if (current === null || current.group !== group) return undefined;

			if (at === current.from) return { transform: `translateY(${current.shift}px)`, zIndex: 2, transition: 'none' };
			if (at > current.from && at <= current.to) return { transform: `translateY(${-current.room}px)` };
			if (at < current.from && at >= current.to) return { transform: `translateY(${current.room}px)` };
			return undefined;
		},

		lifted: (group, at) => drag.value !== null && drag.value.group === group && drag.value.from === at,
	};
}

/**
 * Hands the focus back to the handle of a row which the arrow keys just moved, once the rows are drawn again: the next
 * press of a key then moves the same row on. `drawn` is what changes when they are drawn again, and `find` gives the
 * handle at a place. Call in `setup`; call what it returns with the place the row went to, before the move is made.
 */
export function useRefocus<Where>(drawn: WatchSource, find: (where: Where) => HTMLElement | null | undefined): (where: Where) => void {
	let moved: { where: Where } | null = null;

	watch(
		drawn,
		async () => {
			if (moved === null) return;

			const { where } = moved;
			moved = null;

			await nextTick();
			find(where)?.focus();
		},
		{ flush: 'post' },
	);

	return (where) => {
		moved = { where };
	};
}
