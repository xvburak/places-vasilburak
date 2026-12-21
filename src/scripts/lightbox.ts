/** Opens `a[data-photo]` links inside `root` in the dialog. Without JS they open the full image. */
export function initLightbox(root: HTMLElement, dialog: HTMLDialogElement) {
	const image = dialog.querySelector('img')!;
	const stepButtons = dialog.querySelectorAll<HTMLButtonElement>('[data-step]');
	let links: HTMLAnchorElement[] = [];
	let index = 0;

	function show(next: number) {
		index = (next + links.length) % links.length;
		image.src = links[index].href;
		image.alt = links[index].querySelector('img')?.alt ?? '';
	}

	root.addEventListener('click', (e) => {
		const link = (e.target as Element).closest<HTMLAnchorElement>('a[data-photo]');
		if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		links = [...root.querySelectorAll<HTMLAnchorElement>('a[data-photo]')];
		for (const button of stepButtons) button.hidden = links.length < 2;
		show(links.indexOf(link));
		dialog.showModal();
	});

	dialog.addEventListener('click', (e) => {
		const button = (e.target as Element).closest<HTMLButtonElement>('button');
		if (button?.dataset.step) show(index + Number(button.dataset.step));
		else dialog.close();
	});

	dialog.addEventListener('keydown', (e) => {
		if (e.key === 'ArrowLeft') show(index - 1);
		if (e.key === 'ArrowRight') show(index + 1);
	});

	// Don't flash the old photo the next time it opens.
	dialog.addEventListener('close', () => image.removeAttribute('src'));

	// Leaving the place with the browser's back button closes the photo too.
	window.addEventListener('popstate', () => dialog.close());
}
