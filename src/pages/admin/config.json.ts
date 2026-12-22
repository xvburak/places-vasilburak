// Configuration of the editor at /admin (Sveltia CMS). Must match src/content.config.ts.
import { MAX_PHOTOS } from '../../lib/photos';
import { BRANCH, REPO } from '../../lib/repo';

const config = {
	backend: {
		name: 'github',
		repo: REPO,
		branch: BRANCH,
		// Signing in with GitHub itself would need a separate login server.
		auth_methods: ['token'],
	},
	site_url: import.meta.env.SITE,
	// Required, but unused: photos are stored next to their visit.
	media_folder: 'src/content/visits',
	media_libraries: {
		all: {
			slugify_filename: true,
			// Shrinks phone photos before they reach git. This also removes their GPS data.
			transformations: {
				raster_image: { format: 'webp', quality: 85, width: 2000, height: 2000 },
			},
		},
	},
	slug: { encoding: 'ascii', clean_accents: true },
	output: { omit_empty_optional_fields: true },
	collections: [
		{
			name: 'visits',
			label: 'Visits',
			label_singular: 'Visit',
			folder: 'src/content/visits',
			path: '{{slug}}/index',
			media_folder: '',
			public_folder: '',
			create: true,
			identifier_field: 'place',
			slug: '{{year}}-{{month}}-{{day}}-{{fields.place}}',
			summary: '{{date}} {{place}}',
			sortable_fields: { fields: ['date', 'place'], default: { field: 'date', direction: 'descending' } },
			fields: [
				{
					name: 'place',
					label: 'Place',
					widget: 'relation',
					collection: 'places',
					value_field: '{{slug}}',
					display_fields: ['title'],
					search_fields: ['title'],
				},
				{
					name: 'date',
					label: 'Date',
					widget: 'datetime',
					type: 'date',
					format: 'YYYY-MM-DD',
					default: '{{now}}',
				},
				{
					name: 'photos',
					label: 'Photos',
					widget: 'image',
					multiple: true,
					max: MAX_PHOTOS,
					required: false,
				},
				{ name: 'body', label: 'Note', widget: 'markdown', required: false },
			],
		},
		{
			name: 'places',
			label: 'Places',
			label_singular: 'Place',
			folder: 'src/content/places',
			create: true,
			sortable_fields: { fields: ['title', 'categories'], default: { field: 'title' } },
			view_groups: [{ label: 'Category', field: 'categories' }],
			fields: [
				{ name: 'title', label: 'Name' },
				{
					name: 'location',
					label: 'Location',
					widget: 'map',
					decimals: 5,
					center: [14.42, 50.08],
					zoom: 11,
				},
				{
					name: 'categories',
					label: 'Categories',
					hint: 'One or more. They are shown in this order.',
					widget: 'relation',
					collection: 'categories',
					multiple: true,
					value_field: '{{slug}}',
					display_fields: ['title'],
					search_fields: ['title'],
				},
				{ name: 'address', label: 'Address', required: false },
				{ name: 'note', label: 'Note', widget: 'text', required: false },
			],
		},
		{
			name: 'categories',
			label: 'Categories',
			label_singular: 'Category',
			folder: 'src/content/categories',
			create: true,
			fields: [{ name: 'title', label: 'Name' }],
		},
	],
	singletons: [
		{
			name: 'site',
			label: 'Site texts',
			icon: 'edit_note',
			file: 'src/content/site/site.yaml',
			// Next to the file, and saved as ./name.webp, which is how Astro finds it.
			media_folder: '/src/content/site',
			public_folder: '.',
			fields: [
				{ name: 'name', label: 'Site name', hint: 'Browser tab, search results and link previews.' },
				{ name: 'tagline', label: 'Tagline', hint: 'First line of the info box.' },
				{ name: 'intro', label: 'Intro', widget: 'text', hint: 'Second paragraph of the info box.' },
				{
					name: 'description',
					label: 'Meta description',
					widget: 'text',
					required: false,
					hint: 'For search results and link previews. If empty, the tagline and intro are used.',
				},
				{
					name: 'image',
					label: 'Meta image',
					widget: 'image',
					required: false,
					hint: 'Shown when the homepage, or a place without photos, is shared. Cropped to 1200 × 630. If empty, the homepage shows the newest photo.',
				},
				{ name: 'author', label: 'Author', hint: 'Shown in the info box.' },
				{ name: 'author_full_name', label: 'Author, full name', hint: 'Only for search engines.' },
				{ name: 'author_url', label: 'Author link', type: 'url' },
			],
		},
	],
};

export const GET = () => Response.json(config);
