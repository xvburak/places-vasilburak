// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	// Emit dox.html rather than dox/index.html, so /dox is served without a redirect.
	build: { format: 'file' },
	trailingSlash: 'never',
	// It covers the buttons at the bottom of the mobile layout.
	devToolbar: { enabled: false },
});
