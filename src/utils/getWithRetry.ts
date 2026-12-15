import axios, { AxiosResponse, isAxiosError } from 'axios';
import { yellow } from 'colorette';

/** Whether a failed request is worth retrying (server / network trouble, not e.g. a 404). */
const isRetryable = (err: unknown): boolean => {
	if (!isAxiosError(err)) return false;
	if (!err.response) return true; // timeout, connection reset, DNS, ...

	const { status } = err.response;
	return status === 429 || status >= 500;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Perform a GET request, retrying with exponential backoff (`retryDelayMs`, 2x, 4x, ...) when it
 * fails for a reason that may be temporary (timeouts, network errors, 5xx, 429).
 *
 * @example
 * const { data } = await getWithRetry('https://example.com/api/', { timeout: 5000, retries: 3, retryDelayMs: 1000 });
 */
export const getWithRetry = async (
	url: string,
	{ timeout, retries, retryDelayMs }: { timeout: number; retries: number; retryDelayMs: number }
): Promise<AxiosResponse> => {
	for (let attempt = 0; ; attempt++) {
		try {
			return await axios.get(url, { timeout });
		} catch (err) {
			if (attempt >= retries || !isRetryable(err)) throw err;

			const delay = retryDelayMs * 2 ** attempt;
			console.log(yellow(`\n  ${describeError(err)}, retrying in ${delay / 1000}s...`));
			await sleep(delay);
		}
	}
};

/** One-line description of an error, instead of axios' huge request / response dump. */
export const describeError = (err: unknown): string => {
	if (isAxiosError(err)) {
		const url = err.config?.url ?? '?';

		if (err.response) return `${url} returned ${err.response.status} ${err.response.statusText}`;
		if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') return `${url} timed out`;
		return `${url} failed (${err.code ?? err.message})`;
	}

	return err instanceof Error ? err.message : String(err);
};
