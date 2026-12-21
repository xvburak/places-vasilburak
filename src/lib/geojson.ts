import type { Category } from './categories';
import type { Place } from './places';

export interface PlaceProperties {
	slug: string;
	title: string;
	category: Category;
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
		features: places.map(({ slug, data, count, lastVisit }) => ({
			type: 'Feature',
			geometry: { type: 'Point', coordinates: [data.lng, data.lat] },
			properties: {
				slug,
				title: data.title,
				category: data.category,
				count,
				lastVisit: lastVisit?.toISOString().slice(0, 10) ?? null,
			},
		})),
	};
}
