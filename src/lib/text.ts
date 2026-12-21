/** Lowercase and strip diacritics, so `narodnim` matches `národním`. */
export function fold(text: string): string {
	return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/** 21. 10. 2024, with non-breaking spaces. Dates are stored as UTC midnight. */
export function formatDate(date: Date): string {
	return [`${date.getUTCDate()}.`, `${date.getUTCMonth() + 1}.`, date.getUTCFullYear()].join('\u00a0');
}
