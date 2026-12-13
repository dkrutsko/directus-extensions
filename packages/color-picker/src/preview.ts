// The drawing in the interface picker of Settings, Data Model: the plane with its ring, the slider with its line
// and three of the numbers. The app puts it into the page as markup and sizes it to this view box, as it does
// with its own previews.
export default `<svg width="156" height="96" viewBox="0 0 156 96" fill="none" xmlns="http://www.w3.org/2000/svg">
	<defs>
		<linearGradient id="color-picker-preview-across" x1="0" y1="0" x2="1" y2="0">
			<stop offset="0" stop-color="var(--theme--background)"/>
			<stop offset="1" stop-color="var(--theme--primary)"/>
		</linearGradient>
		<linearGradient id="color-picker-preview-down" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="var(--theme--foreground)" stop-opacity="0"/>
			<stop offset="1" stop-color="var(--theme--foreground)" stop-opacity="0.85"/>
		</linearGradient>
	</defs>
	<rect x="18" y="18" width="60" height="60" rx="4" fill="url(#color-picker-preview-across)"/>
	<rect x="18" y="18" width="60" height="60" rx="4" fill="url(#color-picker-preview-down)"/>
	<rect x="18.5" y="18.5" width="59" height="59" rx="3.5" stroke="var(--theme--primary)" stroke-opacity="0.5"/>
	<circle cx="60" cy="36" r="4" stroke="var(--theme--background)" stroke-width="2"/>
	<rect x="84" y="18" width="8" height="60" rx="2" fill="var(--theme--primary)" fill-opacity="0.5"/>
	<rect x="82" y="40" width="12" height="3" rx="1.5" fill="var(--theme--primary)"/>
	<rect x="100" y="18" width="38" height="14" rx="3" fill="var(--theme--primary)" fill-opacity="0.25"/>
	<rect x="100" y="18" width="26" height="14" rx="3" fill="var(--theme--primary)" fill-opacity="0.5"/>
	<rect x="100" y="41" width="38" height="14" rx="3" fill="var(--theme--primary)" fill-opacity="0.25"/>
	<rect x="100" y="41" width="14" height="14" rx="3" fill="var(--theme--primary)" fill-opacity="0.5"/>
	<rect x="100" y="64" width="38" height="14" rx="3" fill="var(--theme--primary)" fill-opacity="0.25"/>
	<rect x="100" y="64" width="32" height="14" rx="3" fill="var(--theme--primary)" fill-opacity="0.5"/>
</svg>`;
