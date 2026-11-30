<script setup lang="ts">
import { nextTick, ref, shallowRef } from 'vue';
import type { ItemLink } from './table';

/**
 * The drawer which a link opens: the item, over the form, view-only, the way
 * a related item opens from a relational field. `drawer-item` is a global
 * component of the app (app/src/components/register.ts:158 in Directus
 * 11.17.4), and `disabled` with `nonEditable` is what makes it view-only
 * (app/src/views/private/components/overlay-item.vue:265,284-285). Its `input`
 * event is not listened to, so nothing it could hand back is ever stored.
 *
 * It is a component of its own so that which item is open is its state and
 * not the table's. Kept in interface.vue, opening and closing it ran the
 * render of the whole table again, which on the largest table froze the page
 * for a third of a second each time.
 *
 * The drawer is put on the page closed, and opened a moment later. It slides in
 * by a transition of the app (app/src/components/v-dialog.vue:114,
 * app/src/components/transition/dialog.vue:2), and a transition plays for what
 * changes on the page, not for what is put there as it is: a drawer which is
 * open when it is first put on the page is simply there, while every one after
 * it slides in. The stock relational fields keep theirs on the page, closed,
 * for the same reason
 * (app/src/interfaces/select-dropdown-m2o/select-dropdown-m2o.vue:269).
 */
const opened = shallowRef<ItemLink | null>(null);
const active = ref(false);

async function open(link: ItemLink) {
	opened.value = link;

	// Once the drawer is on the page, closed: opening it then is a change, which
	// slides it in.
	await nextTick();
	active.value = true;
}

defineExpose({ open });
</script>

<template>
	<drawer-item v-if="opened" v-model:active="active" :collection="opened.collection" :primary-key="opened.id" disabled non-editable />
</template>
