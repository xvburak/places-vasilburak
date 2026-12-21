import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { CATEGORIES } from './lib/categories';

const places = defineCollection({
	loader: glob({ pattern: '*.md', base: './src/content/places' }),
	schema: z.object({
		title: z.string().min(1),
		lat: z.number().min(-90).max(90),
		lng: z.number().min(-180).max(180),
		category: z.enum(CATEGORIES),
		address: z.string().default(''),
		note: z.string().default(''),
	}),
});

const visits = defineCollection({
	loader: glob({ pattern: '*.md', base: './src/content/visits' }),
	schema: ({ image }) =>
		z.object({
			place: reference('places'),
			date: z.coerce.date(),
			photos: z.array(image()).default([]),
		}),
});

export const collections = { places, visits };
