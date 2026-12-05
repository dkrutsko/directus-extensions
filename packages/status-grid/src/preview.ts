// The drawing in the interface picker of Settings, Data Model: four rows of cells, most of them in one state, some
// in another, and two which are drawn smaller than their place. Each cell is a square with a line around it whose
// corners are round, so a row of them is one path. The app puts the drawing into the page as markup and sizes it
// to this view box, as it does with its own previews.
export default `<svg width="156" height="96" viewBox="0 0 156 96" fill="var(--theme--primary)" stroke="var(--theme--primary)" stroke-width="2" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">
	<path d="M25 19h10v10h-10zM41 19h10v10h-10zM73 19h10v10h-10zM89 19h10v10h-10zM121 19h10v10h-10zM41 35h10v10h-10zM73 35h10v10h-10zM105 35h10v10h-10zM121 35h10v10h-10zM25 51h10v10h-10zM41 51h10v10h-10zM57 51h10v10h-10zM89 51h10v10h-10zM25 67h10v10h-10zM57 67h10v10h-10zM73 67h10v10h-10zM89 67h10v10h-10zM121 67h10v10h-10zM60 38h4v4h-4zM108 54h4v4h-4z"/>
	<path d="M57 19h10v10h-10zM105 19h10v10h-10zM25 35h10v10h-10zM89 35h10v10h-10zM73 51h10v10h-10zM121 51h10v10h-10zM41 67h10v10h-10zM105 67h10v10h-10z" opacity="0.25"/>
	<path d="M57 35h10v10h-10zM105 51h10v10h-10z" opacity="0.1"/>
</svg>`;
