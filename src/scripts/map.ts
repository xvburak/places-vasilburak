import mapboxgl, { type GeoJSONSource, type LngLatLike } from 'mapbox-gl';
import type { PlaceFeatureCollection } from '../lib/geojson';
import { isMobile } from './mobile';

const PLACE_ZOOM = 14.5;
const PIN_RADIUS = 8;
/** Only centre on the visitor if a place is within this many metres of them. */
const NEARBY = 30_000;
/** How far from a pin a finger may land and still hit it. */
const TOUCH_SLOP = 14;
/** Space the buttons and the place card above them take up at the bottom on phones. */
const MOBILE_BOTTOM = 136;
/** Space the filter tags and the Mapbox logo take up at the top on phones. */
const MOBILE_TOP = 56;

const EMPTY: PlaceFeatureCollection = { type: 'FeatureCollection', features: [] };

interface MapOptions {
	data: PlaceFeatureCollection;
	onSelect: (slug: string) => void;
	/** A click on the map that hit neither a pin nor a cluster. */
	onBackground: () => void;
	/** The map can't be shown at all, for example without a connection. */
	onError: () => void;
}

export function createMap({ data, onSelect, onBackground, onError }: MapOptions) {
	const container = document.getElementById('map')!;
	const panel = document.getElementById('panel')!;
	const bySlug = new Map(data.features.map((f) => [f.properties.slug, f]));

	// Kept outside the map because it can change before the style has loaded.
	let selected: string | null = null;
	let highlighted: string | null = null;
	let visible = data;
	let visitor: mapboxgl.LngLat | null = null;
	let loaded = false;

	const map = new mapboxgl.Map({
		container,
		accessToken: import.meta.env.PUBLIC_MAPBOX_TOKEN,
		style: import.meta.env.PUBLIC_MAPBOX_STYLE,
		projection: 'mercator',
		center: [14.42, 50.08],
		zoom: 11,
		dragRotate: false,
		pitchWithRotate: false,
		logoPosition: 'top-right',
		attributionControl: false,
	});
	map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'top-right');
	map.touchZoomRotate.disableRotation();

	const label = new mapboxgl.Popup({
		className: 'map-label',
		closeButton: false,
		closeOnClick: false,
		focusAfterOpen: false,
		offset: 14,
	});

	// Padding makes every camera move centre on the part of the map the panel doesn't cover.
	const updatePadding = () => map.setPadding(visiblePadding(container, panel));
	updatePadding();
	map.on('resize', updatePadding);

	function fitTo(points: LngLatLike[], duration: number) {
		if (points.length === 0) return;
		const bounds = new mapboxgl.LngLatBounds();
		for (const point of points) bounds.extend(point);
		const { top, right, bottom, left } = visiblePadding(container, panel);
		const margin = 48;
		map.fitBounds(bounds, {
			// This replaces the map's own padding rather than adding to it, and would stick without retainPadding.
			padding: {
				top: top + margin,
				right: right + margin,
				bottom: bottom + margin,
				left: left + margin,
			},
			retainPadding: false,
			maxZoom: PLACE_ZOOM,
			duration,
		});
	}
	// A link to a place starts right there; otherwise show everything.
	const linked = bySlug.get(container.dataset.selected ?? '');
	if (linked) map.jumpTo({ center: linked.geometry.coordinates, zoom: PLACE_ZOOM });
	else {
		fitTo(
			data.features.map((f) => f.geometry.coordinates),
			0,
		);
	}

	// Set once the visitor pans or zooms, so a late location doesn't pull the map away.
	let touched = false;
	map.on('movestart', (e) => {
		if (e.originalEvent) touched = true;
	});

	function drawActiveDots() {
		if (!loaded) return;
		const features = [selected, highlighted].flatMap((slug) => bySlug.get(slug ?? '') ?? []);
		map
			.getSource<GeoJSONSource>('selected')!
			.setData({ type: 'FeatureCollection', features });
	}

	let hovered: string | null = null;

	/** Pointing at a dot marks it active and shows its name. */
	function hover(slug: string | null) {
		// A tap also counts as hovering; on phones the place card shows the name instead.
		if (isMobile()) slug = null;
		if (slug === hovered) return;
		hovered = slug;
		highlighted = slug;
		drawActiveDots();
		const feature = bySlug.get(slug ?? '');
		label.removeClassName('you');
		if (feature) {
			label
				.setLngLat(feature.geometry.coordinates)
				.setText(feature.properties.title)
				.addTo(map);
		} else {
			label.remove();
		}
	}

	/** Moves the map only if the selected pin is off screen or under the card. */
	function revealSelected() {
		const feature = bySlug.get(selected ?? '');
		if (!feature) return;
		const { x, y } = map.project(feature.geometry.coordinates);
		const { clientWidth: width, clientHeight: height } = container;
		const edge = 24;
		const isClear =
			x > edge && x < width - edge && y > MOBILE_TOP + edge && y < height - MOBILE_BOTTOM - edge;
		if (!isClear) map.easeTo({ center: feature.geometry.coordinates });
	}

	function flyToSelected() {
		const feature = bySlug.get(selected ?? '');
		if (!feature) return;
		map.flyTo({
			center: feature.geometry.coordinates,
			zoom: Math.max(map.getZoom(), PLACE_ZOOM),
		});
	}

	map.on('error', ({ error }) => {
		console.error(error);
		// Single tiles may fail later on, which is no reason to give up on the map.
		if (!loaded) onError();
	});

	// Not `load`, which waits for every map tile and would hold back the pins.
	map.once('style.load', () => {
		loaded = true;
		addLayers(map, visible);
		drawActiveDots();
		drawVisitor();
		flyToSelected();

		map.on('click', ({ point }) => {
			const slop = isMobile() ? TOUCH_SLOP : 0;
			const hits = map
				.queryRenderedFeatures(
					[
						[point.x - slop, point.y - slop],
						[point.x + slop, point.y + slop],
					],
					{ layers: ['clusters', 'dots'] },
				)
				.flatMap(({ geometry, properties }) => {
					if (geometry.type !== 'Point') return [];
					const center = geometry.coordinates as [number, number];
					return [{ center, properties, distance: map.project(center).dist(point) }];
				})
				.sort((a, b) => a.distance - b.distance);

			const hit = hits[0];
			if (!hit) return onBackground();
			if (hit.properties?.slug) return onSelect(hit.properties.slug);
			map.getSource<GeoJSONSource>('places')!.getClusterExpansionZoom(
				hit.properties?.cluster_id,
				(error, zoom) => {
					if (!error && zoom != null) map.easeTo({ center: hit.center, zoom });
				},
			);
		});

		for (const layer of ['clusters', 'dots']) {
			map.on('mouseenter', layer, () => (map.getCanvas().style.cursor = 'pointer'));
			map.on('mouseleave', layer, () => (map.getCanvas().style.cursor = ''));
		}

		map.on('mousemove', 'dots', (e) => hover(e.features?.[0]?.properties?.slug ?? null));
		map.on('mouseleave', 'dots', () => hover(null));

		map.on('mousemove', 'visitor', ({ point }) => {
			// Places are drawn over this dot, and keep their own name.
			if (isMobile() || hovered) return;
			if (map.queryRenderedFeatures(point, { layers: ['clusters'] }).length > 0) {
				label.remove();
				return;
			}
			label.setLngLat(visitor!).setText('you are here').addTo(map);
			label.addClassName('you');
		});
		map.on('mouseleave', 'visitor', () => {
			if (!hovered) label.remove();
		});
	});

	/** Looks up the visitor's location and marks it with a dot. */
	async function findVisitor() {
		const { coords } = await new Promise<GeolocationPosition>((resolve, reject) => {
			if (!navigator.geolocation) return reject(new Error('Geolocation is not supported'));
			navigator.geolocation.getCurrentPosition(resolve, reject, {
				maximumAge: 60_000,
				timeout: 10_000,
			});
		});
		const here = new mapboxgl.LngLat(coords.longitude, coords.latitude);
		visitor = here;
		drawVisitor();
		return here;
	}

	function drawVisitor() {
		if (!loaded || !visitor) return;
		map
			.getSource<GeoJSONSource>('visitor')!
			.setData({ type: 'Feature', geometry: { type: 'Point', coordinates: visitor.toArray() }, properties: {} });
	}

	return {
		/**
		 * Marks a place active. `fly` zooms in on it, `reveal` only moves the map if the pin is
		 * hidden, and `stay` leaves the camera alone. Null clears the selection.
		 */
		select(slug: string | null, camera: 'fly' | 'reveal' | 'stay' = 'fly') {
			selected = slug;
			hover(null);
			drawActiveDots();
			// Before the map has loaded, the load handler flies to the selection.
			if (!loaded || camera === 'stay') return;
			if (camera === 'fly') flyToSelected();
			else revealSelected();
		},
		/**
		 * On load: asks for the visitor's location, marks it and centres on it, with the nearest place
		 * in view. If they decline or are far from every place, the map keeps showing all places.
		 */
		async locate() {
			const here = await findVisitor().catch(() => null);
			const isFiltered = visible.features.length < data.features.length;
			if (!here || touched || selected || isFiltered) return;

			const [nearest] = data.features
				.map((f) => mapboxgl.LngLat.convert(f.geometry.coordinates))
				.sort((a, b) => here.distanceTo(a) - here.distanceTo(b));
			if (!nearest || here.distanceTo(nearest) > NEARBY) return;

			// Mirroring the nearest place keeps the visitor in the centre and that place in view.
			const mirrored = new mapboxgl.LngLat(2 * here.lng - nearest.lng, 2 * here.lat - nearest.lat);
			fitTo([nearest, mirrored], 800);
		},
		/** Goes to the visitor's location, wherever it is. Rejects if it isn't available. */
		async goToVisitor() {
			const here = await findVisitor();
			// A location still being looked up on load shouldn't move the map again.
			touched = true;
			map.flyTo({ center: here, zoom: Math.max(map.getZoom(), PLACE_ZOOM) });
		},
		/** Marks a place active without moving the map. */
		highlight(slug: string | null) {
			highlighted = slug;
			drawActiveDots();
		},
		/** Limits the map to the given places. */
		filter(slugs: Set<string>) {
			visible = {
				type: 'FeatureCollection',
				features: data.features.filter((f) => slugs.has(f.properties.slug)),
			};
			if (loaded) map.getSource<GeoJSONSource>('places')!.setData(visible);
		},
	};
}

/** Reads a colour from the palette in global.css. */
const color = (name: string) =>
	getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function addLayers(map: mapboxgl.Map, data: PlaceFeatureCollection) {
	map.addSource('places', {
		type: 'geojson',
		data,
		cluster: true,
		clusterRadius: 32,
		clusterMaxZoom: 15,
	});
	// Selected and highlighted places get their own unclustered source, so they stay visible when zoomed out.
	map.addSource('selected', { type: 'geojson', data: EMPTY });
	map.addSource('visitor', { type: 'geojson', data: EMPTY });

	// First, so that every place is drawn over it.
	map.addLayer({
		id: 'visitor',
		type: 'circle',
		source: 'visitor',
		paint: { 'circle-color': color('--you'), 'circle-radius': PIN_RADIUS },
	});

	map.addLayer({
		id: 'dots',
		type: 'circle',
		source: 'places',
		filter: ['!', ['has', 'point_count']],
		paint: { 'circle-color': color('--pin'), 'circle-radius': PIN_RADIUS },
	});

	const { image, options } = clusterBadge();
	map.addImage('cluster-badge', image, options);
	map.addLayer({
		id: 'clusters',
		type: 'symbol',
		source: 'places',
		filter: ['has', 'point_count'],
		layout: {
			'icon-image': 'cluster-badge',
			'icon-text-fit': 'both',
			'icon-allow-overlap': true,
			'text-allow-overlap': true,
			'text-field': ['get', 'point_count_abbreviated'],
			'text-font': ['DIN Pro Medium', 'Arial Unicode MS Regular'],
			'text-size': 13,
		},
		paint: { 'text-color': color('--paper') },
	});

	map.addLayer({
		id: 'selected',
		type: 'circle',
		source: 'selected',
		paint: { 'circle-color': color('--accent'), 'circle-radius': PIN_RADIUS },
	});
}

/** A rounded rectangle whose middle stretches to fit the count. */
function clusterBadge() {
	const ratio = 2;
	const size = 24 * ratio;
	const radius = 3 * ratio;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	const ctx = canvas.getContext('2d')!;
	ctx.fillStyle = color('--pin');
	ctx.beginPath();
	ctx.roundRect(0, 0, size, size, radius);
	ctx.fill();

	const stretch: [number, number][] = [[radius, size - radius]];
	return {
		image: ctx.getImageData(0, 0, size, size),
		options: {
			pixelRatio: ratio,
			stretchX: stretch,
			stretchY: stretch,
			content: [8 * ratio, 4 * ratio, size - 8 * ratio, size - 4 * ratio] as [
				number,
				number,
				number,
				number,
			],
		},
	};
}

function visiblePadding(container: HTMLElement, panel: HTMLElement) {
	const none = { top: 0, right: 0, bottom: 0, left: 0 };
	if (isMobile()) return { ...none, top: MOBILE_TOP, bottom: MOBILE_BOTTOM };
	const left = panel.getBoundingClientRect().right - container.getBoundingClientRect().left;
	return { ...none, left };
}
