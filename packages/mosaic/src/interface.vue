<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { MAX_CHOICES, columnsThatFit, frame, marks, neighbour, outline, wheel as wheelOf } from './layout';
import { assigned, cycled, read, tally } from './mosaic';
import type { Fill } from './mosaic';
import { readOptions } from './options';

/**
 * The Mosaic interface.
 *
 * One SVG drawing. Every look a cell can have (a fill, and for triangles the way it points) is drawn once, in
 * `<defs>`, and each cell is a `<use>` of one of them at its place, so a mosaic of some thousand cells is some
 * thousand elements and no more.
 *
 * **Two modes.** Without a brush a click moves a cell to its next state (with Shift, to the one before), and so do
 * Enter and Space. With a brush, which is one of the states, a click gives the cell that state and nothing else.
 * The brush belongs to the open form: it is never stored.
 *
 * **The selection wheel** is where the brush is picked: every state of the cycle around a button which puts the
 * brush away. It opens where the pointer is, anywhere on the cells or between them, on a long press, a right click
 * or Alt with the Down key, and it behaves like the menu a right click opens elsewhere: it waits for a click of its
 * own, and a click anywhere else, Escape, a scroll or leaving the window closes it. The option `wheel` turns it
 * off, and the brush with it. The legend shows the brush and picks it too. An open wheel is gone at once with the
 * next press beside it, and a wheel which opens always opens anew, with its animation: a right click or a long
 * press on the cells beside an open wheel does not move that one, it opens another.
 *
 * **With a brush, a right click puts it away** and opens nothing, and so does Escape on a cell: the quick way back
 * to stepping. The long press still opens the wheel, to change one brush for another.
 *
 * **A drag paints,** where the option `paint` is on: with the brush, or without one with the state of the cell the
 * drag began on.
 *
 * The pointer is followed by pointer events on the frame around the drawing, which captures the pointer: a press
 * is only a click once it ends on the cell it began on, without a long press or a painted cell in between. The
 * `click` event is left to what has no pointer, such as a screen reader which activates a cell.
 *
 * The form passes `value`, `disabled`, `nonEditable` and the field itself (`fieldData`) to every interface, and the
 * field's options as further props. The options are typed as `unknown`: they arrive as the schema stores them, and
 * `readOptions` makes sense of them. Attributes do not fall through. A field which is read-only takes no click, no
 * press and no key: there is no option of the interface for that.
 *
 * The styles have no comments of their own, since the build keeps a comment of a style block in the bundle:
 *
 * - The frame scrolls sideways when a value asks for more cells in a row than fit. Its padding, taken back by a
 *   margin, leaves room for the focus ring of a cell at the edge.
 * - The focus ring is a path of its own in the outline of the cell, on a wider line in the colour of the page, so
 *   it shows on any colour of cell. A CSS outline would be a rectangle around a hexagon.
 * - The wheel is moved to the end of the page (`Teleport`), since the frame, a drawer or a group would cut it off,
 *   and laid over everything by a veil. A click outside the wheel closes it and ends on the veil, so it does
 *   nothing to what lies under it. The wheel takes the look of the app's menus from their tokens.
 * - With a brush the pointer is a crosshair over the cells, and the brush's entry of the legend is framed.
 * - Where the paintbrush is on, the frame takes touches for itself (`touch-action: none`): a finger which drags
 *   over it paints and does not scroll the page.
 */
defineOptions({ inheritAttrs: false });

const props = defineProps<{
	value?: unknown;
	disabled?: boolean;
	nonEditable?: boolean;
	fieldData?: { name?: unknown } | null;
	shape?: unknown;
	staggered?: unknown;
	cellSize?: unknown;
	gap?: unknown;
	columns?: unknown;
	states?: unknown;
	cellCount?: unknown;
	wheel?: unknown;
	paint?: unknown;
	legend?: unknown;
}>();

const emit = defineEmits<{ input: [value: unknown] }>();

/** How long a press is held before it is a long press, in milliseconds. */
const LONG_PRESS = 400;
/** How far a pointer may stray, in pixels, and still be holding still. */
const SLOP = 8;
/** The place of the button in the middle of the wheel, among the places of the choices around it. */
const HUB = -1;

const uid = useId();
const root = ref<HTMLElement | null>(null);
const surface = ref<HTMLElement | null>(null);
const veil = ref<HTMLElement | null>(null);

const options = computed(() => readOptions(props));
const reading = computed(() => read(props.value, options.value.presets, options.value.count));
const mosaic = computed(() => (reading.value.ok ? reading.value.mosaic : null));
const failure = computed(() => (reading.value.ok ? null : reading.value.message));

const fieldName = computed(() => (typeof props.fieldData?.name === 'string' && props.fieldData.name !== '' ? props.fieldData.name : 'Mosaic'));

// A click only does something where there is a next state to go to.
const editable = computed(() => !props.disabled && !props.nonEditable && (mosaic.value?.cycle.length ?? 0) > 1);

// The width the cells may take. Measured before the first paint, so a mosaic which fills the width is never drawn
// as one column first.
const available = ref(0);
let observer: ResizeObserver | null = null;

onMounted(() => {
	if (!root.value) return;

	available.value = root.value.clientWidth;
	observer = new ResizeObserver(() => {
		if (root.value) available.value = root.value.clientWidth;
	});
	observer.observe(root.value);
});

const shapes = computed(() => {
	const { shape, size } = options.value.grid;

	return {
		upright: outline(shape, size, false),
		flipped: outline(shape, size, true),
		marks: marks(shape, size, false),
		marksFlipped: marks(shape, size, true),
		// Room for the tallest outline around its centre: the corner of a hexagon is 0.58 of its width away.
		box: `${-size * 0.6} ${-size * 0.6} ${size * 1.2} ${size * 1.2}`,
	};
});

interface Tile {
	id: string;
	fill: Fill;
	outline: string;
	clip: string;
	marks: ReturnType<typeof marks>;
}

const drawing = computed(() => {
	const current = mosaic.value;
	if (!current) return null;

	const { grid } = options.value;
	const columns = current.columns ?? options.value.columns ?? columnsThatFit(grid, available.value);
	const placed = frame(grid, columns, current.cells.length);

	const tiles = new Map<string, Tile>();

	function tileOf(fill: Fill, flipped: boolean): string {
		const key = `${fill.pattern} ${fill.color} ${fill.accent ?? ''} ${flipped ? 1 : 0}`;
		let tile = tiles.get(key);

		if (!tile) {
			tile = {
				id: `${uid}-t${tiles.size}`,
				fill,
				outline: flipped ? shapes.value.flipped : shapes.value.upright,
				clip: `url(#${uid}-c${flipped ? 1 : 0})`,
				marks: flipped ? shapes.value.marksFlipped : shapes.value.marks,
			};
			tiles.set(key, tile);
		}

		return `#${tile.id}`;
	}

	const total = current.cells.length;
	const cells = [];

	for (let index = 0; index < total; index++) {
		const cell = current.cells[index];
		const place = placed.places[index];
		if (!cell || !place) continue;

		const text = cell.tip ?? cell.state;

		cells.push({
			index,
			x: place.x,
			y: place.y,
			flipped: place.flipped,
			href: tileOf(cell.fill, place.flipped),
			tip: text,
			label: text === null ? `Cell ${index + 1} of ${total}` : `Cell ${index + 1} of ${total}: ${text}`,
			state: cell.state,
			fixed: cell.state === null || cell.locked,
		});
	}

	const counts = tally(current);
	const legend = current.states
		.filter((state) => current.cycle.includes(state.name) || counts.has(state.name))
		.map((state) => ({
			name: state.name,
			label: state.tip ?? state.name,
			href: tileOf(state.fill, false),
			count: counts.get(state.name) ?? 0,
			// Only a state of the cycle can be given by hand, so only such a one can be the brush.
			choice: current.cycle.includes(state.name),
		}));

	// What the wheel offers: the states of the cycle, in its order.
	const choices = current.cycle.flatMap((name) => legend.filter((entry) => entry.name === name));

	return {
		width: placed.width,
		height: placed.height,
		columns: placed.columns,
		total,
		cells,
		byIndex: new Map(cells.map((cell) => [cell.index, cell])),
		legend,
		choices,
		tiles: [...tiles.values()],
	};
});

// What a screen reader is told about a mosaic which is only a reading: how many cells, and how many in each state.
const summary = computed(() => {
	const drawn = drawing.value;
	if (!drawn) return fieldName.value;

	const parts = drawn.legend.filter((entry) => entry.count > 0).map((entry) => `${entry.count} ${entry.label}`);
	return `${fieldName.value}: ${drawn.cells.length} cells${parts.length > 0 ? `. ${parts.join(', ')}` : ''}`;
});

// Whether there is a brush to pick: the field can be changed, the wheel is not turned off, and the states are not
// more than a wheel shows.
const picks = computed(() => editable.value && options.value.wheel && (drawing.value?.choices.length ?? 0) <= MAX_CHOICES);

// The brush as it was picked, and the brush which counts: a state which has left the cycle since, or a field which
// lost its wheel, has none.
const picked = ref<string | null>(null);
const brush = computed(() => (picks.value && drawing.value?.choices.some((choice) => choice.name === picked.value) ? picked.value : null));

// The legend lists every state, or, where the option turns it off, only the brush: a brush nobody can see would
// make every click a surprise.
const key = computed(() => {
	const legend = drawing.value?.legend ?? [];
	return options.value.legend ? legend : legend.filter((entry) => entry.name === brush.value);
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

/** The cell of this mosaic under a point of the window, if any. Under the open wheel there is none. */
function cellAt(x: number, y: number): number | null {
	const element = document.elementFromPoint(x, y);
	return element && root.value?.contains(element) ? indexOf(element) : null;
}

function focusCell(index: number) {
	root.value?.querySelector<SVGElement>(`[data-index="${index}"]`)?.focus({ preventScroll: true });
}

/** What a click, Enter or Space does to a cell: the brush, or without one the next state (`back`: the one before). */
function act(index: number, back: boolean) {
	const current = mosaic.value;
	if (!editable.value || !current) return;

	const next = brush.value !== null ? assigned(props.value, current, index, brush.value) : cycled(props.value, current, index, back ? -1 : 1);
	if (next !== null) emit('input', next);
}

// The selection wheel: where its middle is in the window, the place the pointer or the keys are on, and the cell
// the keyboard's focus goes back to.
// `id` counts the wheels which were opened: a new one is a new element, so its animation plays again. `hidden`: a
// press beside the wheel has begun, which takes the wheel away at once while the veil waits for the press to end.
const open = ref<{ id: number; x: number; y: number; on: number | null; back: number | null; hidden: boolean } | null>(null);
let opened = 0;

const dial = computed(() => {
	const drawn = drawing.value;
	if (!drawn || !open.value) return null;

	const { size } = options.value.grid;
	const laid = wheelOf(drawn.choices.length, size);
	const cross = laid.item * 0.17;

	const choices = drawn.choices.map((choice, place) => ({
		...choice,
		x: laid.spots[place]?.x ?? 0,
		y: laid.spots[place]?.y ?? 0,
		current: choice.name === brush.value,
	}));

	return {
		reach: laid.reach,
		scale: laid.item / size,
		halo: (laid.item + 6) / size,
		hub: laid.item / 2,
		cross: `M${-cross} ${-cross}L${cross} ${cross}M${cross} ${-cross}L${-cross} ${cross}`,
		choices,
		current: choices.findIndex((choice) => choice.current),
	};
});

const dialLabel = computed(() => {
	const shown = dial.value;
	if (!shown || !open.value) return '';

	const on = open.value.on ?? (shown.current === -1 ? null : shown.current);
	if (on === null) return '';

	return on === HUB ? 'No brush' : (shown.choices[on]?.label ?? '');
});

/** Opens the wheel around a point of the window, moved as far as it takes to stay in the window with its label. */
function openWheel(x: number, y: number, back: number | null) {
	const drawn = drawing.value;
	if (!drawn || !picks.value) return;

	const { reach } = wheelOf(drawn.choices.length, options.value.grid.size);
	const within = (value: number, low: number, high: number) => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, value)));

	open.value = {
		id: ++opened,
		x: within(x, reach + 8, window.innerWidth - reach - 8),
		y: within(y, reach + 8, window.innerHeight - reach - 40),
		on: null,
		back,
		hidden: false,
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

function closeWheel(refocus = true) {
	const was = open.value;
	if (!was) return;

	open.value = null;
	window.removeEventListener('scroll', shutWheel, true);
	window.removeEventListener('resize', shutWheel);
	window.removeEventListener('blur', shutWheel);

	if (refocus) void nextTick(() => focusCell(was.back ?? tabStop.value));
}

// The wheel stands at a fixed place of the window, so it goes when the page under it moves or the window is left,
// as the menu of a right click does.
function shutWheel() {
	closeWheel(false);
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
	return target instanceof Element && target.closest('.ms-wheel') !== null;
}

// A right click beside the open wheel closes it. On the cells it then does what it does there without a wheel: it
// puts the brush away, or without one opens a new wheel where the click was. One on the wheel itself does nothing.
function onVeilMenu(event: MouseEvent) {
	if (onWheel(event.target)) return;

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
	if (!open.value || event.button !== 0 || onWheel(event.target)) return;

	endVeilPress();
	open.value.hidden = true;
	if (event.currentTarget instanceof Element) event.currentTarget.setPointerCapture(event.pointerId);

	const { clientX: x, clientY: y } = event;
	veilPress = { pointer: event.pointerId, x, y, timer: undefined, fallback: undefined, reopened: false };

	if (picks.value && onCells(x, y)) {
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

function onVeilClick(event: MouseEvent) {
	if (!onWheel(event.target)) onVeilDone();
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

function turnTo(place: number) {
	if (!open.value) return;

	open.value.on = place;
	veil.value?.querySelector<SVGElement>(`[data-choice="${place}"]`)?.focus({ preventScroll: true });
}

function onWheelKey(event: KeyboardEvent) {
	const shown = dial.value;
	if (!open.value || !shown) return;

	// The keys go round the choices and through the middle: the button there is one more place.
	const last = shown.choices.length - 1;
	const on = open.value.on ?? (shown.current === -1 ? HUB : shown.current);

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
			pick(on);
			break;
		default:
			return;
	}

	// The key is the wheel's: Escape must not also close the drawer the form may be in.
	event.preventDefault();
	event.stopPropagation();
}

// A press which has not ended: where it began, what it would paint with, and what it has become.
interface Press {
	pointer: number;
	target: Element | null;
	/** The cell the press began on. `null`: between the cells. */
	origin: number | null;
	x: number;
	y: number;
	lastX: number;
	lastY: number;
	/** The state a drag paints with: the brush, or without one that of the cell the press began on. */
	ink: string | null;
	painting: boolean;
	timer: number | undefined;
	/** The value as the drag has painted it so far: the form hands the new value back later than the pointer moves. */
	working: unknown;
}

let press: Press | null = null;

function endPress() {
	if (!press) return;

	window.clearTimeout(press.timer);
	if (press.target?.hasPointerCapture(press.pointer)) press.target.releasePointerCapture(press.pointer);
	press = null;
}

function onDown(event: PointerEvent) {
	const drawn = drawing.value;
	if (!drawn || !editable.value || event.button !== 0 || press || open.value) return;

	const index = indexOf(event.target);
	const cell = index === null ? undefined : drawn.byIndex.get(index);
	const target = event.currentTarget instanceof Element ? event.currentTarget : null;

	if (index !== null) active.value = index;
	target?.setPointerCapture(event.pointerId);

	let ink: string | null = null;
	if (options.value.paint) {
		ink = brush.value ?? (cell && cell.state !== null && mosaic.value?.cycle.includes(cell.state) ? cell.state : null);
	}

	press = {
		pointer: event.pointerId,
		target,
		origin: index,
		x: event.clientX,
		y: event.clientY,
		lastX: event.clientX,
		lastY: event.clientY,
		ink,
		painting: false,
		timer: undefined,
		working: props.value,
	};

	// A press which holds still opens the wheel and is over: the wheel waits for a click of its own, so the button
	// can be let go without picking anything.
	if (picks.value) {
		press.timer = window.setTimeout(() => {
			if (!press || press.painting) return;

			const { x, y, origin } = press;
			endPress();
			openWheel(x, y, origin);
		}, LONG_PRESS);
	}
}

/** Gives the cell the state the drag paints with, on the value the drag has painted so far. */
function dab(index: number | null): boolean {
	const current = mosaic.value;
	if (!press || press.ink === null || index === null || !current) return false;

	const next = assigned(press.working, current, index, press.ink);
	if (next === null) return false;

	press.working = next;
	return true;
}

/** Paints every cell on the way from where the pointer was to where it is: a fast drag skips over cells otherwise. */
function paintTo(x: number, y: number, first: boolean) {
	if (!press) return;

	const { size, gap } = options.value.grid;
	const steps = Math.min(400, Math.max(1, Math.ceil(Math.hypot(x - press.lastX, y - press.lastY) / ((size + gap) / 2))));

	// The cell the drag began on is painted too, which only changes it where there is a brush: without one, it is
	// the cell the state comes from.
	let changed = first && dab(press.origin);

	for (let step = 1; step <= steps; step++) {
		changed = dab(cellAt(press.lastX + ((x - press.lastX) * step) / steps, press.lastY + ((y - press.lastY) * step) / steps)) || changed;
	}

	if (changed) emit('input', press.working);
}

function onMove(event: PointerEvent) {
	if (!press || event.pointerId !== press.pointer) return;

	// A pointer which wanders off is not holding still: the long press is called off.
	if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > SLOP) window.clearTimeout(press.timer);

	if (press.ink !== null) {
		const starts = !press.painting && ((over) => over !== null && over !== press?.origin)(cellAt(event.clientX, event.clientY));

		if (starts) {
			press.painting = true;
			window.clearTimeout(press.timer);
		}

		if (press.painting) paintTo(event.clientX, event.clientY, starts);
	}

	press.lastX = event.clientX;
	press.lastY = event.clientY;
}

function onUp(event: PointerEvent) {
	if (!press || event.pointerId !== press.pointer) return;

	const ended = press;
	endPress();

	if (!ended.painting && ended.origin !== null && cellAt(event.clientX, event.clientY) === ended.origin) act(ended.origin, event.shiftKey);
}

// A click without a pointer, as a screen reader sends it. A click of a pointer was dealt with when it was let go.
function onClick(event: MouseEvent) {
	const index = indexOf(event.target);
	if (index === null || event.detail !== 0) return;

	active.value = index;
	act(index, event.shiftKey);
}

// A right click anywhere on the cells or between them puts the brush away, or without one opens the wheel. A long
// press of a finger asks for the menu of the browser as well, which would lie over the wheel, so it is kept away
// wherever a wheel can open.
function onMenu(event: MouseEvent) {
	if (!picks.value) return;

	event.preventDefault();
	if (open.value || press) return;

	if (brush.value !== null) picked.value = null;
	else openWheel(event.clientX, event.clientY, indexOf(event.target));
}

function onKey(event: KeyboardEvent) {
	const index = indexOf(event.target);
	const drawn = drawing.value;
	if (index === null || !drawn || !editable.value) return;

	if (event.key === 'Enter' || event.key === ' ') {
		event.preventDefault();
		act(index, event.shiftKey);
		return;
	}

	// Escape puts the brush away, and is then the mosaic's alone: it must not also close the drawer the form may be
	// in. Without a brush it is none of the mosaic's business.
	if (event.key === 'Escape' && brush.value !== null) {
		event.preventDefault();
		event.stopPropagation();
		picked.value = null;
		return;
	}

	if (event.altKey && event.key === 'ArrowDown') {
		event.preventDefault();

		const box = event.target instanceof Element ? event.target.getBoundingClientRect() : null;
		if (box) openWheel(box.left + box.width / 2, box.top + box.height / 2, index);
		return;
	}

	if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
	event.preventDefault();

	// An empty place is stepped over: the same key again, until a cell is reached or the edge is.
	let next = index;

	if (event.key === 'Home') next = drawn.cells[0]?.index ?? index;
	else if (event.key === 'End') next = drawn.cells[drawn.cells.length - 1]?.index ?? index;
	else {
		for (;;) {
			const further = neighbour(next, event.key, drawn.columns, drawn.total);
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
	void nextTick(() => focusCell(next));
}

function onFocusIn(event: FocusEvent) {
	const index = indexOf(event.target);
	if (index === null) return;

	active.value = index;
	ring.value = event.target instanceof Element && event.target.matches(':focus-visible');
}

// A field which turns read-only, or whose states change under the open wheel, loses the wheel.
watch([picks, () => drawing.value?.choices.length], () => closeWheel(false));

onBeforeUnmount(() => {
	observer?.disconnect();
	endPress();
	endVeilPress();
	closeWheel(false);
});
</script>

<template>
	<div ref="root" class="mosaic" :class="{ 'ms-editable': editable, 'ms-brush': brush !== null }">
		<v-notice v-if="failure !== null" type="warning">{{ failure }}</v-notice>
		<v-notice v-else-if="!drawing || drawing.total === 0">No cells</v-notice>

		<template v-else>
			<div
				ref="surface"
				class="ms-frame"
				:class="{ 'ms-paints': editable && options.paint }"
				@pointerdown="onDown"
				@pointermove="onMove"
				@pointerup="onUp"
				@pointercancel="endPress"
				@contextmenu="onMenu"
			>
				<svg
					class="ms-grid"
					:width="drawing.width"
					:height="drawing.height"
					:viewBox="`0 0 ${drawing.width} ${drawing.height}`"
					:role="editable ? 'group' : 'img'"
					:aria-label="editable ? fieldName : summary"
					@click="onClick"
					@keydown="onKey"
					@focusin="onFocusIn"
					@focusout="ring = false"
				>
					<defs>
						<clipPath :id="`${uid}-c0`"><path :d="shapes.upright" /></clipPath>
						<clipPath :id="`${uid}-c1`"><path :d="shapes.flipped" /></clipPath>

						<g v-for="tile in drawing.tiles" :id="tile.id" :key="tile.id">
							<path
								v-if="tile.fill.pattern === 'hollow'"
								:d="tile.outline"
								:clip-path="tile.clip"
								:stroke-width="tile.marks.rim * 2"
								fill-opacity="0.15"
								:style="{ fill: tile.fill.color, stroke: tile.fill.color }"
							/>
							<path v-else :d="tile.outline" :style="{ fill: tile.fill.color }" />

							<path
								v-if="tile.fill.pattern === 'split'"
								:d="tile.marks.split"
								:clip-path="tile.clip"
								:style="{ fill: tile.fill.accent ?? undefined }"
							/>
							<circle v-else-if="tile.fill.pattern === 'dot'" :r="tile.marks.dot" :style="{ fill: tile.fill.accent ?? undefined }" />
							<path
								v-else-if="tile.fill.pattern === 'stripes'"
								:d="tile.marks.stripes"
								:clip-path="tile.clip"
								:stroke-width="tile.marks.stripeWidth"
								fill="none"
								:style="{ stroke: tile.fill.accent ?? undefined }"
							/>
						</g>
					</defs>

					<use
						v-for="cell in drawing.cells"
						:key="cell.index"
						class="ms-cell"
						:class="{ 'ms-fixed': cell.fixed }"
						:href="cell.href"
						:x="cell.x"
						:y="cell.y"
						:data-index="cell.index"
						:tabindex="editable ? (cell.index === tabStop ? 0 : -1) : undefined"
						:role="editable ? 'button' : undefined"
						:aria-label="editable ? cell.label : undefined"
						:aria-disabled="editable && cell.fixed ? 'true' : undefined"
					>
						<title v-if="cell.tip !== null">{{ cell.tip }}</title>
					</use>

					<g v-if="ringed" :transform="`translate(${ringed.x} ${ringed.y})`">
						<path class="ms-ring-under" :d="ringed.flipped ? shapes.flipped : shapes.upright" />
						<path class="ms-ring" :d="ringed.flipped ? shapes.flipped : shapes.upright" />
					</g>
				</svg>
			</div>

			<ul v-if="key.length > 0" class="ms-legend">
				<li v-for="entry in key" :key="entry.name">
					<button
						v-if="picks && entry.choice"
						type="button"
						class="ms-key"
						:class="{ 'ms-picked': entry.name === brush }"
						:aria-pressed="entry.name === brush"
						:title="entry.name === brush ? 'Put the brush away' : 'Use as the brush'"
						@click="picked = entry.name === brush ? null : entry.name"
					>
						<svg class="ms-swatch" width="14" height="14" :viewBox="shapes.box" aria-hidden="true"><use :href="entry.href" /></svg>
						<span v-text="entry.label" />
						<span class="ms-count" v-text="entry.count" />
					</button>
					<span v-else class="ms-key">
						<svg class="ms-swatch" width="14" height="14" :viewBox="shapes.box" aria-hidden="true"><use :href="entry.href" /></svg>
						<span v-text="entry.label" />
						<span class="ms-count" v-text="entry.count" />
					</span>
				</li>
			</ul>

			<Teleport to="body">
				<div
					v-if="open && dial"
					ref="veil"
					class="ms-veil"
					@pointerdown="onVeilDown"
					@pointermove="onVeilMove"
					@pointerup="onVeilUp"
					@pointercancel="onVeilCancel"
					@click="onVeilClick"
					@contextmenu.prevent="onVeilMenu"
					@keydown="onWheelKey"
				>
					<div v-show="!open.hidden" :key="open.id" class="ms-wheel" :style="{ left: `${open.x}px`, top: `${open.y}px` }">
						<svg
							:width="dial.reach * 2"
							:height="dial.reach * 2"
							:viewBox="`${-dial.reach} ${-dial.reach} ${dial.reach * 2} ${dial.reach * 2}`"
							role="menu"
							:aria-label="`${fieldName}: the brush`"
						>
							<g
								class="ms-hub"
								:class="{ 'ms-idle': brush === null, 'ms-on': open.on === HUB }"
								:data-choice="HUB"
								role="menuitem"
								aria-label="No brush"
								tabindex="-1"
								@click="pick(HUB)"
								@pointerenter="open.on = HUB"
								@pointerleave="open.on = null"
							>
								<circle class="ms-hub-disc" :r="dial.hub" />
								<path class="ms-hub-cross" :d="dial.cross" />
							</g>

							<g
								v-for="(choice, place) in dial.choices"
								:key="choice.name"
								class="ms-choice"
								:class="{ 'ms-current': choice.current, 'ms-on': open.on === place }"
								:transform="`translate(${choice.x} ${choice.y})`"
								:data-choice="place"
								role="menuitemradio"
								:aria-checked="choice.current"
								:aria-label="choice.label"
								tabindex="-1"
								@click="pick(place)"
								@pointerenter="open.on = place"
								@pointerleave="open.on = null"
							>
								<path class="ms-halo" :d="shapes.upright" :transform="`scale(${dial.halo})`" />
								<use :href="choice.href" :transform="`scale(${dial.scale})`" />
							</g>
						</svg>

						<div class="ms-wheel-label" aria-hidden="true" v-text="dialLabel" />
					</div>
				</div>
			</Teleport>
		</template>
	</div>
</template>

<style scoped>
.mosaic {
	display: flex;
	flex-direction: column;
	gap: 0.75rem;
	min-inline-size: 0;
}

.ms-frame {
	margin: -3px;
	padding: 3px;
	overflow-x: auto;
	user-select: none;
}

.ms-frame.ms-paints {
	touch-action: none;
}

.ms-brush .ms-frame {
	cursor: crosshair;
}

.ms-grid {
	display: block;
	overflow: visible;
}

.ms-cell {
	outline: none;
}

.ms-editable:not(.ms-brush) .ms-cell:not(.ms-fixed) {
	cursor: pointer;
}

.ms-editable .ms-cell:not(.ms-fixed):hover {
	opacity: 0.7;
}

.ms-ring-under,
.ms-ring {
	fill: none;
	pointer-events: none;
}

.ms-ring-under {
	stroke: var(--theme--background);
	stroke-width: 5;
}

.ms-ring {
	stroke: var(--theme--primary);
	stroke-width: 2;
}

.ms-legend {
	display: flex;
	flex-wrap: wrap;
	gap: 0.25rem 0.5rem;
	margin: 0 -0.375rem;
	padding: 0;
	color: var(--theme--foreground-subdued);
	line-height: 1.25rem;
	list-style: none;
}

.ms-key {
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

button.ms-key {
	cursor: pointer;
}

button.ms-key:hover {
	border-color: var(--theme--form--field--input--border-color-hover);
}

button.ms-key.ms-picked {
	color: var(--theme--foreground);
	background-color: var(--theme--primary-background);
	border-color: var(--theme--primary);
}

.ms-swatch {
	flex: none;
}

.ms-count {
	color: var(--theme--foreground);
	font-variant-numeric: tabular-nums;
}

.ms-veil {
	position: fixed;
	inset: 0;
	z-index: 2000;
	user-select: none;
	touch-action: none;
}

.ms-wheel {
	position: fixed;
	background-color: var(--theme--popover--menu--background);
	border-radius: 50%;
	box-shadow: var(--theme--popover--menu--box-shadow);
	transform: translate(-50%, -50%);
	animation: ms-open var(--fast, 125ms) var(--transition, ease);
}

.ms-wheel svg {
	display: block;
	overflow: visible;
}

.ms-choice,
.ms-hub {
	outline: none;
	cursor: pointer;
}

.ms-halo {
	fill: none;
	stroke: transparent;
	stroke-width: 2;
	vector-effect: non-scaling-stroke;
}

.ms-current .ms-halo {
	stroke: var(--theme--foreground-subdued);
}

.ms-on .ms-halo,
.ms-choice:focus-visible .ms-halo {
	stroke: var(--theme--primary);
}

.ms-hub-disc {
	fill: var(--theme--background-normal);
	stroke: transparent;
	stroke-width: 2;
}

.ms-hub-cross {
	fill: none;
	stroke: var(--theme--foreground);
	stroke-width: 2;
	stroke-linecap: round;
}

.ms-hub.ms-idle {
	opacity: 0.45;
}

.ms-hub.ms-on .ms-hub-disc,
.ms-hub:focus-visible .ms-hub-disc {
	stroke: var(--theme--primary);
}

.ms-wheel-label {
	position: absolute;
	inset-block-start: calc(100% + 6px);
	inset-inline-start: 50%;
	padding: 2px 10px;
	color: var(--theme--foreground);
	white-space: nowrap;
	background-color: var(--theme--popover--menu--background);
	border-radius: var(--theme--border-radius);
	box-shadow: var(--theme--popover--menu--box-shadow);
	transform: translateX(-50%);
	pointer-events: none;
}

.ms-wheel-label:empty {
	display: none;
}

@keyframes ms-open {
	from {
		transform: translate(-50%, -50%) scale(0.6);
		opacity: 0;
	}
}

@media (prefers-reduced-motion: reduce) {
	.ms-wheel {
		animation: none;
	}
}
</style>
