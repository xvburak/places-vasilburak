import type { APIRoute } from 'astro';
import { toGeoJSON } from '../lib/geojson';
import { getPlaces } from '../lib/places';

// The site itself uses the copy inlined in the page. This file is for the iOS Shortcut.
export const GET: APIRoute = async () =>
	new Response(JSON.stringify(toGeoJSON(await getPlaces())), {
		headers: { 'Content-Type': 'application/geo+json' },
	});
