<script setup lang="ts">
import type { DrawnCell, Tile } from './drawing';

/**
 * The cells of a status grid: one SVG drawing.
 *
 * Every look a cell can have (a fill, and for triangles the way it points) is drawn once, in `<defs>`, and each
 * cell is a `<use>` of one of them at its place, so a status grid of some thousand cells is some thousand elements
 * and no more. A cell which is drawn smaller than its place is two elements: the outline of the place, which is
 * what the pointer meets and what the keys focus, and the look, scaled around the centre. So is a cell whose
 * background shows through it.
 *
 * The cells are a component of their own so that they are left alone while the interface around them changes: a
 * tooltip which appears, a wheel which opens and the brush which is picked draw nothing here. And each cell is
 * kept as it is (`v-memo`) until its own drawing changes, or what can be done to it: `drawing.ts` hands over the
 * very same object for a cell which is drawn as before, so one cell which is painted is one cell which is drawn.
 * The cells have no `key`: the compiler of the Vue this is built with (3.5.24) fails on a `<template>` which has
 * `v-for`, a bound `key` and `v-memo` together, and an element around each cell to carry them would be one more
 * element for every cell. Without one the cells are matched by their place in the list, which is what the key
 * would have been.
 *
 * It draws and does nothing else. What the pointer and the keys do is the interface's, which listens on this
 * element: the listeners fall through to the `<svg>`.
 *
 * The styles have no comments of their own, since the build keeps a comment of a style block in the bundle:
 *
 * - A cell which is the outline of its place has no fill of its own: it takes the one of the cell (`fill` is
 *   inherited into what a `<use>` draws), which is see-through unless the cell has a background.
 * - The focus ring is a path of its own in the outline of the cell, on a wider line in the colour of the page, so
 *   it shows on any colour of cell. A CSS outline would be a rectangle around a hexagon. The app draws such an
 *   outline around whatever the keys focus (app/src/styles/_base.scss:45 in Directus 11.17.4), by a rule which
 *   outweighs a class alone: the cells turn it off with `:focus-visible` in the selector.
 * - Where a drag would resize, the pointer over a cell is the arrow which points both ways along the diagonal.
 *   Over a cell with a link it is the hand, which wins: the click is what nobody would guess. Its rule names the
 *   drawing as well, so that it weighs as much as the rule of the arrow, and stands after it.
 * - Under forced colours the cells keep the colours of their states, which are what they say
 *   (`forced-color-adjust: none`); the focus ring is in the colours of the system.
 */
defineProps<{
	/** The start of every id of the drawing, unique to the field on the page. */
	uid: string;
	width: number;
	height: number;
	upright: string;
	flipped: string;
	tiles: Tile[];
	cells: DrawnCell[];
	/** Something can be done to a cell, by a change or by a link: the cells are buttons, and one of them is in the order of the Tab key. */
	editable: boolean;
	/** The states can be painted, and the sizes dragged. */
	paints: boolean;
	sizes: boolean;
	/** There is a brush: a drag paints and resizes nothing, and a click paints and follows no link. */
	brush: boolean;
	/** The cell which is in the order of the Tab key. */
	tabStop: number;
	/** The cell the keys have focused, which shows the ring. */
	ringed: DrawnCell | null;
	/** What a screen reader is told about the drawing as a whole. */
	label: string;
}>();

/** How much of a colour its tint has: what takes the place of a second colour where a fill has only one. */
const TINT = 0.15;
</script>

<template>
	<svg
		class="sg-svg"
		:class="{ 'sg-editable': editable, 'sg-sizes': sizes && !brush }"
		:width="width"
		:height="height"
		:viewBox="`0 0 ${width} ${height}`"
		:role="editable ? 'group' : 'img'"
		:aria-label="label"
	>
		<defs>
			<clipPath :id="`${uid}-c0`"><path :d="upright" /></clipPath>
			<clipPath :id="`${uid}-c1`"><path :d="flipped" /></clipPath>
			<path :id="`${uid}-h0`" :d="upright" pointer-events="all" />
			<path :id="`${uid}-h1`" :d="flipped" pointer-events="all" />

			<g v-for="tile in tiles" :id="tile.id" :key="tile.id" v-memo="[tile]">
				<path
					v-if="tile.fill.pattern === 'hollow'"
					:d="tile.outline"
					:clip-path="tile.clip"
					:stroke-width="tile.marks.rim * 2"
					:fill-opacity="tile.fill.accent === null ? TINT : undefined"
					:style="{ fill: tile.fill.accent ?? tile.fill.color, stroke: tile.fill.color }"
				/>
				<path v-else-if="tile.fill.pattern === 'solid'" :d="tile.outline" :style="{ fill: tile.fill.color }" />

				<template v-else>
					<path :d="tile.outline" :fill-opacity="tile.fill.accent === null ? TINT : undefined" :style="{ fill: tile.fill.color }" />
					<path
						v-if="tile.fill.pattern === 'split'"
						:d="tile.fill.accent === null ? tile.marks.first.split : tile.marks.split"
						:clip-path="tile.clip"
						:style="{ fill: tile.fill.accent ?? tile.fill.color }"
					/>
					<path
						v-else-if="tile.fill.pattern === 'checker'"
						:d="tile.fill.accent === null ? tile.marks.first.checker : tile.marks.checker"
						:clip-path="tile.clip"
						:style="{ fill: tile.fill.accent ?? tile.fill.color }"
					/>
					<circle v-else-if="tile.fill.pattern === 'dot' && tile.fill.accent !== null" :r="tile.marks.dot" :style="{ fill: tile.fill.accent }" />
					<path v-else-if="tile.fill.pattern === 'dot'" :d="tile.marks.first.dot" fill-rule="evenodd" :style="{ fill: tile.fill.color }" />
					<path
						v-else
						:d="tile.marks.stripes"
						:clip-path="tile.clip"
						:stroke-width="tile.marks.stripeWidth"
						fill="none"
						:style="{ stroke: tile.fill.accent ?? tile.fill.color }"
					/>
				</template>
			</g>
		</defs>

		<template v-for="cell in cells" v-memo="[cell, cell.index === tabStop, editable, paints, sizes, brush]">
			<use
				class="sg-cell"
				:class="{
					'sg-fixed': !(paints && cell.paintable) && !(sizes && cell.resizable) && (brush || cell.link === null),
					'sg-sized': sizes && cell.resizable,
					'sg-linked': !brush && cell.link !== null,
				}"
				:href="cell.href"
				:x="cell.x"
				:y="cell.y"
				:data-index="cell.index"
				:tabindex="editable ? (cell.index === tabStop ? 0 : -1) : undefined"
				:role="editable ? 'button' : undefined"
				:aria-label="editable ? cell.label : undefined"
				:aria-disabled="editable && !(paints && cell.paintable) && !(sizes && cell.resizable) && (brush || cell.link === null) ? 'true' : undefined"
				:style="cell.background !== null ? { fill: cell.background } : undefined"
			/>
			<use v-if="cell.look !== null" class="sg-look" :href="cell.look" :transform="`translate(${cell.x} ${cell.y}) scale(${cell.share})`" />
		</template>

		<g v-if="ringed" :transform="`translate(${ringed.x} ${ringed.y})`">
			<path class="sg-ring-under" :d="ringed.flipped ? flipped : upright" />
			<path class="sg-ring" :d="ringed.flipped ? flipped : upright" />
		</g>
	</svg>
</template>

<style scoped>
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

.sg-sizes .sg-cell.sg-sized {
	cursor: nesw-resize;
}

.sg-svg .sg-cell.sg-linked {
	cursor: pointer;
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

@media (forced-colors: active) {
	.sg-svg {
		forced-color-adjust: none;
	}

	.sg-ring-under {
		stroke: Canvas;
	}

	.sg-ring {
		stroke: Highlight;
	}
}

@media print {
	.sg-svg {
		print-color-adjust: exact;
	}
}
</style>
