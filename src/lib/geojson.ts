import type { Place } from './places';

export interface PlaceProperties {
	slug: string;
	title: string;
	/** All of its categories as text, such as `café, working`. The iOS Shortcut reads this too. */
	category: string;
	categories: string[];
	count: number;
	/** YYYY-MM-DD, or null if there are no visits yet. */
	lastVisit: string | null;
}

export interface PlaceFeature {
	type: 'Feature';
	geometry: { type: 'Point'; coordinates: [lng: number, lat: number] };
	properties: PlaceProperties;
}

export interface PlaceFeatureCollection {
	type: 'FeatureCollection';
	features: PlaceFeature[];
}

/** Map data only: no notes, no photos. */
export function toGeoJSON(places: Place[]): PlaceFeatureCollection {
	return {
		type: 'FeatureCollection',
		features: places.map(({ slug, data, categories, count, lastVisit }) => ({
			type: 'Feature',
			geometry: { type: 'Point', coordinates: [data.lng, data.lat] },
			properties: {
				slug,
				title: data.title,
				category: categories.map((category) => category.title).join(', '),
				categories: categories.map((category) => category.title),
				count,
				lastVisit: lastVisit?.toISOString().slice(0, 10) ?? null,
			},
		})),
	};
}
