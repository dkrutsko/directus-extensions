// The button which copies the colour, and its menu of other forms to copy. A click copies the first form. Held
// down, or with the other button of the mouse or the Down key, the button opens the menu; a pointer which is still
// held when the menu opens may go on to a row and let go there, which copies that row, and let go on the button
// the menu stays to be clicked. The picker draws the button and the menu (picker.vue) and binds them to what this
// gives it.
import { nextTick, onBeforeUnmount, ref, watch, type ComponentPublicInstance, type Ref } from 'vue';

/** A form the colour can be copied in: its name, and the colour written in it. */
export interface Format {
	name: string;
	text: string;
}

/** What `useCopyMenu` hands the picker: the state of the button and the menu, and what they are bound to. */
export interface CopyMenu {
	/** A colour was copied a moment ago. */
	copied: Ref<boolean>;
	/** The menu is open: bound to the menu, which sets it. */
	menu: Ref<boolean>;
	/** How far the menu is moved along the button, in pixels. */
	menuShift: Ref<number>;
	/** The row of the menu under a pointer which is still held, or -1. */
	hot: Ref<number>;
	/** Function refs for the menu and for the list in it. */
	keepMenu: (instance: unknown) => void;
	keepList: (instance: unknown) => void;
	copy: (value: string) => Promise<void>;
	onCopyClick: () => void;
	onCopyDown: (event: PointerEvent) => void;
	endHold: () => void;
	openFormats: (event: Event, focus: boolean) => Promise<void>;
	onCopyKey: (event: KeyboardEvent) => void;
	onFormatKey: (event: KeyboardEvent) => void;
}

/** What the button and the menu need, for the forms of the colour as it is now. Call it while a component is set up. */
export function useCopyMenu(formats: Readonly<Ref<Format[]>>): CopyMenu {
	const copied = ref(false);
	let copiedTimer: ReturnType<typeof setTimeout> | undefined;

	async function copy(value: string) {
		try {
			await navigator.clipboard.writeText(value);
		} catch {
			// The browser refused, as it does on a page without https: there is nothing to say "copied" about.
			return;
		}

		copied.value = true;
		clearTimeout(copiedTimer);
		copiedTimer = setTimeout(() => (copied.value = false), 1500);
	}

	// The menu with the other forms. The button is held down for it, as a tool with more tools behind it is; the other
	// button of the mouse and the Down key open it too, since a button which is held is found by nobody who was not
	// told, and the keyboard cannot hold one.
	const HOLD = 500;

	// The menu opens and closes by its own calls (app/src/components/v-menu.vue:133 in Directus 11.17.4), which also
	// keep the Tab key in it and give the focus back; `menu` only follows what it says. They are what the app
	// exposes today and no promise: a menu without them does not open, and nothing fails.
	//
	// The button is drawn inside a loop, where a template ref would be a list, so the two are kept by functions,
	// which the template hands to `ref`.
	interface Menu {
		activate?: () => void;
		deactivate?: () => void;
	}

	const menu = ref(false);
	/** How far the menu is moved along the button, so that it ends where the hex box ends and stays over the card. */
	const menuShift = ref(0);
	let formatMenu: Menu | null = null;
	let formatList: ComponentPublicInstance | null = null;

	const keepMenu = (instance: unknown) => void (formatMenu = instance as Menu | null);
	const keepList = (instance: unknown) => void (formatList = instance as ComponentPublicInstance | null);
	let holdTimer: ReturnType<typeof setTimeout> | undefined;
	/** The press which is going on has opened the menu: the click it ends in copies nothing. */
	let held = false;

	const formatRows = () => [...((formatList?.$el as HTMLElement | undefined)?.querySelectorAll<HTMLElement>('button') ?? [])];

	function showFormats(button: HTMLElement) {
		clearTimeout(holdTimer);

		// The app turns a menu round in a language which is written from right to left; there it starts at the button.
		const row = button.closest<HTMLElement>('.cp-row');
		const turned = getComputedStyle(document.documentElement).direction === 'rtl';

		menuShift.value = row && !turned ? row.offsetWidth - button.offsetWidth : 0;
		formatMenu?.activate?.();
	}

	function onCopyDown(event: PointerEvent) {
		if (event.button !== 0) return;

		const button = event.currentTarget as HTMLElement;

		held = false;
		clearTimeout(holdTimer);
		holdTimer = setTimeout(() => {
			held = true;
			showFormats(button);
			follow(true);
		}, HOLD);
	}

	// The press which opened the menu goes on: the row under the pointer is marked, and the one it lets go on is
	// copied. The button was pressed, so no row hears of the pointer by itself: the page is listened to, and the row
	// is the one at the place of the pointer, which is right for a finger too, whose events stay with the button.
	// Let go on the button, the menu stays open for a click; let go anywhere else, the app closes it, as it does on
	// any click outside a menu.
	const hot = ref(-1);

	function rowAt(event: PointerEvent): number {
		const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-format]');
		return row ? formatRows().indexOf(row) : -1;
	}

	function onHeldMove(event: PointerEvent) {
		hot.value = rowAt(event);
	}

	function onHeldUp(event: PointerEvent) {
		const format = formats.value[rowAt(event)];
		follow(false);
		if (!format) return;

		void copy(format.text);
		formatMenu?.deactivate?.();
	}

	function onHeldCancel() {
		follow(false);
	}

	function follow(on: boolean) {
		const listen = on ? document.addEventListener : document.removeEventListener;

		listen.call(document, 'pointermove', onHeldMove as EventListener, true);
		listen.call(document, 'pointerup', onHeldUp as EventListener, true);
		listen.call(document, 'pointercancel', onHeldCancel, true);
		if (!on) hot.value = -1;
	}

	function endHold() {
		clearTimeout(holdTimer);
	}

	function onCopyClick() {
		endHold();

		if (held) held = false;
		else if (menu.value) formatMenu?.deactivate?.();
		else void copy(formats.value[0]!.text);
	}

	async function openFormats(event: Event, focus: boolean) {
		showFormats(event.currentTarget as HTMLElement);
		if (!focus) return;

		// The app draws the menu after the next turn, and takes the focus into it after one more.
		await nextTick();
		await nextTick();
		formatRows()[0]?.focus({ preventScroll: true });
	}

	function onCopyKey(event: KeyboardEvent) {
		if (event.key !== 'ArrowDown' || event.ctrlKey || event.metaKey) return;

		event.preventDefault();
		event.stopPropagation();
		void openFormats(event, true);
	}

	/** The arrow keys, Home and End move among the rows of the menu, as in any menu. */
	function onFormatKey(event: KeyboardEvent) {
		const rows = formatRows();
		const at = rows.indexOf(document.activeElement as HTMLElement);
		const last = rows.length - 1;
		const to = { ArrowDown: at < last ? at + 1 : 0, ArrowUp: at > 0 ? at - 1 : last, Home: 0, End: last }[event.key];
		if (to === undefined || event.altKey || event.ctrlKey || event.metaKey) return;

		event.preventDefault();
		event.stopPropagation();
		rows[to]?.focus({ preventScroll: true });
	}

	// A press which opened the menu and ended somewhere else has no click to end in.
	watch(menu, (open) => {
		if (open) return;

		held = false;
		follow(false);
	});

	onBeforeUnmount(() => {
		clearTimeout(copiedTimer);
		clearTimeout(holdTimer);
		follow(false);
	});

	return { copied, menu, menuShift, hot, keepMenu, keepList, copy, onCopyClick, onCopyDown, endHold, openFormats, onCopyKey, onFormatKey };
}
