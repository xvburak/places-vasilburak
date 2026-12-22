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
const card = $('card');
const info = $('info');
const cardLink = card.querySelector('a')!;
const filter = $('filter');
const openList = $('open-list');
const tags = $('tags');
const clearFilterButton = $('clear-filter');
const confirm = $('confirm');

const data: PlaceFeatureCollection = JSON.parse($('places-data').textContent!);
const rows = new Map(
	[...rowList.querySelectorAll<HTMLAnchorElement>('.row')].map((row) => [row.dataset.slug!, row]),
);

const siteName = document.querySelector<HTMLMetaElement>('meta[property="og:site_name"]')!.content;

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
	onError() {
		$('map-error').hidden = false;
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
		{ categories: p.categories, text: fold(`${p.title} ${p.category}`) },
	]),
);
let matchCount = places.size;

// The first one, without a value, stands for all categories.
const [allBox, ...categoryBoxes] = filter.querySelectorAll<HTMLInputElement>('input');
/** The chosen categories. None means all of them. */
const getCategories = () => categoryBoxes.filter((box) => box.checked).map((box) => box.value);
function clearCategories() {
	for (const box of categoryBoxes) box.checked = false;
}

// --- Desktop shows two rows of categories and folds the rest. Phones have one long row instead. ---

const moreCategories = $<HTMLButtonElement>('more-categories');
let isUnfolded = false;

function foldCategories() {
	const box = $('categories');
	const labels = categoryBoxes.map((input) => input.parentElement!);
	for (const label of labels) label.hidden = false;
	moreCategories.hidden = true;
	const rowHeight = allBox!.parentElement!.offsetHeight;
	// Nothing to measure while a place is open.
	if (isMobile() || rowHeight === 0) return;
	box.dataset.measured = '';

	const isTooTall = () => box.offsetHeight > rowHeight * 2.5;
	if (!isTooTall()) return;
	moreCategories.hidden = false;
	moreCategories.ariaExpanded = String(isUnfolded);
	if (isUnfolded) {
		moreCategories.textContent = 'less';
		moreCategories.ariaLabel = 'show fewer categories';
		return;
	}
	// The least used go first. Chosen ones always stay.
	let folded = 0;
	for (const label of labels.toReversed()) {
		if (label.querySelector('input')!.checked) continue;
		label.hidden = true;
		moreCategories.textContent = `+${++folded}`;
		if (!isTooTall()) break;
	}
	moreCategories.ariaLabel = `show ${folded} more categories`;
}

moreCategories.addEventListener('click', () => {
	isUnfolded = !isUnfolded;
	foldCategories();
});
// Also runs when the list appears after a place. Folding only changes the height, so it can't loop.
let filterWidth = 0;
new ResizeObserver(() => {
	if (filter.offsetWidth === filterWidth) return;
	filterWidth = filter.offsetWidth;
	foldCategories();
}).observe(filter);
void document.fonts.ready.then(foldCategories);

function applyFilter() {
	const words = fold(search.value).split(/\s+/).filter(Boolean);
	const picked = getCategories();
	allBox!.checked = picked.length === 0;
	const matches = new Set<string>();
	for (const [slug, row] of rows) {
		const { categories, text } = places.get(slug)!;
		const isMatch =
			(picked.length === 0 || categories.some((category) => picked.includes(category))) && words.every((word) => text.includes(word));
		row.parentElement!.hidden = !isMatch;
		if (isMatch) matches.add(slug);
	}
	matchCount = matches.size;
	rowList.hidden = matchCount === 0;
	noResults.hidden = matchCount > 0;
	map.filter(matches);

	const pickedLabel = picked.length > 1 ? 'multiple' : (picked[0] ?? '');
	search.placeholder =
		picked.length > 1 ? `search in ${picked.length} categories…` : picked[0] ? `search in ${picked[0]}…` : 'search…';
	confirm.textContent = matchCount > 0 ? `show ${matchCount} on map` : 'clear filter';
	const count = matchCount === 1 ? '1 place' : `${matchCount} places`;
	$('result-count').textContent = count;
	// On phones tags in the corner say what the map is showing.
	const label = [pickedLabel, search.value.trim()].filter(Boolean).join(', ');
	$('count').textContent = count;
	clearFilterButton.querySelector('span')!.textContent = label;
	clearFilterButton.ariaLabel = `clear filter: ${[...picked, search.value.trim()].filter(Boolean).join(', ')}`;
	tags.hidden = !label;
	foldCategories();
}

function clearFilter() {
	search.value = '';
	clearCategories();
	applyFilter();
}

search.addEventListener('input', applyFilter);
filter.addEventListener('change', (e) => {
	if (e.target === allBox) clearCategories();
	applyFilter();
});
// Browsers may restore the search text on reload.
applyFilter();

// --- Views ---
//
// Desktop shows the list or a place next to the map. Phones show one thing at a time:
// the map, a card for the tapped pin, the list, or a place. Each is a history entry, so going back
// always undoes one step. Only a place has its own URL.
//
// `view` is also set as <html data-view>, which global.css uses to lay out phones.

type View = 'map' | 'card' | 'list' | 'detail';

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
	if (saved?.view === 'list') return saved;
	if (saved?.view === 'card' && rows.has(saved.slug ?? '')) return saved;
	return { view: 'map', slug: null };
}

interface Page {
	html: string;
	title: string;
}

const pages = new Map<string, Page>();
let listScroll = 0;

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

declare global {
	interface Window {
		/** Missing while the script loads, or if it's blocked. */
		goatcounter?: { count?: (view: { path: string; title: string; referrer: string }) => void };
	}
}

/** Places open without a page load, so GoatCounter doesn't notice them by itself. */
function countView(path: string, title: string) {
	// Where the visitor came from is already counted with the first page.
	window.goatcounter?.count?.({ path, title, referrer: '' });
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

	// Moving between a place's card and its page doesn't need to move the map.
	map.select(slug, slug === before.slug ? 'stay' : camera);

	const root = document.documentElement;
	delete root.dataset.loading;
	if (view === 'detail') {
		if (!pages.has(slug!)) root.dataset.loading = '';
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
		delete root.dataset.loading;
		document.title = page.title;
		detail.innerHTML = page.html;
		countView(`/${slug}`, page.title);
	} else {
		document.title = siteName;
	}

	if (view === 'card') fillCard(slug!);
	root.dataset.view = view;
	detail.hidden = view !== 'detail';
	list.hidden = view === 'detail';

	if (view === 'detail') {
		detail.querySelector('h1')?.focus({ preventScroll: true });
		return;
	}

	rowList.scrollTop = listScroll;
	if (isMobile()) moveFocus(view, before.view);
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

/** Phones hide what was focused when the view changes, so continue from the matching place in the new one. */
function moveFocus(view: View, before: View) {
	const target = {
		map: before === 'list' || before === 'card' ? openList : null,
		card: cardLink,
		list,
		detail: null,
	}[view];
	target?.focus({ preventScroll: true });
}

function fillCard(slug: string) {
	const { title, category, count } = data.features.find((f) => f.properties.slug === slug)!
		.properties;
	cardLink.href = `/${slug}`;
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
	const link = (e.target as Element).closest<HTMLAnchorElement>('a.row, a.close');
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

card.querySelector('button')!.addEventListener('click', goToMap);
cardLink.addEventListener('click', (e) => {
	if (!isPlainClick(e)) return;
	e.preventDefault();
	go({ view: 'detail', slug: current.slug });
});

openList.addEventListener('click', () => go({ view: 'list', slug: null }));
clearFilterButton.addEventListener('click', () => {
	clearFilter();
	// The button is gone now, so keep the keyboard next to it.
	openList.focus({ preventScroll: true });
});
noResults.querySelector('button')!.addEventListener('click', () => {
	clearFilter();
	search.focus();
});

confirm.addEventListener('click', () => {
	if (matchCount > 0) closeList();
	else clearFilter();
});
search.addEventListener('keydown', (e) => {
	if (e.key !== 'Enter' || matchCount === 0) return;
	if (isMobile()) closeList();
	else if (search.value.trim()) visibleRows()[0]!.click();
});

// --- Focus outlines: hidden while tapping or clicking, back once the keyboard is used to get around ---

const NAVIGATION_KEYS = ['Tab', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
document.addEventListener('pointerdown', () => (document.documentElement.dataset.pointer = ''), true);
document.addEventListener(
	'keydown',
	(e) => {
		if (NAVIGATION_KEYS.includes(e.key)) delete document.documentElement.dataset.pointer;
	},
	true,
);

// --- Keyboard: / searches, the arrows walk through the list, Escape goes one step back ---

const visibleRows = () => [...rows.values()].filter((row) => !row.parentElement!.hidden);

document.addEventListener('keydown', (e) => {
	// An open photo has its own keys.
	if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
	const target = e.target as HTMLElement;
	const isTyping = target === search;

	if (e.key === '/' && !isTyping) {
		e.preventDefault();
		if (isMobile()) go({ view: 'list', slug: null });
		else if (current.view === 'detail') go({ view: 'map', slug: null });
		search.focus();
		search.select();
	} else if (e.key === 'Escape') {
		// The browser closes the info box itself.
		if (info.matches(':popover-open')) return;
		if (isTyping && search.value) {
			e.preventDefault();
			search.value = '';
			applyFilter();
		} else if (current.view === 'detail') detail.querySelector<HTMLElement>('.close')!.click();
		else if (current.view === 'card') goToMap();
		else if (current.view === 'list') closeList();
		else target.blur();
	} else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
		// Elsewhere the arrows already do something, such as moving the map.
		const isInList = isTyping || rowList.contains(target) || target === list || target === document.body;
		if (!isInList || list.hidden || (isMobile() && current.view !== 'list')) return;
		e.preventDefault();
		const shown = visibleRows();
		const index = shown.indexOf(target as HTMLAnchorElement);
		if (e.key === 'ArrowDown') (shown[index + 1] ?? target).focus();
		else if (index > 0) shown[index - 1]!.focus();
		else search.focus();
	}
});

// --- My location ---

const locateButton = $<HTMLButtonElement>('locate');
const locateStatus = document.querySelector<HTMLElement>('#controls [role=status]')!;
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

window.addEventListener('popstate', () => {
	info.hidePopover();
	void show(stateFromHistory());
});

initLightbox(detail, $<HTMLDialogElement>('lightbox'));
