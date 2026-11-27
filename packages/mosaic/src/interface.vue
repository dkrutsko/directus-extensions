<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue';
import { columnsThatFit, frame, marks, neighbour, outline } from './layout';
import { cycled, read, tally } from './mosaic';
import type { Fill } from './mosaic';
import { readOptions } from './options';

/**
 * The Mosaic interface.
 *
 * One SVG drawing. Every look a cell can have (a fill, and for triangles the way it points) is drawn once, in
 * `<defs>`, and each cell is a `<use>` of one of them at its place, so a mosaic of some thousand cells is some
 * thousand elements and no more. A click, or Enter or Space on a cell, stores the value with that cell in its next
 * state; with Shift, in the one before.
 *
 * The form passes `value`, `disabled`, `nonEditable` and the field itself (`fieldData`) to every interface, and the
 * field's options as further props. The options are typed as `unknown`: they arrive as the schema stores them, and
 * `readOptions` makes sense of them. Attributes do not fall through.
 *
 * The styles have no comments of their own, since the build keeps a comment of a style block in the bundle:
 *
 * - The frame scrolls sideways when a value asks for more cells in a row than fit. Its padding, taken back by a
 *   margin, leaves room for the focus ring of a cell at the edge.
 * - The focus ring is a path of its own in the outline of the cell, on a wider line in the colour of the page, so
 *   it shows on any colour of cell. A CSS outline would be a rectangle around a hexagon.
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
	input?: unknown;
	legend?: unknown;
}>();

const emit = defineEmits<{ input: [value: unknown] }>();

const uid = useId();
const root = ref<HTMLElement | null>(null);

const options = computed(() => readOptions(props));
const reading = computed(() => read(props.value, options.value.presets, options.value.count));
const mosaic = computed(() => (reading.value.ok ? reading.value.mosaic : null));
const failure = computed(() => (reading.value.ok ? null : reading.value.message));

const fieldName = computed(() => (typeof props.fieldData?.name === 'string' && props.fieldData.name !== '' ? props.fieldData.name : 'Mosaic'));

// A click only does something where there is a next state to go to.
const editable = computed(() => !props.disabled && !props.nonEditable && options.value.input === 'cycle' && (mosaic.value?.cycle.length ?? 0) > 1);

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

onBeforeUnmount(() => observer?.disconnect());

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

	return { width: placed.width, height: placed.height, columns: placed.columns, total, cells, legend, tiles: [...tiles.values()] };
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
	const cells = drawing.value?.cells ?? [];
	return cells.some((cell) => cell.index === active.value) ? active.value : (cells[0]?.index ?? -1);
});

const ringed = computed(() => (ring.value ? (drawing.value?.cells.find((cell) => cell.index === active.value) ?? null) : null));

function indexOf(target: EventTarget | null): number | null {
	const element = target instanceof Element ? target.closest('[data-index]') : null;
	const index = element ? Number(element.getAttribute('data-index')) : NaN;

	return Number.isInteger(index) ? index : null;
}

function change(index: number, step: 1 | -1) {
	if (!editable.value || !mosaic.value) return;

	const next = cycled(props.value, mosaic.value, index, step);
	if (next !== null) emit('input', next);
}

function onClick(event: MouseEvent) {
	const index = indexOf(event.target);
	if (index === null || !editable.value) return;

	active.value = index;
	change(index, event.shiftKey ? -1 : 1);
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

	if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
	event.preventDefault();

	// An empty place is stepped over: the same key again, until a cell is reached or the edge is.
	const real = new Set(drawn.cells.map((cell) => cell.index));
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
			if (real.has(next)) break;
		}
	}

	if (next === index) return;

	active.value = next;
	void nextTick(() => root.value?.querySelector<SVGElement>(`[data-index="${next}"]`)?.focus());
}

function onFocusIn(event: FocusEvent) {
	const index = indexOf(event.target);
	if (index === null) return;

	active.value = index;
	ring.value = event.target instanceof Element && event.target.matches(':focus-visible');
}
</script>

<template>
	<div ref="root" class="mosaic" :class="{ 'ms-editable': editable }">
		<v-notice v-if="failure !== null" type="warning">{{ failure }}</v-notice>
		<v-notice v-else-if="!drawing || drawing.total === 0">No cells</v-notice>

		<template v-else>
			<div class="ms-frame">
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
</style>
