import { getCollection } from 'astro:content';

export interface Category {
	/** File name in src/content/categories. Places refer to it, so the title can change freely. */
	slug: string;
	title: string;
}

/** All categories by name, with `other` at the end. */
export async function getCategories(): Promise<Category[]> {
	const categories = await getCollection('categories');
	return categories
		.map(({ id, data }) => ({ slug: id, title: data.title }))
		.sort(
			(a, b) =>
				Number(a.slug === 'other') - Number(b.slug === 'other') || a.title.localeCompare(b.title, 'cs'),
		);
}
