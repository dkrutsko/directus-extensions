<script setup lang="ts">
/**
 * The handle a row is moved by: dragged with the pointer, or moved one place with the arrow keys while it has the
 * focus. It only says what is done to it; `use-reorder.ts` and the component which draws the rows make the move.
 */
defineProps<{ dragging?: boolean }>();

const emit = defineEmits<{
	start: [event: PointerEvent];
	move: [event: PointerEvent];
	end: [drop: boolean];
	nudge: [by: -1 | 1];
}>();
</script>

<template>
	<span
		class="drag-handle"
		:class="{ dragging }"
		role="button"
		tabindex="0"
		aria-label="Reorder: drag, or use the arrow keys"
		@click.stop
		@pointerdown="emit('start', $event)"
		@pointermove="emit('move', $event)"
		@pointerup="emit('end', true)"
		@pointercancel="emit('end', false)"
		@lostpointercapture="emit('end', false)"
		@keydown.up.prevent.stop="emit('nudge', -1)"
		@keydown.down.prevent.stop="emit('nudge', 1)"
	>
		<v-icon name="drag_handle" />
	</span>
</template>

<style scoped>
.drag-handle {
	display: inline-flex;
	margin-inline-end: 8px;
	color: var(--theme--foreground-subdued);
	border-radius: var(--theme--border-radius);
	cursor: grab;
	touch-action: none;
}

.drag-handle:hover,
.drag-handle:focus-visible {
	color: var(--theme--foreground);
}

.drag-handle:focus-visible {
	outline: 2px solid var(--theme--primary);
	outline-offset: 2px;
}

.drag-handle.dragging {
	cursor: grabbing;
}

@media (forced-colors: active) {
	.drag-handle:focus-visible {
		outline-color: Highlight;
	}
}
</style>
