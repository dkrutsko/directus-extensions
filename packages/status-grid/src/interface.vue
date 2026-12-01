<script setup lang="ts">
import { useStores } from '@directus/extensions-sdk';
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, toRaw, useId, watch } from 'vue';
import StatusCells from './cells.vue';
import LinkDrawer from './drawer.vue';
import { drawer, once, shapesOf, summaryOf, tipOf } from './drawing';
import type { DrawnCell } from './drawing';
import { MAX_CHOICES, neighbour, reach, wheel as wheelOf } from './layout';
import { PAGE_STEPS, assigned, dragged, opens, read, restored, scaled, stepped } from './grid';
import { canEdit, readOptions } from './options';

/**
 * The Status Grid interface.
 *
 * The cells are drawn by `cells.vue`, from what `drawing.ts` works out. This component is everything around them:
 * the brush, the selection wheel, the press of a pointer, the keys, the tooltip and the legend.
 *
 * **States are painted.** One of the states is picked as the brush. A click then gives a cell that state, and so
 * do Enter and Space, and a drag gives it to every cell it passes, the first one included. Without a brush a click
 * changes nothing. The brush belongs to the open form: it is never stored. The option `paint` turns all of this
 * off.
 *
 * **The selection wheel** is where the brush is picked: every choice around a button which puts the brush away.
 * It opens where the pointer is, anywhere on the cells or between them, on a long press, on a right click, and at
 * the focused cell on Alt with the Down key or, without a brush, on Enter and Space. It behaves like the menu a
 * right click opens elsewhere: it waits for a click of its own, and a click anywhere else, Escape, a scroll or
 * leaving the window closes it. The legend shows the brush and picks it too. An open wheel is gone at once with
 * the next press beside it, and a wheel which opens always opens anew, with its animation: a right click or a long
 * press on the cells beside an open wheel does not move that one, it opens another. A status grid with more
 * choices than the wheel shows has no wheel, and its legend alone picks the brush.
 *
 * **With a brush, a right click puts it away** and opens nothing, and so does Escape on a cell. The long press
 * still opens the wheel, to change one brush for another.
 *
 * **Sizes are dragged,** where the option `resize` is on. Without a brush, a press on a cell which moves up or to
 * the right makes the cell larger, and one which moves down or to the left makes it smaller, ten times finer with
 * Shift; the plus and the minus key do it by a step, Page Up and Page Down by ten. The size of a cell is a number
 * in the range of the field, as the Meter of this repository has one, and is set on the steps of that range. With
 * a brush the drag paints, so the two never meet: the brush is put away to resize.
 *
 * **The tooltip** of a cell is drawn here and is not the browser's, which would wait a second. It stands above the
 * cell the pointer is on, or the one the keys have focused, or below it near the top of the window, and says the
 * text of the cell and, where the sizes of the cells say something, its size. It is gone the moment the pointer leaves the cell, and one which appears is
 * always a new element, so its animation plays every time. A drag, a scroll and an open wheel take it away, but a
 * drag which resizes puts the size alone in its place, which follows the drag.
 *
 * **A press which does not move changes nothing to look at:** not the cell, not the pointer, not the tooltip and
 * not the box. So the pointer is not captured when it comes down, which would take the hover from the cell under
 * it. A press is followed on the window instead, and the frame captures the pointer only once the press has
 * become a drag. A press is a click once it ends on the cell it began on, without a long press or a drag in
 * between. With a brush the pointer may stray within its cell and the click still paints, as a hand strays; a link
 * is followed only by a press which held still. The `click` event is left to what has no pointer, such as a screen
 * reader which activates a cell.
 *
 * **A press ends when it can no longer be what it was:** when a move arrives with the button up, since its
 * release was then told to nobody (it happened over a menu of the browser, on a scroll bar, in another window);
 * when the menu of the browser is asked for with a mouse, which on a Mac is Control with a click; and when the
 * field turns read-only under it.
 *
 * **A cell can have a link,** which a click without a brush follows, and Enter and Space on the cell: an item
 * opens in a drawer over the form, view-only, and an address is opened by the browser, in a new tab or by the app
 * its scheme belongs to. With a brush a click paints, as on any cell, and the link waits. A link is followed in a
 * field which cannot be edited too: there it is all a click does.
 *
 * **Escape takes a drag back:** the value is what it was when the press began, as in the Meter of this repository.
 *
 * **The value may change under a drag,** written by a flow, a script or another person. What they wrote stays,
 * and the drag is laid over it again: the cells it has painted, or the size it has given.
 *
 * The form passes `value`, `disabled`, `nonEditable`, `loading` and the field itself (`fieldData`) to every
 * interface, and the field's options as further props
 * (app/src/components/v-form/components/form-field-interface.vue:60-85 in Directus 11.17.4). The options are typed
 * as `unknown`: they arrive as the schema stores them, and `readOptions` makes sense of them. Attributes do not
 * fall through. In a field which cannot be edited (`canEdit`) nothing can be changed, whatever its options say: it
 * has no brush and no wheel, and no drag resizes a cell. A link is still followed there, by a click and by Enter and
 * Space. Only a field which is read-only is drawn on the subdued background: `nonEditable` is what the form sets
 * where it shows a value and does not edit it, as in the comparison of revisions, which is not dimmed.
 *
 * The value is read as it is, without the wrapping the form puts around it to watch it (`held`). So a value which
 * were changed in place, and not replaced, would not be drawn anew. Neither this interface nor the form does that.
 */
defineOptions({ inheritAttrs: false });

const props = defineProps<{
	value?: unknown;
	disabled?: boolean;
	nonEditable?: boolean;
	loading?: boolean;
	fieldData?: { name?: unknown } | null;
	shape?: unknown;
	staggered?: unknown;
	cellSize?: unknown;
	gap?: unknown;
	columns?: unknown;
	states?: unknown;
	cellCount?: unknown;
	paint?: unknown;
	resize?: unknown;
	sensitivity?: unknown;
	prefix?: unknown;
	suffix?: unknown;
	min?: unknown;
	max?: unknown;
	step?: unknown;
	legend?: unknown;
	background?: unknown;
	tooltip?: unknown;
}>();

const emit = defineEmits<{ input: [value: unknown] }>();

/** How long a press is held before it is a long press, in milliseconds. */
const LONG_PRESS = 400;
/** How far a pointer may stray, in pixels, and still be holding still. */
const SLOP = 8;
/** The place of the button in the middle of the wheel, among the places of the choices around it. */
const HUB = -1;
/** How far the tooltip stands from its cell, in pixels: its arrow, and a little air. */
const TIP_GAP = 8;

const uid = useId();
const root = ref<HTMLElement | null>(null);
const surface = ref<HTMLElement | null>(null);
const veil = ref<HTMLElement | null>(null);
const bubble = ref<HTMLElement | null>(null);

const options = computed(() => readOptions(props));

// The value as it is, without the wrapping the form has put around it to watch it: read through that, every one
// of ten thousand cells is a call and a note of who read it, each time the value is read. A value is replaced when
// it changes, by this interface and by the form, so the value itself is all there is to watch.
const held = computed(() => toRaw(props.value));

const reading = computed(() =>
	read(held.value, options.value.presets, options.value.count, {
		background: options.value.background,
		min: options.value.min,
		max: options.value.max,
	}),
);
const grid = computed(() => (reading.value.ok ? reading.value.grid : null));
const failure = computed(() => (reading.value.ok ? null : reading.value.message));

const fieldName = computed(() => (typeof props.fieldData?.name === 'string' && props.fieldData.name !== '' ? props.fieldData.name : 'Status Grid'));

// A field which the form does not let anyone edit is a reading, whatever its options say.
const unlocked = computed(() => canEdit(props));

// The width the cells may take. It is measured once the component is on the page, before the first paint, and the
// cells are drawn only then (`ready`): a status grid which fills the width is never laid out as one column first.
const available = ref(0);
const ready = ref(false);

// Whether the page is read from right to left: the rows of cells then run from the right, and the arrow keys with
// them. The form says which way the text of a field is typed (`direction`), which is not this: the element is
// asked which way its page runs, when it is put on the page and whenever the page is turned.
const rtl = ref(false);
let turned: MutationObserver | null = null;

function readDirection() {
	if (root.value) rtl.value = getComputedStyle(root.value).direction === 'rtl';
}
let observer: ResizeObserver | null = null;

onMounted(() => {
	if (!root.value) return;

	available.value = root.value.clientWidth;
	readDirection();
	ready.value = true;

	// The direction of a page is set by `dir` on the page or on its body.
	turned = new MutationObserver(readDirection);
	turned.observe(document.documentElement, { attributes: true, attributeFilter: ['dir'] });
	turned.observe(document.body, { attributes: true, attributeFilter: ['dir'] });
	observer = new ResizeObserver(() => {
		if (!root.value || root.value.clientWidth === available.value) return;

		// The cells are laid out anew, and a tooltip would stay where its cell was.
		available.value = root.value.clientWidth;
		hideTip();
	});
	observer.observe(root.value);

	// The tooltip stands at a fixed place of the window, so it goes when the page under it moves.
	window.addEventListener('scroll', hideTip, true);
	window.addEventListener('resize', hideTip);
});

// Whether there is a brush to pick: the field can be changed, painting is not turned off, and there are choices.
const picks = computed(() => unlocked.value && options.value.paint && (grid.value?.choices.length ?? 0) > 0);

// Whether the wheel offers them: it shows so many and no more. Beyond that the legend alone picks the brush.
const wheels = computed(() => picks.value && (grid.value?.choices.length ?? 0) <= MAX_CHOICES);

// Whether a drag resizes a cell.
const sizes = computed(() => unlocked.value && options.value.resize && (grid.value?.cells.some((cell) => cell !== null) ?? false));

// Whether anything can be changed by hand.
const editable = computed(() => picks.value || sizes.value);

// useStores() is typed as Record<string, any>. Only the members used below are declared, matching
// app/src/stores/collections.ts:225 and app/src/stores/permissions.ts:68 in Directus 11.17.4.
interface CollectionsStore {
	getCollection(collection: string): object | null;
}

interface PermissionsStore {
	hasPermission(collection: string, action: 'read'): boolean;
}

const { useCollectionsStore, usePermissionsStore } = useStores();
const collectionsStore = useCollectionsStore() as CollectionsStore;
const permissionsStore = usePermissionsStore() as PermissionsStore;

// A link to an item is only offered for a collection which exists and which the user may read.
const readable = (collection: string): boolean => collectionsStore.getCollection(collection) !== null && permissionsStore.hasPermission(collection, 'read');

// Whether a cell has a link which is offered. Such a field takes a click also where nothing can be changed.
const follows = computed(() => {
	const asked = once(readable);

	return grid.value?.cells.some((cell) => cell !== null && cell.link !== null && opens(cell.link, asked)) ?? false;
});

// Whether anything can be done to a cell, by a change or by a link: the cells are then buttons, and one of them is
// in the order of the Tab key.
const live = computed(() => editable.value || follows.value);

// What is drawn: `drawing.ts` works it out, and keeps what has not changed as the object it was.
const shapes = computed(() => shapesOf(options.value.tiling));
const draw = drawer(uid);

// The scheme of the page, which says how the browser reads an address that names a scheme and no host.
const protocol = new URL(document.baseURI).protocol;

const drawing = computed(() => {
	const current = grid.value;
	if (!current || !ready.value) return null;

	const { tiling, columns, resize, prefix, suffix } = options.value;
	return draw(current, { tiling, columns, resize, prefix, suffix, readable, rtl: rtl.value, protocol }, shapes.value, available.value, live.value);
});

// What a screen reader is told about a status grid which is only a reading: how many cells, and how many in each state.
const summary = computed(() => (drawing.value ? summaryOf(fieldName.value, drawing.value) : fieldName.value));

// The box is drawn around cells, not around a notice.
const boxed = computed(() => failure.value === null && (grid.value?.cells.length ?? 0) > 0);

/** A cell a drag resizes: one whose size is not locked, and whose limits leave it room. */
function sizable(cell: DrawnCell): boolean {
	return sizes.value && cell.resizable;
}

// The brush as it was picked, and the brush which counts: a state which is no choice any more, or a field which
// cannot be painted any more, has none.
const picked = ref<string | null>(null);
const brush = computed(() => (picks.value && drawing.value?.choices.some((choice) => choice.name === picked.value) ? picked.value : null));

// The legend lists every state, or, where the option turns it off, only the brush: a brush nobody can see would
// make every click a surprise. Where there are more choices than the wheel shows, the legend is the one place to
// pick the brush, so it is listed whatever the option says.
const key = computed(() => {
	const legend = drawing.value?.legend ?? [];
	return options.value.legend || (picks.value && !wheels.value) ? legend : legend.filter((entry) => entry.name === brush.value);
});

// One cell is in the order of the Tab key, and the arrow keys move from there: the one last used, or the first.
const active = ref(0);
const ring = ref(false);

const tabStop = computed(() => {
	const drawn = drawing.value;
	return drawn?.byIndex.has(active.value) ? active.value : (drawn?.cells[0]?.index ?? -1);
});

const ringed = computed(() => (ring.value ? (drawing.value?.byIndex.get(active.value) ?? null) : null));

function indexOf(target: EventTarget | null): number | null {
	const element = target instanceof Element ? target.closest('[data-index]') : null;
	const index = element ? Number(element.getAttribute('data-index')) : NaN;

	return Number.isInteger(index) ? index : null;
}

/** The cell of this status grid under a point of the window, if any. Under the open wheel there is none. */
function cellAt(x: number, y: number): number | null {
	const element = document.elementFromPoint(x, y);
	return element && root.value?.contains(element) ? indexOf(element) : null;
}

function focusCell(index: number) {
	root.value?.querySelector<SVGElement>(`[data-index="${index}"]`)?.focus({ preventScroll: true });
}

/**
 * Moves the focus of the keys to a cell, and brings the cell into view: in a status grid which is taller than the
 * window, or wider than its frame, the keys would otherwise walk out of sight, the ring and the tooltip with them.
 * The page is moved first and no further than it takes, and at once, so the tooltip which the focus brings up
 * stands where the cell is. The scroll is told a moment later and takes that tooltip away, as every scroll does:
 * it is shown again after that.
 */
function stepTo(index: number) {
	const element = root.value?.querySelector<SVGElement>(`[data-index="${index}"]`);
	if (!element) return;

	const before = element.getBoundingClientRect();
	element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
	const after = element.getBoundingClientRect();

	element.focus({ preventScroll: true });
	if (after.left === before.left && after.top === before.top) return;

	requestAnimationFrame(() => {
		if (!ring.value || active.value !== index || document.activeElement !== element) return;

		hideTip();
		showTip(index);
	});
}

/** Where a cell is in the window: its centre, and how far it reaches up and down from there. */
function placeOf(index: number): { x: number; y: number; up: number; down: number } | null {
	const cell = drawing.value?.byIndex.get(index);
	const box = surface.value?.querySelector('svg')?.getBoundingClientRect();
	if (!cell || !box) return null;

	const { up, down } = reach(options.value.tiling, cell.flipped);
	return { x: box.left + cell.x, y: box.top + cell.y, up, down };
}

// The tooltip: the cell it belongs to and where it stands in the window, above the cell or, where there is no room,
// below it. `id` counts the tooltips which were shown: a new one is a new element, so its animation plays again.
// `nudge` moves one which would leave the window at a side back into it, once it is known how wide it is, and
// `arrow` moves its arrow as far the other way, so it still points at the cell. `sizeOnly`: it says the size of the
// cell and nothing else, as it does while a drag resizes the cell.
const tip = ref<{ id: number; index: number; sizeOnly: boolean; x: number; y: number; below: boolean; nudge: number; arrow: number } | null>(null);
let tips = 0;

// The text is read from the cell as it is now: a cell which is painted or resized under its tooltip changes what
// it says.
const tipText = computed(() => {
	const cell = tip.value ? drawing.value?.byIndex.get(tip.value.index) : undefined;

	return tip.value && cell ? tipOf(cell, tip.value.sizeOnly) : null;
});

function showTip(index: number, sizeOnly = false) {
	if (tip.value?.index === index && tip.value.sizeOnly === sizeOnly) return;

	const cell = options.value.tooltip ? drawing.value?.byIndex.get(index) : undefined;
	const speaks = cell !== undefined && (cell.size !== null || (!sizeOnly && (cell.tip !== null || cell.goes !== null)));
	const place = speaks ? placeOf(index) : null;
	if (!place) {
		tip.value = null;
		return;
	}

	const below = place.y - place.up < 48;
	tip.value = {
		id: ++tips,
		index,
		sizeOnly,
		x: place.x,
		y: below ? place.y + place.down + TIP_GAP : place.y - place.up - TIP_GAP,
		below,
		nudge: 0,
		arrow: 0,
	};

	void nextTick(() => {
		const box = bubble.value?.getBoundingClientRect();
		if (!box || !tip.value) return;

		// Above its cell it must fit the window, which is known once it is known how high it is: a text of several
		// lines over a cell near the top would be cut. It goes below then, where that leaves it more room.
		const under = place.y + place.down + TIP_GAP;

		if (!tip.value.below && tip.value.y - box.height < 8 && window.innerHeight - under > tip.value.y) {
			tip.value.below = true;
			tip.value.y = under;
		}

		const nudge = Math.max(0, 8 - box.left) - Math.max(0, box.right - (window.innerWidth - 8));
		if (nudge === 0) return;

		// The arrow stays on the bubble, clear of its round corners.
		const limit = Math.max(0, box.width / 2 - 10);

		tip.value.nudge = nudge;
		tip.value.arrow = Math.min(limit, Math.max(-limit, -nudge));
	});
}

function hideTip() {
	tip.value = null;
}

// The drawer which a link to an item opens. Which item is open is its state (drawer.vue), not this component's.
const itemDrawer = ref<InstanceType<typeof LinkDrawer> | null>(null);

/** Whether a click on a cell would follow a link: the cell has one which is offered. With a brush a click paints. */
function linked(index: number): boolean {
	return (drawing.value?.byIndex.get(index)?.link ?? null) !== null;
}

/**
 * What a click, Enter or Space does to a cell with a link, without a brush: an item opens in the drawer, and an
 * address is handed to the browser. Every address is opened as a new tab, also one which belongs to an app
 * (`slack://...`, `mailto:...`): the browser hands such a one on and leaves no tab behind, while opened in this
 * window it would ask the page whether it may be left, which a form with unsaved changes answers with a warning.
 * The new tab gets no hold of this one (`noopener`) and is not told where it came from (`noreferrer`).
 */
function follow(index: number) {
	const link = drawing.value?.byIndex.get(index)?.link ?? null;
	if (link === null) return;

	hideTip();

	if (typeof link === 'string') window.open(link, '_blank', 'noopener,noreferrer');
	else itemDrawer.value?.open(link);
}

/** What a click, Enter or Space does to a cell with a brush: it gives the cell the state of the brush. */
function act(index: number) {
	const current = grid.value;
	if (!current || brush.value === null) return;

	const next = assigned(held.value, current, index, brush.value);
	if (next !== null) emit('input', next);
}

// The selection wheel: where its middle is in the window, the place the pointer is over, the place the keys have
// moved to, and the cell the keyboard's focus goes back to.
// `id` counts the wheels which were opened: a new one is a new element, so its animation plays again. `hidden`: a
// press beside the wheel has begun, which takes the wheel away at once while the veil waits for the press to end.
// `pressed`: a press has begun on the wheel since it opened. `beside`: one has begun beside it, with any button.
interface Wheel {
	id: number;
	x: number;
	y: number;
	over: number | null;
	keyed: number | null;
	back: number | null;
	hidden: boolean;
	pressed: boolean;
	beside: boolean;
}

const open = ref<Wheel | null>(null);
let opened = 0;

// The place of the wheel which is lit, and which its label names: the one under the pointer, or else the one the
// keys have moved to. A pointer which leaves the wheel gives the light back to the keys.
const lit = computed(() => open.value?.over ?? open.value?.keyed ?? null);

// Where the choices stand in the wheel, and how far it reaches.
const laid = computed(() => wheelOf(drawing.value?.choices.length ?? 0, options.value.tiling.size, options.value.tiling.shape));

const dial = computed(() => {
	const drawn = drawing.value;
	if (!drawn || !open.value) return null;

	const { size } = options.value.tiling;
	const cross = laid.value.item * 0.17;

	const choices = drawn.choices.map((choice, place) => ({
		...choice,
		x: laid.value.spots[place]?.x ?? 0,
		y: laid.value.spots[place]?.y ?? 0,
		current: choice.name === brush.value,
	}));

	return {
		reach: laid.value.reach,
		scale: laid.value.item / size,
		halo: (laid.value.item + 6) / size,
		hub: laid.value.item / 2,
		cross: `M${-cross} ${-cross}L${cross} ${cross}M${cross} ${-cross}L${-cross} ${cross}`,
		choices,
		current: choices.findIndex((choice) => choice.current),
	};
});

const dialLabel = computed(() => {
	const shown = dial.value;
	if (!shown || !open.value) return '';

	const on = lit.value ?? (shown.current === -1 ? null : shown.current);
	if (on === null) return '';

	return on === HUB ? 'No brush' : (shown.choices[on]?.label ?? '');
});

// A form may be in a drawer or a dialog, which keeps the clicks and the focus of the page to itself for as long as it
// is open: a click on anything outside it is undone before it arrives, and the focus is put back
// (app/src/components/v-dialog.vue:85-106 in Directus 11.17.4). The wheel is outside it, at the end of the page. So
// the drawer is asked to let go while the wheel is open, by what it hands down for just that
// (app/src/composables/use-focus-trap-manager.ts:9), as the app's own editor of formatted text asks it for its
// dialogs (app/src/interfaces/input-rich-text-html/input-rich-text-html.vue:374-407). A form which is in no drawer is
// handed nothing, and asks nobody.
const trap = inject<{ pauseFocusTrap?: () => void; unpauseFocusTrap?: () => void } | null>('focusTrapManager', null);

/** Opens the wheel around a point of the window, moved as far as it takes to stay in the window with its label. */
function openWheel(x: number, y: number, back: number | null) {
	if (!drawing.value || !wheels.value) return;

	const span = laid.value.reach;
	const within = (value: number, low: number, high: number) => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, value)));

	hideTip();
	trap?.pauseFocusTrap?.();

	open.value = {
		id: ++opened,
		x: within(x, span + 8, window.innerWidth - span - 8),
		y: within(y, span + 8, window.innerHeight - span - 40),
		over: null,
		keyed: null,
		back,
		hidden: false,
		pressed: false,
		beside: false,
	};

	window.addEventListener('scroll', shutWheel, true);
	window.addEventListener('resize', shutWheel);
	window.addEventListener('blur', shutWheel);

	// The keys work in the wheel from the start: on the brush, or on the button in the middle.
	void nextTick(() => {
		const first = veil.value?.querySelector<SVGElement>('[aria-checked="true"]') ?? veil.value?.querySelector<SVGElement>(`[data-choice="${HUB}"]`);
		first?.focus({ preventScroll: true });
	});
}

/** Opens the wheel around a cell, for the keys and for what has no pointer. */
function openAt(index: number) {
	const place = placeOf(index);
	if (place) openWheel(place.x, place.y, index);
}

function closeWheel(refocus = true) {
	const was = open.value;
	if (!was) return;

	open.value = null;
	window.removeEventListener('scroll', shutWheel, true);
	window.removeEventListener('resize', shutWheel);
	window.removeEventListener('blur', shutWheel);

	// The drawer the form may be in keeps the focus to itself again. That moves no focus by itself.
	trap?.unpauseFocusTrap?.();

	if (refocus) void nextTick(() => focusCell(was.back ?? tabStop.value));
}

// The wheel stands at a fixed place of the window, so it goes when the page under it moves or the window is left,
// as the menu of a right click does. A press beside it which is still held is over with it: left alone, it would
// open a new wheel a moment later. The focus of the keys goes back to the cells.
function shutWheel() {
	endVeilPress();
	closeWheel();
}

/** A click on a place of the wheel: a choice becomes the brush, the middle puts the brush away. */
function pick(place: number) {
	picked.value = place === HUB ? null : (drawing.value?.choices[place]?.name ?? null);
	closeWheel();
}

/** Whether a point of the window is on the cells or between them. */
function onCells(x: number, y: number): boolean {
	const box = surface.value?.getBoundingClientRect();
	return box !== undefined && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}

function onWheel(target: EventTarget | null): boolean {
	return target instanceof Element && target.closest('.sg-wheel') !== null;
}

// A press on the wheel between two of its choices lands on nothing which can hold the focus, so the browser would
// hand the focus to the page: the keys would no longer reach the wheel, which is told of them by the choice they
// are on, and Escape would close the drawer the form may be in. So a press on the wheel moves no focus at all.
function onWheelDown(event: MouseEvent) {
	event.preventDefault();
}

function onWheelPress() {
	if (open.value) open.value.pressed = true;
}

// A click on a place of the wheel picks it, where the press of that click began on the wheel. A finger sends its
// click when it is lifted, to what is under it then: after a long press that is the middle of the wheel which the
// press has just opened, and the click would close it and put the brush away. A mouse sends no click there, since
// its button went down on a cell. A click without a pointer, as a screen reader sends it, has no press to wait for.
function onPick(event: MouseEvent, place: number) {
	if (event.detail !== 0 && !open.value?.pressed) return;

	pick(place);
}

// A right click beside the open wheel closes it. On the cells it then does what it does there without a wheel: it
// puts the brush away, or without one opens a new wheel where the click was. One on the wheel itself does nothing.
// The menu is asked for beside the wheel by a press beside it. A finger asks for it as well, by the long press which
// opened the wheel: that request arrives late and lands on the veil where the wheel was moved away from the finger
// to stay in the window. It has no press beside the wheel, and is left alone like the click of that finger.
function onVeilMenu(event: MouseEvent) {
	if (onWheel(event.target) || !open.value?.beside) return;

	const inside = onCells(event.clientX, event.clientY);
	const reopens = inside && brush.value === null;

	endVeilPress();
	closeWheel(!reopens);

	if (reopens) openWheel(event.clientX, event.clientY, null);
	else if (inside) picked.value = null;
}

// A press on the veil, beside the wheel. The wheel is gone the moment the press begins. The veil stays until the
// press has ended and its click has landed on it, so that the click does nothing to what lies under it. A press
// which holds still on the cells is a long press like any other: it opens a new wheel there, which the end of the
// press then leaves alone.
let veilPress: { pointer: number; x: number; y: number; timer: number | undefined; fallback: number | undefined; reopened: boolean } | null = null;

function endVeilPress() {
	if (!veilPress) return;

	window.clearTimeout(veilPress.timer);
	window.clearTimeout(veilPress.fallback);
	veilPress = null;
}

function onVeilDown(event: PointerEvent) {
	if (!open.value || onWheel(event.target)) return;

	open.value.beside = true;
	if (event.button !== 0) return;

	endVeilPress();
	open.value.hidden = true;
	if (event.currentTarget instanceof Element) event.currentTarget.setPointerCapture(event.pointerId);

	const { clientX: x, clientY: y } = event;
	veilPress = { pointer: event.pointerId, x, y, timer: undefined, fallback: undefined, reopened: false };

	if (wheels.value && onCells(x, y)) {
		veilPress.timer = window.setTimeout(() => {
			if (!veilPress) return;

			veilPress.reopened = true;
			closeWheel(false);
			openWheel(x, y, null);
		}, LONG_PRESS);
	}
}

function onVeilMove(event: PointerEvent) {
	if (!veilPress || event.pointerId !== veilPress.pointer) return;
	if (Math.hypot(event.clientX - veilPress.x, event.clientY - veilPress.y) > SLOP) window.clearTimeout(veilPress.timer);
}

// The click which follows the end of a press closes the veil. Where none follows, as after a press which was let
// go outside the window, the veil must not stay behind unseen: it goes a moment later all the same.
function onVeilUp(event: PointerEvent) {
	if (!veilPress || event.pointerId !== veilPress.pointer) return;

	window.clearTimeout(veilPress.timer);
	veilPress.fallback = window.setTimeout(onVeilDone, 350);
}

// A click on the veil ends the press on it which it belongs to. A click without such a press is that of a finger
// which was lifted after a long press: it lands on the veil where the wheel was moved away from the finger to stay
// in the window, and must not close the wheel which that press has just opened. A click without a pointer, as a
// screen reader sends it, has no press, and closes the wheel.
function onVeilClick(event: MouseEvent) {
	if (onWheel(event.target)) return;
	if (veilPress !== null || event.detail === 0) onVeilDone();
}

function onVeilDone() {
	const was = veilPress;
	endVeilPress();

	if (!was?.reopened) closeWheel();
}

function onVeilCancel() {
	endVeilPress();
	closeWheel(false);
}

// The keys move the focus, and the light with it: a pointer which rests on the wheel does not hold the light back.
function turnTo(place: number) {
	if (!open.value) return;

	open.value.keyed = place;
	open.value.over = null;
	veil.value?.querySelector<SVGElement>(`[data-choice="${place}"]`)?.focus({ preventScroll: true });
}

/** The place of the wheel an element is, or is part of. `null`: none. */
function choiceOf(target: EventTarget | null): number | null {
	const element = target instanceof Element ? target.closest('[data-choice]') : null;
	const place = element ? Number(element.getAttribute('data-choice')) : NaN;

	return Number.isInteger(place) ? place : null;
}

function onWheelKey(event: KeyboardEvent) {
	const shown = dial.value;
	if (!open.value || !shown) return;

	// The keys go round the choices and through the middle: the button there is one more place. They count from the
	// place the pointer is over, which is the one that is lit, or else from the one which has the focus: that is
	// where the keys have moved to, also after a pointer has come and gone.
	const last = shown.choices.length - 1;
	const on = open.value.over ?? choiceOf(event.target) ?? (shown.current === -1 ? HUB : shown.current);

	switch (event.key) {
		case 'Escape':
		case 'Tab':
			closeWheel();
			break;
		case 'ArrowRight':
		case 'ArrowDown':
			turnTo(on === last ? HUB : on + 1);
			break;
		case 'ArrowLeft':
		case 'ArrowUp':
			turnTo(on === HUB ? last : on - 1);
			break;
		case 'Home':
			turnTo(0);
			break;
		case 'End':
			turnTo(last);
			break;
		case 'Enter':
		case ' ':
			// A key which is held down is told again and again. The key which opened the wheel from a cell is such a
			// one: taken for a new press, it would pick the middle and close the wheel it has just opened.
			if (!event.repeat) pick(on);
			break;
		default:
			return;
	}

	// The key is the wheel's: Escape must not also close the drawer the form may be in.
	event.preventDefault();
	event.stopPropagation();
}

// A press which has not ended: where it began, what a drag of it does, and what it has become.
interface Press {
	pointer: number;
	/** The press is one of a mouse, which a finger and a pen are not. */
	mouse: boolean;
	target: Element | null;
	/** The cell the press began on. `null`: between the cells. */
	origin: number | null;
	x: number;
	y: number;
	lastX: number;
	lastY: number;
	/** What a drag does: it paints with the brush, it resizes the cell it began on, or nothing. */
	mode: 'paint' | 'size' | null;
	/** The state a drag paints with. */
	ink: string | null;
	/** The drag has begun: it has painted a cell, or it has left the place where the pointer came down. */
	moved: boolean;
	/** The press is no click in its place any more: the frame has taken the pointer for itself. */
	seized: boolean;
	timer: number | undefined;
	/** The value as the drag has changed it so far: the form hands the new value back later than the pointer moves. */
	working: unknown;
	/** The cells the drag has painted, so they can be painted again onto a value which changes under the drag. */
	painted: Set<number>;
	/** The value as it was when the press began, which Escape gives back. */
	before: unknown;
	/** The value has changed under the drag, and not by it: what was before the press is no longer what to give back. */
	mixed: boolean;
	/** The scale of the cell a drag resizes, before it is written on a step, and the limits it stays within. */
	scale: number;
	least: number;
	most: number;
}

let press: Press | null = null;

// What a drag is doing, for the pointer it shows: the frame has the pointer then, and the cell under it has not.
const dragging = ref<Press['mode']>(null);

function endPress() {
	if (!press) return;

	window.clearTimeout(press.timer);
	window.removeEventListener('pointermove', onMove, true);
	window.removeEventListener('pointerup', onUp, true);
	window.removeEventListener('pointercancel', onCancel, true);
	window.removeEventListener('keydown', onPressKey, true);
	if (press.target?.hasPointerCapture(press.pointer)) press.target.releasePointerCapture(press.pointer);
	press = null;
	dragging.value = null;
}

/**
 * Escape takes a drag back, as it does in the Meter of this repository: the value is what it was when the press
 * began, and the press is over. The key is the drag's alone then: it must not also put the brush away, or close
 * the drawer the form may be in. A press which has not become a drag has changed nothing, and leaves the key
 * alone.
 *
 * Where the value has changed under the drag, by someone else, what was before the press is no longer what to
 * give back. A drag which resizes then gives the cell the scale it had, exactly as it was written (`restored`): set
 * as a drag sets one, a scale which was on no step of the field would come back on one. A drag which paints keeps
 * what it has painted, since the states it painted over are not kept.
 */
function onPressKey(event: KeyboardEvent) {
	if (!press || !press.moved || event.key !== 'Escape') return;

	event.preventDefault();
	event.stopPropagation();

	const { mode, origin, before, mixed } = press;
	let back: unknown = held.value;

	if (!mixed) back = before;
	else if (mode === 'size' && origin !== null) back = restored(held.value, before, origin) ?? held.value;

	endPress();
	hideTip();

	if (!same(back, held.value)) emit('input', back);
}

/**
 * The press has become a drag. From here on the pointer is the frame's, wherever it goes, and it is no long press
 * any more. The tooltip goes, since the pointer is leaving its cell; a drag which resizes shows the size instead.
 */
function seize() {
	if (!press || press.seized) return;

	press.seized = true;
	window.clearTimeout(press.timer);
	dragging.value = press.mode;

	try {
		press.target?.setPointerCapture(press.pointer);
	} catch {
		// A pointer which is gone already cannot be captured, and its press ends without it.
	}

	if (press.mode === 'size' && press.origin !== null) showTip(press.origin, true);
	else hideTip();
}

function onDown(event: PointerEvent) {
	const drawn = drawing.value;
	if (!drawn || !live.value || event.button !== 0 || press || open.value) return;

	const index = indexOf(event.target);
	const cell = index === null ? undefined : drawn.byIndex.get(index);
	const target = event.currentTarget instanceof Element ? event.currentTarget : null;

	// A press on the scroll bar of the frame is the browser's: it scrolls, and its end is told to nobody.
	if (target && event.target === target && event.clientY > target.getBoundingClientRect().top + target.clientTop + target.clientHeight) return;

	if (index !== null) active.value = index;

	// With a brush a drag paints. Without one it resizes the cell it began on, where that is allowed.
	let mode: Press['mode'] = null;
	if (brush.value !== null) mode = 'paint';
	else if (cell && sizable(cell)) mode = 'size';

	press = {
		pointer: event.pointerId,
		mouse: event.pointerType === 'mouse',
		target,
		origin: index,
		x: event.clientX,
		y: event.clientY,
		lastX: event.clientX,
		lastY: event.clientY,
		mode,
		ink: brush.value,
		moved: false,
		seized: false,
		timer: undefined,
		working: held.value,
		painted: new Set(),
		before: held.value,
		mixed: false,
		scale: cell?.scale ?? options.value.max,
		least: cell?.minScale ?? options.value.min,
		most: cell?.maxScale ?? options.value.max,
	};

	// The press is followed on the window: it may end anywhere, and the frame does not hold the pointer yet.
	window.addEventListener('pointermove', onMove, true);
	window.addEventListener('pointerup', onUp, true);
	window.addEventListener('pointercancel', onCancel, true);
	window.addEventListener('keydown', onPressKey, true);

	// A press which holds still opens the wheel and is over: the wheel waits for a click of its own, so the button
	// can be let go without picking anything.
	if (wheels.value) {
		press.timer = window.setTimeout(() => {
			if (!press || press.moved) return;

			const { x, y, origin } = press;
			endPress();
			openWheel(x, y, origin);
		}, LONG_PRESS);
	}
}

/** Gives the cell the state the drag paints with, on the value the drag has painted so far. */
function dab(index: number | null): boolean {
	const current = grid.value;
	if (!press || press.ink === null || index === null || !current) return false;

	const next = assigned(press.working, current, index, press.ink);
	if (next === null) return false;

	press.working = next;
	press.painted.add(index);
	return true;
}

/** Paints every cell on the way from where the pointer was to where it is: a fast drag skips over cells otherwise. */
function paintTo(x: number, y: number, first: boolean) {
	if (!press) return;

	const { size, gap } = options.value.tiling;
	const steps = Math.min(400, Math.max(1, Math.ceil(Math.hypot(x - press.lastX, y - press.lastY) / ((size + gap) / 2))));

	// The cell the drag began on is painted too.
	let changed = first && dab(press.origin);

	for (let step = 1; step <= steps; step++) {
		changed = dab(cellAt(press.lastX + ((x - press.lastX) * step) / steps, press.lastY + ((y - press.lastY) * step) / steps)) || changed;
	}

	if (changed) emit('input', press.working);
}

/** Resizes the cell the drag began on by as much as the pointer has moved up or to the right. */
function resizeBy(movement: number, fine: boolean) {
	const current = grid.value;
	if (!press || press.origin === null || !current) return;

	const { min, max, step, sensitivity } = options.value;
	press.scale = dragged(press.scale, movement, sensitivity, fine, press.least, press.most, max - min);

	const next = scaled(press.working, current, press.origin, press.scale, step);
	if (next === null) return;

	press.working = next;
	emit('input', next);
}

// Without a press, the pointer of a mouse or a pen shows the tooltip of the cell it is on. A finger has no hover.
function onHover(event: PointerEvent) {
	if (press || event.pointerType === 'touch' || open.value) return;

	const index = indexOf(event.target);
	if (index === null) hideTip();
	else showTip(index);
}

function onMove(event: PointerEvent) {
	if (!press || event.pointerId !== press.pointer) return;

	// A pointer which moves with its button up was let go where nobody told: over a menu of the browser, on a
	// scroll bar, in another window. The press is over, and the move changes nothing.
	if ((event.buttons & 1) === 0) {
		endPress();
		hideTip();
		return;
	}

	// A pointer which wanders off is not holding still: the press is a drag from here on.
	const strayed = Math.hypot(event.clientX - press.x, event.clientY - press.y) > SLOP;
	if (strayed) seize();

	if (press.mode === 'paint') {
		const starts = !press.moved && ((over) => over !== null && over !== press?.origin)(cellAt(event.clientX, event.clientY));

		if (starts) {
			press.moved = true;
			seize();
		}

		if (press.moved) paintTo(event.clientX, event.clientY, starts);
	} else if (press.mode === 'size') {
		// The way out of the place the pointer came down on does not count: the drag begins where it has left it.
		if (press.moved) resizeBy(event.clientX - press.lastX - (event.clientY - press.lastY), event.shiftKey);
		else if (strayed) press.moved = true;
	}

	press.lastX = event.clientX;
	press.lastY = event.clientY;
}

function onUp(event: PointerEvent) {
	if (!press || event.pointerId !== press.pointer) return;

	const ended = press;
	endPress();

	// A press which ends on the cell it began on, and has neither painted nor resized, is a click. With a brush it
	// paints, also where the pointer has strayed within the cell, as a hand does which means to click. Without one
	// it follows the link of the cell, where it has one, and only where the pointer held still: a link is not what
	// a press which wandered asked for.
	if (!ended.moved && ended.origin !== null && cellAt(event.clientX, event.clientY) === ended.origin) {
		if (ended.mode === 'paint') act(ended.origin);
		else if (!ended.seized) follow(ended.origin);
	}

	// After a drag the tooltip is that of the cell the pointer was let go on, if it is on one. A press which held
	// still keeps the tooltip it had, unless it was let go beside the cells: a pointer may leave them by less than it
	// may stray, and nothing else would take the tooltip away then, since the cells were told that it left while
	// the press was still on.
	const over = event.pointerType === 'touch' ? null : cellAt(event.clientX, event.clientY);

	if (ended.seized) {
		hideTip();
		if (over !== null) showTip(over);
	} else if (over === null) {
		hideTip();
	}
}

function onCancel(event: PointerEvent) {
	if (!press || event.pointerId !== press.pointer) return;

	endPress();
	hideTip();
}

// The pointer has left the cells. A drag which resizes keeps its tooltip, wherever it goes.
function onLeave() {
	if (!press) hideTip();
}

// A click without a pointer, as a screen reader sends it: it paints with the brush, or without one follows the
// link of the cell, or opens the wheel. A click of a pointer was dealt with when it was let go.
function onClick(event: MouseEvent) {
	const index = indexOf(event.target);
	if (index === null || event.detail !== 0 || !live.value) return;

	active.value = index;
	if (brush.value !== null) act(index);
	else if (linked(index)) follow(index);
	else openAt(index);
}

// A right click anywhere on the cells or between them puts the brush away, or without one opens the wheel. A long
// press of a finger asks for the menu of the browser as well, which would lie over the wheel, so it is kept away
// wherever a wheel can open.
function onMenu(event: MouseEvent) {
	// A mouse asks for the menu with its other button, or on a Mac with Control and the first one. That second way
	// has begun a press: it is a right click and no press, and the menu of the browser would swallow its end. A drag
	// which the other button ends takes its tooltip with it, which is the size alone while a cell is resized.
	if (press?.mouse) {
		const wasDrag = press.seized;

		endPress();
		if (wasDrag) hideTip();
	}

	// Without a brush to put away and without a wheel to open, the menu is the browser's.
	if (!picks.value || (brush.value === null && !wheels.value)) return;

	event.preventDefault();
	if (open.value || press) return;

	if (brush.value !== null) picked.value = null;
	else openWheel(event.clientX, event.clientY, indexOf(event.target));
}

function onKey(event: KeyboardEvent) {
	const index = indexOf(event.target);
	const drawn = drawing.value;
	if (index === null || !drawn || !live.value) return;

	// Enter and Space paint with the brush. Without one they follow the link of the cell, and on a cell without
	// one they open the wheel, where a brush is picked. Alt with the Down key opens the wheel on any cell. With
	// Control or the Command key they are not the grid's: that is how a drawer is applied and a form is saved, and
	// neither should paint a cell on its way.
	if ((event.key === 'Enter' || event.key === ' ') && !event.ctrlKey && !event.metaKey) {
		event.preventDefault();

		// A key which is held down is told again and again: a link is followed once, not once for each time.
		if (event.repeat) return;

		if (brush.value !== null) act(index);
		else if (linked(index)) follow(index);
		else openAt(index);
		return;
	}

	// The plus and the minus key resize by one step, the plus also where it is typed without Shift, and Page Up
	// and Page Down by ten. They count from the step the cell is on.
	const steps = ['+', '='].includes(event.key)
		? 1
		: ['-', '_'].includes(event.key)
			? -1
			: event.key === 'PageUp'
				? PAGE_STEPS
				: event.key === 'PageDown'
					? -PAGE_STEPS
					: 0;

	if (sizes.value && steps !== 0 && !event.ctrlKey && !event.metaKey && !event.altKey) {
		event.preventDefault();

		const cell = drawn.byIndex.get(index);
		const current = grid.value;
		const { min, step } = options.value;
		const next = cell && current ? scaled(held.value, current, index, stepped(cell.scale, steps, min, step), step) : null;
		if (next !== null) emit('input', next);
		return;
	}

	// Escape puts the brush away, and is then the grid's alone: it must not also close the drawer the form may be
	// in. Without a brush it is none of the grid's business.
	if (event.key === 'Escape' && brush.value !== null) {
		event.preventDefault();
		event.stopPropagation();
		picked.value = null;
		return;
	}

	if (event.altKey && event.key === 'ArrowDown') {
		event.preventDefault();
		openAt(index);
		return;
	}

	// With Alt, Control or the Command key an arrow is the browser's: back, forward, the start of a line.
	if (event.altKey || event.ctrlKey || event.metaKey) return;

	if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
	event.preventDefault();

	// Where the rows run from the right, the key which points left leads to the next cell and not to the one before.
	const toward = rtl.value && event.key === 'ArrowLeft' ? 'ArrowRight' : rtl.value && event.key === 'ArrowRight' ? 'ArrowLeft' : event.key;

	// An empty place is stepped over: the same key again, until a cell is reached or the edge is.
	let next = index;

	if (event.key === 'Home') next = drawn.cells[0]?.index ?? index;
	else if (event.key === 'End') next = drawn.cells[drawn.cells.length - 1]?.index ?? index;
	else {
		for (;;) {
			const further = neighbour(next, toward, drawn.columns, drawn.total);
			if (further === next) {
				next = index;
				break;
			}
			next = further;
			if (drawn.byIndex.has(next)) break;
		}
	}

	if (next === index) return;

	active.value = next;
	void nextTick(() => stepTo(next));
}

// The focus is listened for on the frame and not on the drawing in it: an element of a drawing which listens for
// the focus is one the Tab key stops on in Chromium, with the app's ring around the whole drawing and no key which
// does anything there, before the cell and also where nothing can be done to a cell.
function onFocusIn(event: FocusEvent) {
	const index = indexOf(event.target);
	if (index === null) return;

	active.value = index;
	ring.value = event.target instanceof Element && event.target.matches(':focus-visible');

	// A cell the keys have reached shows its tooltip as one under the pointer does.
	if (ring.value) showTip(index);
}

// A cell the keys leave takes its tooltip with it. A click on another cell moves the focus as well, and must not
// take away the tooltip the pointer has brought up there.
function onFocusOut() {
	if (ring.value) hideTip();
	ring.value = false;
}

// A field which turns read-only, or whose states change under the open wheel, loses the wheel. So does one which
// has no cells left to draw: the wheel is drawn with the cells and goes from the page with them, and left open it
// would keep the drawer of the form from holding the focus, and come back by itself with the next cells.
watch([wheels, () => grid.value?.choices.length, () => boxed.value && drawing.value !== null], () => {
	// A press which is held beside the wheel is over with it: the veil is gone, and nobody would be told of its end.
	endVeilPress();
	closeWheel(false);
});

// And a press loses what it was doing: a drag must not go on painting or resizing a field which has just turned
// read-only, or whose option was turned off.
watch([picks, sizes], () => {
	if (!press) return;

	if (!editable.value || (press.mode === 'paint' && !picks.value) || (press.mode === 'size' && !sizes.value)) {
		endPress();
		hideTip();
	}
});

// So does a press which paints, when its brush is put away or is no choice any more: Escape on the cell puts the
// brush away before a drag has begun, and the drag must not go on to paint with it.
watch(brush, (now) => {
	if (!press || press.mode !== 'paint' || press.ink === now) return;

	endPress();
	hideTip();
});

/** Whether two values hold the same: the form may hand back a copy of what it was given. */
function same(one: unknown, other: unknown): boolean {
	if (one === other) return true;

	try {
		return JSON.stringify(one) === JSON.stringify(other);
	} catch {
		return false;
	}
}

// The value changes under a drag, and not by the drag: a flow, a script or another person has written it. What
// they wrote stays, and the drag is laid over it again: the cells it has painted, or the size it has given. Left
// alone, the next cell of the drag would write the old value back over theirs.
//
// A press which has not become a drag yet has done nothing to lay over it: it begins from the new value instead,
// which is then what the drag changes and what Escape gives back, and the cell it may resize has the scale and the
// limits of that value.
watch(held, (value) => {
	if (!press || same(value, press.working)) return;

	const current = grid.value;
	if (!current) {
		endPress();
		hideTip();
		return;
	}

	if (!press.moved) {
		const cell = press.origin === null ? null : (current.cells[press.origin] ?? null);

		press.working = value;
		press.before = value;
		press.scale = cell?.scale ?? options.value.max;
		press.least = cell?.minScale ?? options.value.min;
		press.most = cell?.maxScale ?? options.value.max;
		return;
	}

	let next: unknown = value;

	if (press.mode === 'paint' && press.ink !== null) {
		for (const index of press.painted) next = assigned(next, current, index, press.ink) ?? next;
	} else if (press.mode === 'size' && press.origin !== null) {
		next = scaled(next, current, press.origin, press.scale, options.value.step) ?? next;
	}

	press.working = next;
	press.mixed = true;
	if (next !== value) emit('input', next);
});

onBeforeUnmount(() => {
	observer?.disconnect();
	turned?.disconnect();
	window.removeEventListener('scroll', hideTip, true);
	window.removeEventListener('resize', hideTip);
	endPress();
	endVeilPress();
	closeWheel(false);
});

// The styles have no comments of their own, since the build keeps a comment of a style block in the bundle. The
// cells have theirs in `cells.vue`.
//
// - A value which is refused is a notice in the colour of an error, with a line which says what it is and the
//   detail under it, as the JSON Table of this repository shows one. A notice is a flex row which never shrinks
//   its text, so a long word in the detail would run out of the box: the text may shrink and break.
// - The cells and the legend stand in a box with the border of the app's inputs, which answers to the pointer as
//   theirs does where the field can be changed, and to the focus of the keys alone: a click must not light it. A
//   notice stands without the box. The width the cells may take is that of the element inside the box (`root`),
//   which has no padding of its own.
// - The frame scrolls sideways when a value asks for more cells in a row than fit. Its padding, taken back by a
//   margin, leaves room for the focus ring of a cell at the edge.
// - The app draws an outline around whatever the keys focus, by a rule which outweighs a class alone
//   (app/src/styles/_base.scss:45 in Directus 11.17.4): the parts of the wheel, which show the focus in their own
//   shape, turn it off with `:focus-visible` in the selector.
// - The wheel and the tooltip are moved to the end of the page (`Teleport`), since the frame, a drawer or a group
//   would cut them off. The wheel is laid over everything by a veil: a click outside the wheel closes it and ends
//   on the veil, so it does nothing to what lies under it. The wheel is its round disc and no more: the drawing in
//   it is a square, whose corners reach past the disc, so the drawing takes no pointer and only its choices and
//   the button in the middle do, and a click on a corner is one beside the wheel. The wheel takes the look of the
//   app's menus from their tokens. The tooltip is in the colours of the page turned round, as the app's own tooltips are, and no pointer
//   meets it. Its arrow is a triangle of borders which points at the cell: `--sg-arrow` moves it back over the
//   cell where the tooltip was moved to stay in the window. The arrow reaches a pixel into the tooltip: set edge
//   to edge, the two leave a faint line between them wherever the tooltip stands between two pixels.
// - With a brush the pointer is a crosshair over the cells, and the brush's entry of the legend is framed. A drag
//   which resizes keeps the arrow which points both ways along the diagonal, wherever it goes.
// - While a drag over the cells paints or resizes, the frame takes touches for itself (`touch-action: none`): a
//   finger which drags over it does not scroll the page. That is with a brush, and wherever sizes can be changed.
// - Under forced colours the borders, the brush of the legend, the wheel and the tooltip are in the colours of the
//   system. The swatches of the legend and the choices of the wheel keep the colours of their states, as the
//   cells do, since those are what they say.
</script>

<template>
	<div
		class="status-grid"
		:class="{
			'sg-boxed': boxed,
			'sg-off': disabled && !nonEditable,
			'sg-editable': editable,
			'sg-brush': brush !== null,
			'sg-resizing': dragging === 'size',
		}"
	>
		<div ref="root" class="sg-body">
			<v-notice v-if="failure !== null" type="danger">
				<div>
					<div class="sg-error-title">Unable to display this status grid</div>
					<div class="sg-error-detail" v-text="failure" />
				</div>
			</v-notice>
			<v-notice v-else-if="!grid || grid.cells.length === 0">No cells</v-notice>

			<template v-else-if="drawing">
				<div
					ref="surface"
					class="sg-frame"
					:class="{ 'sg-drags': brush !== null || sizes }"
					@pointerdown="onDown"
					@pointermove="onHover"
					@pointerleave="onLeave"
					@contextmenu="onMenu"
					@focusin="onFocusIn"
					@focusout="onFocusOut"
				>
					<StatusCells
						:uid="uid"
						:width="drawing.width"
						:height="drawing.height"
						:upright="shapes.upright"
						:flipped="shapes.flipped"
						:tiles="drawing.tiles"
						:cells="drawing.cells"
						:editable="live"
						:paints="picks"
						:sizes="sizes"
						:brush="brush !== null"
						:tab-stop="tabStop"
						:ringed="ringed"
						:label="live ? fieldName : summary"
						@click="onClick"
						@keydown="onKey"
					/>
				</div>

				<ul v-if="key.length > 0" class="sg-legend">
					<li v-for="entry in key" :key="entry.name">
						<button
							v-if="picks && entry.choice"
							type="button"
							class="sg-key"
							:class="{ 'sg-picked': entry.name === brush }"
							:aria-pressed="entry.name === brush"
							:title="entry.name === brush ? 'Put the brush away' : 'Use as the brush'"
							@click="picked = entry.name === brush ? null : entry.name"
						>
							<svg class="sg-swatch" width="14" height="14" :viewBox="shapes.box" aria-hidden="true"><use :href="entry.href" /></svg>
							<span v-text="entry.label" />
							<span class="sg-count" v-text="entry.count" />
						</button>
						<span v-else class="sg-key">
							<svg class="sg-swatch" width="14" height="14" :viewBox="shapes.box" aria-hidden="true"><use :href="entry.href" /></svg>
							<span v-text="entry.label" />
							<span class="sg-count" v-text="entry.count" />
						</span>
					</li>
				</ul>

				<Teleport to="body">
					<div
						v-if="open && dial"
						ref="veil"
						class="sg-veil"
						@pointerdown="onVeilDown"
						@pointermove="onVeilMove"
						@pointerup="onVeilUp"
						@pointercancel="onVeilCancel"
						@click="onVeilClick"
						@contextmenu.prevent="onVeilMenu"
						@keydown="onWheelKey"
					>
						<div
							v-show="!open.hidden"
							:key="open.id"
							class="sg-wheel"
							:style="{ left: `${open.x}px`, top: `${open.y}px` }"
							@pointerdown="onWheelPress"
							@mousedown="onWheelDown"
						>
							<svg
								:width="dial.reach * 2"
								:height="dial.reach * 2"
								:viewBox="`${-dial.reach} ${-dial.reach} ${dial.reach * 2} ${dial.reach * 2}`"
								role="menu"
								:aria-label="`${fieldName}: the brush`"
							>
								<g
									class="sg-hub"
									:class="{ 'sg-idle': brush === null, 'sg-on': lit === HUB }"
									:data-choice="HUB"
									role="menuitem"
									aria-label="No brush"
									tabindex="-1"
									@click="onPick($event, HUB)"
									@pointerenter="open.over = HUB"
									@pointerleave="open.over = null"
								>
									<circle class="sg-hub-disc" :r="dial.hub" />
									<path class="sg-hub-cross" :d="dial.cross" />
								</g>

								<g
									v-for="(choice, place) in dial.choices"
									:key="choice.name"
									class="sg-choice"
									:class="{ 'sg-current': choice.current, 'sg-on': lit === place }"
									:transform="`translate(${choice.x} ${choice.y})`"
									:data-choice="place"
									role="menuitemradio"
									:aria-checked="choice.current"
									:aria-label="choice.label"
									tabindex="-1"
									@click="onPick($event, place)"
									@pointerenter="open.over = place"
									@pointerleave="open.over = null"
								>
									<path class="sg-halo" :d="shapes.upright" :transform="`scale(${dial.halo})`" />
									<use :href="choice.href" :transform="`scale(${dial.scale})`" />
								</g>
							</svg>

							<div class="sg-wheel-label" aria-hidden="true" v-text="dialLabel" />
						</div>
					</div>
				</Teleport>

				<Teleport to="body">
					<div
						v-if="tip && tipText !== null && options.tooltip"
						ref="bubble"
						:key="tip.id"
						class="sg-tip"
						:class="{ 'sg-below': tip.below }"
						:style="{ left: `${tip.x + tip.nudge}px`, top: `${tip.y}px`, '--sg-arrow': `${tip.arrow}px` }"
						aria-hidden="true"
						v-text="tipText"
					/>
				</Teleport>

				<LinkDrawer ref="itemDrawer" />
			</template>
		</div>
	</div>
</template>

<style scoped>
.status-grid {
	min-inline-size: 0;
}

.status-grid.sg-boxed {
	padding: var(--theme--form--field--input--padding);
	background-color: var(--theme--form--field--input--background);
	border: var(--theme--border-width) solid var(--theme--form--field--input--border-color);
	border-radius: var(--theme--border-radius);
	box-shadow: var(--theme--form--field--input--box-shadow);
	transition: var(--fast, 125ms) var(--transition, ease);
	transition-property: border-color, box-shadow;
}

.status-grid.sg-boxed.sg-editable:hover {
	border-color: var(--theme--form--field--input--border-color-hover);
	box-shadow: var(--theme--form--field--input--box-shadow-hover);
}

.status-grid.sg-boxed.sg-editable:has(:focus-visible) {
	border-color: var(--theme--form--field--input--border-color-focus);
	box-shadow: var(--theme--form--field--input--box-shadow-focus);
}

.status-grid.sg-boxed.sg-off {
	background-color: var(--theme--form--field--input--background-subdued);
}

.status-grid :deep(.v-notice-content) {
	min-inline-size: 0;
}

.sg-error-title {
	font-weight: 600;
}

.sg-error-detail {
	font-size: 0.8125rem;
	overflow-wrap: anywhere;
}

.sg-body {
	display: flex;
	flex-direction: column;
	gap: 0.75rem;
	min-inline-size: 0;
}

.sg-frame {
	margin: -3px;
	padding: 3px;
	overflow-x: auto;
	user-select: none;
}

.sg-frame.sg-drags {
	touch-action: none;
}

.sg-brush .sg-frame {
	cursor: crosshair;
}

.sg-resizing .sg-frame {
	cursor: nesw-resize;
}

.sg-legend {
	display: flex;
	flex-wrap: wrap;
	gap: 0.25rem 0.5rem;
	margin: 0 -0.375rem;
	padding: 0;
	color: var(--theme--foreground-subdued);
	line-height: 1.25rem;
	list-style: none;
}

.sg-key {
	display: flex;
	gap: 0.375rem;
	align-items: center;
	padding: 0 0.375rem;
	color: inherit;
	font: inherit;
	background: none;
	border: var(--theme--border-width) solid transparent;
	border-radius: var(--theme--border-radius);
}

button.sg-key {
	cursor: pointer;
}

button.sg-key:hover {
	border-color: var(--theme--form--field--input--border-color-hover);
}

button.sg-key.sg-picked {
	color: var(--theme--foreground);
	background-color: var(--theme--primary-background);
	border-color: var(--theme--primary);
}

.sg-swatch {
	flex: none;
}

.sg-count {
	color: var(--theme--foreground);
	font-variant-numeric: tabular-nums;
}

.sg-veil {
	position: fixed;
	inset: 0;
	z-index: 2000;
	user-select: none;
	touch-action: none;
}

.sg-wheel {
	position: fixed;
	background-color: var(--theme--popover--menu--background);
	border-radius: 50%;
	box-shadow: var(--theme--popover--menu--box-shadow);
	transform: translate(-50%, -50%);
	animation: sg-open var(--fast, 125ms) var(--transition, ease);
}

.sg-wheel svg {
	display: block;
	overflow: visible;
	pointer-events: none;
}

.sg-choice,
.sg-hub {
	cursor: pointer;
	pointer-events: auto;
}

.sg-choice,
.sg-hub,
.sg-choice:focus-visible,
.sg-hub:focus-visible {
	outline: none;
}

.sg-halo {
	fill: none;
	stroke: transparent;
	stroke-width: 2;
	vector-effect: non-scaling-stroke;
}

.sg-current .sg-halo {
	stroke: var(--theme--foreground-subdued);
}

.sg-on .sg-halo,
.sg-choice:focus-visible .sg-halo {
	stroke: var(--theme--primary);
}

.sg-hub-disc {
	fill: var(--theme--background-normal);
	stroke: transparent;
	stroke-width: 2;
}

.sg-hub-cross {
	fill: none;
	stroke: var(--theme--foreground);
	stroke-width: 2;
	stroke-linecap: round;
}

.sg-hub.sg-idle {
	opacity: 0.45;
}

.sg-hub.sg-on .sg-hub-disc,
.sg-hub:focus-visible .sg-hub-disc {
	stroke: var(--theme--primary);
}

.sg-wheel-label {
	position: absolute;
	inset-block-start: calc(100% + 6px);
	left: 50%;
	padding: 2px 10px;
	color: var(--theme--foreground);
	white-space: nowrap;
	background-color: var(--theme--popover--menu--background);
	border-radius: var(--theme--border-radius);
	box-shadow: var(--theme--popover--menu--box-shadow);
	transform: translateX(-50%);
	pointer-events: none;
}

.sg-wheel-label:empty {
	display: none;
}

.sg-tip {
	position: fixed;
	z-index: 2000;
	max-inline-size: min(280px, calc(100vw - 16px));
	padding: 4px 8px;
	color: var(--theme--background);
	font-weight: 500;
	line-height: 1.4;
	overflow-wrap: anywhere;
	background-color: var(--theme--foreground);
	border-radius: var(--theme--border-radius);
	transform: translate(-50%, -100%);
	animation: sg-tip 100ms ease-out;
	pointer-events: none;
}

.sg-tip.sg-below {
	transform: translate(-50%, 0);
	animation-name: sg-tip-below;
}

.sg-tip::after {
	position: absolute;
	top: calc(100% - 1px);
	left: calc(50% + var(--sg-arrow, 0px) - 5px);
	border: 5px solid transparent;
	border-top-color: var(--theme--foreground);
	border-bottom-width: 0;
	content: '';
}

.sg-tip.sg-below::after {
	top: auto;
	bottom: calc(100% - 1px);
	border-top-color: transparent;
	border-top-width: 0;
	border-bottom-color: var(--theme--foreground);
	border-bottom-width: 5px;
}

@keyframes sg-tip {
	from {
		transform: translate(-50%, calc(-100% + 6px));
		opacity: 0;
	}
}

@keyframes sg-tip-below {
	from {
		transform: translate(-50%, 6px);
		opacity: 0;
	}
}

@keyframes sg-open {
	from {
		transform: translate(-50%, -50%) scale(0.6);
		opacity: 0;
	}
}

@media (prefers-reduced-motion: reduce) {
	.sg-wheel,
	.sg-tip {
		animation: none;
	}
}

@media (forced-colors: active) {
	.status-grid.sg-boxed {
		border-color: CanvasText;
	}

	.status-grid.sg-boxed.sg-editable:hover,
	.status-grid.sg-boxed.sg-editable:has(:focus-visible) {
		border-color: Highlight;
	}

	.sg-swatch,
	.sg-wheel svg {
		forced-color-adjust: none;
	}

	button.sg-key:hover,
	button.sg-key.sg-picked {
		border-color: Highlight;
	}

	.sg-wheel,
	.sg-wheel-label {
		border: 1px solid CanvasText;
	}

	.sg-hub-disc {
		fill: Canvas;
	}

	.sg-hub-cross,
	.sg-current .sg-halo {
		stroke: CanvasText;
	}

	.sg-on .sg-halo,
	.sg-choice:focus-visible .sg-halo,
	.sg-hub.sg-on .sg-hub-disc,
	.sg-hub:focus-visible .sg-hub-disc {
		stroke: Highlight;
	}

	.sg-tip {
		color: Canvas;
		background-color: CanvasText;
	}

	.sg-tip::after {
		border-top-color: CanvasText;
	}

	.sg-tip.sg-below::after {
		border-top-color: transparent;
		border-bottom-color: CanvasText;
	}
}

@media print {
	.sg-swatch {
		print-color-adjust: exact;
	}
}
</style>
