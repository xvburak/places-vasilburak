import type { PlaceFeatureCollection } from '../lib/geojson';
import { fold } from '../lib/text';
import { initLightbox } from './lightbox';
import { createMap } from './map';
import { isMobile } from './mobile';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const list = $('list');
const rowList = $('rows');
const detail = $('detail');
const search = $<HTMLInputElement>('search');
const noResults = $('no-results');
const card = $<HTMLAnchorElement>('card');
const filter = $('filter');
const openList = $('open-list');
const clearFilterTag = $('clear-filter');
const countTag = $('count');
const confirm = $('confirm');

const data: PlaceFeatureCollection = JSON.parse($('places-data').textContent!);
const rows = new Map(
	[...rowList.querySelectorAll<HTMLAnchorElement>('.row')].map((row) => [row.dataset.slug!, row]),
);

const map = createMap({
	data,
	onSelect(slug) {
		if (!isMobile()) return go({ view: 'detail', slug });
		// Going from pin to pin replaces the card, so one step back still leads to the map.
		go({ view: 'card', slug }, { replace: current.view === 'card', camera: 'reveal' });
	},
	onBackground() {
		if (current.view === 'card' && isMobile()) goToMap();
	},
});

// --- Hovering or focusing a row highlights it and its dot ---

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

// --- Search and category filter: both narrow down the list and the pins, but never move the map ---

const places = new Map(
	data.features.map(({ properties: p }) => [
		p.slug,
		{ category: p.category as string, text: fold(`${p.title} ${p.category}`) },
	]),
);
let matchCount = places.size;

const radios = [...filter.querySelectorAll<HTMLInputElement>('input')];
/** The chosen category, or an empty string for all. */
const getCategory = () => radios.find((radio) => radio.checked)!.value;
function setCategory(category: string) {
	for (const radio of radios) radio.checked = radio.value === category;
	applyFilter();
}

function applyFilter() {
	const words = fold(search.value).split(/\s+/).filter(Boolean);
	const picked = getCategory();
	const matches = new Set<string>();
	for (const [slug, row] of rows) {
		const { category, text } = places.get(slug)!;
		const isMatch =
			(!picked || picked === category) && words.every((word) => text.includes(word));
		row.parentElement!.hidden = !isMatch;
		if (isMatch) matches.add(slug);
	}
	matchCount = matches.size;
	rowList.hidden = matchCount === 0;
	noResults.hidden = matchCount > 0;
	map.filter(matches);

	search.placeholder = picked ? `search in ${picked}…` : 'search…';
	confirm.textContent = matchCount > 0 ? `show ${matchCount} on map` : 'clear filter';
	countTag.textContent = matchCount === 1 ? '1 place' : `${matchCount} places`;
	const label = [picked, search.value.trim()].filter(Boolean).join(', ');
	clearFilterTag.querySelector('span')!.textContent = label;
	clearFilterTag.ariaLabel = `clear filter: ${label}`;
	clearFilterTag.hidden = !label;
}

function clearFilter() {
	search.value = '';
	setCategory('');
}

search.addEventListener('input', applyFilter);
filter.addEventListener('change', applyFilter);
// Browsers may restore the search text on reload.
applyFilter();

// --- Views ---
//
// Desktop shows the list or a place next to the map. Phones show one thing at a time:
// the map, a card for the tapped pin, the category filter, the list, or a place. Each is a history entry, so
// going back always undoes one step. Only a place has its own URL.
//
// `view` is also set as <html data-view>, which global.css uses to lay out phones.

type View = 'map' | 'card' | 'filter' | 'list' | 'detail';

interface State {
	view: View;
	/** The active place, for the card and detail views. */
	slug: string | null;
	/** The view one step back in history, if it's ours. */
	previous?: View;
}

const slugFromUrl = () => {
	const slug = decodeURIComponent(location.pathname).replace(/^\/|\/$/g, '');
	return rows.has(slug) ? slug : null;
};

/** The state saved with this history entry, or one worked out from the URL. */
function stateFromHistory(): State {
	const urlSlug = slugFromUrl();
	if (urlSlug) return { view: 'detail', slug: urlSlug, previous: history.state?.previous };
	const saved = history.state as State | null;
	if (saved?.view === 'list' || saved?.view === 'filter') return saved;
	if (saved?.view === 'card' && rows.has(saved.slug ?? '')) return saved;
	return { view: 'map', slug: null };
}

interface Page {
	html: string;
	title: string;
}

const pages = new Map<string, Page>();
let listScroll = 0;
/** The category to go back to if the filter is closed without confirming. */
let categoryBefore: string | null = null;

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

interface GoOptions {
	replace?: boolean;
	camera?: 'fly' | 'reveal' | 'stay';
}

function go(next: { view: View; slug: string | null }, { replace, camera }: GoOptions = {}) {
	if (next.view === current.view && next.slug === current.slug) return;
	const state: State = { ...next, previous: replace ? current.previous : current.view };
	const url = next.view === 'detail' ? `/${next.slug}` : '/';
	if (replace) history.replaceState(state, '', url);
	else history.pushState(state, '', url);
	void show(state, camera);
}

async function show(state: State, camera?: GoOptions['camera']) {
	const before = current;
	current = state;
	const { view, slug } = state;
	if (!list.hidden) listScroll = rowList.scrollTop;
	highlight(null);

	// Choices in the filter apply straight away as a preview; any way out but confirm undoes them.
	if (view === 'filter') {
		categoryBefore = getCategory();
	} else if (categoryBefore !== null) {
		setCategory(categoryBefore);
		categoryBefore = null;
	}

	// Moving between a place's card and its page doesn't need to move the map.
	map.select(slug, slug === before.slug ? 'stay' : camera);

	if (view === 'detail') {
		let page: Page;
		try {
			page = await loadPage(slug!);
		} catch {
			// Fall back to a normal page load, which can show the browser's own error.
			if (current === state) location.reload();
			return;
		}
		// Something else may have been opened while this was loading.
		if (current !== state) return;
		document.title = page.title;
		detail.innerHTML = page.html;
	} else {
		document.title = 'places';
	}

	if (view === 'card') fillCard(slug!);
	document.documentElement.dataset.view = view;
	detail.hidden = view !== 'detail';
	list.hidden = view === 'detail';

	if (view === 'detail') {
		detail.querySelector('h1')?.focus({ preventScroll: true });
		return;
	}

	rowList.scrollTop = listScroll;
	// On phones the categories are one long row.
	if (view === 'list') {
		filter.querySelector(':checked + span')!.scrollIntoView({ block: 'nearest', inline: 'center' });
	}
	if (!isMobile() && before.view === 'detail') {
		const row = rows.get(before.slug!);
		row?.focus({ preventScroll: true });
		row?.scrollIntoView({ block: 'nearest' });
	}
}

function fillCard(slug: string) {
	const { title, category, count } = data.features.find((f) => f.properties.slug === slug)!
		.properties;
	card.href = `/${slug}`;
	card.querySelector('.title')!.textContent = title;
	card.querySelector('.meta')!.textContent = count > 0 ? `${category} • ${count}×` : category;
}

/** Goes to the map: back if that's where we came from, so history doesn't pile up. */
function goToMap() {
	if (current.previous === 'map') history.back();
	else go({ view: 'map', slug: null }, { replace: true });
}

function closeList() {
	search.blur();
	goToMap();
}

let current = stateFromHistory();
if (current.view === 'detail') {
	pages.set(current.slug!, { html: detail.innerHTML, title: document.title });
	map.select(current.slug);
} else if (current.view !== 'map') {
	// Restore the list or card after a reload.
	void show(current);
} else {
	void map.locate();
}

/** False for clicks that should be left to the browser, such as opening a new tab. */
const isPlainClick = (e: MouseEvent) =>
	e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

$('panel').addEventListener('click', (e) => {
	const link = (e.target as Element).closest<HTMLAnchorElement>('a.row, a.back');
	if (!link || !isPlainClick(e)) return;
	e.preventDefault();

	if (link.matches('.row')) {
		// Phones show where the place is first; the card then leads to its page.
		go({ view: isMobile() ? 'card' : 'detail', slug: link.dataset.slug! });
	} else if (!isMobile()) {
		go({ view: 'map', slug: null });
	} else if (current.previous === 'card') {
		history.back();
	} else {
		go({ view: 'card', slug: current.slug });
	}
});

card.addEventListener('click', (e) => {
	if (!isPlainClick(e)) return;
	e.preventDefault();
	go({ view: 'detail', slug: current.slug });
});

openList.addEventListener('click', () => go({ view: 'list', slug: null }));
clearFilterTag.addEventListener('click', clearFilter);

$('open-filter').addEventListener('click', () => {
	if (current.view === 'filter') history.back();
	else go({ view: 'filter', slug: null });
});
$('confirm-filter').addEventListener('click', () => {
	categoryBefore = null;
	goToMap();
});
$('cancel-filter').addEventListener('click', () => history.back());
$('scrim').addEventListener('click', () => history.back());
confirm.addEventListener('click', () => {
	if (matchCount > 0) closeList();
	else clearFilter();
});
search.addEventListener('keydown', (e) => {
	if (e.key === 'Enter' && isMobile() && matchCount > 0) closeList();
});

// --- My location ---

const locateButton = document.querySelector<HTMLButtonElement>('#locate button')!;
const locateStatus = document.querySelector<HTMLElement>('#locate [role=status]')!;
let statusTimer = 0;

function setLocateStatus(text: string) {
	clearTimeout(statusTimer);
	locateStatus.textContent = text;
	if (text) statusTimer = window.setTimeout(() => setLocateStatus(''), 4000);
}

locateButton.addEventListener('click', async () => {
	setLocateStatus('');
	locateButton.disabled = true;
	try {
		await map.goToVisitor();
	} catch (error) {
		const isBlocked = error instanceof GeolocationPositionError && error.code === error.PERMISSION_DENIED;
		setLocateStatus(isBlocked ? 'location is turned off for this site' : "can't find your location");
	}
	locateButton.disabled = false;
});

window.addEventListener('popstate', () => void show(stateFromHistory()));

initLightbox(detail, $<HTMLDialogElement>('lightbox'));
