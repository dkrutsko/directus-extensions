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
 * A cell is changed in three ways, all of which store the value with that cell in another state:
 *
 * - **A click** moves it to its next state; with Shift, to the one before. So do Enter and Space.
 * - **A long press** (or a right click, or Alt with the Down key) opens the selection wheel: every state of the
 *   cycle around the cell. Keeping the button down, moving onto a choice and letting go picks it; letting go at
 *   once leaves the wheel open for a click. The option `wheel` turns it off.
 * - **A drag** from one cell over others paints them in the state of the first, where the option `paint` is on.
 *
 * The pointer is followed by pointer events on the drawing, which captures the pointer: a press is only a click
 * once it ends on the cell it began on, without a long press or a painted cell in between. The `click` event is
 * left to what has no pointer, such as a screen reader which activates a cell.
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
 * - Where the paintbrush is on, the drawing takes touches for itself (`touch-action: none`): a finger which drags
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

const uid = useId();
const root = ref<HTMLElement | null>(null);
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
		marks: marks(shape, size),
		// Room for the tallest outline around its centre: the corner of a hexagon is 0.58 of its width away.
		box: `${-size * 0.6} ${-size * 0.6} ${size * 1.2} ${size * 1.2}`,
	};
});

interface Tile {
	id: string;
	fill: Fill;
	outline: string;
	clip: string;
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

function change(index: number, step: 1 | -1) {
	if (!editable.value || !mosaic.value) return;

	const next = cycled(props.value, mosaic.value, index, step);
	if (next !== null) emit('input', next);
}

// The selection wheel: which cell it is open for, where its centre is in the window, and the choice the pointer
// or the keys are on.
const open = ref<{ index: number; x: number; y: number; on: number | null } | null>(null);

const dial = computed(() => {
	const drawn = drawing.value;
	const at = open.value;
	if (!drawn || !at) return null;

	const { size } = options.value.grid;
	const laid = wheelOf(drawn.choices.length, size);
	const cell = drawn.byIndex.get(at.index);
	const scale = laid.item / size;

	const choices = drawn.choices.map((choice, place) => ({
		...choice,
		x: laid.spots[place]?.x ?? 0,
		y: laid.spots[place]?.y ?? 0,
		current: cell?.state === choice.name,
	}));

	return {
		reach: laid.reach,
		scale,
		halo: (laid.item + 6) / size,
		hub: cell?.href ?? null,
		choices,
		current: choices.findIndex((choice) => choice.current),
		name: `${fieldName.value}: the state of cell ${at.index + 1}`,
	};
});

const dialLabel = computed(() => {
	const shown = dial.value;
	if (!shown || !open.value) return '';

	return shown.choices[open.value.on ?? shown.current]?.label ?? '';
});

/** A cell has a wheel when it can change and there is more than one state to pick from, and not too many. */
function hasWheel(index: number): boolean {
	const drawn = drawing.value;
	if (!drawn || !editable.value || !options.value.wheel) return false;

	return drawn.byIndex.get(index)?.fixed === false && drawn.choices.length > 1 && drawn.choices.length <= MAX_CHOICES;
}

function openWheel(index: number) {
	const drawn = drawing.value;
	const box = root.value?.querySelector(`[data-index="${index}"]`)?.getBoundingClientRect();
	if (!drawn || !box || !hasWheel(index)) return;

	// The wheel stands around its cell, moved as far as it takes to stay in the window with its label under it.
	const { reach } = wheelOf(drawn.choices.length, options.value.grid.size);
	const within = (value: number, low: number, high: number) => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, value)));

	active.value = index;
	open.value = {
		index,
		x: within(box.left + box.width / 2, reach + 8, window.innerWidth - reach - 8),
		y: within(box.top + box.height / 2, reach + 8, window.innerHeight - reach - 40),
		on: null,
	};

	window.addEventListener('scroll', shutWheel, true);
	window.addEventListener('resize', shutWheel);

	void nextTick(() => {
		const current = veil.value?.querySelector<SVGElement>('[aria-checked="true"]') ?? veil.value?.querySelector<SVGElement>('[data-choice]');
		current?.focus({ preventScroll: true });
	});
}

function closeWheel(refocus = true) {
	const at = open.value;
	if (!at) return;

	open.value = null;
	window.removeEventListener('scroll', shutWheel, true);
	window.removeEventListener('resize', shutWheel);

	if (refocus) void nextTick(() => focusCell(at.index));
}

// The wheel stands at a fixed place of the window, so it goes when the page under it moves.
function shutWheel() {
	closeWheel(false);
}

function choose(place: number) {
	const at = open.value;
	const name = drawing.value?.choices[place]?.name;

	if (at && name !== undefined && mosaic.value && editable.value) {
		const next = assigned(props.value, mosaic.value, at.index, name);
		if (next !== null) emit('input', next);
	}

	closeWheel();
}

function choiceAt(x: number, y: number): number | null {
	const element = document.elementFromPoint(x, y)?.closest('[data-choice]');
	if (!element || !veil.value?.contains(element)) return null;

	const place = Number(element.getAttribute('data-choice'));
	return Number.isInteger(place) ? place : null;
}

function turnTo(place: number) {
	const count = dial.value?.choices.length ?? 0;
	if (!open.value || count === 0) return;

	const next = (place + count) % count;
	open.value.on = next;
	veil.value?.querySelector<SVGElement>(`[data-choice="${next}"]`)?.focus({ preventScroll: true });
}

function onWheelKey(event: KeyboardEvent) {
	const shown = dial.value;
	if (!open.value || !shown) return;

	const on = open.value.on ?? Math.max(0, shown.current);

	switch (event.key) {
		case 'Escape':
		case 'Tab':
			closeWheel();
			break;
		case 'ArrowRight':
		case 'ArrowDown':
			turnTo(on + 1);
			break;
		case 'ArrowLeft':
		case 'ArrowUp':
			turnTo(on - 1);
			break;
		case 'Home':
			turnTo(0);
			break;
		case 'End':
			turnTo(shown.choices.length - 1);
			break;
		case 'Enter':
		case ' ':
			choose(on);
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
	origin: number;
	x: number;
	y: number;
	lastX: number;
	lastY: number;
	/** The state the drag paints with: that of the cell the press began on, where a click could give it too. */
	brush: string | null;
	painting: boolean;
	/** The long press came, and the wheel is open under the pointer. */
	held: boolean;
	timer: number | undefined;
	/** The value as the drag has painted it so far: the form hands the new value back later than the pointer moves. */
	working: unknown;
}

let press: Press | null = null;

function endPress(event?: PointerEvent) {
	if (!press) return;

	window.clearTimeout(press.timer);
	if (event && event.currentTarget instanceof Element && event.currentTarget.hasPointerCapture(press.pointer)) {
		event.currentTarget.releasePointerCapture(press.pointer);
	}
	press = null;
}

function onDown(event: PointerEvent) {
	const index = indexOf(event.target);
	const drawn = drawing.value;
	if (index === null || !drawn || !editable.value || event.button !== 0 || press || open.value) return;

	const cell = drawn.byIndex.get(index);
	if (!cell) return;

	active.value = index;
	if (event.currentTarget instanceof Element) event.currentTarget.setPointerCapture(event.pointerId);

	press = {
		pointer: event.pointerId,
		origin: index,
		x: event.clientX,
		y: event.clientY,
		lastX: event.clientX,
		lastY: event.clientY,
		brush: options.value.paint && cell.state !== null && mosaic.value?.cycle.includes(cell.state) ? cell.state : null,
		painting: false,
		held: false,
		timer: undefined,
		working: props.value,
	};

	if (hasWheel(index)) {
		press.timer = window.setTimeout(() => {
			if (!press || press.painting) return;
			press.held = true;
			openWheel(index);
		}, LONG_PRESS);
	}
}

/** Paints every cell on the way from where the pointer was to where it is: a fast drag skips over cells otherwise. */
function paintTo(x: number, y: number) {
	const current = mosaic.value;
	if (!press || press.brush === null || !current) return;

	const { size, gap } = options.value.grid;
	const steps = Math.min(400, Math.max(1, Math.ceil(Math.hypot(x - press.lastX, y - press.lastY) / ((size + gap) / 2))));
	let changed = false;

	for (let step = 1; step <= steps; step++) {
		const index = cellAt(press.lastX + ((x - press.lastX) * step) / steps, press.lastY + ((y - press.lastY) * step) / steps);
		if (index === null || index === press.origin) continue;

		const next = assigned(press.working, current, index, press.brush);
		if (next !== null) {
			press.working = next;
			changed = true;
		}
	}

	if (changed) emit('input', press.working);
}

function onMove(event: PointerEvent) {
	if (!press || event.pointerId !== press.pointer) return;

	if (press.held) {
		if (open.value) open.value.on = choiceAt(event.clientX, event.clientY);
		return;
	}

	// A pointer which wanders off is not holding still: the long press is called off.
	if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > SLOP) window.clearTimeout(press.timer);

	if (press.brush !== null) {
		if (!press.painting) {
			const over = cellAt(event.clientX, event.clientY);
			if (over !== null && over !== press.origin) {
				press.painting = true;
				window.clearTimeout(press.timer);
			}
		}

		if (press.painting) paintTo(event.clientX, event.clientY);
	}

	press.lastX = event.clientX;
	press.lastY = event.clientY;
}

function onUp(event: PointerEvent) {
	if (!press || event.pointerId !== press.pointer) return;

	const ended = press;
	endPress(event);

	if (ended.held) {
		// Let go on a choice: that one. Let go where the press began: the wheel stays, for a click. Anywhere else
		// is a change of mind.
		const choice = choiceAt(event.clientX, event.clientY);
		if (choice !== null) choose(choice);
		else if (Math.hypot(event.clientX - ended.x, event.clientY - ended.y) > SLOP) closeWheel();
		return;
	}

	if (!ended.painting && cellAt(event.clientX, event.clientY) === ended.origin) change(ended.origin, event.shiftKey ? -1 : 1);
}

// A click without a pointer, as a screen reader sends it. A click of a pointer was dealt with when it was let go.
function onClick(event: MouseEvent) {
	const index = indexOf(event.target);
	if (index === null || event.detail !== 0) return;

	active.value = index;
	change(index, event.shiftKey ? -1 : 1);
}

// A right click opens the wheel. A long press of a finger asks for the menu of the browser as well, which would
// lie over the wheel, so it is kept away wherever a wheel can open.
function onMenu(event: MouseEvent) {
	const index = indexOf(event.target);
	if (index === null || !hasWheel(index)) return;

	event.preventDefault();
	if (!open.value && !press) openWheel(index);
}

function onKey(event: KeyboardEvent) {
	const index = indexOf(event.target);
	const drawn = drawing.value;
	if (index === null || !drawn || !editable.value) return;

	if (event.key === 'Enter' || event.key === ' ') {
		event.preventDefault();
		change(index, event.shiftKey ? -1 : 1);
		return;
	}

	if (event.altKey && event.key === 'ArrowDown') {
		event.preventDefault();
		openWheel(index);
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

// A field which turns read-only, or loses the cell or the states the wheel is open for, loses the wheel.
watch([editable, () => drawing.value?.total, () => drawing.value?.choices.length], () => {
	if (open.value && !hasWheel(open.value.index)) closeWheel(false);
});

onBeforeUnmount(() => {
	observer?.disconnect();
	window.clearTimeout(press?.timer);
	closeWheel(false);
});
</script>

<template>
	<div ref="root" class="mosaic" :class="{ 'ms-editable': editable }">
		<v-notice v-if="failure !== null" type="warning">{{ failure }}</v-notice>
		<v-notice v-else-if="!drawing || drawing.total === 0">No cells</v-notice>

		<template v-else>
			<div class="ms-frame">
				<svg
					class="ms-grid"
					:class="{ 'ms-paints': editable && options.paint }"
					:width="drawing.width"
					:height="drawing.height"
					:viewBox="`0 0 ${drawing.width} ${drawing.height}`"
					:role="editable ? 'group' : 'img'"
					:aria-label="editable ? fieldName : summary"
					@pointerdown="onDown"
					@pointermove="onMove"
					@pointerup="onUp"
					@pointercancel="endPress"
					@click="onClick"
					@contextmenu="onMenu"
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
								:stroke-width="shapes.marks.rim * 2"
								fill-opacity="0.15"
								:style="{ fill: tile.fill.color, stroke: tile.fill.color }"
							/>
							<path v-else :d="tile.outline" :style="{ fill: tile.fill.color }" />

							<path
								v-if="tile.fill.pattern === 'split'"
								:d="shapes.marks.split"
								:clip-path="tile.clip"
								:style="{ fill: tile.fill.accent ?? undefined }"
							/>
							<circle v-else-if="tile.fill.pattern === 'dot'" :r="shapes.marks.dot" :style="{ fill: tile.fill.accent ?? undefined }" />
							<path
								v-else-if="tile.fill.pattern === 'stripes'"
								:d="shapes.marks.stripes"
								:clip-path="tile.clip"
								:stroke-width="shapes.marks.stripeWidth"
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
						:aria-haspopup="editable && !cell.fixed && options.wheel ? 'menu' : undefined"
					>
						<title v-if="cell.tip !== null">{{ cell.tip }}</title>
					</use>

					<g v-if="ringed" :transform="`translate(${ringed.x} ${ringed.y})`">
						<path class="ms-ring-under" :d="ringed.flipped ? shapes.flipped : shapes.upright" />
						<path class="ms-ring" :d="ringed.flipped ? shapes.flipped : shapes.upright" />
					</g>
				</svg>
			</div>

			<ul v-if="options.legend && drawing.legend.length > 0" class="ms-legend">
				<li v-for="entry in drawing.legend" :key="entry.name">
					<svg class="ms-swatch" width="14" height="14" :viewBox="shapes.box" aria-hidden="true"><use :href="entry.href" /></svg>
					<span v-text="entry.label" />
					<span class="ms-count" v-text="entry.count" />
				</li>
			</ul>

			<Teleport to="body">
				<div v-if="open && dial" ref="veil" class="ms-veil" @click.self="closeWheel()" @contextmenu.prevent @keydown="onWheelKey">
					<div class="ms-wheel" :style="{ left: `${open.x}px`, top: `${open.y}px` }">
						<svg
							:width="dial.reach * 2"
							:height="dial.reach * 2"
							:viewBox="`${-dial.reach} ${-dial.reach} ${dial.reach * 2} ${dial.reach * 2}`"
							role="menu"
							:aria-label="dial.name"
						>
							<use v-if="dial.hub" :href="dial.hub" aria-hidden="true" />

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
								@click="choose(place)"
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
}

.ms-grid {
	display: block;
	overflow: visible;
	user-select: none;
}

.ms-grid.ms-paints {
	touch-action: none;
}

.ms-cell {
	outline: none;
}

.ms-editable .ms-cell:not(.ms-fixed) {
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
	gap: 0.25rem 1rem;
	margin: 0;
	padding: 0;
	color: var(--theme--foreground-subdued);
	line-height: 1.25rem;
	list-style: none;
}

.ms-legend li {
	display: flex;
	gap: 0.375rem;
	align-items: center;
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

.ms-choice {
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
