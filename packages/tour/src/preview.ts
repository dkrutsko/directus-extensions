// The drawing in the interface picker of Settings, Data Model: a form whose
// second field is cut out of the dimming, with the box of a step under it.
// Our own drawing. The app puts it into the page as markup and sizes it to
// this view box, as it does with its own previews.
export default `<svg width="156" height="96" viewBox="0 0 156 96" fill="none" xmlns="http://www.w3.org/2000/svg">
	<rect x="18" y="12" width="120" height="72" rx="6" fill="var(--theme--primary)" fill-opacity="0.25"/>
	<rect x="28" y="21" width="56" height="8" rx="3" fill="var(--theme--primary)" fill-opacity="0.25"/>
	<rect x="26" y="34" width="68" height="14" rx="4" fill="var(--theme--background)"/>
	<rect x="31" y="38" width="42" height="6" rx="3" fill="var(--theme--primary)"/>
	<rect x="56" y="53" width="72" height="26" rx="4" fill="var(--theme--background)"/>
	<rect x="62" y="59" width="34" height="4" rx="2" fill="var(--theme--primary)"/>
	<rect x="62" y="66" width="48" height="3" rx="1.5" fill="var(--theme--primary)" fill-opacity="0.5"/>
	<rect x="108" y="70" width="14" height="5" rx="2.5" fill="var(--theme--primary)"/>
</svg>`;
