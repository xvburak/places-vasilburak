import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { MAX_PHOTOS } from './lib/photos';

/** A GeoJSON point as text, which is how the map field at /admin stores it. Longitude comes first. */
const location = z.string().transform((value, ctx) => {
	try {
		const point = z
			.object({
				type: z.literal('Point'),
				coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
			})
			.parse(JSON.parse(value));
		const [lng, lat] = point.coordinates;
		return { lat, lng };
	} catch {
		ctx.addIssue({
			code: 'custom',
			message: 'location must look like {"type":"Point","coordinates":[lng,lat]}',
		});
		return z.NEVER;
	}
});

const categories = defineCollection({
	loader: glob({ pattern: '*.md', base: './src/content/categories' }),
	schema: z.object({ title: z.string().min(1) }),
});

const places = defineCollection({
	loader: glob({ pattern: '*.md', base: './src/content/places' }),
	schema: z.object({
		title: z.string().min(1),
		location,
		/** File name of the category. Checked in src/lib/places.ts. */
		category: z.string(),
		address: z.string().default(''),
		note: z.string().default(''),
	}).transform(({ location, ...place }) => ({ ...place, ...location })),
});

const visits = defineCollection({
	loader: glob({ pattern: '*/index.md', base: './src/content/visits' }),
	schema: ({ image }) =>
		z.object({
			place: reference('places'),
			date: z.coerce.date(),
			photos: z.array(image()).max(MAX_PHOTOS).default([]),
		}),
});

export const collections = { categories, places, visits };
