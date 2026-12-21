import mapboxgl, { type GeoJSONSource } from 'mapbox-gl';
import type { PlaceFeatureCollection } from '../lib/geojson';

const GREEN = '#4cd964';
const RED = '#f15431';
const PLACE_ZOOM = 14.5;

const EMPTY: PlaceFeatureCollection = { type: 'FeatureCollection', features: [] };

interface MapOptions {
	data: PlaceFeatureCollection;
	onSelect: (slug: string) => void;
	/** Called with null when the pointer leaves a dot. */
	onHover: (slug: string | null) => void;
}

export function createMap({ data, onSelect, onHover }: MapOptions) {
	const container = document.getElementById('map')!;
	const panel = document.getElementById('panel')!;
	const bySlug = new Map(data.features.map((f) => [f.properties.slug, f]));

	// Kept outside the map because it can change before the style has loaded.
	let selected: string | null = null;
	let highlighted: string | null = null;
	let visible = data;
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
	});
	map.touchZoomRotate.disableRotation();

	// Padding makes every camera move centre on the part of the map the panel doesn't cover.
	const updatePadding = () => map.setPadding(visiblePadding(container, panel));
	updatePadding();
	map.on('resize', updatePadding);

	if (data.features.length > 0) {
		const bounds = new mapboxgl.LngLatBounds();
		for (const f of data.features) bounds.extend(f.geometry.coordinates);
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
			duration: 0,
		});
	}

	function drawRedDots() {
		if (!loaded) return;
		const features = [selected, highlighted].flatMap((slug) => bySlug.get(slug ?? '') ?? []);
		map
			.getSource<GeoJSONSource>('selected')!
			.setData({ type: 'FeatureCollection', features });
	}

	function flyToSelected() {
		const feature = bySlug.get(selected ?? '');
		if (!feature) return;
		map.flyTo({
			center: feature.geometry.coordinates,
			zoom: Math.max(map.getZoom(), PLACE_ZOOM),
		});
	}

	map.on('load', () => {
		loaded = true;
		addLayers(map, visible);
		drawRedDots();
		flyToSelected();

		map.on('click', 'clusters', (e) => {
			const cluster = e.features?.[0];
			if (cluster?.geometry.type !== 'Point') return;
			const center = cluster.geometry.coordinates as [number, number];
			map.getSource<GeoJSONSource>('places')!.getClusterExpansionZoom(
				cluster.properties!.cluster_id,
				(error, zoom) => {
					if (!error && zoom != null) map.easeTo({ center, zoom });
				},
			);
		});

		map.on('click', 'dots', (e) => {
			const slug = e.features?.[0]?.properties?.slug;
			if (slug) onSelect(slug);
		});

		for (const layer of ['clusters', 'dots']) {
			map.on('mouseenter', layer, () => (map.getCanvas().style.cursor = 'pointer'));
			map.on('mouseleave', layer, () => (map.getCanvas().style.cursor = ''));
		}

		let hovered: string | null = null;
		const hover = (slug: string | null) => {
			if (slug === hovered) return;
			hovered = slug;
			onHover(slug);
		};
		map.on('mousemove', 'dots', (e) => hover(e.features?.[0]?.properties?.slug ?? null));
		map.on('mouseleave', 'dots', () => hover(null));
	});

	return {
		/** Marks a place red and flies to it. Null clears the selection and leaves the camera alone. */
		select(slug: string | null) {
			selected = slug;
			drawRedDots();
			if (loaded) flyToSelected();
		},
		/** Marks a place red without moving the map. */
		highlight(slug: string | null) {
			highlighted = slug;
			drawRedDots();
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

	map.addLayer({
		id: 'dots',
		type: 'circle',
		source: 'places',
		filter: ['!', ['has', 'point_count']],
		paint: { 'circle-color': GREEN, 'circle-radius': 8 },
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
	});

	map.addLayer({
		id: 'selected',
		type: 'circle',
		source: 'selected',
		paint: { 'circle-color': RED, 'circle-radius': 9 },
	});
}

/** A green rounded rectangle whose middle stretches to fit the count. */
function clusterBadge() {
	const ratio = 2;
	const size = 20 * ratio;
	const radius = 4 * ratio;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	const ctx = canvas.getContext('2d')!;
	ctx.fillStyle = GREEN;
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
			content: [6 * ratio, 2 * ratio, size - 6 * ratio, size - 2 * ratio] as [
				number,
				number,
				number,
				number,
			],
		},
	};
}

function visiblePadding(container: HTMLElement, panel: HTMLElement) {
	const map = container.getBoundingClientRect();
	const box = panel.getBoundingClientRect();
	const isSheet = box.width > map.width / 2;
	return {
		top: 0,
		right: 0,
		bottom: isSheet ? map.bottom - box.top : 0,
		left: isSheet ? 0 : box.right - map.left,
	};
}
