/** Lowercase and strip diacritics, so `narodnim` matches `národním`. */
export function fold(text: string): string {
	return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/** 21. 10. 2024, with non-breaking spaces. Dates are stored as UTC midnight. */
export function formatDate(date: Date): string {
	return [`${date.getUTCDate()}.`, `${date.getUTCMonth() + 1}.`, date.getUTCFullYear()].join('\u00a0');
}

/** File name and URL of a place: `žluťoučká kavárna` becomes `zlutoucka-kavarna`. */
export function slugify(text: string): string {
	const special: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe' };
	return fold(text)
		.replace(/[øłđßæœ]/g, (letter) => special[letter]!)
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
}
