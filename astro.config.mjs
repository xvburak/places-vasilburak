// @ts-check
import { defineConfig, fontProviders } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	// Link previews need full URLs.
	site: 'https://places.vasilburak.com',
	// Emit dox.html rather than dox/index.html, so /dox is served without a redirect.
	build: { format: 'file' },
	trailingSlash: 'never',
	// Downloaded while building and served from this site. latin-ext has the Czech letters.
	fonts: [
		{
			provider: fontProviders.fontsource(),
			name: 'Inter',
			cssVariable: '--font-inter',
			weights: [400],
			styles: ['normal'],
			subsets: ['latin', 'latin-ext'],
			fallbacks: ['Helvetica Neue', 'Arial', 'sans-serif'],
		},
	],
	// It covers the buttons at the bottom of the mobile layout.
	devToolbar: { enabled: false },
});
