import { getEntry } from 'astro:content';

/** Texts about the site itself, for the info box, search engines and link previews. Edited at /admin. */
export async function getSite() {
	const entry = await getEntry('site', 'site');
	if (!entry) throw new Error('src/content/site/site.yaml is missing.');
	const { description, ...site } = entry.data;
	return { ...site, description: description || `${site.tagline} ${site.intro}` };
}

export type Site = Awaited<ReturnType<typeof getSite>>;
