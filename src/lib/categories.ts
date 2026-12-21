export const CATEGORIES = [
	'sauna',
	'café',
	'bar',
	'restaurant',
	'bookshop',
	'club',
	'gallery',
	'park',
	'venue',
	'other',
] as const;

export type Category = (typeof CATEGORIES)[number];
