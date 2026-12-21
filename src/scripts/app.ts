import type { PlaceFeatureCollection } from '../lib/geojson';
import { fold } from '../lib/text';
import { initLightbox } from './lightbox';
import { createMap } from './map';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const list = $('list');
const rowList = $('rows');
const detail = $('detail');
const search = $<HTMLInputElement>('search');
const noResults = $('no-results');

const data: PlaceFeatureCollection = JSON.parse($('places-data').textContent!);
const rows = new Map(
	[...rowList.querySelectorAll<HTMLAnchorElement>('.row')].map((row) => [row.dataset.slug!, row]),
);

const map = createMap({
	data,
	onSelect: (slug) => navigate(`/${slug}`),
	onHover: (slug) => {
		highlight(slug);
		if (slug) rows.get(slug)?.scrollIntoView({ block: 'nearest' });
	},
});

// --- Highlight: a salmon row and a red dot, from hovering or focusing either one ---

function highlight(slug: string | null) {
	for (const [key, row] of rows) row.classList.toggle('active', key === slug);
	map.highlight(slug);
}

const slugOf = (target: EventTarget | null) =>
	(target as Element | null)?.closest<HTMLElement>('.row')?.dataset.slug ?? null;

rowList.addEventListener('pointerover', (e) => {
	if (e.pointerType === 'mouse') highlight(slugOf(e.target));
});
rowList.addEventListener('pointerleave', () => highlight(null));
rowList.addEventListener('focusin', (e) => highlight(slugOf(e.target)));
rowList.addEventListener('focusout', () => highlight(null));

// --- Search ---

const searchText = new Map(
	data.features.map(({ properties: p }) => [p.slug, fold(`${p.title} ${p.category}`)]),
);

function applySearch() {
	const words = fold(search.value).split(/\s+/).filter(Boolean);
	const matches = new Set<string>();
	for (const [slug, row] of rows) {
		const isMatch = words.every((word) => searchText.get(slug)!.includes(word));
		row.parentElement!.hidden = !isMatch;
		if (isMatch) matches.add(slug);
	}
	rowList.hidden = matches.size === 0;
	noResults.hidden = matches.size > 0;
	map.filter(matches);
}

search.addEventListener('input', applySearch);
// Browsers may restore the field's text on reload.
if (search.value) applySearch();

// --- Routing: the URL decides what the panel shows ---

const slugFromUrl = () => {
	const slug = decodeURIComponent(location.pathname).replace(/^\/|\/$/g, '');
	return rows.has(slug) ? slug : null;
};

interface Page {
	html: string;
	title: string;
}

const pages = new Map<string, Page>();
let current = slugFromUrl();
let listScroll = 0;

if (current) pages.set(current, { html: detail.innerHTML, title: document.title });
map.select(current);

async function loadPage(slug: string): Promise<Page> {
	const cached = pages.get(slug);
	if (cached) return cached;
	const response = await fetch(`/${slug}`);
	if (!response.ok) throw new Error(`${response.status} for /${slug}`);
	const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
	const page = { html: doc.getElementById('detail')!.innerHTML, title: doc.title };
	pages.set(slug, page);
	return page;
}

function navigate(path: string) {
	if (path !== location.pathname) history.pushState(null, '', path);
	void show(slugFromUrl());
}

async function show(slug: string | null) {
	const previous = current;
	if (slug === previous) return;
	current = slug;
	if (!list.hidden) listScroll = rowList.scrollTop;
	highlight(null);
	map.select(slug);

	if (slug === null) {
		document.title = 'places';
		detail.hidden = true;
		list.hidden = false;
		rowList.scrollTop = listScroll;
		const row = rows.get(previous!);
		row?.focus({ preventScroll: true });
		row?.scrollIntoView({ block: 'nearest' });
		return;
	}

	let page: Page;
	try {
		page = await loadPage(slug);
	} catch {
		// Fall back to a normal page load, which can show the browser's own error.
		if (current === slug) location.reload();
		return;
	}
	// Another place may have been opened while this one was loading.
	if (current !== slug) return;

	document.title = page.title;
	detail.innerHTML = page.html;
	list.hidden = true;
	detail.hidden = false;
	detail.querySelector('h1')?.focus({ preventScroll: true });
}

$('panel').addEventListener('click', (e) => {
	const link = (e.target as Element).closest<HTMLAnchorElement>('a.row, a.back');
	// Leave new-tab and similar clicks to the browser.
	if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
	e.preventDefault();
	navigate(new URL(link.href).pathname);
});

window.addEventListener('popstate', () => void show(slugFromUrl()));

initLightbox(detail, $<HTMLDialogElement>('lightbox'));
