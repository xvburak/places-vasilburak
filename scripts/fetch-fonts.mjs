// ABC Areal is a licensed font and must not be in this public repo. Before a build, this downloads it
// from a private GitHub repo into public/fonts. Without it, the site uses Helvetica or Arial.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';

const FILES = ['ABCAreal-Regular.woff2', 'ABCAreal-RegularItalic.woff2', 'ABCAreal-Bold.woff2'];
const FOLDER = new URL('../public/fonts/', import.meta.url);
const { FONTS_REPO, FONTS_TOKEN } = process.env;

const missing = FILES.filter((file) => !existsSync(new URL(file, FOLDER)));

if (missing.length === 0) {
	console.log('Fonts: already in public/fonts.');
} else if (!FONTS_REPO || !FONTS_TOKEN) {
	console.warn('Fonts: FONTS_REPO and FONTS_TOKEN are not set, using the fallback font.');
} else {
	await mkdir(FOLDER, { recursive: true });
	for (const file of missing) {
		const response = await fetch(`https://api.github.com/repos/${FONTS_REPO}/contents/${file}`, {
			headers: {
				Accept: 'application/vnd.github.raw+json',
				Authorization: `Bearer ${FONTS_TOKEN}`,
				'User-Agent': 'places-build',
			},
		});
		// Set up but not working, for example an expired token: stop rather than silently lose the font.
		if (!response.ok) throw new Error(`Fonts: could not download ${file} (${response.status}).`);
		await writeFile(new URL(file, FOLDER), Buffer.from(await response.arrayBuffer()));
	}
	console.log(`Fonts: downloaded ${missing.length} files.`);
}
