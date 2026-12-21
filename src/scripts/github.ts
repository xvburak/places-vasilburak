import { BRANCH, REPO } from '../lib/repo';

export interface NewFile {
	path: string;
	content: string | Blob;
}

export class GitHubError extends Error {
	constructor(
		readonly status: number,
		message: string,
	) {
		super(message);
	}
}

export type GitHub = ReturnType<typeof createGitHub>;

export function createGitHub(token: string) {
	async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
		const response = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
			method,
			cache: 'no-store',
			headers: {
				Accept: 'application/vnd.github+json',
				Authorization: `Bearer ${token}`,
			},
			body: body === undefined ? undefined : JSON.stringify(body),
		});
		if (!response.ok) {
			const { message = '' } = await response.json().catch(() => ({}));
			throw new GitHubError(response.status, message);
		}
		return response.json();
	}

	return {
		/** Rejects if the token is wrong or can't see the repo. Whether it can write only shows when saving. */
		async check() {
			await api('');
		},
		async exists(path: string) {
			try {
				await api(`/contents/${path}?ref=${BRANCH}`);
				return true;
			} catch (error) {
				if (error instanceof GitHubError && error.status === 404) return false;
				throw error;
			}
		},
		/** Adds all files in a single commit, so the site is only rebuilt once. */
		async commit(message: string, files: NewFile[], onProgress: (done: number, total: number) => void) {
			const tree: object[] = [];
			const uploads = files.filter((file) => file.content instanceof Blob).length;
			for (const { path, content } of files) {
				const entry = { path, mode: '100644', type: 'blob' };
				if (typeof content === 'string') {
					tree.push({ ...entry, content });
					continue;
				}
				onProgress(tree.filter((item) => 'sha' in item).length + 1, uploads);
				const blob = await api<{ sha: string }>('/git/blobs', 'POST', {
					content: await toBase64(content),
					encoding: 'base64',
				});
				tree.push({ ...entry, sha: blob.sha });
			}

			for (let attempt = 1; ; attempt++) {
				const head = await api<{ object: { sha: string } }>(`/git/ref/heads/${BRANCH}`);
				const parent = await api<{ tree: { sha: string } }>(`/git/commits/${head.object.sha}`);
				const newTree = await api<{ sha: string }>('/git/trees', 'POST', {
					base_tree: parent.tree.sha,
					tree,
				});
				const commit = await api<{ sha: string }>('/git/commits', 'POST', {
					message,
					tree: newTree.sha,
					parents: [head.object.sha],
				});
				try {
					await api(`/git/refs/heads/${BRANCH}`, 'PATCH', { sha: commit.sha });
					return;
				} catch (error) {
					// Something else was pushed in the meantime: build on top of that instead.
					const moved = error instanceof GitHubError && [409, 422].includes(error.status);
					if (!moved || attempt === 3) throw error;
				}
			}
		},
	};
}

function toBase64(blob: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve((reader.result as string).split(',')[1]!);
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(blob);
	});
}
