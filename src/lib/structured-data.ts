import type { Place } from './places';
import { AUTHOR, INTRO, SITE_NAME, TAGLINE } from './site';

/** Describes a page to search engines, in schema.org's vocabulary. `site` is the homepage's URL. */
export function structuredData(site: URL, place?: Place) {
	const author = { '@type': 'Person', name: 'Vasil Burak', url: AUTHOR.url };
	const website = { '@type': 'WebSite', name: SITE_NAME, url: site.href };
	if (!place) {
		return { '@context': 'https://schema.org', ...website, description: `${TAGLINE} ${INTRO}`, author };
	}
	const { title, lat, lng, address } = place.data;
	return {
		'@context': 'https://schema.org',
		'@type': 'WebPage',
		name: title,
		url: new URL(`/${place.slug}`, site).href,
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
