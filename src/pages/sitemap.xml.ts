import type { APIRoute } from 'astro';
import { getPlaces } from '../lib/places';

export const GET: APIRoute = async ({ site }) => {
	const paths = ['/', ...(await getPlaces()).map((place) => `/${place.slug}`)];
	const urls = paths.map((path) => `\t<url><loc>${new URL(path, site).href}</loc></url>`);
	const xml = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...urls,
		'</urlset>',
		'',
	].join('\n');
	return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
};
