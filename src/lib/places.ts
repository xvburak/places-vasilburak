import { getCollection, type CollectionEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';

export type Visit = CollectionEntry<'visits'>;

export interface Place {
	slug: string;
	data: CollectionEntry<'places'>['data'];
	/** Newest first. */
	visits: Visit[];
	count: number;
	lastVisit?: Date;
	/** First photo of the newest visit that has any. */
	cover?: ImageMetadata;
}

/** All places joined with their visits, sorted by title. */
export async function getPlaces(): Promise<Place[]> {
	const [places, visits] = await Promise.all([
		getCollection('places'),
		getCollection('visits'),
	]);

	const visitsByPlace = new Map<string, Visit[]>(places.map((place) => [place.id, []]));
	const orphans: Visit[] = [];
	for (const visit of visits) {
		const siblings = visitsByPlace.get(visit.data.place.id);
		if (siblings) siblings.push(visit);
		else orphans.push(visit);
	}

	// Astro doesn't fail the build on a dangling reference, so do it here.
	if (orphans.length > 0) {
		const lines = orphans.map(
			(visit) => `  - ${visit.filePath ?? visit.id} → places/${visit.data.place.id}.md`,
		);
		throw new Error(`Visits reference places that don't exist:\n${lines.join('\n')}`);
	}

	return places
		.map((place) => {
			const own = visitsByPlace
				.get(place.id)!
				.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
			return {
				slug: place.id,
				data: place.data,
				visits: own,
				count: own.length,
				lastVisit: own[0]?.data.date,
				cover: own.find((visit) => visit.data.photos.length > 0)?.data.photos[0],
			};
		})
		.sort((a, b) => a.data.title.localeCompare(b.data.title, 'cs'));
}
