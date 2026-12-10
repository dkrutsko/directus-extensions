<script setup lang="ts">
import { onMounted } from 'vue';
import { isApple, shortcut } from './core/keys';
import { openPalette, state } from './state';

// The page of the module: for people without a keyboard, and so that the icon in the module bar leads somewhere.
// Opening it opens the palette.
const keys = shortcut(isApple(typeof navigator === 'undefined' ? '' : navigator.platform));

onMounted(openPalette);
</script>

<template>
	<private-view title="Command Palette" icon="keyboard_command_key">
		<div class="command-palette-page">
			<p>
				Press <kbd>{{ keys }}</kbd> on any page of the Data Studio to open the command palette, and again to close it.
			</p>

			<p>
				Type to find a collection, a bookmark, a dashboard or a page of the settings, or an action such as creating an item, copying the API URL of the item in view or signing out, and press Enter. On a
				page of a collection, two or more letters also find its items, and <i>Search</i> followed by the name of a collection searches that collection alone.
			</p>

			<p>Items are found with your own permissions: the palette shows nothing you could not open yourself.</p>

			<v-button :disabled="!state.ready" @click="openPalette">
				<v-icon name="keyboard_command_key" left />
				Open the command palette
			</v-button>

			<p v-if="!state.ready" class="cp-off">The palette could not start in this version of the Data Studio. The console of the browser has the reason.</p>
		</div>
	</private-view>
</template>

<style scoped>
.command-palette-page {
	max-inline-size: 40rem;
	padding: var(--content-padding, 2rem);
	padding-block-start: 0;
	color: var(--theme--foreground);
}

.command-palette-page p {
	margin-block-end: 1rem;
	line-height: 1.6;
}

.command-palette-page kbd {
	padding: 0.125rem 0.375rem;
	font: inherit;
	font-weight: 600;
	background-color: var(--theme--background-normal);
	border-radius: var(--theme--border-radius);
}

.cp-off {
	margin-block-start: 1rem;
	color: var(--theme--danger);
}
</style>
