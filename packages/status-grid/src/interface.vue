<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { MAX_CHOICES, aligned, columnsThatFit, frame, marks, neighbour, outline, reach, wheel as wheelOf } from './layout';
import { PAGE, assigned, dragged, read, scaled, seeThrough, sizeText, stepped, tally } from './grid';
import type { Fill } from './grid';
import { readOptions } from './options';

/**
 * The Status Grid interface.
 *
 * One SVG drawing. Every look a cell can have (a fill, and for triangles the way it points) is drawn once, in
 * `<defs>`, and each cell is a `<use>` of one of them at its place, so a status grid of some thousand cells is some
 * thousand elements and no more. A cell which is drawn smaller than its place is two elements: the outline of the
 * place, which is what the pointer meets and what the keys focus, and the look, scaled around the centre. So is a
 * cell whose background shows through it.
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
 * press on the cells beside an open wheel does not move that one, it opens another.
 *
 * **With a brush, a right click puts it away** and opens nothing, and so does Escape on a cell. The long press
 * still opens the wheel, to change one brush for another.
 *
 * **Sizes are dragged,** where the option `resize` is on. Without a brush, a press on a cell which moves up or to
 * the right makes the cell larger, and one which moves down or to the left makes it smaller, ten times finer with
 * Shift; the plus and the minus key do it by a step, Page Up and Page Down by ten. The size of a cell is a number
 * in the range of the field, as the Meter of this repository has one, and is set on the steps of that range. With a brush the drag paints, so the two never meet: the
 * brush is put away to resize.
 *
 * **The tooltip** of a cell is drawn here and is not the browser's, which would wait a second. It stands above the
 * cell the pointer is on, or the one the keys have focused, and says the text of the cell and, where the sizes of
 * the cells say something, its size. It is gone the moment the pointer leaves the cell, and one which appears is
 * always a new element, so its animation plays every time. A drag, a scroll and an open wheel take it away, but a
 * drag which resizes puts the size alone in its place, which follows the drag.
 *
 * **A press which does not move changes nothing to look at:** not the cell, not the pointer, not the tooltip and
 * not the box. So the pointer is not captured when it comes down, which would take the hover from the cell under
 * it. A press is followed on the window instead, and the frame captures the pointer only once the press has
 * become a drag. A press is a click once it ends on the cell it began on, without a long press or a drag in
 * between. The `click` event is left to what has no pointer, such as a screen reader which activates a cell.
 *
 * The form passes `value`, `disabled`, `nonEditable` and the field itself (`fieldData`) to every interface, and the
 * field's options as further props. The options are typed as `unknown`: they arrive as the schema stores them, and
 * `readOptions` makes sense of them. Attributes do not fall through. A field which is read-only takes no click, no
 * press and no key, whatever its options say.
 *
 * The styles have no comments of their own, since the build keeps a comment of a style block in the bundle:
 *
 * - The cells and the legend stand in a box with the border of the app's inputs, which answers to the pointer as
 *   theirs does where the field can be changed, and to the focus of the keys alone: a click must not light it. A notice stands without the box. The width the
 *   cells may take is that of the element inside the box (`root`), which has no padding of its own.
 * - A cell which is smaller than its place, or which has a background that shows through it, is the outline of
 *   the place with the look in it. That outline has no fill of its own: it takes the one of the cell (`fill` is
 *   inherited into what a `<use>` draws), which is see-through unless the cell has a background.
 * - The frame scrolls sideways when a value asks for more cells in a row than fit. Its padding, taken back by a
 *   margin, leaves room for the focus ring of a cell at the edge.
 * - The focus ring is a path of its own in the outline of the cell, on a wider line in the colour of the page, so
 *   it shows on any colour of cell. A CSS outline would be a rectangle around a hexagon. The app draws such an
 *   outline around whatever the keys focus, by a rule which outweighs a class alone: the cells and the parts of
 *   the wheel, which show the focus in their own shape, turn it off with `:focus-visible` in the selector.
 * - The wheel and the tooltip are moved to the end of the page (`Teleport`), since the frame, a drawer or a group
 *   would cut them off. The wheel is laid over everything by a veil: a click outside the wheel closes it and ends
 *   on the veil, so it does nothing to what lies under it. The wheel takes the look of the app's menus from their
 *   tokens. The tooltip is in the colours of the page turned round, as the app's own tooltips are, and no pointer
 *   meets it. Its arrow is a triangle of borders which points at the cell: `--sg-arrow` moves it back over the
 *   cell where the tooltip was moved to stay in the window. The arrow reaches a pixel into the tooltip: set edge
 *   to edge, the two leave a faint line between them wherever the tooltip stands between two pixels.
 * - With a brush the pointer is a crosshair over the cells, and the brush's entry of the legend is framed. Where a
 *   drag would resize, the pointer over a cell is the arrow which points both ways along the diagonal, and it
 *   stays that arrow wherever a drag which resizes takes it.
 * - While a drag over the cells paints or resizes, the frame takes touches for itself (`touch-action: none`): a
 *   finger which drags over it does not scroll the page. That is with a brush, and wherever sizes can be changed.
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
	paint?: unknown;
	resize?: unknown;
	sensitivity?: unknown;
	sizePrefix?: unknown;
	sizeSuffix?: unknown;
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
/** How much of a colour its tint has: what takes the place of a second colour where a fill has only one. */
const TINT = 0.15;

const uid = useId();
const root = ref<HTMLElement | null>(null);
const surface = ref<HTMLElement | null>(null);
const plot = ref<SVGSVGElement | null>(null);
const veil = ref<HTMLElement | null>(null);
const bubble = ref<HTMLElement | null>(null);

const options = computed(() => readOptions(props));
const reading = computed(() =>
	read(props.value, options.value.presets, options.value.count, {
		background: options.value.background,
		min: options.value.min,
		max: options.value.max,
	}),
);
const grid = computed(() => (reading.value.ok ? reading.value.grid : null));
const failure = computed(() => (reading.value.ok ? null : reading.value.message));

const fieldName = computed(() => (typeof props.fieldData?.name === 'string' && props.fieldData.name !== '' ? props.fieldData.name : 'Status Grid'));

// A field which is read-only is a reading, whatever its options say.
const unlocked = computed(() => !props.disabled && !props.nonEditable);

// The width the cells may take. Measured before the first paint, so a status grid which fills the width is never drawn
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

	// The tooltip stands at a fixed place of the window, so it goes when the page under it moves.
	window.addEventListener('scroll', hideTip, true);
});

const shapes = computed(() => {
	const { shape, size, staggered } = options.value.tiling;

	// What the patterns draw, for each way a cell points and each angle a fill names: worked out once, however many
	// looks share it and however often the cells are drawn again.
	const known = new Map<string, ReturnType<typeof marks>>();

	return {
		upright: outline(shape, size, false),
		flipped: outline(shape, size, true),
		marks(flipped: boolean, angle: number | null) {
			const key = `${flipped ? 1 : 0} ${angle ?? ''}`;
			let drawn = known.get(key);

			if (!drawn) {
				// The stripes are one pattern over the whole grid, so they depend on how the cells stand.
				drawn = marks(shape, size, flipped, angle, staggered);
				known.set(key, drawn);
			}

			return drawn;
		},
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
	const current = grid.value;
	if (!current) return null;

	const { tiling } = options.value;
	const columns = current.columns ?? options.value.columns ?? columnsThatFit(tiling, available.value);
	const placed = frame(tiling, columns, current.cells.length);

	const tiles = new Map<string, Tile>();

	function tileOf(fill: Fill, flipped: boolean): string {
		// The angle as the shape draws it: two which are drawn alike are one look.
		const angle = aligned(tiling.shape, fill.angle);
		const key = `${fill.pattern} ${fill.color} ${fill.accent ?? ''} ${angle ?? ''} ${flipped ? 1 : 0}`;
		let tile = tiles.get(key);

		if (!tile) {
			tile = {
				id: `${uid}-t${tiles.size}`,
				fill,
				outline: flipped ? shapes.value.flipped : shapes.value.upright,
				clip: `url(#${uid}-c${flipped ? 1 : 0})`,
				marks: shapes.value.marks(flipped, angle),
			};
			tiles.set(key, tile);
		}

		return `#${tile.id}`;
	}

	const total = current.cells.length;
	const cells = [];

	// Whether the sizes of the cells say something: they can be changed, or one of them is not the full size. Then
	// every cell says its size, in its tooltip and to a screen reader.
	const measured = options.value.resize || current.cells.some((cell) => cell !== null && cell.share !== 1);
	const { sizePrefix, sizeSuffix } = options.value;

	for (let index = 0; index < total; index++) {
		const cell = current.cells[index];
		const place = placed.places[index];
		if (!cell || !place) continue;

		const text = cell.tip ?? cell.state;
		const whole = cell.share >= 1;
		const size = measured ? sizeText(cell.scale, sizePrefix, sizeSuffix) : null;
		const look = tileOf(cell.fill, place.flipped);

		// The background is behind the cell at any size. It is left out only where none of it would show: behind a
		// cell at its full size which is not see-through. Drawn there, it would edge the cell with a faint line.
		const background = cell.background !== null && (!whole || seeThrough(cell.fill)) ? cell.background : null;

		// A cell at its full size, with nothing behind it, is its look. Any other is the outline of its place, in
		// the colour of its background, with the look in it.
		const seated = !whole || background !== null;

		cells.push({
			index,
			x: place.x,
			y: place.y,
			flipped: place.flipped,
			href: seated ? `#${uid}-h${place.flipped ? 1 : 0}` : look,
			look: !seated || cell.share <= 0 ? null : look,
			scale: cell.scale,
			// Four decimals are finer than a screen draws.
			share: Math.round(cell.share * 10000) / 10000,
			background,
			tip: cell.tip,
			size,
			label: `Cell ${index + 1} of ${total}${text === null ? '' : `: ${text}`}${size === null ? '' : `, ${size}`}`,
			state: cell.state,
			lockState: cell.lockState,
			lockScale: cell.lockScale,
			minScale: cell.minScale,
			maxScale: cell.maxScale,
		});
	}

	const counts = tally(current);
	const legend = current.states
		// What can be painted, what a cell is in, and what a writer may yet give.
		.filter((state) => current.choices.includes(state.name) || counts.has(state.name) || state.reserved)
		.map((state) => ({
			name: state.name,
			label: state.tip ?? state.name,
			href: tileOf(state.fill, false),
			count: counts.get(state.name) ?? 0,
			// Only a choice can be given by hand, so only such a one can be the brush.
			choice: current.choices.includes(state.name),
		}));

	// What the wheel offers: the choices, in their order.
	const choices = current.choices.flatMap((name) => legend.filter((entry) => entry.name === name));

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

// What a screen reader is told about a status grid which is only a reading: how many cells, and how many in each state.
const summary = computed(() => {
	const drawn = drawing.value;
	if (!drawn) return fieldName.value;

	const parts = drawn.legend.filter((entry) => entry.count > 0).map((entry) => `${entry.count} ${entry.label}`);
	return `${fieldName.value}: ${drawn.cells.length} cells${parts.length > 0 ? `. ${parts.join(', ')}` : ''}`;
});

// The box is drawn around cells, not around a notice.
const boxed = computed(() => failure.value === null && (drawing.value?.total ?? 0) > 0);

// Whether there is a brush to pick: the field can be changed, painting is not turned off, and there are choices,
// but not more than a wheel shows.
const picks = computed(() => {
	const count = drawing.value?.choices.length ?? 0;
	return unlocked.value && options.value.paint && count > 0 && count <= MAX_CHOICES;
});

// Whether a drag resizes a cell.
const sizes = computed(() => unlocked.value && options.value.resize && (drawing.value?.cells.length ?? 0) > 0);

// Whether anything can be changed by hand: the cells are then buttons, and one of them is in the order of the Tab key.
const editable = computed(() => picks.value || sizes.value);

interface Locks {
	state: string | null;
	lockState: boolean;
	lockScale: boolean;
	minScale: number;
	maxScale: number;
}

/** A cell a drag resizes: one whose size is not locked, and whose limits leave it room. */
function sizable(cell: Locks): boolean {
	return sizes.value && !cell.lockScale && cell.maxScale > cell.minScale;
}

/** A cell nothing can be done to: it cannot be painted, and it cannot be resized. */
function fixed(cell: Locks): boolean {
	return !sizable(cell) && !(picks.value && cell.state !== null && !cell.lockState);
}

// The brush as it was picked, and the brush which counts: a state which is no choice any more, or a field which
// cannot be painted any more, has none.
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

/** The cell of this status grid under a point of the window, if any. Under the open wheel there is none. */
function cellAt(x: number, y: number): number | null {
	const element = document.elementFromPoint(x, y);
	return element && root.value?.contains(element) ? indexOf(element) : null;
}

function focusCell(index: number) {
	root.value?.querySelector<SVGElement>(`[data-index="${index}"]`)?.focus({ preventScroll: true });
}

/** Where a cell is in the window: its centre, and how far it reaches up and down from there. */
function placeOf(index: number): { x: number; y: number; up: number; down: number } | null {
	const cell = drawing.value?.byIndex.get(index);
	const box = plot.value?.getBoundingClientRect();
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
	if (!tip.value || !cell) return null;
	if (tip.value.sizeOnly) return cell.size;

	return [cell.tip, cell.size].filter((part) => part !== null).join(' \u00b7 ') || null;
});

function showTip(index: number, sizeOnly = false) {
	if (tip.value?.index === index && tip.value.sizeOnly === sizeOnly) return;

	const cell = options.value.tooltip ? drawing.value?.byIndex.get(index) : undefined;
	const speaks = cell !== undefined && (cell.size !== null || (!sizeOnly && cell.tip !== null));
	const place = speaks ? placeOf(index) : null;
	if (!place) {
		tip.value = null;
		return;
	}

	const below = place.y - place.up < 48;
	tip.value = { id: ++tips, index, sizeOnly, x: place.x, y: below ? place.y + place.down + TIP_GAP : place.y - place.up - TIP_GAP, below, nudge: 0, arrow: 0 };

	void nextTick(() => {
		const box = bubble.value?.getBoundingClientRect();
		if (!box || !tip.value) return;

		const nudge = Math.max(0, 8 - box.left) - Math.max(0, box.right - (window.innerWidth - 8));
		// The arrow stays on the bubble, clear of its round corners.
		const limit = Math.max(0, box.width / 2 - 10);

		tip.value.nudge = nudge;
		tip.value.arrow = Math.min(limit, Math.max(-limit, -nudge));
	});
}

function hideTip() {
	tip.value = null;
}

/** What a click, Enter or Space does to a cell with a brush: it gives the cell the state of the brush. */
function act(index: number) {
	const current = grid.value;
	if (!current || brush.value === null) return;

	const next = assigned(props.value, current, index, brush.value);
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

	const { size, shape } = options.value.tiling;
	const laid = wheelOf(drawn.choices.length, size, shape);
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

	const span = wheelOf(drawn.choices.length, options.value.tiling.size, options.value.tiling.shape).reach;
	const within = (value: number, low: number, high: number) => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, value)));

	hideTip();

	open.value = {
		id: ++opened,
		x: within(x, span + 8, window.innerWidth - span - 8),
		y: within(y, span + 8, window.innerHeight - span - 40),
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
	return target instanceof Element && target.closest('.sg-wheel') !== null;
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

// A press which has not ended: where it began, what a drag of it does, and what it has become.
interface Press {
	pointer: number;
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
	if (press.target?.hasPointerCapture(press.pointer)) press.target.releasePointerCapture(press.pointer);
	press = null;
	dragging.value = null;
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
	if (!drawn || !editable.value || event.button !== 0 || press || open.value) return;

	const index = indexOf(event.target);
	const cell = index === null ? undefined : drawn.byIndex.get(index);
	const target = event.currentTarget instanceof Element ? event.currentTarget : null;

	if (index !== null) active.value = index;

	// With a brush a drag paints. Without one it resizes the cell it began on, where that is allowed.
	let mode: Press['mode'] = null;
	if (brush.value !== null) mode = 'paint';
	else if (cell && sizable(cell)) mode = 'size';

	press = {
		pointer: event.pointerId,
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
		working: props.value,
		scale: cell?.scale ?? options.value.max,
		least: cell?.minScale ?? options.value.min,
		most: cell?.maxScale ?? options.value.max,
	};

	// The press is followed on the window: it may end anywhere, and the frame does not hold the pointer yet.
	window.addEventListener('pointermove', onMove, true);
	window.addEventListener('pointerup', onUp, true);
	window.addEventListener('pointercancel', onCancel, true);

	// A press which holds still opens the wheel and is over: the wheel waits for a click of its own, so the button
	// can be let go without picking anything.
	if (picks.value) {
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

	if (ended.mode === 'paint' && !ended.moved && ended.origin !== null && cellAt(event.clientX, event.clientY) === ended.origin) act(ended.origin);

	// After a drag the tooltip is that of the cell the pointer was let go on, if it is on one.
	if (ended.seized) {
		const over = event.pointerType === 'touch' ? null : cellAt(event.clientX, event.clientY);

		hideTip();
		if (over !== null) showTip(over);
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

// A click without a pointer, as a screen reader sends it: it paints with the brush, or without one opens the
// wheel. A click of a pointer was dealt with when it was let go.
function onClick(event: MouseEvent) {
	const index = indexOf(event.target);
	if (index === null || event.detail !== 0 || !editable.value) return;

	active.value = index;
	if (brush.value !== null) act(index);
	else openAt(index);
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

	// Enter and Space paint with the brush. Without one they open the wheel, where one is picked.
	if (event.key === 'Enter' || event.key === ' ') {
		event.preventDefault();
		if (brush.value !== null) act(index);
		else openAt(index);
		return;
	}

	// The plus and the minus key resize by one step, the plus also where it is typed without Shift, and Page Up
	// and Page Down by ten. They count from the step the cell is on.
	const steps = ['+', '='].includes(event.key) ? 1 : ['-', '_'].includes(event.key) ? -1 : event.key === 'PageUp' ? PAGE : event.key === 'PageDown' ? -PAGE : 0;

	if (sizes.value && steps !== 0 && !event.ctrlKey && !event.metaKey && !event.altKey) {
		event.preventDefault();

		const cell = drawn.byIndex.get(index);
		const current = grid.value;
		const { min, step } = options.value;
		const next = cell && current ? scaled(props.value, current, index, stepped(cell.scale, steps, min, step), step) : null;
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

	// A cell the keys have reached shows its tooltip as one under the pointer does.
	if (ring.value) showTip(index);
}

// A cell the keys leave takes its tooltip with it. A click on another cell moves the focus as well, and must not
// take away the tooltip the pointer has brought up there.
function onFocusOut() {
	if (ring.value) hideTip();
	ring.value = false;
}

// A field which turns read-only, or whose states change under the open wheel, loses the wheel.
watch([picks, () => drawing.value?.choices.length], () => closeWheel(false));

onBeforeUnmount(() => {
	observer?.disconnect();
	window.removeEventListener('scroll', hideTip, true);
	endPress();
	endVeilPress();
	closeWheel(false);
});
</script>

<template>
	<div
		class="status-grid"
		:class="{ 'sg-boxed': boxed, 'sg-off': disabled, 'sg-editable': editable, 'sg-brush': brush !== null, 'sg-sizes': sizes && brush === null, 'sg-resizing': dragging === 'size' }"
	>
		<div ref="root" class="sg-body">
			<v-notice v-if="failure !== null" type="warning">{{ failure }}</v-notice>
			<v-notice v-else-if="!drawing || drawing.total === 0">No cells</v-notice>

			<template v-else>
				<div
					ref="surface"
					class="sg-frame"
					:class="{ 'sg-drags': brush !== null || sizes }"
					@pointerdown="onDown"
					@pointermove="onHover"
					@pointerleave="onLeave"
					@contextmenu="onMenu"
				>
					<svg
						ref="plot"
						class="sg-svg"
						:width="drawing.width"
						:height="drawing.height"
						:viewBox="`0 0 ${drawing.width} ${drawing.height}`"
						:role="editable ? 'group' : 'img'"
						:aria-label="editable ? fieldName : summary"
						@click="onClick"
						@keydown="onKey"
						@focusin="onFocusIn"
						@focusout="onFocusOut"
					>
						<defs>
							<clipPath :id="`${uid}-c0`"><path :d="shapes.upright" /></clipPath>
							<clipPath :id="`${uid}-c1`"><path :d="shapes.flipped" /></clipPath>
							<path :id="`${uid}-h0`" :d="shapes.upright" pointer-events="all" />
							<path :id="`${uid}-h1`" :d="shapes.flipped" pointer-events="all" />

							<g v-for="tile in drawing.tiles" :id="tile.id" :key="tile.id">
								<path
									v-if="tile.fill.pattern === 'hollow'"
									:d="tile.outline"
									:clip-path="tile.clip"
									:stroke-width="tile.marks.rim * 2"
									:fill-opacity="tile.fill.accent === null ? TINT : undefined"
									:style="{ fill: tile.fill.accent ?? tile.fill.color, stroke: tile.fill.color }"
								/>
								<path v-else-if="tile.fill.pattern === 'solid'" :d="tile.outline" :style="{ fill: tile.fill.color }" />

								<template v-else-if="tile.fill.accent !== null">
									<path :d="tile.outline" :style="{ fill: tile.fill.color }" />
									<path v-if="tile.fill.pattern === 'split'" :d="tile.marks.split" :clip-path="tile.clip" :style="{ fill: tile.fill.accent }" />
									<path v-else-if="tile.fill.pattern === 'checker'" :d="tile.marks.checker" :clip-path="tile.clip" :style="{ fill: tile.fill.accent }" />
									<circle v-else-if="tile.fill.pattern === 'dot'" :r="tile.marks.dot" :style="{ fill: tile.fill.accent }" />
									<path
										v-else
										:d="tile.marks.stripes"
										:clip-path="tile.clip"
										:stroke-width="tile.marks.stripeWidth"
										fill="none"
										:style="{ stroke: tile.fill.accent }"
									/>
								</template>

								<template v-else>
									<path :d="tile.outline" :fill-opacity="TINT" :style="{ fill: tile.fill.color }" />
									<path v-if="tile.fill.pattern === 'split'" :d="tile.marks.first.split" :clip-path="tile.clip" :style="{ fill: tile.fill.color }" />
									<path v-else-if="tile.fill.pattern === 'checker'" :d="tile.marks.first.checker" :clip-path="tile.clip" :style="{ fill: tile.fill.color }" />
									<path v-else-if="tile.fill.pattern === 'dot'" :d="tile.marks.first.dot" fill-rule="evenodd" :style="{ fill: tile.fill.color }" />
									<path
										v-else
										:d="tile.marks.stripes"
										:clip-path="tile.clip"
										:stroke-width="tile.marks.stripeWidth"
										fill="none"
										:style="{ stroke: tile.fill.color }"
									/>
								</template>
							</g>
						</defs>

						<template v-for="cell in drawing.cells" :key="cell.index">
							<use
								class="sg-cell"
								:class="{ 'sg-fixed': fixed(cell), 'sg-sized': sizable(cell) }"
								:href="cell.href"
								:x="cell.x"
								:y="cell.y"
								:data-index="cell.index"
								:tabindex="editable ? (cell.index === tabStop ? 0 : -1) : undefined"
								:role="editable ? 'button' : undefined"
								:aria-label="editable ? cell.label : undefined"
								:aria-disabled="editable && fixed(cell) ? 'true' : undefined"
								:style="cell.background !== null ? { fill: cell.background } : undefined"
							/>
							<use v-if="cell.look !== null" class="sg-look" :href="cell.look" :transform="`translate(${cell.x} ${cell.y}) scale(${cell.share})`" />
						</template>

						<g v-if="ringed" :transform="`translate(${ringed.x} ${ringed.y})`">
							<path class="sg-ring-under" :d="ringed.flipped ? shapes.flipped : shapes.upright" />
							<path class="sg-ring" :d="ringed.flipped ? shapes.flipped : shapes.upright" />
						</g>
					</svg>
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
						<div v-show="!open.hidden" :key="open.id" class="sg-wheel" :style="{ left: `${open.x}px`, top: `${open.y}px` }">
							<svg
								:width="dial.reach * 2"
								:height="dial.reach * 2"
								:viewBox="`${-dial.reach} ${-dial.reach} ${dial.reach * 2} ${dial.reach * 2}`"
								role="menu"
								:aria-label="`${fieldName}: the brush`"
							>
								<g
									class="sg-hub"
									:class="{ 'sg-idle': brush === null, 'sg-on': open.on === HUB }"
									:data-choice="HUB"
									role="menuitem"
									aria-label="No brush"
									tabindex="-1"
									@click="pick(HUB)"
									@pointerenter="open.on = HUB"
									@pointerleave="open.on = null"
								>
									<circle class="sg-hub-disc" :r="dial.hub" />
									<path class="sg-hub-cross" :d="dial.cross" />
								</g>

								<g
									v-for="(choice, place) in dial.choices"
									:key="choice.name"
									class="sg-choice"
									:class="{ 'sg-current': choice.current, 'sg-on': open.on === place }"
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

.sg-svg {
	display: block;
	overflow: visible;
}

.sg-cell,
.sg-cell:focus-visible {
	outline: none;
}

.sg-cell {
	fill: transparent;
}

.sg-look {
	pointer-events: none;
}

.sg-sizes .sg-cell.sg-sized,
.sg-resizing .sg-frame {
	cursor: nesw-resize;
}

.sg-editable .sg-cell:not(.sg-fixed):hover,
.sg-editable .sg-cell:not(.sg-fixed):hover + .sg-look {
	opacity: 0.7;
}

.sg-ring-under,
.sg-ring {
	fill: none;
	pointer-events: none;
}

.sg-ring-under {
	stroke: var(--theme--background);
	stroke-width: 5;
}

.sg-ring {
	stroke: var(--theme--primary);
	stroke-width: 2;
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
}

.sg-choice,
.sg-hub {
	cursor: pointer;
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
</style>
