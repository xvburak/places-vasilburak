import type { Place } from './places';
import type { Site } from './site';

/** Describes a page to search engines, in schema.org's vocabulary. `home` is the homepage's URL. */
export function structuredData(home: URL, site: Site, place?: Place) {
	const author = { '@type': 'Person', name: site.author_full_name, url: site.author_url };
	const website = { '@type': 'WebSite', name: site.name, url: home.href };
	if (!place) {
		return { '@context': 'https://schema.org', ...website, description: site.description, author };
	}
	const { title, lat, lng, address } = place.data;
	return {
		'@context': 'https://schema.org',
		'@type': 'WebPage',
		name: title,
		url: new URL(`/${place.slug}`, home).href,
		author,
		isPartOf: website,
		about: {
			'@type': 'Place',
			name: title,
			...(address && { address }),
			geo: { '@type': 'GeoCoordinates', latitude: lat, longitude: lng },
		},
	};
}
