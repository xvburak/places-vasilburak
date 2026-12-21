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
			sortable_fields: { fields: ['title', 'category'], default: { field: 'title' } },
			view_groups: [{ label: 'Category', field: 'category' }],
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
					name: 'category',
					label: 'Category',
					widget: 'relation',
					collection: 'categories',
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
};

export const GET = () => Response.json(config);
