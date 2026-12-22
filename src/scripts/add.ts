import type { Map as MapboxMap } from 'mapbox-gl';
import type { PlaceFeatureCollection } from '../lib/geojson';
import { MAX_PHOTOS } from '../lib/photos';
import { fold, slugify } from '../lib/text';
import { createGitHub, GitHubError, type NewFile } from './github';

const TOKEN_KEY = 'places-github-token';
const NEW = 'new';
/** Preselect the nearest place if it's this close, in metres. */
const HERE = 80;
const PHOTO_SIZE = 2000;
/** Pages of the site itself, which a place can't replace. */
const RESERVED = ['add', 'admin', '404'];

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const signIn = $<HTMLFormElement>('sign-in');
const tokenInput = $<HTMLInputElement>('token');
const signInStatus = $('sign-in-status');
const form = $<HTMLFormElement>('add');
const fields = $<HTMLFieldSetElement>('fields');
const search = $<HTMLInputElement>('find');
const options = $('options');
const locationStatus = $('location-status');
const newPlace = $<HTMLFieldSetElement>('new-place');
const title = $<HTMLInputElement>('title');
const date = $<HTMLInputElement>('date');
const photoInput = $<HTMLInputElement>('photos');
const thumbs = $('thumbs');
const photoStatus = $('photo-status');
const note = $<HTMLTextAreaElement>('note');
const status = $('status');
const done = $('done');

interface LngLat {
	lng: number;
	lat: number;
}

const data: PlaceFeatureCollection = JSON.parse($('places-data').textContent!);
const places = data.features.map(({ geometry, properties }) => ({
	slug: properties.slug,
	title: properties.title,
	text: fold(`${properties.title} ${properties.category}`),
	lng: geometry.coordinates[0],
	lat: geometry.coordinates[1],
}));

// --- Token ---

function showSignIn(message = '') {
	signIn.hidden = false;
	form.hidden = true;
	signInStatus.textContent = message;
}

function showForm() {
	signIn.hidden = true;
	form.hidden = false;
	void locate();
}

signIn.addEventListener('submit', async (e) => {
	e.preventDefault();
	const token = tokenInput.value.trim();
	signInStatus.textContent = 'checking…';
	try {
		await createGitHub(token).check();
	} catch (error) {
		signInStatus.textContent = explain(error);
		return;
	}
	localStorage.setItem(TOKEN_KEY, token);
	tokenInput.value = '';
	showForm();
});

$('forget').addEventListener('click', () => {
	localStorage.removeItem(TOKEN_KEY);
	showSignIn();
});

// --- Place ---

let here: LngLat | null = null;
let selected = '';

async function locate() {
	locationStatus.textContent = 'finding you…';
	try {
		const { coords } = await new Promise<GeolocationPosition>((resolve, reject) =>
			navigator.geolocation.getCurrentPosition(resolve, reject, {
				enableHighAccuracy: true,
				timeout: 10_000,
			}),
		);
		here = { lng: coords.longitude, lat: coords.latitude };
		locationStatus.textContent = 'nearest first';
	} catch {
		locationStatus.textContent = "can't find your location";
	}
	const nearest = sorted()[0];
	if (here && !selected && nearest && distance(here, nearest) < HERE) selected = nearest.slug;
	renderOptions();
	// The map may have been opened before the location was known.
	if (here && map && !mapMoved) map.jumpTo({ center: here, zoom: 16 });
}

/** Nearest first, or by name if the location isn't known. */
function sorted() {
	return here ? places.toSorted((a, b) => distance(here!, a) - distance(here!, b)) : places;
}

function renderOptions() {
	const words = fold(search.value).split(/\s+/).filter(Boolean);
	const shown = sorted()
		.filter((place) => words.every((word) => place.text.includes(word)))
		.slice(0, 5);
	const picked = places.find((place) => place.slug === selected);
	if (picked && !shown.includes(picked)) shown.unshift(picked);

	options.replaceChildren(
		...shown.map((place) =>
			createOption(place.slug, place.title, here ? formatDistance(distance(here, place)) : ''),
		),
		createOption(NEW, '+ new place', ''),
	);
	newPlace.hidden = newPlace.disabled = selected !== NEW;
}

function createOption(value: string, name: string, meta: string) {
	const label = document.createElement('label');
	const input = document.createElement('input');
	Object.assign(input, { type: 'radio', name: 'place', value, required: true, checked: value === selected });
	const text = document.createElement('span');
	text.textContent = name;
	const small = document.createElement('small');
	small.textContent = meta;
	label.append(input, text, small);
	return label;
}

search.addEventListener('input', renderOptions);
search.addEventListener('keydown', (e) => {
	// Enter would submit the form.
	if (e.key === 'Enter') e.preventDefault();
});
options.addEventListener('change', (e) => {
	selected = (e.target as HTMLInputElement).value;
	newPlace.hidden = newPlace.disabled = selected !== NEW;
	if (selected !== NEW) return;
	if (!title.value) title.value = search.value.trim();
	void openMap();
});

// Checkboxes can't be required as a group, so the first one speaks for all of them.
const categoryBoxes = newPlace.querySelectorAll<HTMLInputElement>('[name=category]');
function checkCategories() {
	const isPicked = [...categoryBoxes].some((box) => box.checked);
	categoryBoxes[0]!.setCustomValidity(isPicked ? '' : 'pick at least one category');
}
newPlace.addEventListener('change', checkCategories);
checkCategories();

function distance(a: LngLat, b: LngLat) {
	const rad = Math.PI / 180;
	const h =
		Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
		Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
	return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

function formatDistance(metres: number) {
	if (metres < 1000) return `${Math.round(metres / 10) * 10} m`;
	return `${(metres / 1000).toFixed(metres < 10_000 ? 1 : 0)} km`;
}

// --- Map for a new place: the pin stays in the middle and the map moves under it ---

let map: MapboxMap | null = null;
let mapMoved = false;

async function openMap() {
	if (map) return;
	const { default: mapboxgl } = await import('mapbox-gl');
	if (map) return;
	map = new mapboxgl.Map({
		accessToken: import.meta.env.PUBLIC_MAPBOX_TOKEN,
		container: 'pick',
		style: import.meta.env.PUBLIC_MAPBOX_STYLE,
		center: here ?? [14.7, 50.4],
		zoom: here ? 16 : 7,
		dragRotate: false,
		pitchWithRotate: false,
		attributionControl: false,
	});
	map.addControl(new mapboxgl.AttributionControl({ compact: true }));
	map.touchZoomRotate.disableRotation();
	map.on('movestart', (e) => {
		if (e.originalEvent) mapMoved = true;
	});
}

// --- Photos ---

let photos: File[] = [];

photoInput.addEventListener('change', () => {
	const picked = [...photos, ...photoInput.files!];
	photos = picked.slice(0, MAX_PHOTOS);
	photoStatus.textContent =
		picked.length > MAX_PHOTOS ? `only the first ${MAX_PHOTOS} photos were kept` : '';
	// Lets the same photo be picked again after removing it.
	photoInput.value = '';
	renderThumbs();
});

function renderThumbs() {
	for (const img of thumbs.querySelectorAll('img')) URL.revokeObjectURL(img.src);
	thumbs.replaceChildren(
		...photos.map((photo, i) => {
			const button = document.createElement('button');
			button.type = 'button';
			button.ariaLabel = `remove photo ${i + 1}`;
			const img = document.createElement('img');
			img.src = URL.createObjectURL(photo);
			img.alt = '';
			button.append(img);
			button.addEventListener('click', () => {
				photos = photos.filter((other) => other !== photo);
				photoStatus.textContent = '';
				renderThumbs();
			});
			return button;
		}),
	);
}

/** Redraws a photo at a smaller size. The copy has none of the original's metadata, such as GPS. */
async function shrink(photo: File): Promise<Blob> {
	const img = new Image();
	img.src = URL.createObjectURL(photo);
	try {
		await img.decode();
		const scale = Math.min(1, PHOTO_SIZE / Math.max(img.naturalWidth, img.naturalHeight));
		const canvas = document.createElement('canvas');
		canvas.width = Math.round(img.naturalWidth * scale);
		canvas.height = Math.round(img.naturalHeight * scale);
		canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
		// JPEG, because Safari can't save WebP.
		const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
		if (!blob) throw new Error();
		return blob;
	} catch {
		throw new FormError(`can't read the photo ${photo.name}`);
	} finally {
		URL.revokeObjectURL(img.src);
	}
}

// --- Saving ---

/** A problem the visitor can fix, with a message for them. */
class FormError extends Error {}

form.addEventListener('submit', async (e) => {
	e.preventDefault();
	const categories = new FormData(form).getAll('category') as string[];
	fields.disabled = true;
	status.textContent = 'saving…';
	try {
		const slug = await save(categories);
		done.querySelector('a')!.href = `/${slug}`;
		done.hidden = false;
		form.hidden = true;
		status.textContent = '';
	} catch (error) {
		status.textContent = explain(error);
		if (error instanceof GitHubError && error.status === 401) {
			localStorage.removeItem(TOKEN_KEY);
			showSignIn(explain(error));
		}
	}
	fields.disabled = false;
});

async function save(categories: string[]): Promise<string> {
	const github = createGitHub(localStorage.getItem(TOKEN_KEY) ?? '');
	const files: NewFile[] = [];
	let slug = selected;
	let name = places.find((place) => place.slug === slug)?.title ?? '';

	if (selected === NEW) {
		name = title.value.trim();
		slug = slugify(name);
		if (!slug || RESERVED.includes(slug)) throw new FormError('pick a different name');
		if (!map || map.getZoom() < 12) throw new FormError('zoom the map in to the place');
		const path = `src/content/places/${slug}.md`;
		if (await github.exists(path)) {
			throw new FormError(`${name} already exists. if you just added it, reload in a minute`);
		}
		const { lng, lat } = map.getCenter().wrap();
		const point = { type: 'Point', coordinates: [Number(lng.toFixed(5)), Number(lat.toFixed(5))] };
		files.push({
			path,
			content: [
				'---',
				`title: ${JSON.stringify(name)}`,
				`location: '${JSON.stringify(point)}'`,
				'categories:',
				...categories.map((category) => `  - ${category}`),
				'---',
				'',
			].join('\n'),
		});
	}

	// A second visit on the same day gets its own folder.
	const base = `src/content/visits/${date.value}-${slug}`;
	let folder = base;
	for (let i = 2; await github.exists(`${folder}/index.md`); i++) folder = `${base}-${i}`;

	const names = photos.map((_, i) => `${String(i + 1).padStart(2, '0')}.jpg`);
	files.push({
		path: `${folder}/index.md`,
		content: [
			'---',
			`place: ${slug}`,
			`date: ${date.value}`,
			...(names.length > 0 ? ['photos:', ...names.map((file) => `  - ./${file}`)] : []),
			'---',
			note.value.trim(),
			'',
		].join('\n'),
	});
	// One at a time: phones run out of memory with several large photos open.
	for (const [i, photo] of photos.entries()) {
		status.textContent = `shrinking photo ${i + 1} of ${photos.length}…`;
		files.push({ path: `${folder}/${names[i]}`, content: await shrink(photo) });
	}

	await github.commit(`Add visit to ${name}`, files, (i, total) => {
		status.textContent = `uploading photo ${i} of ${total}…`;
	});
	return slug;
}

function explain(error: unknown): string {
	if (error instanceof FormError) return error.message;
	if (error instanceof GitHubError) {
		if (error.status === 401) return "github doesn't accept this token. it may have expired";
		if (error.status === 403 || error.status === 404) return "this token can't save to the repo";
		return `github returned an error (${error.status}). try again`;
	}
	// What fetch throws when there is no connection.
	if (error instanceof TypeError) return "can't reach github. check your connection and try again";
	console.error(error);
	return 'something went wrong. try again';
}

$('again').addEventListener('click', () => location.reload());

// --- Start ---

const now = new Date();
now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
date.value = date.max = now.toISOString().slice(0, 10);

renderOptions();
if (localStorage.getItem(TOKEN_KEY)) showForm();
else showSignIn();
